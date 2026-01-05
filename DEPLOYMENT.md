# Deployment Guide

## Quick Start

1. **Install dependencies:**
   ```bash
   pip install -r requirements.txt
   ```

2. **Set up environment:**
   ```bash
   cp ENV_SETUP.md .env
   # Edit .env with your settings
   ```

3. **Run the application:**
   ```bash
   python run.py
   # or
   uvicorn main:app --host 0.0.0.0 --port 8000
   ```

4. **Access the application:**
   - Web UI: http://localhost:8000
   - API Docs: http://localhost:8000/docs

## Production Deployment

### Using Uvicorn (Recommended)

```bash
uvicorn main:app --host 0.0.0.0 --port 8000 --workers 4
```

### Using Gunicorn with Uvicorn Workers

```bash
pip install gunicorn
gunicorn main:app -w 4 -k uvicorn.workers.UvicornWorker --bind 0.0.0.0:8000
```

### Environment Variables for Production

Update your `.env` file:

```env
DATABASE_URL=postgresql://user:password@localhost/dbname
SECRET_KEY=your-very-secure-secret-key-here
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=30
```

Generate a secure secret key:
```bash
python -c "import secrets; print(secrets.token_urlsafe(32))"
```

### Docker Deployment

Create a `Dockerfile`:

```dockerfile
FROM python:3.12-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 8000

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
```

Build and run:
```bash
docker build -t learning-tracker .
docker run -p 8000:8000 --env-file .env learning-tracker
```

### Platform-Specific Deployments

#### Heroku

1. Create `Procfile`:
   ```
   web: uvicorn main:app --host 0.0.0.0 --port $PORT
   ```

2. Deploy:
   ```bash
   heroku create
   heroku config:set SECRET_KEY=$(python -c "import secrets; print(secrets.token_urlsafe(32))")
   git push heroku main
   ```

#### Railway

1. Connect your repository
2. Set environment variables in Railway dashboard
3. Railway will auto-detect and deploy

#### Render

1. Create new Web Service
2. Connect your repository
3. Set build command: `pip install -r requirements.txt`
4. Set start command: `uvicorn main:app --host 0.0.0.0 --port $PORT`
5. Add environment variables

### Database Migration (SQLite to PostgreSQL)

1. Export data from SQLite:
   ```bash
   sqlite3 learning_tracker.db .dump > backup.sql
   ```

2. Update `DATABASE_URL` in `.env` to PostgreSQL connection string

3. The application will automatically create tables on first run

### Security Checklist

- [ ] Change `SECRET_KEY` to a secure random value
- [ ] Update CORS origins in `main.py` to your domain
- [ ] Use HTTPS in production
- [ ] Set up proper database credentials
- [ ] Enable rate limiting (consider using `slowapi`)
- [ ] Set up logging and monitoring

### Monitoring

Consider adding:
- Application monitoring (Sentry, Rollbar)
- Uptime monitoring (UptimeRobot, Pingdom)
- Log aggregation (Logtail, Papertrail)


