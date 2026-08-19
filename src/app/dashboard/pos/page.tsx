"use client";

import { useState, useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import {
  Search,
  Barcode,
  ShoppingCart,
  Trash2,
  Plus,
  Minus,
  User,
  CreditCard,
  DollarSign,
  Printer,
  Save,
  X,
  PauseCircle,
  PlayCircle,
  Package,
  Warehouse,
} from "lucide-react";
import { formatCurrency, formatNumber, calculateTax, formatDateTime } from "@/lib/utils";

interface CartItem {
  id: string;
  productId: string;
  name: string;
  nameAr: string;
  barcode?: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  discountPercent: number;
  taxRate: number;
  taxAmount: number;
  total: number;
  costPrice: number;
  unitId: string;
  isDecimal: boolean;
}

interface Customer {
  id: string;
  code: string;
  name: string;
  nameAr: string;
  phone?: string;
  creditLimit: number;
  currentBalance: number;
}

// Payment method type
interface PaymentMethodAmount {
  method: "CASH" | "CARD" | "CREDIT";
  amount: number;
}

// Receipt data for printing
type ReceiptData = {
  invoiceNumber: string;
  items: CartItem[];
  subtotal: number;
  discount: number;
  taxAmount: number;
  total: number;
  customer?: Customer | null;
  paymentMethod: string;
  amountPaid: number;
  change: number;
  userFullName?: string;
};

// Print receipt function using HTML (supports Arabic)
const printReceipt = (sale: ReceiptData, storeSettings: Record<string, string>) => {
  const paymentMethodAr: Record<string, string> = {
    CASH: "نقدي",
    CARD: "بطاقة",
    BANK_TRANSFER: "تحويل بنكي",
    CREDIT: "آجل",
    MIXED: "مختلط",
  };

  const itemsHtml = sale.items
    .map(
      (item) => `
    <tr>
      <td style="padding:4px 0;text-align:right">${item.nameAr}</td>
      <td style="padding:4px 0;text-align:center">${item.isDecimal ? formatNumber(item.quantity, 2) : formatNumber(item.quantity, 0)}</td>
      <td style="padding:4px 0;text-align:center">${formatCurrency(item.unitPrice)}</td>
      <td style="padding:4px 0;text-align:left">${formatCurrency(item.total)}</td>
    </tr>`
    )
    .join("");

  const storeNameAr = storeSettings.storeNameAr || "سوبر ماركت";
  const storeAddress = storeSettings.storeAddress || "";
  const storePhone = storeSettings.storePhone || "";
  const receiptFooter = storeSettings.receiptFooter || "شكراً على تسوقك معنا";

  const html = `
<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="UTF-8">
  <title>فاتورة - ${sale.invoiceNumber}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'Cairo', 'Segoe UI', Tahoma, Arial, sans-serif; width: 80mm; margin: 0 auto; padding: 10mm; font-size: 12px; direction: rtl; }
    .header { text-align: center; border-bottom: 2px dashed #333; padding-bottom: 10px; margin-bottom: 10px; }
    .header h1 { font-size: 18px; margin-bottom: 4px; }
    .header p { font-size: 11px; color: #666; }
    .info { margin-bottom: 10px; font-size: 11px; }
    .info p { margin-bottom: 3px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
    th { border-bottom: 1px solid #333; padding: 4px 0; font-size: 11px; text-align: right; }
    td { font-size: 11px; }
    .summary { border-top: 1px dashed #333; padding-top: 8px; margin-top: 8px; }
    .summary-row { display: flex; justify-content: space-between; margin-bottom: 3px; font-size: 11px; }
    .summary-row.total { font-weight: bold; font-size: 13px; border-top: 1px solid #333; padding-top: 5px; margin-top: 5px; }
    .footer { text-align: center; border-top: 2px dashed #333; padding-top: 10px; margin-top: 15px; font-size: 10px; color: #666; }
    @media print { body { padding: 5mm; } }
  </style>
</head>
<body>
  <div class="header">
    <h1>${storeNameAr}</h1>
    ${storeAddress ? `<p>${storeAddress}</p>` : ""}
    ${storePhone ? `<p>هاتف: ${storePhone}</p>` : ""}
  </div>

  <div class="info">
    <p><strong>رقم الفاتورة:</strong> ${sale.invoiceNumber}</p>
    <p><strong>التاريخ:</strong> ${formatDateTime(new Date())}</p>
    <p><strong>الموظف:</strong> ${sale.userFullName || "غير المعروف"}</p>
    ${sale.customer ? `<p><strong>العميل:</strong> ${sale.customer.nameAr}</p>` : `<p><strong>العميل:</strong> عميل نقدي</p>`}
  </div>

  <table>
    <thead>
      <tr>
        <th style="text-align:right">المنتج</th>
        <th style="text-align:center">الكمية</th>
        <th style="text-align:center">السعر</th>
        <th style="text-align:left">الإجمالي</th>
      </tr>
    </thead>
    <tbody>
      ${itemsHtml}
    </tbody>
  </table>

  <div class="summary">
    <div class="summary-row">
      <span>المجموع الفرعي:</span>
      <span>${formatCurrency(sale.subtotal)}</span>
    </div>
    ${sale.discount > 0 ? `
    <div class="summary-row">
      <span>الخصم:</span>
      <span>-${formatCurrency(sale.discount)}</span>
    </div>` : ""}
    <div class="summary-row">
      <span>الضريبة:</span>
      <span>${formatCurrency(sale.taxAmount)}</span>
    </div>
    <div class="summary-row total">
      <span>الإجمالي:</span>
      <span>${formatCurrency(sale.total)}</span>
    </div>
    <div class="summary-row">
      <span>طريقة الدفع:</span>
      <span>${paymentMethodAr[sale.paymentMethod] || sale.paymentMethod}</span>
    </div>
    ${sale.paymentMethod !== "CREDIT" ? `
    <div class="summary-row">
      <span>المبلغ المدفوع:</span>
      <span>${formatCurrency(sale.amountPaid)}</span>
    </div>
    ${sale.change > 0 ? `
    <div class="summary-row">
      <span>الباقي:</span>
      <span>${formatCurrency(sale.change)}</span>
    </div>` : ""}` : ""}
  </div>

  <div class="footer">
    <p>${receiptFooter}</p>
    <p>-------------------</p>
  </div>

  <script>window.onload = function() { window.print(); }</script>
</body>
</html>`;

  const printWindow = window.open("", "_blank");
  if (printWindow) {
    printWindow.document.write(html);
    printWindow.document.close();
    toast.success("تم فتح الفاتورة في نافذة جديدة للطباعة");
  }
};

export default function POSPage() {
  const { data: session } = useSession();
  const [cart, setCart] = useState<CartItem[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [barcodeInput, setBarcodeInput] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodAmount[]>([
    { method: "CASH", amount: 0 },
  ]);
  const [showCustomerDialog, setShowCustomerDialog] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [heldCarts, setHeldCarts] = useState<Map<string, { cart: CartItem[]; customer: Customer | null; paymentMethods: PaymentMethodAmount[] }>>(new Map());
  const [showHeldCarts, setShowHeldCarts] = useState(false);

  // Quick product add state
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [newBarcode, setNewBarcode] = useState("");
  const [quickAddForm, setQuickAddForm] = useState({
    nameAr: "",
    name: "",
    sellingPrice: 0,
    costPrice: 0,
    categoryId: "",
    unitId: "",
    taxRate: 0,
  });
  const [categories, setCategories] = useState<any[]>([]);
  const [units, setUnits] = useState<any[]>([]);
  const [isCreatingProduct, setIsCreatingProduct] = useState(false);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>("");
  const [settings, setSettings] = useState<Record<string, string>>({});

  const barcodeInputRef = useRef<HTMLInputElement>(null);

  // Calculate totals
  const subtotal = cart.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  const totalDiscount = cart.reduce((sum, item) => sum + item.discount, 0);
  const totalTax = cart.reduce((sum, item) => sum + item.taxAmount, 0);
  const grandTotal = subtotal - totalDiscount + totalTax;
  
  // Calculate total paid from all payment methods
  const totalPaid = paymentMethods.reduce((sum, pm) => sum + pm.amount, 0);
  const change = totalPaid - grandTotal;
  
  // Check if using credit
  const hasCredit = paymentMethods.some((pm) => pm.method === "CREDIT");
  const creditAmount = paymentMethods.find((pm) => pm.method === "CREDIT")?.amount || 0;

  // Focus barcode input on mount
  useEffect(() => {
    barcodeInputRef.current?.focus();
  }, []);

  // Fetch categories and units for quick add
  useEffect(() => {
    if (showQuickAdd) {
      fetch("/api/categories")
        .then((res) => res.json())
        .then((data) => setCategories(data.categories || []))
        .catch(() => {});
      fetch("/api/units")
        .then((res) => res.json())
        .then((data) => setUnits(data.units || []))
        .catch(() => {});
    }
  }, [showQuickAdd]);

  // Fetch warehouses on mount
  useEffect(() => {
    fetch("/api/warehouses")
      .then((res) => res.json())
      .then((data) => {
        const list = data.warehouses || [];
        setWarehouses(list);
        const defaultWh = list.find((w: any) => w.isDefault);
        if (defaultWh) setSelectedWarehouseId(defaultWh.id);
        else if (list.length > 0) setSelectedWarehouseId(list[0].id);
      })
      .catch(() => {});
  }, []);

  // Fetch system settings for receipt
  useEffect(() => {
    fetch("/api/settings")
      .then((res) => res.json())
      .then((data) => setSettings(data.settings || {}))
      .catch(() => {});
  }, []);

  // Handle barcode scan
  const handleBarcodeSearch = async () => {
    if (!barcodeInput.trim()) return;

    try {
      const response = await fetch(
        `/api/products/search?barcode=${encodeURIComponent(barcodeInput)}`
      );

      if (!response.ok) {
        setNewBarcode(barcodeInput);
        setShowQuickAdd(true);
        setBarcodeInput("");
        return;
      }

      const product = await response.json();
      addToCart(product);
      setBarcodeInput("");
      barcodeInputRef.current?.focus();
    } catch (error) {
      toast.error("حدث خطأ في البحث عن المنتج");
    }
  };

  // Quick add product from barcode
  const handleQuickAddProduct = async () => {
    if (!quickAddForm.nameAr || !quickAddForm.sellingPrice || !quickAddForm.categoryId || !quickAddForm.unitId) {
      toast.error("يرجى ملء جميع الحقول المطلوبة");
      return;
    }

    setIsCreatingProduct(true);
    try {
      const sku = `SKU-${Date.now()}`;
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: quickAddForm.name || quickAddForm.nameAr,
          nameAr: quickAddForm.nameAr,
          sku,
          barcode: newBarcode,
          categoryId: quickAddForm.categoryId,
          unitId: quickAddForm.unitId,
          costPrice: quickAddForm.costPrice || 0,
          sellingPrice: quickAddForm.sellingPrice,
          taxRate: quickAddForm.taxRate,
          trackInventory: true,
          reorderLevel: 0,
          reorderQuantity: 0,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "فشل في إنشاء المنتج");
      }

      const product = await res.json();
      addToCart(product);
      toast.success("تم إنشاء المنتج وإضافته للسلة");
      setShowQuickAdd(false);
      setQuickAddForm({ nameAr: "", name: "", sellingPrice: 0, costPrice: 0, categoryId: "", unitId: "", taxRate: 0 });
      setNewBarcode("");
      barcodeInputRef.current?.focus();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "فشل في إنشاء المنتج");
    } finally {
      setIsCreatingProduct(false);
    }
  };

  // Add product to cart
  const addToCart = (product: any) => {
    const existingItem = cart.find((item) => item.productId === product.id);

    if (existingItem) {
      updateQuantity(existingItem.id, existingItem.quantity + 1);
      toast.success("تم تحديث الكمية");
    } else {
      const unitPrice = Number(product.sellingPrice);
      const taxRate = Number(product.taxRate);
      const quantity = 1;

      const itemTotal = quantity * unitPrice;
      const taxAmount = calculateTax(itemTotal, taxRate);

      const newItem: CartItem = {
        id: `cart-${Date.now()}-${Math.random()}`,
        productId: product.id,
        name: product.name,
        nameAr: product.nameAr,
        barcode: product.barcode,
        quantity,
        unitPrice,
        discount: 0,
        discountPercent: 0,
        taxRate,
        taxAmount,
        total: itemTotal + taxAmount,
        costPrice: Number(product.costPrice),
        unitId: product.unitId,
        isDecimal: product.unit?.isDecimal || false,
      };

      setCart([...cart, newItem]);
      toast.success("تم إضافة المنتج للسلة");
    }
  };

  // Update item quantity
  const updateQuantity = (itemId: string, newQuantity: number) => {
    if (newQuantity <= 0) {
      removeFromCart(itemId);
      return;
    }

    setCart(
      cart.map((item) => {
        if (item.id === itemId) {
          const itemSubtotal = newQuantity * item.unitPrice;
          const discount = (itemSubtotal * item.discountPercent) / 100;
          const afterDiscount = itemSubtotal - discount;
          const taxAmount = calculateTax(afterDiscount, item.taxRate);

          return {
            ...item,
            quantity: newQuantity,
            discount,
            taxAmount,
            total: afterDiscount + taxAmount,
          };
        }
        return item;
      })
    );
  };

  // Remove item from cart
  const removeFromCart = (itemId: string) => {
    setCart(cart.filter((item) => item.id !== itemId));
    toast.info("تم حذف المنتج من السلة");
  };

  // Apply discount to item
  const applyItemDiscount = (itemId: string, discountPercent: number) => {
    setCart(
      cart.map((item) => {
        if (item.id === itemId) {
          const itemSubtotal = item.quantity * item.unitPrice;
          const discount = (itemSubtotal * discountPercent) / 100;
          const afterDiscount = itemSubtotal - discount;
          const taxAmount = calculateTax(afterDiscount, item.taxRate);

          return {
            ...item,
            discountPercent,
            discount,
            taxAmount,
            total: afterDiscount + taxAmount,
          };
        }
        return item;
      })
    );
  };

  // Clear cart
  const clearCart = () => {
    if (cart.length === 0) return;

    if (confirm("هل تريد حذف جميع المنتجات من السلة؟")) {
      setCart([]);
      setSelectedCustomer(null);
      setPaymentMethods([{ method: "CASH", amount: 0 }]);
      toast.info("تم إفراغ السلة");
    }
  };

  // Hold current cart
  const holdCart = () => {
    if (cart.length === 0) {
      toast.error("السلة فارغة - لا يمكن ارتجاعها");
      return;
    }

    const holdId = `HOLD-${Date.now()}`;
    const heldCartData = {
      cart,
      customer: selectedCustomer,
      paymentMethods,
    };

    // Save to localStorage
    try {
      const allHeld = JSON.parse(localStorage.getItem("heldCarts") || "{}");
      allHeld[holdId] = heldCartData;
      localStorage.setItem("heldCarts", JSON.stringify(allHeld));

      // Update state
      setHeldCarts(new Map(Object.entries(allHeld)));
      
      // Clear current cart
      setCart([]);
      setSelectedCustomer(null);
      setPaymentMethods([{ method: "CASH", amount: 0 }]);
      
      toast.success(`تم ارتجاع السلة - رقم: ${holdId}`);
    } catch (error) {
      toast.error("فشل حفظ السلة المؤجلة");
      console.error("Error saving held cart:", error);
    }
  };

  // Resume a held cart
  const resumeCart = (holdId: string) => {
    try {
      const allHeld = JSON.parse(localStorage.getItem("heldCarts") || "{}");
      const heldData = allHeld[holdId];

      if (heldData) {
        // Set current cart to held data
        setCart(heldData.cart);
        setSelectedCustomer(heldData.customer);
        setPaymentMethods(heldData.paymentMethods || [{ method: "CASH", amount: 0 }]);
        
        // Remove from localStorage and state
        delete allHeld[holdId];
        localStorage.setItem("heldCarts", JSON.stringify(allHeld));
        setHeldCarts(new Map(Object.entries(allHeld)));
        setShowHeldCarts(false);
        
        toast.success(`تم استعادة السلة: ${holdId}`);
      }
    } catch (error) {
      toast.error("فشل استعادة السلة المؤجلة");
      console.error("Error resuming held cart:", error);
    }
  };

  // Delete a held cart
  const deleteHeldCart = (holdId: string) => {
    if (confirm("هل تريد حذف هذه السلة المؤجلة؟")) {
      try {
        const allHeld = JSON.parse(localStorage.getItem("heldCarts") || "{}");
        delete allHeld[holdId];
        localStorage.setItem("heldCarts", JSON.stringify(allHeld));
        setHeldCarts(new Map(Object.entries(allHeld)));
        toast.info(`تم حذف السلة المؤجلة: ${holdId}`);
      } catch (error) {
        toast.error("فشل حذف السلة المؤجلة");
        console.error("Error deleting held cart:", error);
      }
    }
  };

  // Load held carts from localStorage on mount
  useEffect(() => {
    try {
      const allHeld = JSON.parse(localStorage.getItem("heldCarts") || "{}");
      setHeldCarts(new Map(Object.entries(allHeld)));
    } catch (error) {
      console.error("Error loading held carts:", error);
    }
  }, []);

  // Process sale
  const processSale = async () => {
    if (cart.length === 0) {
      toast.error("السلة فارغة");
      return;
    }

    // Check if total paid is less than grand total (for non-credit payments)
    const nonCreditPaid = paymentMethods
      .filter((pm) => pm.method !== "CREDIT")
      .reduce((sum, pm) => sum + pm.amount, 0);
    
    if (nonCreditPaid < grandTotal && !hasCredit) {
      toast.error("المبلغ المدفوع أقل من الإجمالي");
      return;
    }

    // Check if credit is used without customer
    if (hasCredit && !selectedCustomer) {
      toast.error("يرجى اختيار عميل للبيع الآجل");
      return;
    }

    // Check credit limit if applicable
    if (hasCredit && selectedCustomer) {
      const totalDue = grandTotal - nonCreditPaid;
      if (selectedCustomer.currentBalance + totalDue > selectedCustomer.creditLimit) {
        toast.error("تجاوز الحد الائتماني للعميل");
        return;
      }
    }

    setIsProcessing(true);

    try {
      // Prepare payment data for API
      const payments = paymentMethods
        .filter((pm) => pm.amount > 0)
        .map((pm) => ({
          paymentMethod: pm.method,
          amount: pm.amount,
        }));

      const saleData = {
        customerId: selectedCustomer?.id,
        warehouseId: selectedWarehouseId || undefined,
        items: cart.map((item) => ({
          productId: item.productId,
          unitId: item.unitId,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          discount: item.discount,
          discountPercent: item.discountPercent,
          taxRate: item.taxRate,
          taxAmount: item.taxAmount,
          total: item.total,
          costPrice: item.costPrice,
        })),
        subtotal,
        discount: totalDiscount,
        taxAmount: totalTax,
        total: grandTotal,
        paymentMethod: payments.length === 1 ? payments[0].paymentMethod : "MIXED",
        payments,
        amountPaid: nonCreditPaid,
        amountDue: hasCredit ? (grandTotal - nonCreditPaid) : 0,
      };

      const response = await fetch("/api/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(saleData),
      });

      if (!response.ok) {
        const error = await response.json();
        toast.error(error.error || "فشلت عملية البيع");
        return;
      }

      const sale = await response.json();
      toast.success(`تمت عملية البيع بنجاح - فاتورة رقم: ${sale.invoiceNumber}`);

      // Print receipt - use first payment method as primary for display
      const primaryPayment = paymentMethods.find((pm) => pm.amount > 0);
      printReceipt({
        invoiceNumber: sale.invoiceNumber,
        items: cart,
        subtotal,
        discount: totalDiscount,
        taxAmount: totalTax,
        total: grandTotal,
        customer: selectedCustomer,
        paymentMethod: primaryPayment?.method || "CASH",
        amountPaid: totalPaid,
        change,
        userFullName: session?.user?.fullName || session?.user?.username || "مستخدم",
      }, settings);

      // Clear cart and reset
      setCart([]);
      setSelectedCustomer(null);
      setPaymentMethods([{ method: "CASH", amount: 0 }]);
      barcodeInputRef.current?.focus();
    } catch (error) {
      console.error("Error processing sale:", error);
      toast.error("حدث خطأ أثناء معالجة عملية البيع");
    } finally {
      setIsProcessing(false);
    }
  };

  // Handle keyboard shortcuts
  useEffect(() => {
    const handleKeyPress = (e: KeyboardEvent) => {
      // F9 - Process sale
      if (e.key === "F9") {
        e.preventDefault();
        processSale();
      }
      // ESC - Clear cart
      if (e.key === "Escape") {
        e.preventDefault();
        clearCart();
      }
      // F2 - Focus barcode input
      if (e.key === "F2") {
        e.preventDefault();
        barcodeInputRef.current?.focus();
      }
    };

    window.addEventListener("keydown", handleKeyPress);
    return () => window.removeEventListener("keydown", handleKeyPress);
  }, [cart, paymentMethods, grandTotal]);

  return (
    <div className="h-[calc(100vh-8rem)] flex gap-4">
      {/* Left Panel - Products and Cart */}
      <div className="flex-1 flex flex-col gap-4">
        {/* Warehouse Selector */}
        {warehouses.length > 1 && (
          <div className="bg-card rounded-lg border border-border p-3">
            <div className="flex items-center gap-3">
              <Warehouse className="w-4 h-4 text-muted-foreground" />
              <span className="text-sm text-muted-foreground">المستودع:</span>
              <select
                value={selectedWarehouseId}
                onChange={(e) => setSelectedWarehouseId(e.target.value)}
                className="flex-1 px-3 py-1.5 border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              >
                {warehouses.map((w: any) => (
                  <option key={w.id} value={w.id}>{w.nameAr}</option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Search Bar */}
        <div className="bg-card rounded-lg border border-border p-4">
          <div className="flex gap-2">
            <div className="flex-1 relative">
              <Barcode className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
              <input
                ref={barcodeInputRef}
                type="text"
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                onKeyPress={(e) => e.key === "Enter" && handleBarcodeSearch()}
                placeholder="امسح الباركود أو أدخله يدوياً... (F2)"
                className="w-full pr-10 pl-4 py-3 bg-background border border-input rounded-md focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <button
              onClick={handleBarcodeSearch}
              className="px-6 bg-primary text-primary-foreground rounded-md hover:bg-primary/90 transition-colors"
            >
              <Search className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Cart */}
        <div className="flex-1 bg-card rounded-lg border border-border overflow-hidden flex flex-col">
          <div className="p-4 border-b border-border flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-5 h-5 text-primary" />
              <h3 className="font-semibold">السلة ({cart.length} منتج)</h3>
            </div>
            <button
              onClick={clearCart}
              disabled={cart.length === 0}
              className="text-destructive hover:bg-destructive/10 p-2 rounded-md transition-colors disabled:opacity-50"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto">
            {cart.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
                <ShoppingCart className="w-16 h-16 mb-4 opacity-20" />
                <p>السلة فارغة</p>
                <p className="text-sm mt-1">امسح منتج لإضافته</p>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {cart.map((item) => (
                  <div key={item.id} className="p-4 hover:bg-accent/50 transition-colors">
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex-1">
                        <p className="font-medium text-foreground">{item.nameAr}</p>
                        <p className="text-sm text-muted-foreground">{item.barcode}</p>
                      </div>
                      <button
                        onClick={() => removeFromCart(item.id)}
                        className="text-destructive hover:bg-destructive/10 p-1 rounded-md"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => updateQuantity(item.id, item.quantity - (item.isDecimal ? 0.25 : 1))}
                          className="w-8 h-8 bg-secondary hover:bg-secondary/80 rounded-md flex items-center justify-center"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <input
                          type="number"
                          value={item.quantity}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            if (!isNaN(val)) updateQuantity(item.id, val);
                          }}
                          step={item.isDecimal ? "0.25" : "1"}
                          min={item.isDecimal ? "0.25" : "1"}
                          className="w-16 text-center font-medium bg-background border border-input rounded-md px-1 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                        />
                        <button
                          onClick={() => updateQuantity(item.id, item.quantity + (item.isDecimal ? 0.25 : 1))}
                          className="w-8 h-8 bg-secondary hover:bg-secondary/80 rounded-md flex items-center justify-center"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="text-left">
                        <p className="text-sm text-muted-foreground">
                          {formatCurrency(item.unitPrice)} × {formatNumber(item.quantity, item.isDecimal ? 2 : 0)}
                        </p>
                        <p className="font-bold text-primary">
                          {formatCurrency(item.total)}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Right Panel - Payment */}
      <div className="w-96 flex flex-col gap-4">
        {/* Customer Selection */}
        <div className="bg-card rounded-lg border border-border p-4">
          <label className="text-sm font-medium text-muted-foreground mb-2 block">
            العميل
          </label>
          {selectedCustomer ? (
            <div className="flex items-center justify-between p-3 bg-accent rounded-md">
              <div>
                <p className="font-medium">{selectedCustomer.nameAr}</p>
                <p className="text-sm text-muted-foreground">{selectedCustomer.phone}</p>
              </div>
              <button
                onClick={() => setSelectedCustomer(null)}
                className="text-destructive hover:bg-destructive/10 p-1 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => setShowCustomerDialog(true)}
              className="w-full p-3 bg-secondary hover:bg-secondary/80 rounded-md flex items-center justify-center gap-2 transition-colors"
            >
              <User className="w-4 h-4" />
              <span>عميل نقدي</span>
            </button>
          )}
        </div>

        {/* Totals */}
        <div className="bg-card rounded-lg border border-border p-4 space-y-3">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">المجموع الفرعي</span>
            <span className="font-medium">{formatCurrency(subtotal)}</span>
          </div>
          {totalDiscount > 0 && (
            <div className="flex justify-between text-sm text-green-600">
              <span>الخصم</span>
              <span>- {formatCurrency(totalDiscount)}</span>
            </div>
          )}
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">الضريبة</span>
            <span className="font-medium">{formatCurrency(totalTax)}</span>
          </div>
          <div className="border-t border-border pt-3 flex justify-between">
            <span className="font-semibold text-lg">الإجمالي</span>
            <span className="font-bold text-2xl text-primary">
              {formatCurrency(grandTotal)}
            </span>
          </div>
        </div>

        {/* Payment Methods (Multiple) */}
        <div className="bg-card rounded-lg border border-border p-4 space-y-4">
          <label className="text-sm font-medium text-muted-foreground block">
            طرق الدفع
          </label>
          
          {paymentMethods.map((pm, index) => (
            <div key={index} className="p-3 bg-secondary/50 rounded-lg space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {pm.method === "CASH" && <DollarSign className="w-4 h-4" />}
                  {pm.method === "CARD" && <CreditCard className="w-4 h-4" />}
                  {pm.method === "CREDIT" && <User className="w-4 h-4" />}
                  <span className="text-sm font-medium">
                    {pm.method === "CASH" ? "نقدي" : pm.method === "CARD" ? "بطاقة" : "آجل"}
                  </span>
                </div>
                <button
                  onClick={() => {
                    const newMethods = [...paymentMethods];
                    newMethods.splice(index, 1);
                    setPaymentMethods(newMethods);
                  }}
                  disabled={paymentMethods.length <= 1}
                  className="text-destructive hover:bg-destructive/10 p-1 rounded-md disabled:opacity-50"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              
              {pm.method !== "CREDIT" && (
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">
                    المبلغ
                  </label>
                  <input
                    type="number"
                    value={pm.amount || ""}
                    onChange={(e) => {
                      const newMethods = [...paymentMethods];
                      newMethods[index].amount = Number(e.target.value);
                      setPaymentMethods(newMethods);
                    }}
                    placeholder="0.00"
                    className="w-full p-2 bg-background border border-input rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>
              )}
              
              {pm.method === "CREDIT" && (
                <div className="text-xs text-muted-foreground">
                  {selectedCustomer ? (
                    <>
                      <p>الرصيد الحالي: {formatCurrency(selectedCustomer.currentBalance)}</p>
                      <p>الحد الائتماني: {formatCurrency(selectedCustomer.creditLimit)}</p>
                    </>
                  ) : (
                    <p className="text-yellow-600">يرجى اختيار عميل أولاً</p>
                  )}
                </div>
              )}
            </div>
          ))}
          
          <button
            onClick={() => {
              const availableMethods: ("CASH" | "CARD" | "CREDIT")[] = ["CASH", "CARD", "CREDIT"].filter(
                (m) => !paymentMethods.some((pm) => pm.method === m)
              ) as ("CASH" | "CARD" | "CREDIT")[];
              if (availableMethods.length > 0) {
                setPaymentMethods([...paymentMethods, { method: availableMethods[0], amount: 0 }]);
              }
            }}
            disabled={paymentMethods.length >= 3}
            className="w-full p-2 text-sm bg-primary/10 text-primary rounded-md hover:bg-primary/20 transition-colors disabled:opacity-50"
          >
            + إضافة طريقة دفع أخرى
          </button>
        </div>

        {/* Total Paid and Change */}
        <div className="bg-card rounded-lg border border-border p-4 space-y-3">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">إجمالي المدفوع</span>
            <span className="font-medium">{formatCurrency(totalPaid)}</span>
          </div>
          {change > 0 && (
            <div className="p-2 bg-green-500/10 rounded-md text-center">
              <p className="text-sm text-muted-foreground">الباقي</p>
              <p className="text-xl font-bold text-green-600">
                {formatCurrency(change)}
              </p>
            </div>
          )}
          {change < 0 && (
            <div className="p-2 bg-red-500/10 rounded-md text-center">
              <p className="text-sm text-muted-foreground">المطلوب</p>
              <p className="text-xl font-bold text-red-600">
                {formatCurrency(-change)}
              </p>
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-3 gap-2">
          <button
            onClick={processSale}
            disabled={cart.length === 0 || isProcessing}
            className="p-3 bg-primary text-primary-foreground rounded-lg font-semibold hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-1 text-sm"
          >
            {isProcessing ? (
              <>
                <div className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                <span>جاري...</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                <span>إتمام (F9)</span>
              </>
            )}
          </button>
          <button
            onClick={() => setShowHeldCarts(true)}
            disabled={heldCarts.size === 0}
            className="p-3 bg-secondary text-foreground rounded-lg font-semibold hover:bg-secondary/80 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-1 text-sm"
          >
            <PlayCircle className="w-4 h-4" />
            <span>استعادة</span>
          </button>
          <button
            onClick={holdCart}
            disabled={cart.length === 0}
            className="p-3 bg-amber-600 text-white rounded-lg font-semibold hover:bg-amber-600/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-1 text-sm"
          >
            <PauseCircle className="w-4 h-4" />
            <span>ارتجاع</span>
          </button>
        </div>
        
        <button
          onClick={clearCart}
          disabled={cart.length === 0}
          className="w-full p-3 bg-destructive text-destructive-foreground rounded-lg font-semibold hover:bg-destructive/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2 mt-2"
        >
          <X className="w-4 h-4" />
          <span>إلغاء السلة (ESC)</span>
        </button>

        {/* Keyboard Shortcuts */}
        <div className="bg-muted rounded-lg p-3 text-xs text-muted-foreground space-y-1">
          <p><kbd className="px-2 py-1 bg-background rounded">F2</kbd> البحث عن منتج</p>
          <p><kbd className="px-2 py-1 bg-background rounded">F9</kbd> إتمام البيع</p>
          <p><kbd className="px-2 py-1 bg-background rounded">ESC</kbd> إلغاء / حذف</p>
        </div>

        {/* Held Carts Modal */}
        {showHeldCarts && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-card rounded-lg border border-border p-6 max-w-2xl w-full max-h-[80vh] overflow-y-auto">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-semibold">العمليات المؤجلة</h2>
                <button
                  onClick={() => setShowHeldCarts(false)}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {heldCarts.size === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <Package className="w-12 h-12 mx-auto mb-4 opacity-50" />
                  <p>لا توجد عمليات مؤجلة</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {Array.from(heldCarts.entries()).map(([holdId, heldData]) => (
                    <div
                      key={holdId}
                      className="p-4 bg-secondary/50 rounded-lg border border-border"
                    >
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <p className="font-medium">
                            السلة {holdId.split("-")[1]}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            {heldData.cart.length} منتج
                            {heldData.customer && (
                              <>, العميل: {heldData.customer.nameAr}</>
                            )}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <button
                            onClick={() => resumeCart(holdId)}
                            className="px-3 py-1 bg-primary text-primary-foreground rounded-md text-sm hover:bg-primary/90"
                          >
                            استعادة
                          </button>
                          <button
                            onClick={() => deleteHeldCart(holdId)}
                            className="px-3 py-1 bg-destructive text-destructive-foreground rounded-md text-sm hover:bg-destructive/90"
                          >
                            حذف
                          </button>
                        </div>
                      </div>
                      <div className="text-sm">
                        <p>
                          إجمالي: {" "}
                          <span className="font-semibold">
                            {formatCurrency(
                              heldData.cart.reduce(
                                (sum, item) => sum + item.total,
                                0
                              )
                            )}
                          </span>
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex justify-end gap-2 mt-6">
                <button
                  onClick={() => setShowHeldCarts(false)}
                  className="px-4 py-2 bg-secondary hover:bg-secondary/80 rounded-md"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Quick Product Add Dialog */}
        {showQuickAdd && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-card rounded-xl p-6 w-full max-w-md mx-4 shadow-xl">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-foreground">إضافة منتج جديد بالباركود</h3>
                <button
                  onClick={() => {
                    setShowQuickAdd(false);
                    setNewBarcode("");
                    barcodeInputRef.current?.focus();
                  }}
                  className="p-1 hover:bg-muted rounded-md"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="bg-muted/50 rounded-lg p-3 mb-4">
                <p className="text-sm text-muted-foreground">الباركود:</p>
                <p className="font-mono font-bold text-lg">{newBarcode}</p>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-sm font-medium mb-1">اسم المنتج بالعربي *</label>
                  <input
                    type="text"
                    value={quickAddForm.nameAr}
                    onChange={(e) => setQuickAddForm({ ...quickAddForm, nameAr: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                    placeholder="مثال: عبوة شيبسي"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium mb-1">سعر البيع *</label>
                    <input
                      type="number"
                      value={quickAddForm.sellingPrice || ""}
                      onChange={(e) => setQuickAddForm({ ...quickAddForm, sellingPrice: Number(e.target.value) })}
                      className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                      min="0"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">سعر التكلفة</label>
                    <input
                      type="number"
                      value={quickAddForm.costPrice || ""}
                      onChange={(e) => setQuickAddForm({ ...quickAddForm, costPrice: Number(e.target.value) })}
                      className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                      min="0"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium mb-1">الفئة *</label>
                    <select
                      value={quickAddForm.categoryId}
                      onChange={(e) => setQuickAddForm({ ...quickAddForm, categoryId: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                    >
                      <option value="">اختر الفئة</option>
                      {categories.map((cat: any) => (
                        <option key={cat.id} value={cat.id}>{cat.nameAr}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">الوحدة *</label>
                    <select
                      value={quickAddForm.unitId}
                      onChange={(e) => setQuickAddForm({ ...quickAddForm, unitId: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                    >
                      <option value="">اختر الوحدة</option>
                      {units.map((unit: any) => (
                        <option key={unit.id} value={unit.id}>{unit.nameAr}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">نسبة الضريبة (%)</label>
                  <input
                    type="number"
                    value={quickAddForm.taxRate || ""}
                    onChange={(e) => setQuickAddForm({ ...quickAddForm, taxRate: Number(e.target.value) })}
                    className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                    min="0"
                    max="100"
                  />
                </div>
              </div>

              <div className="flex gap-2 mt-6">
                <button
                  onClick={handleQuickAddProduct}
                  disabled={isCreatingProduct}
                  className="flex-1 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50"
                >
                  {isCreatingProduct ? "جاري الإنشاء..." : "إنشاء وإضافة للسلة"}
                </button>
                <button
                  onClick={() => {
                    setShowQuickAdd(false);
                    setNewBarcode("");
                    barcodeInputRef.current?.focus();
                  }}
                  className="px-4 py-2 border rounded-lg hover:bg-muted"
                >
                  إلغاء
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
