# API Usage Examples

## Quick Start

1. **Start the server:**
   ```bash
   python run.py
   # or
   uvicorn main:app --reload
   ```

2. **Access API docs:**
   - Swagger UI: http://localhost:8000/docs
   - ReDoc: http://localhost:8000/redoc

## Authentication Flow

### 1. Register a new user
```bash
curl -X POST "http://localhost:8000/api/auth/register" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "user@example.com",
    "username": "testuser",
    "password": "securepassword123"
  }'
```

### 2. Login
```bash
curl -X POST "http://localhost:8000/api/auth/login" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "username=testuser&password=securepassword123"
```

Response:
```json
{
  "access_token": "eyJ0eXAiOiJKV1QiLCJhbGc...",
  "token_type": "bearer"
}
```

### 3. Use the token
```bash
TOKEN="your-access-token-here"
curl -X GET "http://localhost:8000/api/goals" \
  -H "Authorization: Bearer $TOKEN"
```

## Goals Management

### Create a goal
```bash
curl -X POST "http://localhost:8000/api/goals" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Learn Python",
    "description": "Master Python programming",
    "category": "programming",
    "target_hours": 100.0,
    "priority": "high",
    "deadline": "2024-12-31T00:00:00"
  }'
```

### Get all goals
```bash
curl -X GET "http://localhost:8000/api/goals" \
  -H "Authorization: Bearer $TOKEN"
```

### Update a goal
```bash
curl -X PUT "http://localhost:8000/api/goals/1" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "status": "completed",
    "current_hours": 100.0
  }'
```

## Progress Tracking

### Log progress
```bash
curl -X POST "http://localhost:8000/api/progress" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "goal_id": 1,
    "hours_spent": 2.5,
    "notes": "Completed chapter 3 on data structures"
  }'
```

### Get progress logs
```bash
curl -X GET "http://localhost:8000/api/progress?goal_id=1" \
  -H "Authorization: Bearer $TOKEN"
```

### Get statistics
```bash
curl -X GET "http://localhost:8000/api/progress/stats" \
  -H "Authorization: Bearer $TOKEN"
```

## AI Insights

### Get insights for a specific goal
```bash
curl -X POST "http://localhost:8000/api/ai/insights" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "goal_id": 1,
    "query": "How can I improve my learning pace?"
  }'
```

### Get general insights
```bash
curl -X POST "http://localhost:8000/api/ai/insights" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}'
```

## Webhooks (Zapier/Make.AI)

### Test webhook endpoint
```bash
curl -X GET "http://localhost:8000/api/webhooks/test"
```

### Zapier webhook
```bash
curl -X POST "http://localhost:8000/api/webhooks/zapier" \
  -H "Content-Type: application/json" \
  -d '{
    "event": "goal_created",
    "data": {
      "title": "New Goal from Zapier",
      "user_id": 1
    }
  }'
```

### Make.com webhook
```bash
curl -X POST "http://localhost:8000/api/webhooks/make" \
  -H "Content-Type: application/json" \
  -d '{
    "action": "log_progress",
    "goal_id": 1,
    "hours": 1.5
  }'
```

## Using with Python

```python
import requests

BASE_URL = "http://localhost:8000"

# Register
response = requests.post(f"{BASE_URL}/api/auth/register", json={
    "email": "user@example.com",
    "username": "testuser",
    "password": "password123"
})

# Login
response = requests.post(
    f"{BASE_URL}/api/auth/login",
    data={"username": "testuser", "password": "password123"}
)
token = response.json()["access_token"]

# Create goal
headers = {"Authorization": f"Bearer {token}"}
response = requests.post(
    f"{BASE_URL}/api/goals",
    headers=headers,
    json={
        "title": "Learn FastAPI",
        "target_hours": 50.0,
        "category": "programming"
    }
)
goal_id = response.json()["id"]

# Log progress
requests.post(
    f"{BASE_URL}/api/progress",
    headers=headers,
    json={
        "goal_id": goal_id,
        "hours_spent": 2.0,
        "notes": "Completed authentication tutorial"
    }
)

# Get AI insights
response = requests.post(
    f"{BASE_URL}/api/ai/insights",
    headers=headers,
    json={"goal_id": goal_id}
)
print(response.json())
```

