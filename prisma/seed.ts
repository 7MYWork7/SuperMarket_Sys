console.log('🌱 Starting seed...')

import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("Starting database seed...");

  // Create Permissions
  console.log("Creating permissions...");
  const permissions = await Promise.all([
    // Products
    prisma.permission.create({
      data: {
        resource: "products",
        action: "create",
        description: "إنشاء منتج جديد",
      },
    }),
    prisma.permission.create({
      data: { resource: "products", action: "read", description: "عرض المنتجات" },
    }),
    prisma.permission.create({
      data: {
        resource: "products",
        action: "update",
        description: "تعديل المنتجات",
      },
    }),
    prisma.permission.create({
      data: {
        resource: "products",
        action: "delete",
        description: "حذف المنتجات",
      },
    }),

    // Sales
    prisma.permission.create({
      data: { resource: "sales", action: "create", description: "إنشاء مبيعات" },
    }),
    prisma.permission.create({
      data: { resource: "sales", action: "read", description: "عرض المبيعات" },
    }),
    prisma.permission.create({
      data: {
        resource: "sales",
        action: "update",
        description: "تعديل المبيعات",
      },
    }),
    prisma.permission.create({
      data: { resource: "sales", action: "delete", description: "حذف المبيعات" },
    }),

    // Purchases
    prisma.permission.create({
      data: {
        resource: "purchases",
        action: "create",
        description: "إنشاء مشتريات",
      },
    }),
    prisma.permission.create({
      data: {
        resource: "purchases",
        action: "read",
        description: "عرض المشتريات",
      },
    }),
    prisma.permission.create({
      data: {
        resource: "purchases",
        action: "update",
        description: "تعديل المشتريات",
      },
    }),
    prisma.permission.create({
      data: {
        resource: "purchases",
        action: "delete",
        description: "حذف المشتريات",
      },
    }),

    // Customers
    prisma.permission.create({
      data: {
        resource: "customers",
        action: "create",
        description: "إنشاء عملاء",
      },
    }),
    prisma.permission.create({
      data: { resource: "customers", action: "read", description: "عرض العملاء" },
    }),
    prisma.permission.create({
      data: {
        resource: "customers",
        action: "update",
        description: "تعديل العملاء",
      },
    }),
    prisma.permission.create({
      data: {
        resource: "customers",
        action: "delete",
        description: "حذف العملاء",
      },
    }),

    // Reports
    prisma.permission.create({
      data: { resource: "reports", action: "read", description: "عرض التقارير" },
    }),
    prisma.permission.create({
      data: {
        resource: "reports",
        action: "export",
        description: "تصدير التقارير",
      },
    }),

    // Settings
    prisma.permission.create({
      data: {
        resource: "settings",
        action: "read",
        description: "عرض الإعدادات",
      },
    }),
    prisma.permission.create({
      data: {
        resource: "settings",
        action: "update",
        description: "تعديل الإعدادات",
      },
    }),

    // Users
    prisma.permission.create({
      data: {
        resource: "users",
        action: "create",
        description: "إنشاء مستخدمين",
      },
    }),
    prisma.permission.create({
      data: {
        resource: "users",
        action: "read",
        description: "عرض المستخدمين",
      },
    }),
    prisma.permission.create({
      data: {
        resource: "users",
        action: "update",
        description: "تعديل المستخدمين",
      },
    }),
    prisma.permission.create({
      data: {
        resource: "users",
        action: "delete",
        description: "حذف المستخدمين",
      },
    }),
  ]);

  // Create Roles
  console.log("Creating roles...");
  const adminRole = await prisma.role.create({
    data: {
      name: "Admin",
      nameAr: "مدير النظام",
      description: "صلاحيات كاملة على النظام",
      isSystem: true,
    },
  });

  const cashierRole = await prisma.role.create({
    data: {
      name: "Cashier",
      nameAr: "كاشير",
      description: "صلاحيات نقطة البيع",
      isSystem: true,
    },
  });

  const managerRole = await prisma.role.create({
    data: {
      name: "Manager",
      nameAr: "مدير",
      description: "صلاحيات إدارية",
      isSystem: true,
    },
  });

  // Assign all permissions to Admin
  console.log("Assigning permissions to roles...");
  await Promise.all(
    permissions.map((permission) =>
      prisma.rolePermission.create({
        data: {
          roleId: adminRole.id,
          permissionId: permission.id,
        },
      })
    )
  );

  // Assign limited permissions to Cashier
// ✅ الكود الصحيح:
  const cashierPermissions = permissions.filter(
    (p) =>
      (p.resource === "sales" && ["create", "read"].includes(p.action)) ||
      (p.resource === "products" && p.action === "read") ||
      (p.resource === "customers" && ["create", "read"].includes(p.action))
  );

  await Promise.all(
    cashierPermissions.map((permission) =>
      prisma.rolePermission.create({
        data: {
          roleId: cashierRole.id,
          permissionId: permission.id,
        },
      })
    )
  );

  // Create Users
  console.log("Creating users...");
  const adminPassword = await bcrypt.hash("admin123", 10);
  const cashierPassword = await bcrypt.hash("cashier123", 10);

  await prisma.user.create({
    data: {
      username: "admin",
      email: "admin@supermarket.com",
      passwordHash: adminPassword,
      fullName: "مدير النظام",
      phone: "01000000000",
      roleId: adminRole.id,
      isActive: true,
    },
  });

  await prisma.user.create({
    data: {
      username: "cashier",
      email: "cashier@supermarket.com",
      passwordHash: cashierPassword,
      fullName: "كاشير المبيعات",
      phone: "01100000000",
      roleId: cashierRole.id,
      isActive: true,
    },
  });

  // Create Units
  console.log("Creating units...");
  const pieceUnit = await prisma.unit.create({
    data: {
      name: "Piece",
      nameAr: "قطعة",
      abbreviation: "PC",
      abbreviationAr: "ق",
      baseUnit: true,
      conversionRate: 1,
    },
  });

  const kgUnit = await prisma.unit.create({
    data: {
      name: "Kilogram",
      nameAr: "كيلوجرام",
      abbreviation: "KG",
      abbreviationAr: "كجم",
      baseUnit: false,
      conversionRate: 1,
    },
  });

  const boxUnit = await prisma.unit.create({
    data: {
      name: "Box",
      nameAr: "صندوق",
      abbreviation: "BOX",
      abbreviationAr: "صندوق",
      baseUnit: false,
      conversionRate: 12,
    },
  });

  // Create Categories
  console.log("Creating categories...");
  const foodCategory = await prisma.category.create({
    data: {
      name: "Food",
      nameAr: "مواد غذائية",
      description: "جميع المنتجات الغذائية",
      isActive: true,
    },
  });

  const beveragesCategory = await prisma.category.create({
    data: {
      name: "Beverages",
      nameAr: "مشروبات",
      description: "مشروبات مختلفة",
      isActive: true,
    },
  });

  const dairyCategory = await prisma.category.create({
    data: {
      name: "Dairy",
      nameAr: "ألبان",
      description: "منتجات الألبان",
      parentId: foodCategory.id,
      isActive: true,
    },
  });

  // Create Brands
  console.log("Creating brands...");
  const juhaynaBrand = await prisma.brand.create({
    data: {
      name: "Juhayna",
      nameAr: "جهينة",
      description: "منتجات جهينة",
      isActive: true,
    },
  });

  const nestleBrand = await prisma.brand.create({
    data: {
      name: "Nestle",
      nameAr: "نستله",
      description: "منتجات نستله",
      isActive: true,
    },
  });

  // Create Warehouse
  console.log("Creating warehouse...");
  const mainWarehouse = await prisma.warehouse.create({
    data: {
      name: "Main Warehouse",
      nameAr: "المستودع الرئيسي",
      code: "WH001",
      address: "القاهرة، مصر",
      phone: "01234567890",
      isActive: true,
      isDefault: true,
    },
  });

  // Create Products
  console.log("Creating products...");
  const milk = await prisma.product.create({
    data: {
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
      reorderLevel: 50,
      reorderQuantity: 100,
      taxRate: 14,
      isActive: true,
    },
  });

  const juice = await prisma.product.create({
    data: {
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

  // Create initial stock
  console.log("Creating initial stock...");
  await prisma.stock.create({
    data: {
      productId: milk.id,
      warehouseId: mainWarehouse.id,
      quantity: 100,
      reservedQuantity: 0,
      availableQuantity: 100,
      avgCost: 15,
      totalValue: 1500,
    },
  });

  await prisma.stock.create({
    data: {
      productId: juice.id,
      warehouseId: mainWarehouse.id,
      quantity: 80,
      reservedQuantity: 0,
      availableQuantity: 80,
      avgCost: 8,
      totalValue: 640,
    },
  });

  // Create Customers
  console.log("Creating customers...");
  await prisma.customer.create({
    data: {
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

  await prisma.customer.create({
    data: {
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

  // Create Suppliers
  console.log("Creating suppliers...");
  await prisma.supplier.create({
    data: {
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

  // Create Expense Categories
  console.log("Creating expense categories...");
  await prisma.expenseCategory.create({
    data: {
      name: "Utilities",
      nameAr: "المرافق",
      description: "فواتير الكهرباء والماء والغاز",
      isActive: true,
    },
  });

  await prisma.expenseCategory.create({
    data: {
      name: "Salaries",
      nameAr: "الرواتب",
      description: "رواتب الموظفين",
      isActive: true,
    },
  });

  // Create Income Categories
  console.log("Creating income categories...");
  await prisma.incomeCategory.create({
    data: {
      name: "Other Income",
      nameAr: "إيرادات أخرى",
      description: "إيرادات متنوعة",
      isActive: true,
    },
  });

  // Create System Settings
  console.log("Creating system settings...");
  await prisma.systemSetting.create({
    data: {
      key: "company_name",
      value: "السوبر ماركت النموذجي",
      type: "string",
      description: "اسم الشركة",
    },
  });

  await prisma.systemSetting.create({
    data: {
      key: "tax_rate",
      value: "14",
      type: "number",
      description: "نسبة الضريبة الافتراضية",
    },
  });

  await prisma.systemSetting.create({
    data: {
      key: "currency",
      value: "EGP",
      type: "string",
      description: "العملة المستخدمة",
    },
  });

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
