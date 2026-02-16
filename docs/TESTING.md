# Testing Guide

## Is testing necessary?

**Yes.** For this codebase:

- **Unit / API tests** – Strongly recommended. They guard product/order/refund/void logic, catch regressions when you change `main.py`, and give fast feedback without touching `pos.db`.
- **Integration tests** – The current suite **is** integration-style: it hits the real HTTP API and a real (in-memory) SQLite DB. So you already have “full stack” coverage for the backend. Extra integration tests (e.g. against a file-based test DB or external services) are optional unless you add more systems.

**Frontend (HTML/CSS/JS)** – Not covered by pytest. If you want to test the UI later, use a JS test runner (e.g. Jest) or E2E tools (Playwright, Cypress).

---

## Python version

Use **Python 3.10, 3.11, or 3.12**. Python 3.14 (and some 3.13) do not have pre-built wheels for `pydantic-core`; `pip install` will try to build from source and fail.

If you use **pyenv**, the repo has a `.python-version` set to `3.11`. Otherwise create the venv with an explicit interpreter:

```bash
# Example: use Python 3.11
python3.11 -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
```

## Running tests

From the project root (with the correct Python and venv activated):

```bash
# Install deps (if not already)
pip install -r requirements.txt

# Run all tests
pytest

# Run with more output
pytest -v

# Run a single file or test
pytest tests/test_api.py
pytest tests/test_api.py::test_create_order_success
```

Tests use an **in-memory SQLite DB** per test (shared per thread via `cache=shared`). They do **not** use or modify `pos.db`.

---

## What’s covered

| Area | What’s tested |
|------|----------------|
| **Root** | `GET /` returns HTML |
| **Products** | List (empty), create, get by id, 404, update, update 404, delete, delete 404 |
| **Orders** | Create (success, totals, tax, discount %, discount fixed), insufficient stock, product not found; list; get by id; 404 |
| **Refund** | Full refund, stock restored; 404 |
| **Void** | Void order, stock restored, status; 404; already voided returns 400 |

---

## Adding more tests

- **New endpoint** – Add a test in `tests/test_api.py` that uses the `client` fixture.
- **Pure logic** – If you later move discount/tax logic into a helper (e.g. `compute_order_totals(...)`), add a `tests/test_services.py` or `tests/test_orders.py` and unit-test that function with pytest.
- **Pydantic models** – You can add tests that build `ProductCreate`, `OrderCreate`, etc. and assert validation (e.g. invalid price, missing fields).

---

## Dependencies

Testing uses:

- **pytest** – test runner
- **httpx** – used by FastAPI’s `TestClient`
- **pytest-asyncio** – for async support if you add async tests later

All are listed in `requirements.txt`.

---

## Troubleshooting

**`Failed building wheel for pydantic-core`** – You are likely on Python 3.14 (or 3.13 without a wheel). Use Python 3.10, 3.11, or 3.12 and recreate the venv (see **Python version** above).
