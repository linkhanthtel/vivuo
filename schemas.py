from pydantic import BaseModel, EmailStr
from datetime import datetime
from typing import Optional, List


# User Schemas
class UserBase(BaseModel):
    email: EmailStr
    username: str


class UserCreate(UserBase):
    password: str


class UserResponse(UserBase):
    id: int
    created_at: datetime
    is_active: bool

    class Config:
        from_attributes = True


# Auth Schemas
class Token(BaseModel):
    access_token: str
    token_type: str


class TokenData(BaseModel):
    username: Optional[str] = None


# Goal Schemas
class GoalBase(BaseModel):
    title: str
    description: Optional[str] = None
    category: Optional[str] = None
    target_hours: Optional[float] = 0.0
    priority: Optional[str] = "medium"
    deadline: Optional[datetime] = None


class GoalCreate(GoalBase):
    pass


class GoalUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    category: Optional[str] = None
    target_hours: Optional[float] = None
    current_hours: Optional[float] = None
    status: Optional[str] = None
    priority: Optional[str] = None
    deadline: Optional[datetime] = None


class GoalResponse(GoalBase):
    id: int
    current_hours: float
    status: str
    created_at: datetime
    updated_at: Optional[datetime] = None
    user_id: int

    class Config:
        from_attributes = True


# Progress Log Schemas
class ProgressLogBase(BaseModel):
    hours_spent: float
    notes: Optional[str] = None
    date: Optional[datetime] = None


class ProgressLogCreate(ProgressLogBase):
    goal_id: int


class ProgressLogResponse(ProgressLogBase):
    id: int
    created_at: datetime
    goal_id: int
    user_id: int

    class Config:
        from_attributes = True


# AI Schemas
class AIInsightRequest(BaseModel):
    goal_id: Optional[int] = None
    query: Optional[str] = None


class AIInsightResponse(BaseModel):
    insights: List[str]
    suggestions: List[str]
    summary: Optional[str] = None


# Webhook Schemas
class WebhookPayload(BaseModel):
    event: str
    data: dict
    timestamp: Optional[datetime] = None

