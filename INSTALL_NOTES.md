# Installation Notes

## Python 3.13 Compatibility

Python 3.13 was released recently, and some packages that require Rust compilation (like `pydantic-core` and `transformers`) may not have pre-built wheels available yet.

### Solutions:

1. **Use Python 3.12 (Recommended)**
   - Most packages have pre-built wheels for Python 3.12
   - Install Python 3.12 and create a virtual environment:
     ```bash
     python3.12 -m venv venv
     source venv/bin/activate
     pip install -r requirements.txt
     ```

2. **Install Core Dependencies Only (Python 3.13)**
   - The application works without `transformers` (it's only used for advanced AI features)
   - Install core packages:
     ```bash
     pip install fastapi uvicorn[standard] sqlalchemy pydantic pydantic-settings python-dotenv python-jose[cryptography] passlib[bcrypt] python-multipart httpx openai huggingface-hub
     ```
   - The rule-based AI insights will still work without transformers

3. **Wait for Pre-built Wheels**
   - Check PyPI for updated packages with Python 3.13 wheels
   - Or build from source (requires Rust toolchain)

## Virtual Environment (Recommended)

Always use a virtual environment:

```bash
python3 -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
pip install -r requirements.txt
```

## Database

The application uses SQLite by default. The database file (`learning_tracker.db`) will be created automatically on first run.

To switch to PostgreSQL later, update the `DATABASE_URL` in your `.env` file.

