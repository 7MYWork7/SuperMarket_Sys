"use client";

import { useState, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import {
  ArrowRight,
  Plus,
  Trash2,
  Save,
  Package,
  Search,
} from "lucide-react";
import { formatCurrency, decimalToNumber } from "@/lib/utils";

interface Supplier {
  id: string;
  nameAr: string;
  code: string;
}

interface Warehouse {
  id: string;
  nameAr: string;
  code: string;
}

interface ProductUnitOption {
  unitId: string;
  conversionFactor: number;
  unit: { id: string; nameAr: string; abbreviationAr: string };
}

interface Product {
  id: string;
  nameAr: string;
  name: string;
  sku: string;
  costPrice: number;
  taxRate: number;
  trackExpiry?: boolean;
  unitId: string;
  unit: { id: string; nameAr: string; abbreviationAr: string };
  productUnits?: ProductUnitOption[];
}

interface RowUnitOption {
  id: string;
  nameAr: string;
  factor: number;
}

interface PurchaseItemRow {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  unitId: string;
  unitName: string;
  availableUnits: RowUnitOption[];
  baseCostPrice: number;
  quantity: number;
  unitCost: number;
  discount: number;
  taxRate: number;
  trackExpiry: boolean;
  batchNumber: string;
  expiryDate: string;
}

const PAYMENT_METHODS = [
  { value: "CASH", label: "نقدي" },
  { value: "CARD", label: "بطاقة" },
  { value: "BANK_TRANSFER", label: "تحويل بنكي" },
  { value: "CREDIT", label: "آجل" },
  { value: "MIXED", label: "مختلط" },
];

function generateRowId() {
  return Math.random().toString(36).substring(2, 10);
}

export default function NewPurchasePage() {
  const { data: session } = useSession();
  const router = useRouter();

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [productSearch, setProductSearch] = useState("");
  const [showProductDropdown, setShowProductDropdown] = useState(false);
  const [dropdownRowIndex, setDropdownRowIndex] = useState<number | null>(null);

  const [supplierId, setSupplierId] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const [items, setItems] = useState<PurchaseItemRow[]>([]);
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [amountPaid, setAmountPaid] = useState(0);
  const [shippingCost, setShippingCost] = useState(0);
  const [notes, setNotes] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!session) return;
    fetch("/api/suppliers?limit=100")
      .then((r) => r.json())
      .then((d) => setSuppliers(d.suppliers || []))
      .catch(() => toast.error("فشل في جلب الموردين"));

    fetch("/api/warehouses")
      .then((r) => r.json())
      .then((d) => setWarehouses(d.warehouses || []))
      .catch(() => toast.error("فشل في جلب المستودعات"));
  }, [session]);

  const fetchProducts = useCallback(async (search: string) => {
    if (!search || search.length < 1) {
      setProducts([]);
      return;
    }
    try {
      const res = await fetch(
        `/api/products?search=${encodeURIComponent(search)}&limit=20`
      );
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      setProducts(data.products || []);
    } catch {
      setProducts([]);
    }
  }, []);

  useEffect(() => {
    if (productSearch.length >= 1) {
      fetchProducts(productSearch);
    } else {
      setProducts([]);
    }
  }, [productSearch, fetchProducts]);

  const handleAddProduct = (product: Product, rowIndex: number) => {
    const baseCost = decimalToNumber(product.costPrice);
    const availableUnits: RowUnitOption[] = [
      { id: product.unitId, nameAr: product.unit.nameAr, factor: 1 },
      ...(product.productUnits || []).map((pu) => ({
        id: pu.unitId,
        nameAr: pu.unit.nameAr,
        factor: decimalToNumber(pu.conversionFactor) || 1,
      })),
    ];

    setItems((prev) =>
      prev.map((item, i) =>
        i === rowIndex
          ? {
              ...item,
              productId: product.id,
              productName: product.nameAr,
              sku: product.sku,
              unitId: product.unitId,
              unitName: product.unit.nameAr,
              availableUnits,
              baseCostPrice: baseCost,
              unitCost: baseCost,
              taxRate: decimalToNumber(product.taxRate),
              trackExpiry: Boolean(product.trackExpiry),
            }
          : item
      )
    );
    setProductSearch("");
    setShowProductDropdown(false);
    setDropdownRowIndex(null);
  };

  const addItemRow = () => {
    setItems((prev) => [
      ...prev,
      {
        id: generateRowId(),
        productId: "",
        productName: "",
        sku: "",
        unitId: "",
        unitName: "",
        availableUnits: [],
        baseCostPrice: 0,
        quantity: 1,
        unitCost: 0,
        discount: 0,
        taxRate: 0,
        trackExpiry: false,
        batchNumber: "",
        expiryDate: "",
      },
    ]);
  };

  const removeItemRow = (index: number) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const updateItem = (
    index: number,
    field: keyof PurchaseItemRow,
    value: string | number
  ) => {
    setItems((prev) =>
      prev.map((item, i) =>
        i === index ? { ...item, [field]: value } : item
      )
    );
  };

  const handleUnitChange = (index: number, nextUnitId: string) => {
    setItems((prev) =>
      prev.map((item, i) => {
        if (i !== index) return item;
        const chosen = item.availableUnits.find((u) => u.id === nextUnitId);
        if (!chosen) return item;
        return {
          ...item,
          unitId: chosen.id,
          unitName: chosen.nameAr,
          unitCost: Number((item.baseCostPrice * chosen.factor).toFixed(2)),
        };
      })
    );
  };

  // Calculations
  const subtotal = items.reduce(
    (sum, item) => sum + item.quantity * item.unitCost,
    0
  );
  const totalDiscount = items.reduce((sum, item) => sum + item.discount, 0);
  const totalTax = items.reduce(
    (sum, item) =>
      sum + (item.quantity * item.unitCost - item.discount) * (item.taxRate / 100),
    0
  );
  const total = subtotal - totalDiscount + totalTax + shippingCost;
  const amountDue = total - amountPaid;

  const handleSave = async () => {
    if (!supplierId) {
      toast.error("يرجى اختيار المورد");
      return;
    }
    if (!warehouseId) {
      toast.error("يرجى اختيار المستودع");
      return;
    }
    if (items.length === 0) {
      toast.error("يرجى إضافة منتج واحد على الأقل");
      return;
    }
    const invalidItem = items.find((item) => !item.productId);
    if (invalidItem) {
      toast.error("يرجى اختيار جميع المنتجات");
      return;
    }

    setIsSaving(true);
    try {
      const res = await fetch("/api/purchases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supplierId,
          warehouseId,
          items: items.map((item) => ({
            productId: item.productId,
            unitId: item.unitId,
            quantity: item.quantity,
            unitCost: item.unitCost,
            discount: item.discount,
            taxRate: item.taxRate,
            batchNumber: item.batchNumber.trim() || undefined,
            expiryDate: item.expiryDate || undefined,
          })),
          paymentMethod,
          amountPaid,
          shippingCost,
          notes,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "فشل في الحفظ");
      }

      toast.success("تم إنشاء فاتورة المشتريات بنجاح");
      router.push("/dashboard/purchases");
    } catch (error: any) {
      toast.error(error.message || "فشل في إنشاء فاتورة المشتريات");
    } finally {
      setIsSaving(false);
    }
  };

  if (!session) {
    return (
      <div className="flex items-center justify-center py-16">
        <p className="text-muted-foreground">جاري التحميل...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link
            href="/dashboard/purchases"
            className="p-2 border rounded-lg hover:bg-muted transition-colors"
          >
            <ArrowRight className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-foreground">
              إضافة مشتريات جديدة
            </h1>
            <p className="text-muted-foreground">
              إنشاء فاتورة مشتريات وتسجيل التشغيلات وتواريخ الصلاحية
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/dashboard/purchases"
            className="px-4 py-2 border rounded-lg hover:bg-muted transition-colors"
          >
            إلغاء
          </Link>
          <button
            onClick={handleSave}
            disabled={isSaving}
            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {isSaving ? "جاري الحفظ..." : "حفظ الفاتورة"}
          </button>
        </div>
      </div>

      {/* Supplier & Warehouse */}
      <div className="bg-card rounded-xl p-6 shadow-sm">
        <h3 className="font-semibold mb-4">معلومات الفاتورة</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">المورد *</label>
            <select
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <option value="">اختر المورد</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nameAr} ({s.code})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">
              المستودع *
            </label>
            <select
              value={warehouseId}
              onChange={(e) => setWarehouseId(e.target.value)}
              className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <option value="">اختر المستودع</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.nameAr} ({w.code})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Items */}
      <div className="bg-card rounded-xl shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b flex items-center justify-between">
          <h3 className="font-semibold flex items-center gap-2">
            <Package className="w-4 h-4" />
            المنتجات
          </h3>
          <button
            onClick={addItemRow}
            className="flex items-center gap-2 px-3 py-1.5 bg-primary text-primary-foreground rounded-lg text-sm hover:bg-primary/90 transition-colors"
          >
            <Plus className="w-4 h-4" />
            إضافة منتج
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-muted">
              <tr>
                <th className="px-3 py-3 text-right text-sm font-semibold">#</th>
                <th className="px-3 py-3 text-right text-sm font-semibold">
                  المنتج
                </th>
                <th className="px-3 py-3 text-right text-sm font-semibold">
                  الوحدة
                </th>
                <th className="px-3 py-3 text-right text-sm font-semibold">
                  الكمية
                </th>
                <th className="px-3 py-3 text-right text-sm font-semibold">
                  سعر الوحدة
                </th>
                <th className="px-3 py-3 text-right text-sm font-semibold">
                  الخصم
                </th>
                <th className="px-3 py-3 text-right text-sm font-semibold">
                  الضريبة %
                </th>
                <th className="px-3 py-3 text-right text-sm font-semibold">
                  رقم التشغيلة
                </th>
                <th className="px-3 py-3 text-right text-sm font-semibold">
                  تاريخ الصلاحية
                </th>
                <th className="px-3 py-3 text-right text-sm font-semibold">
                  الإجمالي
                </th>
                <th className="px-3 py-3 text-right text-sm font-semibold"></th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td
                    colSpan={11}
                    className="px-4 py-8 text-center text-muted-foreground"
                  >
                    لم تتم إضافة منتجات بعد. اضغط &quot;إضافة منتج&quot; للبدء
                  </td>
                </tr>
              ) : (
                items.map((item, index) => {
                  const lineTotal =
                    item.quantity * item.unitCost -
                    item.discount +
                    (item.quantity * item.unitCost - item.discount) *
                      (item.taxRate / 100);

                  return (
                    <tr
                      key={item.id}
                      className="border-t hover:bg-muted/50 transition-colors"
                    >
                      <td className="px-3 py-3 text-sm text-muted-foreground">
                        {index + 1}
                      </td>
                      <td className="px-3 py-3 relative min-w-[200px]">
                        {item.productId ? (
                          <div>
                            <p className="font-medium text-sm">
                              {item.productName}
                              {item.trackExpiry && (
                                <span className="mr-1.5 text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                                  صلاحية
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {item.sku}
                            </p>
                          </div>
                        ) : (
                          <div className="relative">
                            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                            <input
                              type="text"
                              placeholder="بحث عن منتج..."
                              value={
                                dropdownRowIndex === index ? productSearch : ""
                              }
                              onFocus={() => {
                                setDropdownRowIndex(index);
                                setShowProductDropdown(true);
                              }}
                              onChange={(e) => {
                                setProductSearch(e.target.value);
                                setShowProductDropdown(true);
                              }}
                              className="w-full pr-9 pl-3 py-1.5 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                            />
                            {showProductDropdown &&
                              dropdownRowIndex === index &&
                              products.length > 0 && (
                                <div className="absolute z-50 top-full mt-1 w-80 bg-card border rounded-lg shadow-lg max-h-60 overflow-y-auto">
                                  {products.map((p) => (
                                    <button
                                      key={p.id}
                                      type="button"
                                      onClick={() => handleAddProduct(p, index)}
                                      className="w-full text-right px-4 py-2 hover:bg-muted transition-colors"
                                    >
                                      <p className="text-sm font-medium">
                                        {p.nameAr}
                                      </p>
                                      <p className="text-xs text-muted-foreground">
                                        {p.sku} | {p.unit.nameAr}
                                      </p>
                                    </button>
                                  ))}
                                </div>
                              )}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-sm">
                        {item.availableUnits.length > 1 ? (
                          <select
                            value={item.unitId}
                            onChange={(e) =>
                              handleUnitChange(index, e.target.value)
                            }
                            className="px-2 py-1.5 border rounded-lg text-sm"
                          >
                            {item.availableUnits.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.nameAr}
                              </option>
                            ))}
                          </select>
                        ) : (
                          item.unitName || "-"
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <input
                          type="number"
                          min="0"
                          step="0.001"
                          value={item.quantity}
                          onChange={(e) =>
                            updateItem(
                              index,
                              "quantity",
                              parseFloat(e.target.value) || 0
                            )
                          }
                          className="w-20 px-2 py-1.5 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                        />
                      </td>
                      <td className="px-3 py-3">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.unitCost}
                          onChange={(e) =>
                            updateItem(
                              index,
                              "unitCost",
                              parseFloat(e.target.value) || 0
                            )
                          }
                          className="w-24 px-2 py-1.5 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                        />
                      </td>
                      <td className="px-3 py-3">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.discount}
                          onChange={(e) =>
                            updateItem(
                              index,
                              "discount",
                              parseFloat(e.target.value) || 0
                            )
                          }
                          className="w-20 px-2 py-1.5 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                        />
                      </td>
                      <td className="px-3 py-3">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.01"
                          value={item.taxRate}
                          onChange={(e) =>
                            updateItem(
                              index,
                              "taxRate",
                              parseFloat(e.target.value) || 0
                            )
                          }
                          className="w-16 px-2 py-1.5 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                        />
                      </td>
                      <td className="px-3 py-3">
                        <input
                          type="text"
                          value={item.batchNumber}
                          onChange={(e) =>
                            updateItem(index, "batchNumber", e.target.value)
                          }
                          placeholder="تلقائي"
                          className="w-28 px-2 py-1.5 border rounded-lg text-xs font-mono"
                        />
                      </td>
                      <td className="px-3 py-3">
                        <input
                          type="date"
                          value={item.expiryDate}
                          onChange={(e) =>
                            updateItem(index, "expiryDate", e.target.value)
                          }
                          className={`px-2 py-1.5 border rounded-lg text-xs ${
                            item.trackExpiry && !item.expiryDate
                              ? "border-amber-400 bg-amber-50/40"
                              : ""
                          }`}
                        />
                      </td>
                      <td className="px-3 py-3 font-medium text-sm">
                        {formatCurrency(lineTotal)}
                      </td>
                      <td className="px-3 py-3">
                        <button
                          onClick={() => removeItemRow(index)}
                          className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Summary & Payment */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Summary */}
        <div className="bg-card rounded-xl p-6 shadow-sm">
          <h3 className="font-semibold mb-4">ملخص الفاتورة</h3>
          <div className="space-y-3">
            <div className="flex justify-between">
              <span className="text-muted-foreground">المجموع الفرعي:</span>
              <span>{formatCurrency(subtotal)}</span>
            </div>
            {totalDiscount > 0 && (
              <div className="flex justify-between text-green-600">
                <span>الخصم:</span>
                <span>-{formatCurrency(totalDiscount)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-muted-foreground">الضريبة:</span>
              <span>{formatCurrency(totalTax)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">مصاريف الشحن:</span>
              <input
                type="number"
                min="0"
                step="0.01"
                value={shippingCost}
                onChange={(e) =>
                  setShippingCost(parseFloat(e.target.value) || 0)
                }
                className="w-28 px-2 py-1 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
            <div className="flex justify-between font-bold text-lg border-t pt-3">
              <span>الإجمالي:</span>
              <span>{formatCurrency(total)}</span>
            </div>
          </div>
        </div>

        {/* Payment */}
        <div className="bg-card rounded-xl p-6 shadow-sm">
          <h3 className="font-semibold mb-4">معلومات الدفع</h3>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">
                طريقة الدفع
              </label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">
                المبلغ المدفوع
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={amountPaid}
                onChange={(e) =>
                  setAmountPaid(parseFloat(e.target.value) || 0)
                }
                className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
            <div className="flex justify-between p-3 bg-muted rounded-lg">
              <span className="font-medium">المبلغ المتبقي:</span>
              <span
                className={`font-bold ${
                  amountDue > 0 ? "text-red-600" : "text-green-600"
                }`}
              >
                {formatCurrency(amountDue > 0 ? amountDue : 0)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Notes */}
      <div className="bg-card rounded-xl p-6 shadow-sm">
        <h3 className="font-semibold mb-2">ملاحظات</h3>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          placeholder="أضف ملاحظات..."
          className="w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary resize-none"
        />
      </div>
    </div>
  );
}
