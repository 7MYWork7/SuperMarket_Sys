Build a **production-ready, professional Supermarket Management Web Application**.

Act as a senior full-stack engineer, software architect, database designer, UI/UX engineer, security engineer, and QA engineer.

### Core Requirements

Build a complete supermarket management system covering:

- Dashboard and business analytics
- Products, categories, brands, units, and barcodes
- Inventory and stock movements
- Warehouses and branches
- Point of Sale (POS)
- Sales and sales returns
- Purchases and purchase returns
- Customers and customer accounts
- Suppliers and supplier accounts
- Cash and credit transactions
- Expenses and income
- Cash registers and daily closing
- Employees, users, roles, and permissions
- Notifications
- Audit logs
- Reports
- System settings

### Localization and UI

The **application UI must be completely Arabic and RTL**, including menus, buttons, forms, tables, dialogs, notifications, reports, validation messages, and dashboards.

Support:

- Arabic RTL layout
- Egyptian Pound (EGP)
- Light Mode
- Dark Mode
- System theme
- Persistent theme preference
- Fully responsive professional UI
- Desktop, tablet, and mobile support

Do not write user-facing text in English. Keep all source code, variable names, database fields, and technical documentation in English unless the existing project requires otherwise.

### POS

Create a fast, keyboard-friendly POS system with:

- Barcode scanning
- Product search
- Quantity and price editing
- Discounts
- Taxes
- Customer selection
- Cash payment
- Card/other payment methods
- Credit sales
- Mixed payments
- Hold/resume sales
- Returns
- Receipt printing
- Cash register integration

### Inventory

Support:

- Stock in/out
- Adjustments
- Transfers
- Stock counting
- Damaged and expired products
- Low-stock alerts
- Expiry alerts
- Inventory valuation
- Complete inventory movement history

Products may be sold by piece, kilogram, gram, box, carton, or other configurable units.

### Sales and Purchases

Implement complete transactional workflows with invoices, returns, payments, discounts, taxes, customer balances, supplier balances, and automatic inventory updates.

All critical operations must be **atomic and transactional** so inventory and financial data cannot become inconsistent.

### Users and Security

Implement:

- Authentication
- Role-Based Access Control
- Granular permissions
- Secure password handling
- Protected APIs and routes
- Input validation
- Rate limiting where appropriate
- Audit logging
- Secure error handling

Example roles: Admin, Manager, Accountant, Cashier, Inventory Manager, Purchasing Employee.

### Reports

Provide professional reports for:

- Sales
- Purchases
- Profit
- Inventory
- Low stock
- Expiry
- Customers
- Suppliers
- Expenses
- Income
- Cash registers
- Outstanding balances
- Employee performance

Reports must support filtering, date ranges, printing, PDF export, and Excel export where practical.

### Technical Requirements

Use a modern scalable stack. Prefer:

- React / Next.js
- TypeScript
- Tailwind CSS
- PostgreSQL
- Prisma or equivalent ORM
- Secure authentication
- Modern charting library

Use the existing project stack when appropriate instead of unnecessarily replacing it.

Follow clean architecture, reusable components, strong typing, database indexing, pagination, efficient queries, and scalable API design.

### Development Process

Before coding:

1. Inspect the existing project.
2. Understand the current architecture.
3. Design the database and application structure.
4. Identify reusable components.
5. Implement the system incrementally.

Then build and verify every major workflow.

Do not create placeholder functionality pretending to be complete. Every important feature must actually work.

### Final Quality Standard

The result must feel like a **real commercial supermarket management platform**, not a demo.

Prioritize:

**Reliability, security, performance, maintainability, usability, scalability, and transactional integrity.**

Ensure the final application is stable, polished, responsive, fully Arabic/RTL, and ready for real-world use.