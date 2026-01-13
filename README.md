# POS System - Full Stack Application

A modern Point of Sale (POS) system built with FastAPI and vanilla JavaScript.

## Features

- 🛍️ Product Management (Name, SKU, Price, Cost, Description, Images, Categories, Stock)
- 🛒 Checkout Interface
- 👥 User Authentication (Admin & Normal User roles)
- 📊 Inventory Tracking
- 🎨 Beautiful Modern UI

## Tech Stack

- **Backend:** FastAPI, SQLAlchemy, SQLite3 (PostgreSQL ready)
- **Frontend:** Vanilla HTML, CSS, JavaScript
- **Authentication:** JWT with role-based access control

## Quick Start

1. **Install dependencies:**
   ```bash
   pip install -r requirements.txt
   ```

2. **Run the application:**
   ```bash
   python run.py
   ```

3. **Access the application:**
   - Web UI: http://localhost:8000
   - API Docs: http://localhost:8000/docs

## Default Admin Account

- Username: `admin`
- Password: `admin123`

(Change this in production!)

## Database

Currently using SQLite3. To switch to PostgreSQL, update `DATABASE_URL` in `.env`:
```
DATABASE_URL=postgresql://user:password@localhost/dbname
```
