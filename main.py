from fastapi import FastAPI, HTTPException, Depends, File, UploadFile
from fastapi.staticfiles import StaticFiles
from fastapi.responses import HTMLResponse
from starlette.requests import Request
from sqlalchemy import create_engine, Column, Integer, String, Float, DateTime, ForeignKey, text, func
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker, Session, relationship
from pydantic import BaseModel, field_validator
from typing import List, Optional
from datetime import datetime
import os
import uuid
import shutil

# Resolve paths from this file so static/CSS and templates work regardless of cwd (e.g. `python main.py` from another folder)
BASE_DIR = os.path.dirname(os.path.abspath(__file__))

# Database setup (use DATABASE_PATH env for Fly.io volume; default DB next to main.py locally)
_db_path = os.environ.get("DATABASE_PATH", os.path.join(BASE_DIR, "pos.db"))
SQLALCHEMY_DATABASE_URL = f"sqlite:////{_db_path}" if os.path.isabs(_db_path) else f"sqlite:///./{_db_path}"
engine = create_engine(SQLALCHEMY_DATABASE_URL, connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def _add_columns(table: str, new_columns):
    """Idempotently add columns to an existing SQLite table (poor-man's migration)."""
    with engine.connect() as conn:
        for col, typ in new_columns:
            try:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {col} {typ}"))
                conn.commit()
            except Exception as e:
                if "duplicate" not in str(e).lower():
                    raise
                conn.rollback()


def run_order_migration():
    """Add tax, discount, payment columns to orders if they don't exist (SQLite)."""
    _add_columns("orders", [
        ("subtotal", "REAL DEFAULT 0"),
        ("discount_type", "TEXT"),
        ("discount_value", "REAL"),
        ("discount_amount", "REAL DEFAULT 0"),
        ("tax_rate", "REAL DEFAULT 0"),
        ("tax_amount", "REAL DEFAULT 0"),
        ("payment_method", "TEXT DEFAULT 'cash'"),
        ("amount_tendered", "REAL"),
        ("change_due", "REAL"),
        ("void_reason", "TEXT"),
    ])


def run_product_migration():
    """Add inventory-management columns to products if they don't exist (SQLite)."""
    _add_columns("products", [
        ("sku", "TEXT"),
        ("barcode", "TEXT"),
        ("cost_price", "REAL DEFAULT 0"),
        ("reorder_point", "INTEGER DEFAULT 0"),
    ])

# Database Models
class Product(Base):
    __tablename__ = "products"
    
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    price = Column(Float, nullable=False)
    description = Column(String, nullable=True)
    stock = Column(Integer, default=0)
    category = Column(String, nullable=True)
    image_url = Column(String, nullable=True)
    # Inventory-management fields
    sku = Column(String, nullable=True, index=True)
    barcode = Column(String, nullable=True, index=True)
    cost_price = Column(Float, default=0)  # unit cost, for valuation & margin
    reorder_point = Column(Integer, default=0)  # low-stock threshold
    created_at = Column(DateTime, default=datetime.utcnow)
    
    order_items = relationship("OrderItem", back_populates="product")
    movements = relationship("StockMovement", back_populates="product", cascade="all, delete-orphan")

class Order(Base):
    __tablename__ = "orders"
    
    id = Column(Integer, primary_key=True, index=True)
    total = Column(Float, nullable=False)
    status = Column(String, default="pending")
    created_at = Column(DateTime, default=datetime.utcnow)
    # Tax & discount (migration adds these to existing DBs)
    subtotal = Column(Float, default=0)
    discount_type = Column(String, nullable=True)  # 'percent' | 'fixed'
    discount_value = Column(Float, nullable=True)
    discount_amount = Column(Float, default=0)
    tax_rate = Column(Float, default=0)
    tax_amount = Column(Float, default=0)
    payment_method = Column(String, default="cash")
    amount_tendered = Column(Float, nullable=True)
    change_due = Column(Float, nullable=True)
    void_reason = Column(String, nullable=True)

    items = relationship("OrderItem", back_populates="order", cascade="all, delete-orphan")


class Refund(Base):
    __tablename__ = "refunds"
    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("orders.id"), nullable=False)
    amount = Column(Float, nullable=False)
    reason = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

class OrderItem(Base):
    __tablename__ = "order_items"
    
    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("orders.id"), nullable=False)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    quantity = Column(Integer, nullable=False)
    price = Column(Float, nullable=False)
    subtotal = Column(Float, nullable=False)
    
    order = relationship("Order", back_populates="items")
    product = relationship("Product", back_populates="order_items")


class Supplier(Base):
    __tablename__ = "suppliers"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    contact_name = Column(String, nullable=True)
    email = Column(String, nullable=True)
    phone = Column(String, nullable=True)
    address = Column(String, nullable=True)
    notes = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    purchase_orders = relationship("PurchaseOrder", back_populates="supplier")


class StockMovement(Base):
    """Immutable audit log of every change to a product's stock level."""
    __tablename__ = "stock_movements"

    id = Column(Integer, primary_key=True, index=True)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False, index=True)
    change = Column(Integer, nullable=False)  # signed: +received / -sold
    balance_after = Column(Integer, nullable=False)
    # sale | refund | void | adjustment | purchase | initial
    type = Column(String, nullable=False, default="adjustment")
    reason = Column(String, nullable=True)
    reference = Column(String, nullable=True)  # e.g. "order:12", "po:3"
    created_at = Column(DateTime, default=datetime.utcnow)

    product = relationship("Product", back_populates="movements")


class PurchaseOrder(Base):
    __tablename__ = "purchase_orders"

    id = Column(Integer, primary_key=True, index=True)
    supplier_id = Column(Integer, ForeignKey("suppliers.id"), nullable=True)
    status = Column(String, default="draft")  # draft | ordered | received | cancelled
    notes = Column(String, nullable=True)
    total_cost = Column(Float, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)
    received_at = Column(DateTime, nullable=True)

    supplier = relationship("Supplier", back_populates="purchase_orders")
    items = relationship("PurchaseOrderItem", back_populates="purchase_order", cascade="all, delete-orphan")


class PurchaseOrderItem(Base):
    __tablename__ = "purchase_order_items"

    id = Column(Integer, primary_key=True, index=True)
    purchase_order_id = Column(Integer, ForeignKey("purchase_orders.id"), nullable=False)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    quantity = Column(Integer, nullable=False)
    unit_cost = Column(Float, default=0)
    received_quantity = Column(Integer, default=0)

    purchase_order = relationship("PurchaseOrder", back_populates="items")
    product = relationship("Product")


# Create tables and run migrations for new columns
Base.metadata.create_all(bind=engine)
run_order_migration()
run_product_migration()

# Pydantic Models
class ProductCreate(BaseModel):
    name: str
    price: float
    description: Optional[str] = None
    stock: int = 0
    category: Optional[str] = None
    image_url: Optional[str] = None
    sku: Optional[str] = None
    barcode: Optional[str] = None
    cost_price: Optional[float] = 0
    reorder_point: Optional[int] = 0

    @field_validator("name")
    @classmethod
    def name_not_empty(cls, v: str) -> str:
        if not (v and v.strip()):
            raise ValueError("Name is required")
        return v.strip()

    @field_validator("price")
    @classmethod
    def price_non_negative(cls, v: float) -> float:
        if v < 0:
            raise ValueError("Price must be 0 or greater")
        return round(v, 2)

    @field_validator("stock")
    @classmethod
    def stock_non_negative(cls, v: int) -> int:
        if v < 0:
            raise ValueError("Stock cannot be negative")
        return v

    @field_validator("cost_price")
    @classmethod
    def cost_non_negative(cls, v: Optional[float]) -> Optional[float]:
        if v is not None and v < 0:
            raise ValueError("Cost price must be 0 or greater")
        return round(v, 2) if v is not None else 0

    @field_validator("reorder_point")
    @classmethod
    def reorder_non_negative(cls, v: Optional[int]) -> Optional[int]:
        if v is not None and v < 0:
            raise ValueError("Reorder point cannot be negative")
        return v or 0

class ProductResponse(BaseModel):
    id: int
    name: str
    price: float
    description: Optional[str]
    stock: int
    category: Optional[str]
    image_url: Optional[str]
    sku: Optional[str] = None
    barcode: Optional[str] = None
    cost_price: Optional[float] = 0
    reorder_point: Optional[int] = 0
    
    class Config:
        from_attributes = True

class OrderItemCreate(BaseModel):
    product_id: int
    quantity: int

    @field_validator("quantity")
    @classmethod
    def quantity_positive(cls, v: int) -> int:
        if v < 1:
            raise ValueError("Quantity must be at least 1")
        return v

class OrderCreate(BaseModel):
    items: List[OrderItemCreate]
    tax_rate: Optional[float] = 0
    discount_type: Optional[str] = None  # 'percent' | 'fixed'
    discount_value: Optional[float] = None
    payment_method: Optional[str] = "cash"  # cash | card | mobile | other
    amount_tendered: Optional[float] = None  # for cash: amount given by customer

    @field_validator("tax_rate")
    @classmethod
    def tax_rate_bounds(cls, v: Optional[float]) -> Optional[float]:
        if v is not None and (v < 0 or v > 100):
            raise ValueError("Tax rate must be between 0 and 100")
        return v

    @field_validator("discount_value")
    @classmethod
    def discount_non_negative(cls, v: Optional[float]) -> Optional[float]:
        if v is not None and v < 0:
            raise ValueError("Discount value cannot be negative")
        return v

    @field_validator("amount_tendered")
    @classmethod
    def amount_tendered_non_negative(cls, v: Optional[float]) -> Optional[float]:
        if v is not None and v < 0:
            raise ValueError("Amount tendered cannot be negative")
        return v

class OrderItemResponse(BaseModel):
    id: int
    product_id: int
    product_name: str
    quantity: int
    price: float
    subtotal: float
    
    class Config:
        from_attributes = True

class OrderResponse(BaseModel):
    id: int
    total: float
    status: str
    created_at: datetime
    items: List[OrderItemResponse]
    subtotal: Optional[float] = 0
    discount_type: Optional[str] = None
    discount_value: Optional[float] = None
    discount_amount: Optional[float] = 0
    tax_rate: Optional[float] = 0
    tax_amount: Optional[float] = 0
    payment_method: Optional[str] = "cash"
    amount_tendered: Optional[float] = None
    change_due: Optional[float] = None
    void_reason: Optional[str] = None

    class Config:
        from_attributes = True


class RefundRequest(BaseModel):
    reason: Optional[str] = None
    full: Optional[bool] = True
    items: Optional[List[dict]] = None  # [{ "order_item_id": int, "quantity": int }]


class VoidRequest(BaseModel):
    reason: str


# ---- Inventory management schemas ----
class StockAdjustRequest(BaseModel):
    change: int  # signed delta: +5 adds stock, -5 removes
    reason: Optional[str] = None

    @field_validator("change")
    @classmethod
    def change_not_zero(cls, v: int) -> int:
        if v == 0:
            raise ValueError("Adjustment cannot be zero")
        return v


class StockMovementResponse(BaseModel):
    id: int
    product_id: int
    product_name: Optional[str] = None
    change: int
    balance_after: int
    type: str
    reason: Optional[str] = None
    reference: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class SupplierCreate(BaseModel):
    name: str
    contact_name: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    notes: Optional[str] = None

    @field_validator("name")
    @classmethod
    def name_not_empty(cls, v: str) -> str:
        if not (v and v.strip()):
            raise ValueError("Name is required")
        return v.strip()


class SupplierResponse(BaseModel):
    id: int
    name: str
    contact_name: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    notes: Optional[str] = None

    class Config:
        from_attributes = True


class PurchaseOrderItemCreate(BaseModel):
    product_id: int
    quantity: int
    unit_cost: Optional[float] = 0

    @field_validator("quantity")
    @classmethod
    def quantity_positive(cls, v: int) -> int:
        if v < 1:
            raise ValueError("Quantity must be at least 1")
        return v

    @field_validator("unit_cost")
    @classmethod
    def cost_non_negative(cls, v: Optional[float]) -> Optional[float]:
        if v is not None and v < 0:
            raise ValueError("Unit cost cannot be negative")
        return round(v, 2) if v is not None else 0


class PurchaseOrderCreate(BaseModel):
    supplier_id: Optional[int] = None
    notes: Optional[str] = None
    status: Optional[str] = "draft"  # draft | ordered
    items: List[PurchaseOrderItemCreate]

    @field_validator("items")
    @classmethod
    def items_not_empty(cls, v):
        if not v:
            raise ValueError("A purchase order needs at least one item")
        return v


class PurchaseOrderItemResponse(BaseModel):
    id: int
    product_id: int
    product_name: Optional[str] = None
    quantity: int
    unit_cost: float
    received_quantity: int

    class Config:
        from_attributes = True


class PurchaseOrderResponse(BaseModel):
    id: int
    supplier_id: Optional[int] = None
    supplier_name: Optional[str] = None
    status: str
    notes: Optional[str] = None
    total_cost: float
    created_at: datetime
    received_at: Optional[datetime] = None
    items: List[PurchaseOrderItemResponse] = []

    class Config:
        from_attributes = True


# FastAPI app
app = FastAPI(title="POS System")


@app.middleware("http")
async def cache_control_for_ui_assets(request: Request, call_next):
    """Avoid stale UI after deploy: browsers otherwise heuristic-cache CSS/JS and sometimes '/'."""
    response = await call_next(request)
    path = request.url.path
    if path == "/" or path.endswith((".css", ".js")):
        response.headers["Cache-Control"] = "no-cache, must-revalidate"
    return response

# Ensure uploads directory exists (for product images; UPLOAD_DIR env for Fly.io volume)
_default_uploads = os.path.join(BASE_DIR, "static", "uploads")
UPLOAD_DIR = os.environ.get("UPLOAD_DIR", _default_uploads)
os.makedirs(UPLOAD_DIR, exist_ok=True)

# Allowed image types for upload
ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".gif", ".webp"}
MAX_UPLOAD_SIZE_MB = 5

STATIC_DIR = os.path.join(BASE_DIR, "static")

# Mount static files (uploads may be on volume; mount /static/uploads first if separate)
if UPLOAD_DIR != _default_uploads:
    app.mount("/static/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

# Dependency to get DB session
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def record_stock_movement(db: Session, product: "Product", change: int,
                          mtype: str, reason: str = None, reference: str = None):
    """Apply a stock delta to a product and append an audit-trail entry.

    `change` is signed (+ for incoming stock, - for outgoing). Does not commit;
    the caller commits as part of its transaction.
    """
    product.stock = (product.stock or 0) + change
    movement = StockMovement(
        product_id=product.id,
        change=change,
        balance_after=product.stock,
        type=mtype,
        reason=reason,
        reference=reference,
    )
    db.add(movement)
    return movement


# ---- Image upload (for product images; works on all devices) ----
@app.post("/api/upload/image")
async def upload_image(file: UploadFile = File(...)):
    """Accept an image file; save to static/uploads; return URL for use as product image."""
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File must be an image (e.g. JPEG, PNG)")
    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Allowed formats: {', '.join(ALLOWED_IMAGE_EXTENSIONS)}",
        )
    size = 0
    chunk_size = 1024 * 1024
    max_size = MAX_UPLOAD_SIZE_MB * 1024 * 1024
    safe_name = f"{uuid.uuid4().hex}{ext}"
    dest = os.path.join(UPLOAD_DIR, safe_name)
    try:
        with open(dest, "wb") as f:
            while True:
                chunk = await file.read(chunk_size)
                if not chunk:
                    break
                size += len(chunk)
                if size > max_size:
                    os.remove(dest)
                    raise HTTPException(
                        status_code=400,
                        detail=f"Image too large (max {MAX_UPLOAD_SIZE_MB} MB)",
                    )
                f.write(chunk)
    except Exception as e:
        if os.path.exists(dest):
            os.remove(dest)
        raise HTTPException(status_code=500, detail="Failed to save image")
    return {"url": f"/static/uploads/{safe_name}"}


# API Routes
@app.get("/", response_class=HTMLResponse)
async def read_root():
    index_path = os.path.join(BASE_DIR, "templates", "index.html")
    with open(index_path, "r", encoding="utf-8") as f:
        return HTMLResponse(content=f.read())


@app.get("/api/products", response_model=List[ProductResponse])
def get_products(db: Session = Depends(get_db)):
    products = db.query(Product).all()
    return products

@app.post("/api/products", response_model=ProductResponse)
def create_product(product: ProductCreate, db: Session = Depends(get_db)):
    db_product = Product(**product.model_dump())
    db.add(db_product)
    db.commit()
    db.refresh(db_product)
    return db_product

@app.get("/api/products/{product_id}", response_model=ProductResponse)
def get_product(product_id: int, db: Session = Depends(get_db)):
    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    return product

@app.put("/api/products/{product_id}", response_model=ProductResponse)
def update_product(product_id: int, product: ProductCreate, db: Session = Depends(get_db)):
    db_product = db.query(Product).filter(Product.id == product_id).first()
    if not db_product:
        raise HTTPException(status_code=404, detail="Product not found")
    
    for key, value in product.model_dump().items():
        setattr(db_product, key, value)
    
    db.commit()
    db.refresh(db_product)
    return db_product

@app.delete("/api/products/{product_id}")
def delete_product(product_id: int, db: Session = Depends(get_db)):
    db_product = db.query(Product).filter(Product.id == product_id).first()
    if not db_product:
        raise HTTPException(status_code=404, detail="Product not found")
    
    db.delete(db_product)
    db.commit()
    return {"message": "Product deleted successfully"}

@app.post("/api/orders", response_model=OrderResponse)
def create_order(order: OrderCreate, db: Session = Depends(get_db)):
    subtotal = 0.0
    order_items = []
    sold = []  # (product, quantity) to log as stock movements once order id is known

    for item_data in order.items:
        product = db.query(Product).filter(Product.id == item_data.product_id).first()
        if not product:
            raise HTTPException(status_code=404, detail=f"Product {item_data.product_id} not found")

        if product.stock < item_data.quantity:
            raise HTTPException(status_code=400, detail=f"Insufficient stock for {product.name}")

        item_subtotal = product.price * item_data.quantity
        subtotal += item_subtotal

        order_item = OrderItem(
            product_id=item_data.product_id,
            quantity=item_data.quantity,
            price=product.price,
            subtotal=item_subtotal
        )
        order_items.append(order_item)
        sold.append((product, item_data.quantity))

    # Discount: apply to subtotal
    discount_amount = 0.0
    if order.discount_type and order.discount_value is not None:
        if order.discount_type == "percent":
            discount_amount = round(subtotal * (order.discount_value / 100), 2)
        elif order.discount_type == "fixed":
            discount_amount = min(order.discount_value, subtotal)
    discount_amount = round(discount_amount, 2)

    # Tax: apply to (subtotal - discount)
    taxable = round(subtotal - discount_amount, 2)
    tax_rate = float(order.tax_rate or 0)
    tax_amount = round(taxable * tax_rate, 2)
    total = round(taxable + tax_amount, 2)

    payment_method = (order.payment_method or "cash").lower()
    amount_tendered = order.amount_tendered
    change_due = None
    if payment_method == "cash" and amount_tendered is not None:
        change_due = round(max(0, float(amount_tendered) - total), 2)

    db_order = Order(
        subtotal=subtotal,
        discount_type=order.discount_type,
        discount_value=order.discount_value,
        discount_amount=discount_amount,
        tax_rate=tax_rate,
        tax_amount=tax_amount,
        total=total,
        status="completed",
        payment_method=payment_method,
        amount_tendered=amount_tendered,
        change_due=change_due,
    )
    db_order.items = order_items

    db.add(db_order)
    db.commit()
    db.refresh(db_order)

    # Log inventory movements now that we have an order id to reference
    for product, qty in sold:
        record_stock_movement(db, product, -qty, "sale", reference=f"order:{db_order.id}")
    db.commit()

    response_items = []
    for item in db_order.items:
        product = db.query(Product).filter(Product.id == item.product_id).first()
        response_items.append(OrderItemResponse(
            id=item.id,
            product_id=item.product_id,
            product_name=product.name,
            quantity=item.quantity,
            price=item.price,
            subtotal=item.subtotal
        ))

    return OrderResponse(
        id=db_order.id,
        total=db_order.total,
        status=db_order.status,
        created_at=db_order.created_at,
        items=response_items,
        subtotal=db_order.subtotal,
        discount_type=db_order.discount_type,
        discount_value=db_order.discount_value,
        discount_amount=db_order.discount_amount,
        tax_rate=db_order.tax_rate,
        tax_amount=db_order.tax_amount,
        payment_method=db_order.payment_method,
        amount_tendered=db_order.amount_tendered,
        change_due=db_order.change_due,
        void_reason=getattr(db_order, "void_reason", None),
    )


@app.get("/api/orders", response_model=List[OrderResponse])
def get_orders(db: Session = Depends(get_db)):
    orders = db.query(Order).all()
    result = []
    
    for order in orders:
        response_items = []
        for item in order.items:
            product = db.query(Product).filter(Product.id == item.product_id).first()
            response_items.append(OrderItemResponse(
                id=item.id,
                product_id=item.product_id,
                product_name=product.name if product else "Unknown",
                quantity=item.quantity,
                price=item.price,
                subtotal=item.subtotal
            ))
        
        result.append(OrderResponse(
            id=order.id,
            total=order.total,
            status=order.status,
            created_at=order.created_at,
            items=response_items,
            subtotal=getattr(order, "subtotal", None) or 0,
            discount_type=getattr(order, "discount_type", None),
            discount_value=getattr(order, "discount_value", None),
            discount_amount=getattr(order, "discount_amount", None) or 0,
            tax_rate=getattr(order, "tax_rate", None) or 0,
            tax_amount=getattr(order, "tax_amount", None) or 0,
            payment_method=getattr(order, "payment_method", None) or "cash",
            amount_tendered=getattr(order, "amount_tendered", None),
            change_due=getattr(order, "change_due", None),
            void_reason=getattr(order, "void_reason", None),
        ))
    
    return result


@app.get("/api/orders/{order_id}", response_model=OrderResponse)
def get_order(order_id: int, db: Session = Depends(get_db)):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    
    response_items = []
    for item in order.items:
        product = db.query(Product).filter(Product.id == item.product_id).first()
        response_items.append(OrderItemResponse(
            id=item.id,
            product_id=item.product_id,
            product_name=product.name if product else "Unknown",
            quantity=item.quantity,
            price=item.price,
            subtotal=item.subtotal
        ))
    
    return OrderResponse(
        id=order.id,
        total=order.total,
        status=order.status,
        created_at=order.created_at,
        items=response_items,
        subtotal=getattr(order, "subtotal", None) or 0,
        discount_type=getattr(order, "discount_type", None),
        discount_value=getattr(order, "discount_value", None),
        discount_amount=getattr(order, "discount_amount", None) or 0,
        tax_rate=getattr(order, "tax_rate", None) or 0,
        tax_amount=getattr(order, "tax_amount", None) or 0,
        payment_method=getattr(order, "payment_method", None) or "cash",
        amount_tendered=getattr(order, "amount_tendered", None),
        change_due=getattr(order, "change_due", None),
        void_reason=getattr(order, "void_reason", None),
    )


@app.post("/api/orders/{order_id}/refund")
def refund_order(order_id: int, body: RefundRequest, db: Session = Depends(get_db)):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.status == "voided":
        raise HTTPException(status_code=400, detail="Order is voided")
    refund_amount = 0.0
    if body.full or not body.items:
        for item in order.items:
            product = db.query(Product).filter(Product.id == item.product_id).first()
            if product:
                record_stock_movement(db, product, item.quantity, "refund",
                                      reason=body.reason, reference=f"order:{order_id}")
            refund_amount += item.subtotal
    else:
        for entry in body.items:
            oi_id = entry.get("order_item_id")
            qty = entry.get("quantity")
            if oi_id is None or qty is None:
                continue
            order_item = next((i for i in order.items if i.id == oi_id), None)
            if not order_item or qty <= 0:
                continue
            qty = min(qty, order_item.quantity)
            product = db.query(Product).filter(Product.id == order_item.product_id).first()
            if product:
                record_stock_movement(db, product, qty, "refund",
                                      reason=body.reason, reference=f"order:{order_id}")
            refund_amount += order_item.price * qty
    refund_amount = round(refund_amount, 2)
    refund_record = Refund(order_id=order_id, amount=refund_amount, reason=body.reason)
    db.add(refund_record)
    db.commit()
    return {"message": "Refund processed", "amount": refund_amount}


@app.post("/api/orders/{order_id}/void")
def void_order(order_id: int, body: VoidRequest, db: Session = Depends(get_db)):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    if order.status == "voided":
        raise HTTPException(status_code=400, detail="Order is already voided")
    for item in order.items:
        product = db.query(Product).filter(Product.id == item.product_id).first()
        if product:
            record_stock_movement(db, product, item.quantity, "void",
                                  reason=body.reason, reference=f"order:{order_id}")
    order.status = "voided"
    order.void_reason = body.reason
    db.commit()
    return {"message": "Order voided"}


# ============================================================
# Inventory management
# ============================================================

# ---- Stock adjustments & movement history ----
@app.post("/api/products/{product_id}/adjust", response_model=ProductResponse)
def adjust_stock(product_id: int, body: StockAdjustRequest, db: Session = Depends(get_db)):
    """Manually change a product's stock (recount, damage, theft, etc.) with an audit entry."""
    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    if (product.stock or 0) + body.change < 0:
        raise HTTPException(status_code=400, detail="Adjustment would make stock negative")
    record_stock_movement(db, product, body.change, "adjustment", reason=body.reason)
    db.commit()
    db.refresh(product)
    return product


def _movement_to_response(m: StockMovement) -> StockMovementResponse:
    return StockMovementResponse(
        id=m.id,
        product_id=m.product_id,
        product_name=m.product.name if m.product else None,
        change=m.change,
        balance_after=m.balance_after,
        type=m.type,
        reason=m.reason,
        reference=m.reference,
        created_at=m.created_at,
    )


@app.get("/api/stock-movements", response_model=List[StockMovementResponse])
def get_stock_movements(product_id: Optional[int] = None, limit: int = 100,
                        db: Session = Depends(get_db)):
    query = db.query(StockMovement)
    if product_id is not None:
        query = query.filter(StockMovement.product_id == product_id)
    movements = query.order_by(StockMovement.id.desc()).limit(max(1, min(limit, 500))).all()
    return [_movement_to_response(m) for m in movements]


@app.get("/api/products/{product_id}/movements", response_model=List[StockMovementResponse])
def get_product_movements(product_id: int, db: Session = Depends(get_db)):
    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    movements = (db.query(StockMovement)
                 .filter(StockMovement.product_id == product_id)
                 .order_by(StockMovement.id.desc()).all())
    return [_movement_to_response(m) for m in movements]


# ---- Suppliers ----
@app.get("/api/suppliers", response_model=List[SupplierResponse])
def get_suppliers(db: Session = Depends(get_db)):
    return db.query(Supplier).order_by(Supplier.name).all()


@app.post("/api/suppliers", response_model=SupplierResponse)
def create_supplier(supplier: SupplierCreate, db: Session = Depends(get_db)):
    db_supplier = Supplier(**supplier.model_dump())
    db.add(db_supplier)
    db.commit()
    db.refresh(db_supplier)
    return db_supplier


@app.get("/api/suppliers/{supplier_id}", response_model=SupplierResponse)
def get_supplier(supplier_id: int, db: Session = Depends(get_db)):
    supplier = db.query(Supplier).filter(Supplier.id == supplier_id).first()
    if not supplier:
        raise HTTPException(status_code=404, detail="Supplier not found")
    return supplier


@app.put("/api/suppliers/{supplier_id}", response_model=SupplierResponse)
def update_supplier(supplier_id: int, supplier: SupplierCreate, db: Session = Depends(get_db)):
    db_supplier = db.query(Supplier).filter(Supplier.id == supplier_id).first()
    if not db_supplier:
        raise HTTPException(status_code=404, detail="Supplier not found")
    for key, value in supplier.model_dump().items():
        setattr(db_supplier, key, value)
    db.commit()
    db.refresh(db_supplier)
    return db_supplier


@app.delete("/api/suppliers/{supplier_id}")
def delete_supplier(supplier_id: int, db: Session = Depends(get_db)):
    db_supplier = db.query(Supplier).filter(Supplier.id == supplier_id).first()
    if not db_supplier:
        raise HTTPException(status_code=404, detail="Supplier not found")
    db.delete(db_supplier)
    db.commit()
    return {"message": "Supplier deleted successfully"}


# ---- Purchase orders ----
def _po_to_response(po: PurchaseOrder) -> PurchaseOrderResponse:
    return PurchaseOrderResponse(
        id=po.id,
        supplier_id=po.supplier_id,
        supplier_name=po.supplier.name if po.supplier else None,
        status=po.status,
        notes=po.notes,
        total_cost=po.total_cost or 0,
        created_at=po.created_at,
        received_at=po.received_at,
        items=[PurchaseOrderItemResponse(
            id=i.id,
            product_id=i.product_id,
            product_name=i.product.name if i.product else None,
            quantity=i.quantity,
            unit_cost=i.unit_cost or 0,
            received_quantity=i.received_quantity or 0,
        ) for i in po.items],
    )


@app.get("/api/purchase-orders", response_model=List[PurchaseOrderResponse])
def get_purchase_orders(db: Session = Depends(get_db)):
    pos = db.query(PurchaseOrder).order_by(PurchaseOrder.id.desc()).all()
    return [_po_to_response(po) for po in pos]


@app.post("/api/purchase-orders", response_model=PurchaseOrderResponse)
def create_purchase_order(po: PurchaseOrderCreate, db: Session = Depends(get_db)):
    if po.supplier_id is not None:
        supplier = db.query(Supplier).filter(Supplier.id == po.supplier_id).first()
        if not supplier:
            raise HTTPException(status_code=404, detail="Supplier not found")

    status = (po.status or "draft").lower()
    if status not in ("draft", "ordered"):
        raise HTTPException(status_code=400, detail="Status must be 'draft' or 'ordered'")

    total_cost = 0.0
    po_items = []
    for item in po.items:
        product = db.query(Product).filter(Product.id == item.product_id).first()
        if not product:
            raise HTTPException(status_code=404, detail=f"Product {item.product_id} not found")
        total_cost += (item.unit_cost or 0) * item.quantity
        po_items.append(PurchaseOrderItem(
            product_id=item.product_id,
            quantity=item.quantity,
            unit_cost=item.unit_cost or 0,
            received_quantity=0,
        ))

    db_po = PurchaseOrder(
        supplier_id=po.supplier_id,
        notes=po.notes,
        status=status,
        total_cost=round(total_cost, 2),
    )
    db_po.items = po_items
    db.add(db_po)
    db.commit()
    db.refresh(db_po)
    return _po_to_response(db_po)


@app.get("/api/purchase-orders/{po_id}", response_model=PurchaseOrderResponse)
def get_purchase_order(po_id: int, db: Session = Depends(get_db)):
    po = db.query(PurchaseOrder).filter(PurchaseOrder.id == po_id).first()
    if not po:
        raise HTTPException(status_code=404, detail="Purchase order not found")
    return _po_to_response(po)


@app.post("/api/purchase-orders/{po_id}/receive", response_model=PurchaseOrderResponse)
def receive_purchase_order(po_id: int, db: Session = Depends(get_db)):
    """Receive all outstanding quantities: adds stock and logs movements; also updates cost price."""
    po = db.query(PurchaseOrder).filter(PurchaseOrder.id == po_id).first()
    if not po:
        raise HTTPException(status_code=404, detail="Purchase order not found")
    if po.status == "received":
        raise HTTPException(status_code=400, detail="Purchase order already received")
    if po.status == "cancelled":
        raise HTTPException(status_code=400, detail="Purchase order is cancelled")

    for item in po.items:
        outstanding = item.quantity - (item.received_quantity or 0)
        if outstanding <= 0:
            continue
        product = db.query(Product).filter(Product.id == item.product_id).first()
        if product:
            record_stock_movement(db, product, outstanding, "purchase",
                                  reference=f"po:{po.id}")
            if item.unit_cost:
                product.cost_price = item.unit_cost
        item.received_quantity = item.quantity

    po.status = "received"
    po.received_at = datetime.utcnow()
    db.commit()
    db.refresh(po)
    return _po_to_response(po)


@app.post("/api/purchase-orders/{po_id}/cancel", response_model=PurchaseOrderResponse)
def cancel_purchase_order(po_id: int, db: Session = Depends(get_db)):
    po = db.query(PurchaseOrder).filter(PurchaseOrder.id == po_id).first()
    if not po:
        raise HTTPException(status_code=404, detail="Purchase order not found")
    if po.status == "received":
        raise HTTPException(status_code=400, detail="Cannot cancel a received purchase order")
    po.status = "cancelled"
    db.commit()
    db.refresh(po)
    return _po_to_response(po)


# ---- Reports ----
@app.get("/api/inventory/summary")
def inventory_summary(db: Session = Depends(get_db)):
    """KPIs for the inventory dashboard."""
    products = db.query(Product).all()
    total_products = len(products)
    total_units = sum((p.stock or 0) for p in products)
    inventory_cost_value = round(sum((p.stock or 0) * (p.cost_price or 0) for p in products), 2)
    inventory_retail_value = round(sum((p.stock or 0) * (p.price or 0) for p in products), 2)
    potential_profit = round(inventory_retail_value - inventory_cost_value, 2)
    out_of_stock = sum(1 for p in products if (p.stock or 0) <= 0)
    low_stock = sum(1 for p in products
                    if (p.reorder_point or 0) > 0 and 0 < (p.stock or 0) <= (p.reorder_point or 0))
    return {
        "total_products": total_products,
        "total_units": total_units,
        "inventory_cost_value": inventory_cost_value,
        "inventory_retail_value": inventory_retail_value,
        "potential_profit": potential_profit,
        "out_of_stock": out_of_stock,
        "low_stock": low_stock,
        "supplier_count": db.query(func.count(Supplier.id)).scalar() or 0,
        "open_purchase_orders": db.query(func.count(PurchaseOrder.id))
            .filter(PurchaseOrder.status.in_(["draft", "ordered"])).scalar() or 0,
    }


@app.get("/api/inventory/low-stock", response_model=List[ProductResponse])
def low_stock_products(db: Session = Depends(get_db)):
    """Products that are out of stock or at/below their reorder point."""
    products = db.query(Product).all()
    result = [p for p in products
              if (p.stock or 0) <= 0
              or ((p.reorder_point or 0) > 0 and (p.stock or 0) <= (p.reorder_point or 0))]
    result.sort(key=lambda p: (p.stock or 0))
    return result


if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("PORT", 8000))
    uvicorn.run(app, host="0.0.0.0", port=port)
