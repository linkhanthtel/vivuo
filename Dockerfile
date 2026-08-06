# syntax=docker/dockerfile:1
# Fly.io Python / FastAPI Dockerfile
# https://fly.io/docs/languages-and-frameworks/python/

FROM python:3.11-slim

WORKDIR /app

# Install dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy application code
COPY main.py .
COPY templates/ templates/
COPY static/ static/

# Create uploads dir (fallback; production uses /data/uploads volume)
RUN mkdir -p static/uploads

# Fly.io uses PORT env (default 8080)
ENV PORT=8080
EXPOSE 8080

# Run the app (shell form so PORT expands)
CMD uvicorn main:app --host 0.0.0.0 --port ${PORT:-8080}
