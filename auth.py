from datetime import datetime, timedelta
from typing import Optional
from jose import JWTError, jwt
from passlib.context import CryptContext
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session
from database import get_db
from models import User
import os
import hashlib
from dotenv import load_dotenv

load_dotenv()

SECRET_KEY = os.getenv("SECRET_KEY", "your-secret-key-change-in-production")
ALGORITHM = os.getenv("ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "30"))

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="api/auth/login")


def _prepare_password_for_bcrypt(password: str) -> str:
    """
    Prepare password for bcrypt hashing.
    Bcrypt has a 72-byte limit, so we hash with SHA256 first if password is too long.
    This ensures compatibility with bcrypt's limitations.
    """
    password_bytes = password.encode('utf-8')
    if len(password_bytes) > 72:
        # Hash with SHA256 first, then use the hex digest (64 bytes, safe for bcrypt)
        return hashlib.sha256(password_bytes).hexdigest()
    return password


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """
    Verify a password against a hash.
    Handles long passwords by pre-hashing with SHA256 if needed.
    """
    # Prepare password for bcrypt (handle length limit)
    prepared_password = _prepare_password_for_bcrypt(plain_password)
    
    # Try to verify with prepared password
    try:
        return pwd_context.verify(prepared_password, hashed_password)
    except ValueError as e:
        # If verification fails and password was pre-hashed, try original
        # (for backwards compatibility with passwords hashed before this fix)
        if len(plain_password.encode('utf-8')) > 72:
            try:
                return pwd_context.verify(plain_password, hashed_password)
            except:
                pass
        raise


def get_password_hash(password: str) -> str:
    """
    Hash a password using bcrypt.
    Handles long passwords by pre-hashing with SHA256 if needed.
    """
    # Prepare password for bcrypt (handle length limit)
    prepared_password = _prepare_password_for_bcrypt(password)
    
    try:
        return pwd_context.hash(prepared_password)
    except ValueError as e:
        # Fallback: if still fails, truncate to 72 bytes
        if "longer than 72 bytes" in str(e):
            password_bytes = password.encode('utf-8')
            if len(password_bytes) > 72:
                truncated = password_bytes[:72].decode('utf-8', errors='ignore')
                return pwd_context.hash(truncated)
        raise


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt


def get_user_by_username(db: Session, username: str) -> Optional[User]:
    return db.query(User).filter(User.username == username).first()


def get_user_by_email(db: Session, email: str) -> Optional[User]:
    return db.query(User).filter(User.email == email).first()


def authenticate_user(db: Session, username: str, password: str) -> Optional[User]:
    user = get_user_by_username(db, username)
    if not user:
        return None
    if not verify_password(password, user.hashed_password):
        return None
    return user


async def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db)
) -> User:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        username: str = payload.get("sub")
        if username is None:
            raise credentials_exception
    except JWTError:
        raise credentials_exception
    user = get_user_by_username(db, username=username)
    if user is None:
        raise credentials_exception
    return user


async def get_current_active_user(
    current_user: User = Depends(get_current_user)
) -> User:
    if not current_user.is_active:
        raise HTTPException(status_code=400, detail="Inactive user")
    return current_user

