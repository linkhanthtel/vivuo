from fastapi import FastAPI, HTTPException, Depends
from fastapi.staticfiles import StaticFiles
from fastapi.responses import HTMLResponse
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy import create_engine, Column, Integer, String, Float, DateTime, ForeignKey, text
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker, Session, relationship
from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime, timedelta
import os
from passlib.context import CryptContext
from jose import JWTError, jwt

# Database setup
SQLALCHEMY_DATABASE_URL = "sqlite:///./pos.db"
engine = create_engine(SQLALCHEMY_DATABASE_URL, connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


# Auth config
SECRET_KEY = os.environ.get("POS_SECRET_KEY", "change-me-in-production-use-openssl-rand-hex-32")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 8  # 8 hours
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
oauth2_scheme = HTTPBearer(auto_error=False)


def run_order_migration():
    """Add tax, discount, payment columns to orders if they don't exist (SQLite)."""
    new_columns = [
        ("subtotal", "REAL DEFAULT 0"),
        ("discount_type", "TEXT"),
        ("discount_value", "REAL"),
        ("discount_amount", "REAL DEFAULT 0"),
        ("tax_rate", "REAL DEFAULT 0"),
        ("tax_amount", "REAL DEFAULT 0"),
        ("payment_method", "TEXT DEFAULT 'cash'"),
        ("amount_tendered", "REAL"),
        ("change_due", "REAL"),
        ("void_reason", "TEXT"),
    ]
    with engine.connect() as conn:
        for col, typ in new_columns:
            try:
                conn.execute(text(f"ALTER TABLE orders ADD COLUMN {col} {typ}"))
                conn.commit()
            except Exception as e:
                if "duplicate" not in str(e).lower():
                    raise
                conn.rollback()

# Database Models
class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, nullable=False, index=True)
    password_hash = Column(String, nullable=False)
    role = Column(String, nullable=False, default="cashier")  # cashier | manager | admin
    created_at = Column(DateTime, default=datetime.utcnow)


class Product(Base):
    __tablename__ = "products"
    
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    price = Column(Float, nullable=False)
    description = Column(String, nullable=True)
    stock = Column(Integer, default=0)
    category = Column(String, nullable=True)
    image_url = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    
    order_items = relationship("OrderItem", back_populates="product")

class Order(Base):
    __tablename__ = "orders"
    
    id = Column(Integer, primary_key=True, index=True)
    total = Column(Float, nullable=False)
    status = Column(String, default="pending")
    created_at = Column(DateTime, default=datetime.utcnow)
    # Tax & discount (migration adds these to existing DBs)
    subtotal = Column(Float, default=0)
    discount_type = Column(String, nullable=True)  # 'percent' | 'fixed'
    discount_value = Column(Float, nullable=True)
    discount_amount = Column(Float, default=0)
    tax_rate = Column(Float, default=0)
    tax_amount = Column(Float, default=0)
    payment_method = Column(String, default="cash")
    amount_tendered = Column(Float, nullable=True)
    change_due = Column(Float, nullable=True)
    void_reason = Column(String, nullable=True)

    items = relationship("OrderItem", back_populates="order", cascade="all, delete-orphan")


class Refund(Base):
    __tablename__ = "refunds"
    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("orders.id"), nullable=False)
    amount = Column(Float, nullable=False)
    reason = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    created_by_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)

class OrderItem(Base):
    __tablename__ = "order_items"
    
    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("orders.id"), nullable=False)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    quantity = Column(Integer, nullable=False)
    price = Column(Float, nullable=False)
    subtotal = Column(Float, nullable=False)
    
    order = relationship("Order", back_populates="items")
    product = relationship("Product", back_populates="order_items")

# Create tables and run migration for new Order columns
Base.metadata.create_all(bind=engine)
run_order_migration()


def get_password_hash(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(plain: str, hashed: str) -> bool:
    return pwd_context.verify(plain, hashed)


def create_access_token(data: dict) -> str:
    to_encode = data.copy()
    expire = datetime.utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)


def get_user_by_username(db: Session, username: str) -> Optional[User]:
    return db.query(User).filter(User.username == username).first()


def seed_admin_user(db: Session):
    if db.query(User).count() == 0:
        admin = User(
            username="admin",
            password_hash=get_password_hash("admin123"),
            role="admin",
        )
        db.add(admin)
        db.commit()

# Pydantic Models
class ProductCreate(BaseModel):
    name: str
    price: float
    description: Optional[str] = None
    stock: int = 0
    category: Optional[str] = None
    image_url: Optional[str] = None

class ProductResponse(BaseModel):
    id: int
    name: str
    price: float
    description: Optional[str]
    stock: int
    category: Optional[str]
    image_url: Optional[str]
    
    class Config:
        from_attributes = True

class OrderItemCreate(BaseModel):
    product_id: int
    quantity: int

class OrderCreate(BaseModel):
    items: List[OrderItemCreate]
    tax_rate: Optional[float] = 0
    discount_type: Optional[str] = None  # 'percent' | 'fixed'
    discount_value: Optional[float] = None
    payment_method: Optional[str] = "cash"  # cash | card | mobile | other
    amount_tendered: Optional[float] = None  # for cash: amount given by customer

class OrderItemResponse(BaseModel):
    id: int
    product_id: int
    product_name: str
    quantity: int
    price: float
    subtotal: float
    
    class Config:
        from_attributes = True

class OrderResponse(BaseModel):
    id: int
    total: float
    status: str
    created_at: datetime
    items: List[OrderItemResponse]
    subtotal: Optional[float] = 0
    discount_type: Optional[str] = None
    discount_value: Optional[float] = None
    discount_amount: Optional[float] = 0
    tax_rate: Optional[float] = 0
    tax_amount: Optional[float] = 0
    payment_method: Optional[str] = "cash"
    amount_tendered: Optional[float] = None
    change_due: Optional[float] = None
    void_reason: Optional[str] = None

    class Config:
        from_attributes = True


class LoginRequest(BaseModel):
    username: str
    password: str


class UserResponse(BaseModel):
    id: int
    username: str
    role: str
    class Config:
        from_attributes = True


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class RefundRequest(BaseModel):
    reason: Optional[str] = None
    full: Optional[bool] = True
    items: Optional[List[dict]] = None  # [{ "order_item_id": int, "quantity": int }]


class VoidRequest(BaseModel):
    reason: str

# FastAPI app
app = FastAPI(title="POS System")

# Mount static files
app.mount("/static", StaticFiles(directory="static"), name="static")

# Dependency to get DB session
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> User:
    if not credentials:
        raise HTTPException(status_code=401, detail="Not authenticated")
    token = credentials.credentials
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        username: str = payload.get("sub")
        if not username:
            raise HTTPException(status_code=401, detail="Invalid token")
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    user = get_user_by_username(db, username)
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


def require_roles(allowed_roles: List[str]):
    def role_check(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed_roles:
            raise HTTPException(status_code=403, detail="Insufficient permissions")
        return current_user
    return role_check


# Seed admin on startup
with SessionLocal() as db:
    seed_admin_user(db)

# API Routes (public)
@app.get("/", response_class=HTMLResponse)
async def read_root():
    with open("templates/index.html", "r") as f:
        return HTMLResponse(content=f.read())


@app.post("/api/auth/login", response_model=TokenResponse)
def login(data: LoginRequest, db: Session = Depends(get_db)):
    user = get_user_by_username(db, data.username)
    if not user or not verify_password(data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Incorrect username or password")
    access_token = create_access_token(data={"sub": user.username})
    return TokenResponse(
        access_token=access_token,
        user=UserResponse(id=user.id, username=user.username, role=user.role),
    )


@app.get("/api/auth/me", response_model=UserResponse)
def auth_me(current_user: User = Depends(get_current_user)):
    return UserResponse(id=current_user.id, username=current_user.username, role=current_user.role)

@app.get("/api/products", response_model=List[ProductResponse])
def get_products(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    products = db.query(Product).all()
    return products

@app.post("/api/products", response_model=ProductResponse)
def create_product(product: ProductCreate, db: Session = Depends(get_db), current_user: User = Depends(require_roles(["manager", "admin"]))):
    db_product = Product(**product.dict())
    db.add(db_product)
    db.commit()
    db.refresh(db_product)
    return db_product

@app.get("/api/products/{product_id}", response_model=ProductResponse)
def get_product(product_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    return product

@app.put("/api/products/{product_id}", response_model=ProductResponse)
def update_product(product_id: int, product: ProductCreate, db: Session = Depends(get_db), current_user: User = Depends(require_roles(["manager", "admin"]))):
    db_product = db.query(Product).filter(Product.id == product_id).first()
    if not db_product:
        raise HTTPException(status_code=404, detail="Product not found")
    
    for key, value in product.dict().items():
        setattr(db_product, key, value)
    
    db.commit()
    db.refresh(db_product)
    return db_product

@app.delete("/api/products/{product_id}")
def delete_product(product_id: int, db: Session = Depends(get_db), current_user: User = Depends(require_roles(["manager", "admin"]))):
    db_product = db.query(Product).filter(Product.id == product_id).first()
    if not db_product:
        raise HTTPException(status_code=404, detail="Product not found")
    
    db.delete(db_product)
    db.commit()
    return {"message": "Product deleted successfully"}

@app.post("/api/orders", response_model=OrderResponse)
def create_order(order: OrderCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    subtotal = 0.0
    order_items = []

    for item_data in order.items:
        product = db.query(Product).filter(Product.id == item_data.product_id).first()
        if not product:
            raise HTTPException(status_code=404, detail=f"Product {item_data.product_id} not found")

        if product.stock < item_data.quantity:
            raise HTTPException(status_code=400, detail=f"Insufficient stock for {product.name}")

        item_subtotal = product.price * item_data.quantity
        subtotal += item_subtotal

        order_item = OrderItem(
            product_id=item_data.product_id,
            quantity=item_data.quantity,
            price=product.price,
            subtotal=item_subtotal
        )
        order_items.append(order_item)

        product.stock -= item_data.quantity

    # Discount: apply to subtotal
    discount_amount = 0.0
    if order.discount_type and order.discount_value is not None:
        if order.discount_type == "percent":
            discount_amount = round(subtotal * (order.discount_value / 100), 2)
        elif order.discount_type == "fixed":
            discount_amount = min(order.discount_value, subtotal)
    discount_amount = round(discount_amount, 2)

    # Tax: apply to (subtotal - discount)
    taxable = round(subtotal - discount_amount, 2)
    tax_rate = float(order.tax_rate or 0)
    tax_amount = round(taxable * tax_rate, 2)
    total = round(taxable + tax_amount, 2)

    payment_method = (order.payment_method or "cash").lower()
    amount_tendered = order.amount_tendered
    change_due = None
    if payment_method == "cash" and amount_tendered is not None:
        change_due = round(max(0, float(amount_tendered) - total), 2)

    db_order = Order(
        subtotal=subtotal,
        discount_type=order.discount_type,
        discount_value=order.discount_value,
        discount_amount=discount_amount,
        tax_rate=tax_rate,
        tax_amount=tax_amount,
        total=total,
        status="completed",
        payment_method=payment_method,
        amount_tendered=amount_tendered,
        change_due=change_due,
    )
    db_order.items = order_items

    db.add(db_order)
    db.commit()
    db.refresh(db_order)

    response_items = []
    for item in db_order.items:
        product = db.query(Product).filter(Product.id == item.product_id).first()
        response_items.append(OrderItemResponse(
            id=item.id,
            product_id=item.product_id,
            product_name=product.name,
            quantity=item.quantity,
            price=item.price,
            subtotal=item.subtotal
        ))

    return OrderResponse(
        id=db_order.id,
        total=db_order.total,
        status=db_order.status,
        created_at=db_order.created_at,
        items=response_items,
        subtotal=db_order.subtotal,
        discount_type=db_order.discount_type,
        discount_value=db_order.discount_value,
        discount_amount=db_order.discount_amount,
        tax_rate=db_order.tax_rate,
        tax_amount=db_order.tax_amount,
        payment_method=db_order.payment_method,
        amount_tendered=db_order.amount_tendered,
        change_due=db_order.change_due,
        void_reason=getattr(db_order, "void_reason", None),
    )


@app.get("/api/orders", response_model=List[OrderResponse])
def get_orders(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    orders = db.query(Order).all()
    result = []
    
    for order in orders:
        response_items = []
        for item in order.items:
            product = db.query(Product).filter(Product.id == item.product_id).first()
            response_items.append(OrderItemResponse(
                id=item.id,
                product_id=item.product_id,
                product_name=product.name if product else "Unknown",
                quantity=item.quantity,
                price=item.price,
                subtotal=item.subtotal
            ))
        
        result.append(OrderResponse(
            id=order.id,
            total=order.total,
            status=order.status,
            created_at=order.created_at,
            items=response_items,
            subtotal=getattr(order, "subtotal", None) or 0,
            discount_type=getattr(order, "discount_type", None),
            discount_value=getattr(order, "discount_value", None),
            discount_amount=getattr(order, "discount_amount", None) or 0,
            tax_rate=getattr(order, "tax_rate", None) or 0,
            tax_amount=getattr(order, "tax_amount", None) or 0,
            payment_method=getattr(order, "payment_method", None) or "cash",
            amount_tendered=getattr(order, "amount_tendered", None),
            change_due=getattr(order, "change_due", None),
            void_reason=getattr(order, "void_reason", None),
        ))
    
    return result


@app.get("/api/orders/{order_id}", response_model=OrderResponse)
def get_order(order_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    
    response_items = []
    for item in order.items:
        product = db.query(Product).filter(Product.id == item.product_id).first()
        response_items.append(OrderItemResponse(
            id=item.id,
            product_id=item.product_id,
            product_name=product.name if product else "Unknown",
            quantity=item.quantity,
            price=item.price,
            subtotal=item.subtotal
        ))
    
    return OrderResponse(
        id=order.id,
        total=order.total,
        status=order.status,
        created_at=order.created_at,
        items=response_items,
        subtotal=getattr(order, "subtotal", None) or 0,
        discount_type=getattr(order, "discount_type", None),
        discount_value=getattr(order, "discount_value", None),
        discount_amount=getattr(order, "discount_amount", None) or 0,
        tax_rate=getattr(order, "tax_rate", None) or 0,
        tax_amount=getattr(order, "tax_amount", None) or 0,
        payment_method=getattr(order, "payment_method", None) or "cash",
        amount_tendered=getattr(order, "amount_tendered", None),
        change_due=getattr(order, "change_due", None),
        void_reason=getattr(order, "void_reason", None),
    )


@app.post("/api/orders/{order_id}/refund")
def refund_order(
    order_id: int,
    body: RefundRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["manager", "admin"])),
):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.status == "voided":
        raise HTTPException(status_code=400, detail="Order is voided")
    refund_amount = 0.0
    if body.full or not body.items:
        for item in order.items:
            product = db.query(Product).filter(Product.id == item.product_id).first()
            if product:
                product.stock += item.quantity
            refund_amount += item.subtotal
    else:
        for entry in body.items:
            oi_id = entry.get("order_item_id")
            qty = entry.get("quantity")
            if oi_id is None or qty is None:
                continue
            order_item = next((i for i in order.items if i.id == oi_id), None)
            if not order_item or qty <= 0:
                continue
            qty = min(qty, order_item.quantity)
            product = db.query(Product).filter(Product.id == order_item.product_id).first()
            if product:
                product.stock += qty
            refund_amount += order_item.price * qty
    refund_amount = round(refund_amount, 2)
    refund_record = Refund(
        order_id=order_id,
        amount=refund_amount,
        reason=body.reason,
        created_by_user_id=current_user.id,
    )
    db.add(refund_record)
    db.commit()
    return {"message": "Refund processed", "amount": refund_amount}


@app.post("/api/orders/{order_id}/void")
def void_order(
    order_id: int,
    body: VoidRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles(["manager", "admin"])),
):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.status == "voided":
        raise HTTPException(status_code=400, detail="Order is already voided")
    for item in order.items:
        product = db.query(Product).filter(Product.id == item.product_id).first()
        if product:
            product.stock += item.quantity
    order.status = "voided"
    order.void_reason = body.reason
    db.commit()
    return {"message": "Order voided"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
