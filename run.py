#!/usr/bin/env python3
"""
Simple script to run the FastAPI application
"""
import uvicorn
import os
from pathlib import Path

if __name__ == "__main__":
    # Check if .env exists, create a basic one if not
    env_file = Path(".env")
    if not env_file.exists():
        print("⚠️  No .env file found. Creating a basic one...")
        with open(env_file, "w") as f:
            f.write("""# Database
DATABASE_URL=sqlite:///./learning_tracker.db

# Security - CHANGE THIS IN PRODUCTION!
SECRET_KEY=change-this-secret-key-in-production
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=30

# AI Services (Optional)
OPENAI_API_KEY=
HUGGINGFACE_API_KEY=
""")
        print("✓ Created .env file. Please update SECRET_KEY for production!")
    
    print("🚀 Starting Learning Tracker...")
    print("📱 Web UI: http://localhost:8000")
    print("📚 API Docs: http://localhost:8000/docs")
    print("\nPress Ctrl+C to stop\n")
    
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8000,
        reload=True
    )

