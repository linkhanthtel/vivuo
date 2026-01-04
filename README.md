# Productivity Learning Progress Tracker

A minimal-cost productivity and learning progress tracker built with FastAPI, SQLite (PostgreSQL ready), and AI integrations.

## Features

- 📚 Learning goal management
- 📊 Progress tracking (time spent, completion status)
- 🎨 Modern web UI (responsive design)
- 🤖 AI-powered insights and suggestions
- 🔗 Zapier/Make.AI webhook integration
- 💰 Free AI service integrations (OpenAI, Hugging Face)
- 🔐 JWT-based authentication
- 📱 Mobile-friendly interface

## Setup

### Python Version Compatibility

**Note:** Python 3.13 is very new and some packages (like `pydantic-core` and `transformers`) may not have pre-built wheels yet. 

**Recommended:** Use Python 3.11 or 3.12 for best compatibility.

If you're using Python 3.13 and encounter build errors:
- The core application will work without `transformers` (it's optional)
- For `pydantic-core`, you may need to wait for pre-built wheels or use Python 3.12

1. **Install dependencies:**
   ```bash
   pip install -r requirements.txt
   ```
   
   If you encounter build errors with Python 3.13, try installing core packages first:
   ```bash
   pip install fastapi uvicorn[standard] sqlalchemy pydantic pydantic-settings python-dotenv python-jose[cryptography] passlib[bcrypt] python-multipart httpx openai huggingface-hub
   ```

2. **Configure environment:**
   ```bash
   # Create .env file (see ENV_SETUP.md for details)
   # Minimum required: DATABASE_URL and SECRET_KEY
   ```

3. **Run the application:**
   ```bash
   python run.py
   # or
   uvicorn main:app --reload
   ```

4. **Access the application:**
   - **Web UI:** http://localhost:8000
   - **API Docs:** http://localhost:8000/docs
   - **ReDoc:** http://localhost:8000/redoc

## Database

Currently using SQLite for development. To switch to PostgreSQL in production:

1. Update `DATABASE_URL` in `.env`:
   ```
   DATABASE_URL=postgresql://user:password@localhost/dbname
   ```

2. The same SQLAlchemy models work with both databases.

## AI Integrations

### Zapier/Make.AI
- Webhook endpoints available at `/api/webhooks/`
- Ready for automation workflows

### Free AI Services
- OpenAI (requires API key)
- Hugging Face (free tier available)
- Custom AI endpoints for insights and suggestions

## API Endpoints

- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - Login and get token
- `GET /api/goals` - List learning goals
- `POST /api/goals` - Create new goal
- `GET /api/goals/{id}` - Get goal details
- `PUT /api/goals/{id}` - Update goal
- `DELETE /api/goals/{id}` - Delete goal
- `POST /api/progress` - Log progress
- `GET /api/progress` - Get progress history
- `POST /api/ai/insights` - Get AI insights
- `POST /api/webhooks/zapier` - Zapier webhook endpoint

## License

MIT

