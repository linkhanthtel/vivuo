# Environment Setup

Create a `.env` file in the project root with the following variables:

```env
# Database
DATABASE_URL=sqlite:///./learning_tracker.db

# Security
SECRET_KEY=your-secret-key-here-change-in-production
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=30

# AI Services (Optional - for free tier usage)
OPENAI_API_KEY=
HUGGINGFACE_API_KEY=
# For Zapier/Make.AI webhooks
WEBHOOK_SECRET=
```

## Notes:

- **DATABASE_URL**: For SQLite (default), use `sqlite:///./learning_tracker.db`. For PostgreSQL, use `postgresql://user:password@localhost/dbname`
- **SECRET_KEY**: Generate a secure random key for production (e.g., using `openssl rand -hex 32`)
- **OPENAI_API_KEY**: Optional - Get from https://platform.openai.com/api-keys (free tier available)
- **HUGGINGFACE_API_KEY**: Optional - Get from https://huggingface.co/settings/tokens (free tier available)
- **WEBHOOK_SECRET**: Optional - For securing webhook endpoints

The application works without AI API keys - it will use rule-based insights as a fallback.

