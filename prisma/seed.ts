import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

function loadLocalEnvFallback(): void {
  if (process.env.DATABASE_URL) return;
  const envPath = path.resolve(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) return;

  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let value = line.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

loadLocalEnvFallback();

const prisma = new PrismaClient();

const PERMISSIONS: Array<{
  resource: string;
  action: string;
  description: string;
}> = [
  // Products
  { resource: "products", action: "create", description: "إنشاء منتج جديد" },
  { resource: "products", action: "read", description: "عرض المنتجات" },
  { resource: "products", action: "update", description: "تعديل المنتجات" },
  { resource: "products", action: "delete", description: "حذف المنتجات" },

  // Categories
  { resource: "categories", action: "create", description: "إنشاء تصنيف" },
  { resource: "categories", action: "read", description: "عرض التصنيفات" },
  { resource: "categories", action: "update", description: "تعديل التصنيفات" },
  { resource: "categories", action: "delete", description: "حذف التصنيفات" },

  // Brands
  { resource: "brands", action: "create", description: "إنشاء علامة تجارية" },
  { resource: "brands", action: "read", description: "عرض العلامات التجارية" },
  { resource: "brands", action: "update", description: "تعديل العلامات التجارية" },
  { resource: "brands", action: "delete", description: "حذف العلامات التجارية" },

  // Units
  { resource: "units", action: "create", description: "إنشاء وحدة قياس" },
  { resource: "units", action: "read", description: "عرض وحدات القياس" },
  { resource: "units", action: "update", description: "تعديل وحدات القياس" },
  { resource: "units", action: "delete", description: "حذف وحدات القياس" },

  // Warehouses
  { resource: "warehouses", action: "create", description: "إنشاء مستودع" },
  { resource: "warehouses", action: "read", description: "عرض المستودعات" },
  { resource: "warehouses", action: "update", description: "تعديل المستودعات" },
  { resource: "warehouses", action: "delete", description: "حذف المستودعات" },

  // Inventory
  { resource: "inventory", action: "create", description: "إنشاء حركات مخزون" },
  { resource: "inventory", action: "read", description: "عرض المخزون" },
  { resource: "inventory", action: "update", description: "تعديل وتسوية المخزون" },
  { resource: "inventory", action: "delete", description: "حذف حركات مخزون" },

  // Sales
  { resource: "sales", action: "create", description: "إنشاء مبيعات" },
  { resource: "sales", action: "read", description: "عرض المبيعات" },
  { resource: "sales", action: "update", description: "تعديل المبيعات" },
  { resource: "sales", action: "delete", description: "حذف المبيعات" },

  // Promotions
  { resource: "promotions", action: "create", description: "إنشاء عروض ترويجية" },
  { resource: "promotions", action: "read", description: "عرض العروض الترويجية" },
  { resource: "promotions", action: "update", description: "تعديل العروض الترويجية" },
  { resource: "promotions", action: "delete", description: "حذف العروض الترويجية" },

  // Purchases
  { resource: "purchases", action: "create", description: "إنشاء مشتريات" },
  { resource: "purchases", action: "read", description: "عرض المشتريات" },
  { resource: "purchases", action: "update", description: "تعديل المشتريات" },
  { resource: "purchases", action: "delete", description: "حذف المشتريات" },

  // Customers
  { resource: "customers", action: "create", description: "إنشاء عملاء" },
  { resource: "customers", action: "read", description: "عرض العملاء" },
  { resource: "customers", action: "update", description: "تعديل العملاء" },
  { resource: "customers", action: "delete", description: "حذف العملاء" },

  // Suppliers
  { resource: "suppliers", action: "create", description: "إنشاء موردين" },
  { resource: "suppliers", action: "read", description: "عرض الموردين" },
  { resource: "suppliers", action: "update", description: "تعديل الموردين" },
  { resource: "suppliers", action: "delete", description: "حذف الموردين" },

  // Expenses
  { resource: "expenses", action: "create", description: "إنشاء مصروفات" },
  { resource: "expenses", action: "read", description: "عرض المصروفات" },
  { resource: "expenses", action: "update", description: "تعديل المصروفات" },
  { resource: "expenses", action: "delete", description: "حذف المصروفات" },

  // Incomes
  { resource: "incomes", action: "create", description: "إنشاء إيرادات" },
  { resource: "incomes", action: "read", description: "عرض الإيرادات" },
  { resource: "incomes", action: "update", description: "تعديل الإيرادات" },
  { resource: "incomes", action: "delete", description: "حذف الإيرادات" },

  // Cash Registers
  { resource: "cash_registers", action: "create", description: "فتح صندوق كاشير" },
  { resource: "cash_registers", action: "read", description: "عرض صناديق الكاشير" },
  { resource: "cash_registers", action: "update", description: "تعديل أو إغلاق صندوق الكاشير" },
  { resource: "cash_registers", action: "delete", description: "حذف صندوق كاشير" },

  // Reports
  { resource: "reports", action: "read", description: "عرض التقارير" },
  { resource: "reports", action: "export", description: "تصدير التقارير" },

  // Settings
  { resource: "settings", action: "read", description: "عرض الإعدادات" },
  { resource: "settings", action: "update", description: "تعديل الإعدادات" },

  // Users
  { resource: "users", action: "create", description: "إنشاء مستخدمين" },
  { resource: "users", action: "read", description: "عرض المستخدمين" },
  { resource: "users", action: "update", description: "تعديل المستخدمين" },
  { resource: "users", action: "delete", description: "حذف المستخدمين" },

  // Roles
  { resource: "roles", action: "create", description: "إنشاء أدوار" },
  { resource: "roles", action: "read", description: "عرض الأدوار" },
  { resource: "roles", action: "update", description: "تعديل الأدوار" },
  { resource: "roles", action: "delete", description: "حذف الأدوار" },

  // Audit Logs
  { resource: "audit_logs", action: "read", description: "عرض سجل التدقيق" },
];

async function findOrCreateCategory(data: {
  name: string;
  nameAr: string;
  description: string;
  parentId?: string;
  isActive: boolean;
}) {
  const existing = await prisma.category.findFirst({
    where: { name: data.name },
  });
  if (existing) return existing;
  return prisma.category.create({ data });
}

async function findOrCreateExpenseCategory(data: {
  name: string;
  nameAr: string;
  description: string;
  isActive: boolean;
}) {
  const existing = await prisma.expenseCategory.findFirst({
    where: { name: data.name },
  });
  if (existing) return existing;
  return prisma.expenseCategory.create({ data });
}

async function findOrCreateIncomeCategory(data: {
  name: string;
  nameAr: string;
  description: string;
  isActive: boolean;
}) {
  const existing = await prisma.incomeCategory.findFirst({
    where: { name: data.name },
  });
  if (existing) return existing;
  return prisma.incomeCategory.create({ data });
}

async function assignRolePermissions(
  roleId: string,
  permissionIds: string[]
) {
  await Promise.all(
    permissionIds.map((permissionId) =>
      prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId,
            permissionId,
          },
        },
        update: {},
        create: {
          roleId,
          permissionId,
        },
      })
    )
  );
}

async function main() {
  console.log("🌱 Starting idempotent database seed...");

  // 1. Upsert Permissions
  console.log("Upserting permissions...");
  const permissions = await Promise.all(
    PERMISSIONS.map((perm) =>
      prisma.permission.upsert({
        where: {
          resource_action: {
            resource: perm.resource,
            action: perm.action,
          },
        },
        update: {
          description: perm.description,
        },
        create: perm,
      })
    )
  );

  // 2. Upsert Roles
  console.log("Upserting roles...");
  const adminRole = await prisma.role.upsert({
    where: { name: "Admin" },
    update: {},
    create: {
      name: "Admin",
      nameAr: "مدير النظام",
      description: "صلاحيات كاملة على النظام",
      isSystem: true,
    },
  });

  const managerRole = await prisma.role.upsert({
    where: { name: "Manager" },
    update: {},
    create: {
      name: "Manager",
      nameAr: "مدير",
      description: "صلاحيات إدارية",
      isSystem: true,
    },
  });

  const cashierRole = await prisma.role.upsert({
    where: { name: "Cashier" },
    update: {},
    create: {
      name: "Cashier",
      nameAr: "كاشير",
      description: "صلاحيات نقطة البيع",
      isSystem: true,
    },
  });

  // 3. Assign permissions to roles (idempotent)
  console.log("Assigning permissions to roles...");
  await assignRolePermissions(
    adminRole.id,
    permissions.map((p) => p.id)
  );

  const managerResources = new Set([
    "products",
    "categories",
    "brands",
    "units",
    "warehouses",
    "inventory",
    "sales",
    "promotions",
    "purchases",
    "customers",
    "suppliers",
    "expenses",
    "incomes",
    "cash_registers",
    "reports",
    "audit_logs",
  ]);
  const managerPermissions = permissions.filter(
    (p) =>
      managerResources.has(p.resource) ||
      (["settings", "users", "roles"].includes(p.resource) && p.action === "read")
  );
  await assignRolePermissions(
    managerRole.id,
    managerPermissions.map((p) => p.id)
  );

  const cashierPermissions = permissions.filter(
    (p) =>
      (p.resource === "sales" && ["create", "read"].includes(p.action)) ||
      (p.resource === "promotions" && p.action === "read") ||
      (p.resource === "products" && p.action === "read") ||
      (p.resource === "categories" && p.action === "read") ||
      (p.resource === "brands" && p.action === "read") ||
      (p.resource === "units" && p.action === "read") ||
      (p.resource === "warehouses" && p.action === "read") ||
      (p.resource === "settings" && p.action === "read") ||
      (p.resource === "customers" && ["create", "read"].includes(p.action)) ||
      (p.resource === "cash_registers" &&
        ["create", "read", "update"].includes(p.action))
  );
  await assignRolePermissions(
    cashierRole.id,
    cashierPermissions.map((p) => p.id)
  );

  // 4. Upsert Users (do NOT overwrite passwords on existing accounts)
  console.log("Upserting users...");
  const adminPassword = await bcrypt.hash("admin123", 12);
  const cashierPassword = await bcrypt.hash("cashier123", 12);

  await prisma.user.upsert({
    where: { username: "admin" },
    update: {},
    create: {
      username: "admin",
      email: "admin@supermarket.com",
      passwordHash: adminPassword,
      fullName: "مدير النظام",
      phone: "01000000000",
      roleId: adminRole.id,
      isActive: true,
    },
  });

  await prisma.user.upsert({
    where: { username: "cashier" },
    update: {},
    create: {
      username: "cashier",
      email: "cashier@supermarket.com",
      passwordHash: cashierPassword,
      fullName: "كاشير المبيعات",
      phone: "01100000000",
      roleId: cashierRole.id,
      isActive: true,
    },
  });

  // 5. Upsert Units
  console.log("Upserting units...");
  const pieceUnit = await prisma.unit.upsert({
    where: { name: "Piece" },
    update: { isDecimal: false },
    create: {
      name: "Piece",
      nameAr: "قطعة",
      abbreviation: "PC",
      abbreviationAr: "ق",
      baseUnit: true,
      conversionRate: 1,
      isDecimal: false,
    },
  });

  await prisma.unit.upsert({
    where: { name: "Kilogram" },
    update: { isDecimal: true },
    create: {
      name: "Kilogram",
      nameAr: "كيلوجرام",
      abbreviation: "KG",
      abbreviationAr: "كجم",
      baseUnit: false,
      conversionRate: 1,
      isDecimal: true,
    },
  });

  const boxUnit = await prisma.unit.upsert({
    where: { name: "Box" },
    update: { isDecimal: false },
    create: {
      name: "Box",
      nameAr: "صندوق",
      abbreviation: "BOX",
      abbreviationAr: "صندوق",
      baseUnit: false,
      conversionRate: 12,
      isDecimal: false,
    },
  });

  // 6. Seed Categories
  console.log("Seeding categories...");
  const foodCategory = await findOrCreateCategory({
    name: "Food",
    nameAr: "مواد غذائية",
    description: "جميع المنتجات الغذائية",
    isActive: true,
  });

  const beveragesCategory = await findOrCreateCategory({
    name: "Beverages",
    nameAr: "مشروبات",
    description: "مشروبات مختلفة",
    isActive: true,
  });

  const dairyCategory = await findOrCreateCategory({
    name: "Dairy",
    nameAr: "ألبان",
    description: "منتجات الألبان",
    parentId: foodCategory.id,
    isActive: true,
  });

  // 7. Upsert Brands
  console.log("Upserting brands...");
  const juhaynaBrand = await prisma.brand.upsert({
    where: { name: "Juhayna" },
    update: {},
    create: {
      name: "Juhayna",
      nameAr: "جهينة",
      description: "منتجات جهينة",
      isActive: true,
    },
  });

  await prisma.brand.upsert({
    where: { name: "Nestle" },
    update: {},
    create: {
      name: "Nestle",
      nameAr: "نستله",
      description: "منتجات نستله",
      isActive: true,
    },
  });

  // 8. Upsert Warehouse
  console.log("Upserting warehouse...");
  const mainWarehouse = await prisma.warehouse.upsert({
    where: { code: "WH001" },
    update: {},
    create: {
      name: "Main Warehouse",
      nameAr: "المستودع الرئيسي",
      code: "WH001",
      address: "القاهرة، مصر",
      phone: "01234567890",
      isActive: true,
      isDefault: true,
    },
  });

  // 9. Upsert Products
  console.log("Upserting products...");
  const milk = await prisma.product.upsert({
    where: { sku: "MILK001" },
    update: { trackExpiry: true },
    create: {
      name: "Fresh Milk",
      nameAr: "حليب طازج",
      sku: "MILK001",
      barcode: "6221234567890",
      categoryId: dairyCategory.id,
      brandId: juhaynaBrand.id,
      unitId: pieceUnit.id,
      costPrice: 15,
      sellingPrice: 20,
      minPrice: 18,
      trackInventory: true,
      trackExpiry: true,
      reorderLevel: 50,
      reorderQuantity: 100,
      taxRate: 14,
      isActive: true,
    },
  });

  await prisma.productUnit.upsert({
    where: {
      productId_unitId: {
        productId: milk.id,
        unitId: boxUnit.id,
      },
    },
    update: {
      conversionFactor: 12,
      sellingPrice: 220,
      wholesalePrice: 210,
      barcode: "6221234567899",
    },
    create: {
      productId: milk.id,
      unitId: boxUnit.id,
      conversionFactor: 12,
      sellingPrice: 220,
      wholesalePrice: 210,
      barcode: "6221234567899",
      isDefault: false,
    },
  });

  const juice = await prisma.product.upsert({
    where: { sku: "JUICE001" },
    update: {},
    create: {
      name: "Orange Juice",
      nameAr: "عصير برتقال",
      sku: "JUICE001",
      barcode: "6221234567891",
      categoryId: beveragesCategory.id,
      brandId: juhaynaBrand.id,
      unitId: pieceUnit.id,
      costPrice: 8,
      sellingPrice: 12,
      minPrice: 10,
      trackInventory: true,
      reorderLevel: 30,
      reorderQuantity: 50,
      taxRate: 14,
      isActive: true,
    },
  });

  // 10. Upsert initial stock (only set on initial creation)
  console.log("Upserting initial stock...");
  const milkStock = await prisma.stock.upsert({
    where: {
      productId_warehouseId: {
        productId: milk.id,
        warehouseId: mainWarehouse.id,
      },
    },
    update: {},
    create: {
      productId: milk.id,
      warehouseId: mainWarehouse.id,
      quantity: 100,
      reservedQuantity: 0,
      availableQuantity: 100,
      avgCost: 15,
      totalValue: 1500,
    },
  });

  const existingMilkBatch = await prisma.stockBatch.findFirst({
    where: {
      stockId: milkStock.id,
      batchNumber: "MILK-SEED-001",
    },
  });

  if (!existingMilkBatch) {
    const expiryDate = new Date();
    expiryDate.setDate(expiryDate.getDate() + 20);
    await prisma.stockBatch.create({
      data: {
        stockId: milkStock.id,
        batchNumber: "MILK-SEED-001",
        quantity: 100,
        costPrice: 15,
        expiryDate,
      },
    });
  }

  await prisma.stock.upsert({
    where: {
      productId_warehouseId: {
        productId: juice.id,
        warehouseId: mainWarehouse.id,
      },
    },
    update: {},
    create: {
      productId: juice.id,
      warehouseId: mainWarehouse.id,
      quantity: 80,
      reservedQuantity: 0,
      availableQuantity: 80,
      avgCost: 8,
      totalValue: 640,
    },
  });

  // 11. Upsert Customers
  console.log("Upserting customers...");
  await prisma.customer.upsert({
    where: { code: "CUST001" },
    update: {},
    create: {
      code: "CUST001",
      name: "Ahmed Hassan",
      nameAr: "أحمد حسن",
      email: "ahmed@example.com",
      phone: "01012345678",
      address: "القاهرة، مصر",
      creditLimit: 10000,
      currentBalance: 0,
      isActive: true,
    },
  });

  await prisma.customer.upsert({
    where: { code: "CUST002" },
    update: {},
    create: {
      code: "CUST002",
      name: "Fatma Ali",
      nameAr: "فاطمة علي",
      email: "fatma@example.com",
      phone: "01112345678",
      address: "الجيزة، مصر",
      creditLimit: 5000,
      currentBalance: 0,
      isActive: true,
    },
  });

  // 12. Upsert Suppliers
  console.log("Upserting suppliers...");
  await prisma.supplier.upsert({
    where: { code: "SUP001" },
    update: {},
    create: {
      code: "SUP001",
      name: "Juhayna Supplier",
      nameAr: "مورد جهينة",
      email: "supplier1@example.com",
      phone: "01212345678",
      address: "القاهرة، مصر",
      taxNumber: "123456789",
      currentBalance: 0,
      isActive: true,
    },
  });

  // 13. Seed Expense & Income Categories
  console.log("Seeding expense and income categories...");
  await findOrCreateExpenseCategory({
    name: "Utilities",
    nameAr: "المرافق",
    description: "فواتير الكهرباء والماء والغاز",
    isActive: true,
  });

  await findOrCreateExpenseCategory({
    name: "Salaries",
    nameAr: "الرواتب",
    description: "رواتب الموظفين",
    isActive: true,
  });

  await findOrCreateIncomeCategory({
    name: "Other Income",
    nameAr: "إيرادات أخرى",
    description: "إيرادات متنوعة",
    isActive: true,
  });

  // 14. Upsert System Settings (aligned with /api/settings keys)
  console.log("Upserting system settings...");
  const defaultSettings = [
    {
      key: "storeName",
      value: "Model Supermarket",
      type: "string",
      description: "اسم المتجر بالإنجليزية",
    },
    {
      key: "storeNameAr",
      value: "السوبر ماركت النموذجي",
      type: "string",
      description: "اسم المتجر بالعربية",
    },
    {
      key: "storeAddress",
      value: "القاهرة، مصر",
      type: "string",
      description: "عنوان المتجر",
    },
    {
      key: "storePhone",
      value: "01000000000",
      type: "string",
      description: "هاتف المتجر",
    },
    {
      key: "storeEmail",
      value: "info@supermarket.com",
      type: "string",
      description: "البريد الإلكتروني للمتجر",
    },
    {
      key: "taxRate",
      value: "14",
      type: "number",
      description: "نسبة الضريبة الافتراضية",
    },
    {
      key: "currency",
      value: "EGP",
      type: "string",
      description: "العملة المستخدمة",
    },
    {
      key: "currencySymbol",
      value: "ج.م",
      type: "string",
      description: "رمز العملة",
    },
    {
      key: "receiptFooter",
      value: "شكراً لتعاملكم معنا",
      type: "string",
      description: "تذييل الفاتورة",
    },
    {
      key: "lowStockThreshold",
      value: "10",
      type: "number",
      description: "حد تنبيه انخفاض المخزون",
    },
    {
      key: "enableNotifications",
      value: "true",
      type: "boolean",
      description: "تفعيل الإشعارات",
    },
    {
      key: "enableLowStockAlerts",
      value: "true",
      type: "boolean",
      description: "تفعيل تنبيهات انخفاض المخزون",
    },
    {
      key: "enableExpiryAlerts",
      value: "true",
      type: "boolean",
      description: "تفعيل تنبيهات انتهاء الصلاحية",
    },
    {
      key: "storeTaxNumber",
      value: "",
      type: "string",
      description: "الرقم الضريبي للمتجر",
    },
    {
      key: "enableQrInvoice",
      value: "true",
      type: "boolean",
      description: "تفعيل رمز QR الضريبي على الفاتورة",
    },
    {
      key: "receiptPaperWidth",
      value: "80",
      type: "string",
      description: "عرض ورق الإيصال الحراري (80 أو 58 مم)",
    },
    {
      key: "receiptAutoPrint",
      value: "true",
      type: "boolean",
      description: "الطباعة التلقائية بعد إتمام البيع",
    },
    {
      key: "receiptShowBarcode",
      value: "true",
      type: "boolean",
      description: "إظهار باركود رقم الفاتورة في الإيصال",
    },
    {
      key: "receiptShowLogoText",
      value: "أهلاً بكم",
      type: "string",
      description: "نص ترحيبي أعلى الإيصال",
    },
    {
      key: "cashDrawerCommand",
      value: "false",
      type: "boolean",
      description: "تهيئة فتح درج النقدية عند الطباعة",
    },
    {
      key: "expiryAlertDays",
      value: "30",
      type: "number",
      description: "عدد الأيام للتنبيه قبل انتهاء الصلاحية",
    },
    {
      key: "enableCreditLimitAlerts",
      value: "true",
      type: "boolean",
      description: "تنبيهات اقتراب أو تجاوز الحد الائتماني للعملاء",
    },
    {
      key: "enableCashDiscrepancyAlerts",
      value: "true",
      type: "boolean",
      description: "تنبيهات فروقات جرد الصندوق عند الإغلاق",
    },
    {
      key: "enableWeightedBarcodes",
      value: "true",
      type: "boolean",
      description: "تفعيل قراءة باركود الميزان الإلكتروني",
    },
    {
      key: "weightedBarcodePrefixes",
      value: "20,21,22,27,28,29",
      type: "string",
      description: "بادئات باركود الميزان الإلكتروني مفصولة بفاصلة",
    },
    {
      key: "weightedBarcodeCodeLength",
      value: "5",
      type: "number",
      description: "عدد خانات كود الصنف في باركود الميزان",
    },
    {
      key: "weightedBarcodeMode",
      value: "WEIGHT",
      type: "string",
      description: "طريقة قراءة القيمة في باركود الميزان (WEIGHT أو PRICE)",
    },
    {
      key: "weightedBarcodeDivisor",
      value: "1000",
      type: "number",
      description: "معامل القسمة لاستخراج الوزن أو السعر من باركود الميزان",
    },
    {
      key: "enableLoyalty",
      value: "true",
      type: "boolean",
      description: "تفعيل برنامج نقاط الولاء للعملاء",
    },
    {
      key: "loyaltySpendPerPoint",
      value: "10",
      type: "number",
      description: "مبلغ الشراء المطلوب لاكتساب نقطة ولاء واحدة",
    },
    {
      key: "loyaltyPointValue",
      value: "0.25",
      type: "number",
      description: "القيمة النقدية لكل نقطة ولاء عند الاستبدال",
    },
    {
      key: "loyaltyMinRedeemPoints",
      value: "20",
      type: "number",
      description: "الحد الأدنى من النقاط المسموح باستبداله",
    },
    {
      key: "loyaltyMaxRedeemPercent",
      value: "50",
      type: "number",
      description: "الحد الأقصى لنسبة الخصم بالنقاط من إجمالي الفاتورة",
    },
  ];

  await Promise.all(
    defaultSettings.map((setting) =>
      prisma.systemSetting.upsert({
        where: { key: setting.key },
        update: {},
        create: setting,
      })
    )
  );

  console.log("Database seed completed successfully!");
}

main()
  .catch((e) => {
    console.error("Error seeding database:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
