# Quick Start Guide

Get your Learning Tracker up and running in 3 steps!

## Step 1: Install Dependencies

```bash
pip install -r requirements.txt
```

**Note:** If you're using Python 3.13 and encounter build errors, see `INSTALL_NOTES.md` for solutions.

## Step 2: Run the Application

```bash
python run.py
```

The script will automatically create a basic `.env` file if one doesn't exist.

## Step 3: Open Your Browser

Navigate to: **http://localhost:8000**

## First Steps

1. **Register** a new account
2. **Login** with your credentials
3. **Create** your first learning goal
4. **Log progress** as you learn

## Features to Try

- ✅ Create multiple learning goals
- ✅ Track hours spent on each goal
- ✅ View progress statistics
- ✅ See visual progress bars
- ✅ Organize goals by category

## Troubleshooting

### Port Already in Use

If port 8000 is already in use, change it in `run.py`:
```python
uvicorn.run("main:app", host="0.0.0.0", port=8080, reload=True)
```

### Database Issues

The database is created automatically. If you need to reset it:
```bash
rm learning_tracker.db
python run.py
```

### Static Files Not Loading

Make sure the `static/` and `templates/` directories exist and contain the required files.

## Next Steps

- Read `DEPLOYMENT.md` for production deployment
- Check `API_EXAMPLES.md` for API usage
- Customize the UI in `static/css/style.css`


