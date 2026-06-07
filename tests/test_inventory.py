"""
API tests for inventory-management endpoints: product inventory fields,
stock adjustments & movements, suppliers, purchase orders, and reports.
Uses pytest and FastAPI TestClient with an in-memory SQLite DB.
"""
from fastapi.testclient import TestClient


def _make_product(client, **kwargs):
    payload = {"name": "Widget", "price": 10.0, "stock": 5}
    payload.update(kwargs)
    res = client.post("/api/products", json=payload)
    assert res.status_code == 200, res.text
    return res.json()


# ---- Product inventory fields ----
def test_product_accepts_inventory_fields(client: TestClient):
    data = _make_product(
        client, sku="SKU-1", barcode="123456", cost_price=4.0, reorder_point=2
    )
    assert data["sku"] == "SKU-1"
    assert data["barcode"] == "123456"
    assert data["cost_price"] == 4.0
    assert data["reorder_point"] == 2


def test_product_rejects_negative_cost(client: TestClient):
    res = client.post("/api/products", json={"name": "X", "price": 1.0, "stock": 1, "cost_price": -1})
    assert res.status_code == 422


# ---- Stock adjustments & movements ----
def test_adjust_stock_increase(client: TestClient):
    p = _make_product(client, stock=5)
    res = client.post(f"/api/products/{p['id']}/adjust", json={"change": 3, "reason": "Recount"})
    assert res.status_code == 200
    assert res.json()["stock"] == 8


def test_adjust_stock_decrease(client: TestClient):
    p = _make_product(client, stock=5)
    res = client.post(f"/api/products/{p['id']}/adjust", json={"change": -2})
    assert res.status_code == 200
    assert res.json()["stock"] == 3


def test_adjust_stock_cannot_go_negative(client: TestClient):
    p = _make_product(client, stock=1)
    res = client.post(f"/api/products/{p['id']}/adjust", json={"change": -5})
    assert res.status_code == 400


def test_adjust_zero_rejected(client: TestClient):
    p = _make_product(client)
    res = client.post(f"/api/products/{p['id']}/adjust", json={"change": 0})
    assert res.status_code == 422


def test_adjust_404(client: TestClient):
    res = client.post("/api/products/99999/adjust", json={"change": 1})
    assert res.status_code == 404


def test_adjustment_creates_movement(client: TestClient):
    p = _make_product(client, stock=5)
    client.post(f"/api/products/{p['id']}/adjust", json={"change": 4, "reason": "Found stock"})
    res = client.get(f"/api/products/{p['id']}/movements")
    assert res.status_code == 200
    moves = res.json()
    assert len(moves) == 1
    assert moves[0]["type"] == "adjustment"
    assert moves[0]["change"] == 4
    assert moves[0]["balance_after"] == 9
    assert moves[0]["reason"] == "Found stock"


def test_sale_creates_movement(client: TestClient):
    p = _make_product(client, stock=10)
    order = client.post("/api/orders", json={"items": [{"product_id": p["id"], "quantity": 3}]})
    assert order.status_code == 200
    res = client.get("/api/stock-movements", params={"product_id": p["id"]})
    moves = res.json()
    assert any(m["type"] == "sale" and m["change"] == -3 for m in moves)


def test_void_creates_movement(client: TestClient):
    p = _make_product(client, stock=10)
    order = client.post("/api/orders", json={"items": [{"product_id": p["id"], "quantity": 2}]}).json()
    client.post(f"/api/orders/{order['id']}/void", json={"reason": "mistake"})
    moves = client.get("/api/stock-movements", params={"product_id": p["id"]}).json()
    types = [m["type"] for m in moves]
    assert "sale" in types and "void" in types


# ---- Suppliers ----
def test_supplier_crud(client: TestClient):
    create = client.post("/api/suppliers", json={"name": "Acme", "email": "a@acme.com"})
    assert create.status_code == 200
    sid = create.json()["id"]

    assert client.get("/api/suppliers").json()[0]["name"] == "Acme"

    upd = client.put(f"/api/suppliers/{sid}", json={"name": "Acme Corp", "phone": "555"})
    assert upd.status_code == 200
    assert upd.json()["name"] == "Acme Corp"
    assert upd.json()["phone"] == "555"

    assert client.delete(f"/api/suppliers/{sid}").status_code == 200
    assert client.get(f"/api/suppliers/{sid}").status_code == 404


def test_supplier_name_required(client: TestClient):
    assert client.post("/api/suppliers", json={"name": "  "}).status_code == 422


# ---- Purchase orders ----
def test_create_and_receive_purchase_order(client: TestClient):
    p = _make_product(client, stock=2, cost_price=0)
    supplier = client.post("/api/suppliers", json={"name": "Vendor"}).json()
    po = client.post("/api/purchase-orders", json={
        "supplier_id": supplier["id"],
        "status": "ordered",
        "items": [{"product_id": p["id"], "quantity": 10, "unit_cost": 3.5}],
    })
    assert po.status_code == 200
    po_data = po.json()
    assert po_data["status"] == "ordered"
    assert po_data["total_cost"] == 35.0
    assert po_data["supplier_name"] == "Vendor"

    recv = client.post(f"/api/purchase-orders/{po_data['id']}/receive")
    assert recv.status_code == 200
    assert recv.json()["status"] == "received"

    # Stock increased and cost price updated
    prod = client.get(f"/api/products/{p['id']}").json()
    assert prod["stock"] == 12
    assert prod["cost_price"] == 3.5

    # Movement logged
    moves = client.get("/api/stock-movements", params={"product_id": p["id"]}).json()
    assert any(m["type"] == "purchase" and m["change"] == 10 for m in moves)


def test_receive_twice_rejected(client: TestClient):
    p = _make_product(client)
    po = client.post("/api/purchase-orders", json={
        "items": [{"product_id": p["id"], "quantity": 1, "unit_cost": 1}],
    }).json()
    client.post(f"/api/purchase-orders/{po['id']}/receive")
    again = client.post(f"/api/purchase-orders/{po['id']}/receive")
    assert again.status_code == 400


def test_cancel_purchase_order(client: TestClient):
    p = _make_product(client)
    po = client.post("/api/purchase-orders", json={
        "items": [{"product_id": p["id"], "quantity": 1, "unit_cost": 1}],
    }).json()
    cancel = client.post(f"/api/purchase-orders/{po['id']}/cancel")
    assert cancel.status_code == 200
    assert cancel.json()["status"] == "cancelled"
    # Cannot receive a cancelled PO
    assert client.post(f"/api/purchase-orders/{po['id']}/receive").status_code == 400


def test_po_requires_items(client: TestClient):
    assert client.post("/api/purchase-orders", json={"items": []}).status_code == 422


def test_po_unknown_product(client: TestClient):
    res = client.post("/api/purchase-orders", json={
        "items": [{"product_id": 99999, "quantity": 1, "unit_cost": 1}],
    })
    assert res.status_code == 404


# ---- Reports ----
def test_inventory_summary(client: TestClient):
    _make_product(client, name="A", price=10, stock=4, cost_price=6, reorder_point=0)
    _make_product(client, name="B", price=5, stock=1, cost_price=2, reorder_point=3)  # low
    _make_product(client, name="C", price=8, stock=0, cost_price=3, reorder_point=2)  # out

    s = client.get("/api/inventory/summary").json()
    assert s["total_products"] == 3
    assert s["total_units"] == 5
    assert s["inventory_cost_value"] == 4 * 6 + 1 * 2 + 0
    assert s["inventory_retail_value"] == 4 * 10 + 1 * 5 + 0
    assert s["out_of_stock"] == 1
    assert s["low_stock"] == 1


def test_low_stock_report(client: TestClient):
    _make_product(client, name="Plenty", stock=50, reorder_point=5)
    _make_product(client, name="Low", stock=2, reorder_point=5)
    _make_product(client, name="Out", stock=0, reorder_point=0)

    res = client.get("/api/inventory/low-stock")
    assert res.status_code == 200
    names = {p["name"] for p in res.json()}
    assert "Low" in names
    assert "Out" in names
    assert "Plenty" not in names
