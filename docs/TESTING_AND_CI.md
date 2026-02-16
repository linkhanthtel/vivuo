# Testing and CI/CD (GitHub Actions)

## What you have

### Unit / integration tests
- **Location:** `tests/test_api.py` + `conftest.py`
- **Stack:** pytest, FastAPI `TestClient`, in-memory SQLite (per test) via `conftest.py`
- **Covered:**
  - **Root:** `GET /` returns HTML
  - **Products:** list (empty), create, get by id, 404, update, update 404, delete, delete 404
  - **Orders:** create (success, insufficient stock, product not found), discount (percent/fixed), list, get by id, 404
  - **Refund:** full refund, 404
  - **Void:** void order, 404, already voided
  - **Image upload:** success (PNG), invalid type (400)

So you already have solid **API-level integration tests** that hit real routes and DB.

### CI
- **Workflow:** `.github/workflows/ci.yml`
- **Triggers:** push / pull_request to `main` or `master`
- **Job:** install deps from `requirements.txt`, run `pytest tests/ -v --tb=short`

---

## Do you need more tests?

### For a solid CI/CD pipeline: **you’re in good shape**
- The new workflow runs your full test suite on every push/PR.
- Your tests are integration-style (HTTP + DB), which is appropriate for this app.

### Optional improvements

| Area | Suggestion | Reason |
|------|------------|--------|
| **Image upload** | Already added: `test_upload_image_success`, `test_upload_image_invalid_type`. Optional: test file too large (e.g. > 5 MB) or wrong extension. | Covers the only previously untested API. |
| **Unit tests** | Optional. You could extract e.g. “order totals / discount / tax” into a small module and unit-test that. | Not required for CI; your API tests already cover behavior. |
| **Frontend** | Optional. Add Jest/Vitest (or Playwright) later if you want UI/JS tests in CI. | Not needed for the current backend-focused CI. |
| **Coverage** | Optional. Add `pytest-cov` and `coverage report` (or upload to Codecov) in the workflow. | Helps see which branches are untested. |

---

## Running tests locally

```bash
python3 -m venv .venv
source .venv/bin/activate   # or .venv\Scripts\activate on Windows
pip install -r requirements.txt
pytest tests/ -v --tb=short
```

---

## Summary

- **Unit testing:** You already have effective “unit of work” tests at the API level; extra unit tests are optional.
- **Integration testing:** Your current tests *are* integration tests (API + DB). Enough for CI.
- **CI/CD:** GitHub Actions is set up; no further steps required for basic CI. You can add coverage or frontend tests later if you want.
