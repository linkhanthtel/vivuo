"""
API tests for POS endpoints (products, orders, refund, void).
Uses pytest and FastAPI TestClient with an in-memory SQLite DB.
"""
import pytest
from fastapi.testclient import TestClient


# ---- Root ----
def test_read_root_returns_html(client: TestClient):
    response = client.get("/")
    assert response.status_code == 200
    assert "text/html" in response.headers["content-type"]
    assert b"<" in response.content


# ---- Products ----
def test_get_products_empty(client: TestClient):
    response = client.get("/api/products")
    assert response.status_code == 200
    assert response.json() == []


def test_create_product(client: TestClient):
    payload = {
        "name": "Test Product",
        "price": 9.99,
        "description": "A test item",
        "stock": 10,
        "category": "Test",
    }
    response = client.post("/api/products", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["name"] == payload["name"]
    assert data["price"] == payload["price"]
    assert data["stock"] == payload["stock"]
    assert data["category"] == payload["category"]
    assert "id" in data


def test_get_product_by_id(client: TestClient):
    create = client.post("/api/products", json={"name": "Item", "price": 5.0, "stock": 3})
    assert create.status_code == 200
    pid = create.json()["id"]
    response = client.get(f"/api/products/{pid}")
    assert response.status_code == 200
    assert response.json()["id"] == pid
    assert response.json()["name"] == "Item"


def test_get_product_404(client: TestClient):
    response = client.get("/api/products/99999")
    assert response.status_code == 404
    assert "not found" in response.json()["detail"].lower()


def test_update_product(client: TestClient):
    create = client.post("/api/products", json={"name": "Original", "price": 1.0, "stock": 1})
    pid = create.json()["id"]
    response = client.put(
        f"/api/products/{pid}",
        json={"name": "Updated", "price": 2.0, "stock": 5},
    )
    assert response.status_code == 200
    assert response.json()["name"] == "Updated"
    assert response.json()["price"] == 2.0
    assert response.json()["stock"] == 5


def test_update_product_404(client: TestClient):
    response = client.put(
        "/api/products/99999",
        json={"name": "X", "price": 1.0, "stock": 0},
    )
    assert response.status_code == 404


def test_delete_product(client: TestClient):
    create = client.post("/api/products", json={"name": "To Delete", "price": 1.0, "stock": 0})
    pid = create.json()["id"]
    response = client.delete(f"/api/products/{pid}")
    assert response.status_code == 200
    assert client.get(f"/api/products/{pid}").status_code == 404


def test_delete_product_404(client: TestClient):
    response = client.delete("/api/products/99999")
    assert response.status_code == 404


def test_create_product_validation_negative_price(client: TestClient):
    response = client.post(
        "/api/products",
        json={"name": "Bad", "price": -1.0, "stock": 0},
    )
    assert response.status_code == 422


def test_create_product_validation_negative_stock(client: TestClient):
    response = client.post(
        "/api/products",
        json={"name": "Bad", "price": 1.0, "stock": -1},
    )
    assert response.status_code == 422


def test_create_product_validation_empty_name(client: TestClient):
    response = client.post(
        "/api/products",
        json={"name": "   ", "price": 1.0, "stock": 0},
    )
    assert response.status_code == 422


# ---- Orders ----
def test_create_order_success(client: TestClient):
    p = client.post("/api/products", json={"name": "Bread", "price": 2.50, "stock": 10})
    assert p.status_code == 200
    product_id = p.json()["id"]

    order_payload = {
        "items": [{"product_id": product_id, "quantity": 2}],
        "tax_rate": 0.1,
        "payment_method": "cash",
        "amount_tendered": 6.0,
    }
    response = client.post("/api/orders", json=order_payload)
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "completed"
    assert data["subtotal"] == 5.0  # 2.50 * 2
    assert data["tax_rate"] == 0.1
    assert data["tax_amount"] == 0.5
    assert data["total"] == 5.5
    assert data["change_due"] == 0.5
    assert len(data["items"]) == 1
    assert data["items"][0]["quantity"] == 2
    assert data["items"][0]["product_name"] == "Bread"

    # Stock should be reduced
    product_after = client.get(f"/api/products/{product_id}").json()
    assert product_after["stock"] == 8


def test_create_order_insufficient_stock(client: TestClient):
    p = client.post("/api/products", json={"name": "Rare", "price": 1.0, "stock": 1})
    product_id = p.json()["id"]
    response = client.post(
        "/api/orders",
        json={"items": [{"product_id": product_id, "quantity": 5}]},
    )
    assert response.status_code == 400
    assert "insufficient" in response.json()["detail"].lower()


def test_create_order_product_not_found(client: TestClient):
    response = client.post(
        "/api/orders",
        json={"items": [{"product_id": 99999, "quantity": 1}]},
    )
    assert response.status_code == 404


def test_create_order_validation_zero_quantity(client: TestClient):
    p = client.post("/api/products", json={"name": "X", "price": 1.0, "stock": 5})
    assert p.status_code == 200
    response = client.post(
        "/api/orders",
        json={"items": [{"product_id": p.json()["id"], "quantity": 0}]},
    )
    assert response.status_code == 422


def test_create_order_with_discount_percent(client: TestClient):
    p = client.post("/api/products", json={"name": "Item", "price": 100.0, "stock": 1})
    product_id = p.json()["id"]
    response = client.post(
        "/api/orders",
        json={
            "items": [{"product_id": product_id, "quantity": 1}],
            "discount_type": "percent",
            "discount_value": 10,
        },
    )
    assert response.status_code == 200
    data = response.json()
    assert data["subtotal"] == 100.0
    assert data["discount_amount"] == 10.0
    assert data["total"] == 90.0


def test_create_order_with_discount_fixed(client: TestClient):
    p = client.post("/api/products", json={"name": "Item", "price": 50.0, "stock": 1})
    product_id = p.json()["id"]
    response = client.post(
        "/api/orders",
        json={
            "items": [{"product_id": product_id, "quantity": 1}],
            "discount_type": "fixed",
            "discount_value": 5,
        },
    )
    assert response.status_code == 200
    data = response.json()
    assert data["subtotal"] == 50.0
    assert data["discount_amount"] == 5.0
    assert data["total"] == 45.0


def test_get_orders_list(client: TestClient):
    response = client.get("/api/orders")
    assert response.status_code == 200
    assert isinstance(response.json(), list)


def test_get_order_by_id(client: TestClient):
    p = client.post("/api/products", json={"name": "X", "price": 1.0, "stock": 1})
    product_id = p.json()["id"]
    create = client.post(
        "/api/orders",
        json={"items": [{"product_id": product_id, "quantity": 1}]},
    )
    order_id = create.json()["id"]
    response = client.get(f"/api/orders/{order_id}")
    assert response.status_code == 200
    assert response.json()["id"] == order_id


def test_get_order_404(client: TestClient):
    response = client.get("/api/orders/99999")
    assert response.status_code == 404


# ---- Refund ----
def test_refund_order_full(client: TestClient):
    p = client.post("/api/products", json={"name": "Refundable", "price": 10.0, "stock": 2})
    product_id = p.json()["id"]
    order = client.post(
        "/api/orders",
        json={"items": [{"product_id": product_id, "quantity": 1}]},
    )
    assert order.status_code == 200
    order_id = order.json()["id"]
    stock_after_order = client.get(f"/api/products/{product_id}").json()["stock"]
    assert stock_after_order == 1

    response = client.post(
        f"/api/orders/{order_id}/refund",
        json={"full": True, "reason": "Customer changed mind"},
    )
    assert response.status_code == 200
    assert response.json()["amount"] == 10.0
    product_after = client.get(f"/api/products/{product_id}").json()
    assert product_after["stock"] == 2


def test_refund_order_404(client: TestClient):
    response = client.post(
        "/api/orders/99999/refund",
        json={"full": True},
    )
    assert response.status_code == 404


# ---- Void ----
def test_void_order(client: TestClient):
    p = client.post("/api/products", json={"name": "Voidable", "price": 5.0, "stock": 3})
    product_id = p.json()["id"]
    order = client.post(
        "/api/orders",
        json={"items": [{"product_id": product_id, "quantity": 2}]},
    )
    order_id = order.json()["id"]
    assert client.get(f"/api/products/{product_id}").json()["stock"] == 1

    response = client.post(
        f"/api/orders/{order_id}/void",
        json={"reason": "Duplicate order"},
    )
    assert response.status_code == 200
    assert "voided" in response.json()["message"].lower()
    product_after = client.get(f"/api/products/{product_id}").json()
    assert product_after["stock"] == 3

    order_after = client.get(f"/api/orders/{order_id}").json()
    assert order_after["status"] == "voided"


def test_void_order_404(client: TestClient):
    response = client.post(
        "/api/orders/99999/void",
        json={"reason": "Test"},
    )
    assert response.status_code == 404


def test_void_order_already_voided(client: TestClient):
    p = client.post("/api/products", json={"name": "X", "price": 1.0, "stock": 1})
    product_id = p.json()["id"]
    order = client.post(
        "/api/orders",
        json={"items": [{"product_id": product_id, "quantity": 1}]},
    )
    order_id = order.json()["id"]
    client.post(f"/api/orders/{order_id}/void", json={"reason": "First void"})
    response = client.post(f"/api/orders/{order_id}/void", json={"reason": "Second void"})
    assert response.status_code == 400
    assert "already voided" in response.json()["detail"].lower()


# ---- Image upload ----
def test_upload_image_success(client: TestClient):
    # Minimal PNG (1x1) so we don't rely on external files
    png_bytes = (
        b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
        b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\x0f\x00\x00\x01\x01\x00\x05\x18\xd8N\x00\x00\x00\x00IEND\xaeB`\x82"
    )
    response = client.post(
        "/api/upload/image",
        files={"file": ("test.png", png_bytes, "image/png")},
    )
    assert response.status_code == 200
    data = response.json()
    assert "url" in data
    assert "/static/uploads/" in data["url"]
    assert data["url"].endswith(".png")


def test_upload_image_invalid_type(client: TestClient):
    response = client.post(
        "/api/upload/image",
        files={"file": ("file.txt", b"not an image", "text/plain")},
    )
    assert response.status_code == 400
    assert "image" in response.json()["detail"].lower()
