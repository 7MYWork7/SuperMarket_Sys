# API Documentation - Supermarket Management System

## Base URL

```
/api
```

## Authentication

All endpoints (except `/api/auth/*`) require a valid NextAuth session cookie.

**Unauthorized Response:**
```json
{
  "error": "غير مصرح"
}
```

**Status:** `401`

---

## Auth

### POST `/api/auth/[...nextauth]`

NextAuth.js catch-all route. Handles sign-in, sign-out, and session management via the standard NextAuth protocol.

**Request (Credentials Sign-In):**
```json
{
  "username": "string",
  "password": "string"
}
```

---

## Products

### GET `/api/products`

List products with pagination and search.

**Query Parameters:**
| Param | Type | Description |
|-------|------|-------------|
| page | number | Page number (default: 1) |
| limit | number | Items per page (default: 20) |
| search | string | Search by name/SKU/barcode |
| categoryId | string | Filter by category |
| brandId | string | Filter by brand |

**Response:**
```json
{
  "products": [{ "id": "string", "name": "string", "nameAr": "string", "sku": "string", ... }],
  "pagination": { "total": 0, "page": 1, "limit": 20, "totalPages": 1 }
}
```

### POST `/api/products`

Create a new product.

**Request Body:**
```json
{
  "name": "string",
  "nameAr": "string",
  "sku": "string",
  "barcode": "string (optional)",
  "categoryId": "string",
  "brandId": "string (optional)",
  "unitId": "string",
  "costPrice": 0,
  "sellingPrice": 0,
  "taxRate": 0,
  "reorderLevel": 0,
  "reorderQuantity": 0
}
```

**Response:** `201` with created product object.

### GET `/api/products/[id]`

Get a single product by ID.

### PATCH `/api/products/[id]`

Update a product.

### DELETE `/api/products/[id]`

Delete a product.

### GET `/api/products/search`

Search products for POS. Returns matching products with stock info.

**Query Parameters:**
| Param | Type | Description |
|-------|------|-------------|
| q | string | Search query (name/SKU/barcode) |
| warehouseId | string | Warehouse for stock lookup |

---

## Categories

### GET `/api/categories`

List all categories (tree structure).

### POST `/api/categories`

Create a category.

**Request Body:**
```json
{
  "name": "string",
  "nameAr": "string",
  "description": "string (optional)",
  "parentId": "string (optional)"
}
```

### PATCH `/api/categories/[id]`

Update a category.

### DELETE `/api/categories/[id]`

Delete a category.

---

## Brands

### GET `/api/brands`

List all brands.

### POST `/api/brands`

Create a brand.

**Request Body:**
```json
{
  "name": "string",
  "nameAr": "string",
  "description": "string (optional)"
}
```

### PATCH `/api/brands/[id]`

Update a brand.

### DELETE `/api/brands/[id]`

Delete a brand.

---

## Units

### GET `/api/units`

List all units.

### POST `/api/units`

Create a unit.

**Request Body:**
```json
{
  "name": "string",
  "nameAr": "string",
  "abbreviation": "string",
  "abbreviationAr": "string",
  "baseUnit": false,
  "conversionRate": 1
}
```

### PATCH `/api/units/[id]`

Update a unit.

### DELETE `/api/units/[id]`

Delete a unit.

---

## Warehouses

### GET `/api/warehouses`

List all warehouses.

### POST `/api/warehouses`

Create a warehouse.

**Request Body:**
```json
{
  "name": "string",
  "nameAr": "string",
  "code": "string",
  "address": "string (optional)",
  "phone": "string (optional)",
  "isDefault": false
}
```

---

## Inventory

### GET `/api/inventory`

List stock levels across warehouses.

**Query Parameters:**
| Param | Type | Description |
|-------|------|-------------|
| warehouseId | string | Filter by warehouse |
| lowStock | boolean | Only low-stock items |
| search | string | Search by product name |

### POST `/api/inventory/adjustments`

Create a stock adjustment.

**Request Body:**
```json
{
  "productId": "string",
  "warehouseId": "string",
  "quantity": 0,
  "type": "increase | decrease",
  "reason": "string"
}
```

**Audit log:** Creates an `ADJUSTMENT` stock movement.

### POST `/api/inventory/transfers`

Transfer stock between warehouses.

**Request Body:**
```json
{
  "productId": "string",
  "fromWarehouseId": "string",
  "toWarehouseId": "string",
  "quantity": 0,
  "notes": "string (optional)"
}
```

**Audit log:** Creates `TRANSFER_OUT` and `TRANSFER_IN` stock movements.

### POST `/api/inventory/damaged`

Record damaged stock.

**Request Body:**
```json
{
  "productId": "string",
  "warehouseId": "string",
  "quantity": 0,
  "reason": "string"
}
```

**Audit log:** Creates a `DAMAGE` stock movement.

### POST `/api/inventory/counting`

Record a stock count (reconciliation).

**Request Body:**
```json
{
  "productId": "string",
  "warehouseId": "string",
  "countedQuantity": 0,
  "notes": "string (optional)"
}
```

### GET `/api/inventory/movements`

List stock movements with filtering.

**Query Parameters:**
| Param | Type | Description |
|-------|------|-------------|
| productId | string | Filter by product |
| warehouseId | string | Filter by warehouse |
| movementType | string | Filter by type |
| startDate | string | Start date |
| endDate | string | End date |
| page | number | Page number |
| limit | number | Items per page |

---

## Sales

### GET `/api/sales`

List sales with pagination and filtering.

**Query Parameters:**
| Param | Type | Description |
|-------|------|-------------|
| page | number | Page number (default: 1) |
| limit | number | Items per page (default: 20) |
| search | string | Search by invoice number |
| customerId | string | Filter by customer |
| status | string | Filter by status |
| startDate | string | Start date |
| endDate | string | End date |

**Response:**
```json
{
  "sales": [{ "id": "string", "invoiceNumber": "string", "total": 0, "status": "COMPLETED", ... }],
  "pagination": { "total": 0, "page": 1, "limit": 20, "totalPages": 1 }
}
```

### POST `/api/sales`

Create a new sale. Requires `sales:create` permission.

**Request Body:**
```json
{
  "customerId": "string (optional)",
  "warehouseId": "string (optional, defaults to default warehouse)",
  "items": [
    {
      "productId": "string",
      "unitId": "string",
      "quantity": 1,
      "unitPrice": 0,
      "discount": 0,
      "taxRate": 0,
      "taxAmount": 0,
      "total": 0,
      "costPrice": 0
    }
  ],
  "subtotal": 0,
  "discount": 0,
  "taxAmount": 0,
  "total": 0,
  "paymentMethod": "CASH | CARD | BANK_TRANSFER | CREDIT | MIXED",
  "payments": [{ "paymentMethod": "CASH", "amount": 0 }],
  "amountPaid": 0,
  "amountDue": 0,
  "notes": "string (optional)"
}
```

**Side Effects:**
- Decrements stock quantities
- Creates `SALE` stock movements
- Updates customer balance (for credit sales)
- Creates payment records
- Creates audit log entry

**Response:** `201` with created sale.

### GET `/api/sales/[id]`

Get a single sale with all items and payments.

### POST `/api/sales/returns`

Create a sale return.

**Request Body:**
```json
{
  "saleId": "string",
  "items": [{ "productId": "string", "quantity": 0, "unitPrice": 0, "taxRate": 0 }],
  "refundMethod": "CASH | CARD | BANK_TRANSFER | CREDIT",
  "notes": "string (optional)"
}
```

### GET `/api/sales/held`

List held (suspended) sales.

---

## Purchases

### GET `/api/purchases` (implied, if exists)

List purchases with pagination and filtering.

### POST `/api/purchases` (implied, if exists)

Create a purchase order.

**Request Body:**
```json
{
  "supplierId": "string",
  "warehouseId": "string",
  "items": [
    {
      "productId": "string",
      "unitId": "string",
      "quantity": 1,
      "unitCost": 0,
      "discount": 0,
      "taxRate": 0,
      "total": 0,
      "expiryDate": "string (optional)",
      "batchNumber": "string (optional)"
    }
  ],
  "subtotal": 0,
  "discount": 0,
  "taxAmount": 0,
  "shippingCost": 0,
  "total": 0,
  "paymentMethod": "CASH | CARD | BANK_TRANSFER | CREDIT",
  "amountPaid": 0,
  "amountDue": 0,
  "notes": "string (optional)"
}
```

**Side Effects:**
- Increments stock quantities
- Creates `PURCHASE` stock movements
- Updates supplier balance
- Creates audit log entry

---

## Customers

### GET `/api/customers`

List customers with pagination and search.

**Query Parameters:**
| Param | Type | Description |
|-------|------|-------------|
| page | number | Page number |
| limit | number | Items per page |
| search | string | Search by name/phone/code |

### POST `/api/customers`

Create a customer.

**Request Body:**
```json
{
  "code": "string",
  "name": "string",
  "nameAr": "string",
  "email": "string (optional)",
  "phone": "string (optional)",
  "address": "string (optional)",
  "taxNumber": "string (optional)",
  "creditLimit": 0
}
```

### GET `/api/customers/[id]`

Get customer details with transactions.

### PATCH `/api/customers/[id]`

Update a customer.

### DELETE `/api/customers/[id]`

Delete a customer.

---

## Suppliers

### GET `/api/suppliers`

List suppliers with pagination and search.

### POST `/api/suppliers`

Create a supplier.

**Request Body:**
```json
{
  "code": "string",
  "name": "string",
  "nameAr": "string",
  "email": "string (optional)",
  "phone": "string (optional)",
  "address": "string (optional)",
  "taxNumber": "string (optional)"
}
```

### GET `/api/suppliers/[id]`

Get supplier details with transactions.

### PATCH `/api/suppliers/[id]`

Update a supplier.

### DELETE `/api/suppliers/[id]`

Delete a supplier.

---

## Expenses

### GET `/api/expenses`

List expenses with pagination and filtering.

**Query Parameters:**
| Param | Type | Description |
|-------|------|-------------|
| page | number | Page number |
| limit | number | Items per page |
| categoryId | string | Filter by category |

**Response:**
```json
{
  "expenses": [{ "id": "string", "amount": 0, "description": "string", "category": {...}, "user": {...} }],
  "pagination": { "total": 0, "page": 1, "limit": 50, "totalPages": 1 }
}
```

### POST `/api/expenses`

Create an expense.

**Request Body:**
```json
{
  "amount": 0,
  "description": "string",
  "categoryId": "string",
  "paymentMethod": "CASH | CARD | BANK_TRANSFER | CREDIT",
  "date": "string (optional, ISO date)",
  "notes": "string (optional)"
}
```

### GET `/api/expenses/categories`

List expense categories.

### POST `/api/expenses/categories`

Create an expense category.

**Request Body:**
```json
{
  "name": "string",
  "nameAr": "string",
  "description": "string (optional)"
}
```

---

## Incomes

### GET `/api/incomes`

List incomes with pagination and filtering.

### POST `/api/incomes`

Create an income entry.

**Request Body:**
```json
{
  "amount": 0,
  "description": "string",
  "categoryId": "string",
  "paymentMethod": "CASH | CARD | BANK_TRANSFER | CREDIT",
  "date": "string (optional)",
  "notes": "string (optional)"
}
```

### GET `/api/incomes/categories`

List income categories.

### POST `/api/incomes/categories`

Create an income category.

---

## Cash Registers

### GET `/api/cash-registers`

List cash registers with filtering.

**Query Parameters:**
| Param | Type | Description |
|-------|------|-------------|
| status | string | "OPEN" or "CLOSED" |
| userId | string | Filter by user |

### POST `/api/cash-registers`

Open a new cash register session.

**Request Body:**
```json
{
  "name": "string",
  "nameAr": "string",
  "openingBalance": 0,
  "notes": "string (optional)"
}
```

---

## Reports

### GET `/api/reports/sales`

Sales report.

**Query Parameters:**
| Param | Type | Description |
|-------|------|-------------|
| startDate | string | Start date (ISO) |
| endDate | string | End date (ISO) |
| warehouseId | string | Filter by warehouse |
| customerId | string | Filter by customer |

**Response:**
```json
{
  "summary": { "totalSales": 0, "totalItems": 0, "totalDiscount": 0, "totalTax": 0 },
  "sales": [...]
}
```

### GET `/api/reports/profit`

Profit report.

**Query Parameters:**
| Param | Type | Description |
|-------|------|-------------|
| startDate | string | Start date |
| endDate | string | End date |

**Response:**
```json
{
  "summary": { "totalRevenue": 0, "totalCost": 0, "grossProfit": 0, "profitMargin": 0 },
  "products": [...]
}
```

### GET `/api/reports/inventory`

Inventory report.

**Query Parameters:**
| Param | Type | Description |
|-------|------|-------------|
| warehouseId | string | Filter by warehouse |
| lowStock | boolean | Low stock items only |

### GET `/api/reports/customers`

Customer balance report.

### GET `/api/reports/suppliers`

Supplier balance report.

---

## Users

### GET `/api/users`

List users with pagination and search.

**Query Parameters:**
| Param | Type | Description |
|-------|------|-------------|
| page | number | Page number |
| limit | number | Items per page |
| search | string | Search by name/username/email |

**Response:**
```json
{
  "users": [{ "id": "string", "username": "string", "fullName": "string", "role": {...} }],
  "pagination": { "total": 0, "page": 1, "limit": 20, "totalPages": 1 }
}
```

### POST `/api/users`

Create a user.

**Request Body:**
```json
{
  "username": "string (min 3 chars)",
  "email": "string (valid email)",
  "password": "string (min 6 chars)",
  "fullName": "string",
  "phone": "string (optional)",
  "roleId": "string",
  "isActive": true
}
```

**Audit log:** Creates a `create` audit entry for `user`.

### GET `/api/users/[id]`

Get a single user.

### PATCH `/api/users/[id]`

Update a user. Can update password (optional).

### DELETE `/api/users/[id]`

Delete a user.

---

## Roles

### GET `/api/roles`

List all roles with their permissions.

**Response:**
```json
{
  "roles": [{
    "id": "string",
    "name": "string",
    "nameAr": "string",
    "permissions": [{ "resource": "string", "action": "string" }]
  }]
}
```

### POST `/api/roles`

Create a role with permissions.

**Request Body:**
```json
{
  "name": "string",
  "nameAr": "string",
  "description": "string (optional)",
  "permissions": [{ "resource": "string", "action": "string" }]
}
```

### PATCH `/api/roles/[id]`

Update a role.

### DELETE `/api/roles/[id]`

Delete a role.

---

## Audit Logs

### GET `/api/audit-logs`

List audit logs with filtering and pagination.

**Query Parameters:**
| Param | Type | Description |
|-------|------|-------------|
| page | number | Page number (default: 1) |
| limit | number | Items per page (default: 50) |
| userId | string | Filter by user |
| action | string | Filter by action: "create", "update", "delete" |
| resource | string | Filter by resource type |
| startDate | string | Start date |
| endDate | string | End date |

**Response:**
```json
{
  "logs": [{
    "id": "string",
    "action": "create",
    "resource": "product",
    "resourceId": "string",
    "oldData": {},
    "newData": {},
    "createdAt": "2024-01-01T00:00:00Z",
    "user": { "id": "string", "username": "string", "fullName": "string" }
  }],
  "total": 0,
  "page": 1,
  "totalPages": 1
}
```

---

## Notifications

### GET `/api/notifications`

List notifications for the current user.

**Query Parameters:**
| Param | Type | Description |
|-------|------|-------------|
| page | number | Page number (default: 1) |
| limit | number | Items per page (default: 50) |
| filter | string | "read", "unread", or omit for all |

**Response:**
```json
{
  "notifications": [{
    "id": "string",
    "type": "low_stock",
    "title": "string",
    "titleAr": "string",
    "message": "string",
    "messageAr": "string",
    "isRead": false,
    "createdAt": "2024-01-01T00:00:00Z"
  }],
  "total": 0,
  "unreadCount": 0,
  "page": 1,
  "totalPages": 1
}
```

### PATCH `/api/notifications`

Mark notification(s) as read.

**Request Body (single):**
```json
{
  "notificationId": "string"
}
```

**Request Body (mark all):**
```json
{
  "markAll": true
}
```

### DELETE `/api/notifications`

Delete a notification.

**Query Parameters:**
| Param | Type | Description |
|-------|------|-------------|
| id | string | Notification ID |

---

## Settings

### GET `/api/settings`

Get all system settings.

**Response:**
```json
{
  "settings": {
    "storeName": "Super Market",
    "storeNameAr": "سوبر ماركت",
    "storeAddress": "",
    "storePhone": "",
    "storeEmail": "",
    "taxRate": "14",
    "currency": "EGP",
    "currencySymbol": "ج.م",
    "receiptFooter": "شكراً لتسوقكم من متجرنا",
    "lowStockThreshold": "10",
    "enableNotifications": "true",
    "enableLowStockAlerts": "true",
    "enableExpiryAlerts": "true"
  }
}
```

### PUT `/api/settings`

Update system settings. Partial updates are supported.

**Request Body:**
```json
{
  "storeName": "string (optional)",
  "storeNameAr": "string (optional)",
  "storeAddress": "string (optional)",
  "storePhone": "string (optional)",
  "storeEmail": "string (optional)",
  "taxRate": "string (optional)",
  "currency": "string (optional)",
  "currencySymbol": "string (optional)",
  "receiptFooter": "string (optional)",
  "lowStockThreshold": "string (optional)",
  "enableNotifications": "string (optional, 'true'|'false')",
  "enableLowStockAlerts": "string (optional, 'true'|'false')",
  "enableExpiryAlerts": "string (optional, 'true'|'false')"
}
```

**Response:**
```json
{
  "settings": { ... },
  "message": "تم حفظ الإعدادات بنجاح"
}
```

**Audit log:** Creates an `update` audit entry for `settings`.

---

## Common Response Formats

### Success (single resource)
```json
{ "id": "string", "name": "string", ... }
```

### Success (list with pagination)
```json
{
  "items": [...],
  "pagination": {
    "total": 0,
    "page": 1,
    "limit": 20,
    "totalPages": 1
  }
}
```

### Error
```json
{
  "error": "Arabic error message"
}
```

### Validation Error
```json
{
  "error": "بيانات غير صالحة",
  "details": [{ "path": ["field"], "message": "error message" }]
}
```

---

## Payment Methods (Enum)

| Value | Arabic |
|-------|--------|
| CASH | نقدي |
| CARD | بطاقة |
| BANK_TRANSFER | تحويل بنكي |
| CREDIT | آجل |
| MIXED | مختلط |

---

## Stock Movement Types (Enum)

| Value | Description |
|-------|-------------|
| PURCHASE | شراء |
| SALE | بيع |
| RETURN_PURCHASE | مرتجع شراء |
| RETURN_SALE | مرتجع بيع |
| ADJUSTMENT | تصحيح |
| TRANSFER_IN | تحويل وارد |
| TRANSFER_OUT | تحويل صادر |
| DAMAGE | تالف |
| EXPIRED | منتهي الصلاحية |
| OPENING_BALANCE | رصيد افتتاحي |

---

## Sale Status (Enum)

| Value | Arabic |
|-------|--------|
| DRAFT | مسودة |
| COMPLETED | مكتمل |
| CANCELLED | ملغي |
| RETURNED | مرتجع |

---

## Purchase Status (Enum)

| Value | Arabic |
|-------|--------|
| DRAFT | مسودة |
| ORDERED | تم الطلب |
| RECEIVED | تم الاستلام |
| COMPLETED | مكتمل |
| CANCELLED | ملغي |
