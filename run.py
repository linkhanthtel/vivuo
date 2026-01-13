#!/usr/bin/env python3
"""
Startup script for POS System
"""
import uvicorn
from pathlib import Path

if __name__ == "__main__":
    # Check if .env exists
    env_file = Path(".env")
    if not env_file.exists():
        print("⚠️  No .env file found. Creating a basic one...")
        with open(env_file, "w") as f:
            f.write("""# Database
DATABASE_URL=sqlite:///./pos_system.db

# Security - CHANGE THIS IN PRODUCTION!
SECRET_KEY=change-this-secret-key-in-production
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=30
""")
        print("✓ Created .env file. Please update SECRET_KEY for production!")
    
    print("🚀 Starting POS System...")
    print("📱 Web UI: http://localhost:8000")
    print("📚 API Docs: http://localhost:8000/docs")
    print("\nDefault Admin: username='admin', password='admin123'")
    print("Press Ctrl+C to stop\n")
    
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8000,
        reload=True
    )
