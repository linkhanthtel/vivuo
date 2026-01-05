from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordRequestForm
from fastapi.staticfiles import StaticFiles
from fastapi.responses import HTMLResponse, FileResponse, JSONResponse
from starlette.requests import Request
from starlette.exceptions import HTTPException as StarletteHTTPException
from sqlalchemy.orm import Session
from datetime import timedelta
from typing import List, Optional
from pathlib import Path

from database import get_db, init_db
from models import User, Goal, ProgressLog
from schemas import (
    UserCreate, UserResponse, Token,
    GoalCreate, GoalUpdate, GoalResponse,
    ProgressLogCreate, ProgressLogResponse,
    AIInsightRequest, AIInsightResponse,
    WebhookPayload
)
from auth import (
    authenticate_user, get_password_hash, create_access_token,
    get_current_active_user, get_user_by_email, get_user_by_username
)
from ai_services import get_ai_insights

app = FastAPI(
    title="Productivity Learning Progress Tracker",
    description="A minimal-cost productivity and learning progress tracker with AI integrations",
    version="1.0.0"
)

# Mount static files
static_path = Path(__file__).parent / "static"
if static_path.exists():
    app.mount("/static", StaticFiles(directory=str(static_path)), name="static")

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, specify your frontend domain
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def startup_event():
    """Initialize database on startup"""
    init_db()


# Global exception handler for unhandled exceptions
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    """Handle all unhandled exceptions and return JSON"""
    import traceback
    print(f"Unhandled exception: {exc}")
    print(traceback.format_exc())
    return JSONResponse(
        status_code=500,
        content={
            "detail": str(exc) if str(exc) else "Internal server error",
            "type": type(exc).__name__
        }
    )


# Exception handler for HTTP exceptions (to ensure JSON response)
@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(request: Request, exc: StarletteHTTPException):
    """Handle HTTP exceptions and return JSON"""
    return JSONResponse(
        status_code=exc.status_code,
        content={"detail": exc.detail}
    )


@app.get("/", response_class=HTMLResponse)
async def root():
    """Serve the main HTML page"""
    html_path = Path(__file__).parent / "templates" / "index.html"
    if html_path.exists():
        return FileResponse(html_path)
    return HTMLResponse("""
    <html>
        <head><title>Learning Tracker</title></head>
        <body>
            <h1>Productivity Learning Progress Tracker API</h1>
            <p>API is running. <a href="/docs">View API docs</a></p>
        </body>
    </html>
    """)


@app.get("/health")
async def health_check():
    """Health check endpoint"""
    return {"status": "ok", "version": "1.0.0"}


# ==================== Authentication Endpoints ====================

@app.post("/api/auth/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def register(user_data: UserCreate, db: Session = Depends(get_db)):
    """Register a new user"""
    try:
        # Check if user already exists
        if get_user_by_email(db, user_data.email):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Email already registered"
            )
        if get_user_by_username(db, user_data.username):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Username already taken"
            )
        
        # Create new user
        hashed_password = get_password_hash(user_data.password)
        db_user = User(
            email=user_data.email,
            username=user_data.username,
            hashed_password=hashed_password
        )
        db.add(db_user)
        db.commit()
        db.refresh(db_user)
        return db_user
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        print(f"Registration error: {e}")
        import traceback
        traceback.print_exc()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Registration failed: {str(e)}"
        )


@app.post("/api/auth/login", response_model=Token)
async def login(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db)
):
    """Login and get access token"""
    user = authenticate_user(db, form_data.username, form_data.password)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    access_token_expires = timedelta(minutes=30)
    access_token = create_access_token(
        data={"sub": user.username}, expires_delta=access_token_expires
    )
    return {"access_token": access_token, "token_type": "bearer"}


@app.get("/api/auth/me", response_model=UserResponse)
async def get_current_user_info(current_user: User = Depends(get_current_active_user)):
    """Get current user information"""
    return current_user


# ==================== Goals Endpoints ====================

@app.get("/api/goals", response_model=List[GoalResponse])
async def get_goals(
    skip: int = 0,
    limit: int = 100,
    status_filter: Optional[str] = None,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db)
):
    """Get all goals for the current user"""
    query = db.query(Goal).filter(Goal.user_id == current_user.id)
    
    if status_filter:
        query = query.filter(Goal.status == status_filter)
    
    goals = query.offset(skip).limit(limit).all()
    return goals


@app.post("/api/goals", response_model=GoalResponse, status_code=status.HTTP_201_CREATED)
async def create_goal(
    goal_data: GoalCreate,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db)
):
    """Create a new learning goal"""
    db_goal = Goal(**goal_data.dict(), user_id=current_user.id)
    db.add(db_goal)
    db.commit()
    db.refresh(db_goal)
    return db_goal


@app.get("/api/goals/{goal_id}", response_model=GoalResponse)
async def get_goal(
    goal_id: int,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db)
):
    """Get a specific goal by ID"""
    goal = db.query(Goal).filter(
        Goal.id == goal_id,
        Goal.user_id == current_user.id
    ).first()
    if not goal:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Goal not found"
        )
    return goal


@app.put("/api/goals/{goal_id}", response_model=GoalResponse)
async def update_goal(
    goal_id: int,
    goal_data: GoalUpdate,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db)
):
    """Update a goal"""
    goal = db.query(Goal).filter(
        Goal.id == goal_id,
        Goal.user_id == current_user.id
    ).first()
    if not goal:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Goal not found"
        )
    
    update_data = goal_data.dict(exclude_unset=True)
    for field, value in update_data.items():
        setattr(goal, field, value)
    
    db.commit()
    db.refresh(goal)
    return goal


@app.delete("/api/goals/{goal_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_goal(
    goal_id: int,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db)
):
    """Delete a goal"""
    goal = db.query(Goal).filter(
        Goal.id == goal_id,
        Goal.user_id == current_user.id
    ).first()
    if not goal:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Goal not found"
        )
    db.delete(goal)
    db.commit()
    return None


# ==================== Progress Endpoints ====================

@app.post("/api/progress", response_model=ProgressLogResponse, status_code=status.HTTP_201_CREATED)
async def log_progress(
    progress_data: ProgressLogCreate,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db)
):
    """Log progress for a goal"""
    # Verify goal belongs to user
    goal = db.query(Goal).filter(
        Goal.id == progress_data.goal_id,
        Goal.user_id == current_user.id
    ).first()
    if not goal:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Goal not found"
        )
    
    # Create progress log
    db_progress = ProgressLog(
        **progress_data.dict(),
        user_id=current_user.id
    )
    db.add(db_progress)
    
    # Update goal's current hours
    goal.current_hours += progress_data.hours_spent
    
    # Auto-update status if target reached
    if goal.target_hours > 0 and goal.current_hours >= goal.target_hours and goal.status == "active":
        goal.status = "completed"
    
    db.commit()
    db.refresh(db_progress)
    return db_progress


@app.get("/api/progress", response_model=List[ProgressLogResponse])
async def get_progress(
    goal_id: Optional[int] = None,
    skip: int = 0,
    limit: int = 100,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db)
):
    """Get progress logs"""
    query = db.query(ProgressLog).filter(ProgressLog.user_id == current_user.id)
    
    if goal_id:
        query = query.filter(ProgressLog.goal_id == goal_id)
    
    progress_logs = query.order_by(ProgressLog.date.desc()).offset(skip).limit(limit).all()
    return progress_logs


@app.get("/api/progress/stats")
async def get_progress_stats(
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db)
):
    """Get progress statistics"""
    total_goals = db.query(Goal).filter(Goal.user_id == current_user.id).count()
    active_goals = db.query(Goal).filter(
        Goal.user_id == current_user.id,
        Goal.status == "active"
    ).count()
    
    total_hours = db.query(ProgressLog).filter(
        ProgressLog.user_id == current_user.id
    ).with_entities(
        db.func.sum(ProgressLog.hours_spent)
    ).scalar() or 0.0
    
    recent_hours = db.query(ProgressLog).filter(
        ProgressLog.user_id == current_user.id,
        ProgressLog.date >= db.func.date('now', '-7 days')
    ).with_entities(
        db.func.sum(ProgressLog.hours_spent)
    ).scalar() or 0.0
    
    return {
        "total_goals": total_goals,
        "active_goals": active_goals,
        "total_hours_logged": float(total_hours),
        "hours_this_week": float(recent_hours)
    }


# ==================== AI Endpoints ====================

@app.post("/api/ai/insights", response_model=AIInsightResponse)
async def get_insights(
    request: AIInsightRequest,
    current_user: User = Depends(get_current_active_user),
    db: Session = Depends(get_db)
):
    """Get AI-powered insights and suggestions"""
    result = await get_ai_insights(
        db=db,
        user_id=current_user.id,
        goal_id=request.goal_id,
        query=request.query
    )
    return AIInsightResponse(**result)


# ==================== Webhook Endpoints (for Zapier/Make.AI) ====================

@app.post("/api/webhooks/zapier")
async def zapier_webhook(
    payload: WebhookPayload,
    db: Session = Depends(get_db)
):
    """Webhook endpoint for Zapier integrations"""
    # Process webhook payload
    # You can add authentication/verification here
    
    event = payload.event
    data = payload.data
    
    # Example: Handle different event types
    if event == "goal_created":
        # Process goal creation from Zapier
        pass
    elif event == "progress_logged":
        # Process progress log from Zapier
        pass
    
    return {
        "status": "received",
        "event": event,
        "message": "Webhook processed successfully"
    }


@app.post("/api/webhooks/make")
async def make_webhook(
    payload: dict,
    db: Session = Depends(get_db)
):
    """Webhook endpoint for Make.com (formerly Integromat) integrations"""
    # Process webhook payload
    return {
        "status": "received",
        "message": "Webhook processed successfully"
    }


@app.get("/api/webhooks/test")
async def test_webhook():
    """Test endpoint to verify webhook connectivity"""
    return {
        "status": "ok",
        "message": "Webhook endpoint is accessible"
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)

