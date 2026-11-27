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
  UserPlus,
  CreditCard,
  DollarSign,
  Save,
  X,
  PauseCircle,
  PlayCircle,
  Package,
  Warehouse,
  Gift,
  Award,
} from "lucide-react";
import {
  formatCurrency,
  formatNumber,
  calculateTax,
} from "@/lib/utils";
import { roundMoney, roundQty } from "@/lib/date-utils";
import {
  evaluatePromotions,
  PromotionCandidate,
  PromotionTypeValue,
} from "@/lib/promotions";
import { printThermalReceipt } from "@/lib/receipt-printer";

interface CartUnitOption {
  unitId: string;
  nameAr: string;
  sellingPrice: number;
  factor: number;
  isDecimal: boolean;
}

interface CartItem {
  id: string;
  productId: string;
  categoryId?: string | null;
  name: string;
  nameAr: string;
  barcode?: string | null;
  quantity: number;
  unitPrice: number;
  discount: number;
  discountPercent: number;
  taxRate: number;
  taxAmount: number;
  total: number;
  costPrice: number;
  baseCostPrice: number;
  unitId: string;
  unitNameAr: string;
  isDecimal: boolean;
  availableUnits: CartUnitOption[];
}

interface Customer {
  id: string;
  code: string;
  name: string;
  nameAr: string;
  phone?: string;
  creditLimit: number;
  currentBalance: number;
  loyaltyPoints?: number;
}

interface PaymentMethodAmount {
  method: "CASH" | "CARD" | "CREDIT";
  amount: number;
}

interface HeldSaleRecord {
  id: string;
  holdNumber: string;
  customerId?: string | null;
  warehouseId?: string | null;
  customer?: Customer | null;
  items: CartItem[];
  payments?: PaymentMethodAmount[] | null;
  subtotal: number;
  discount: number;
  taxAmount: number;
  total: number;
  createdAt: string;
}

interface ProductUnitSearchItem {
  unitId: string;
  conversionFactor: number | string;
  sellingPrice: number | string;
  barcode?: string | null;
  unit?: { id: string; nameAr: string; isDecimal?: boolean } | null;
}

interface ProductSearchResult {
  id: string;
  categoryId?: string;
  name: string;
  nameAr: string;
  sku: string;
  barcode?: string | null;
  sellingPrice: number | string;
  costPrice: number | string;
  taxRate: number | string;
  unitId: string;
  trackInventory?: boolean;
  unit?: { id?: string; nameAr?: string; isDecimal?: boolean } | null;
  productUnits?: ProductUnitSearchItem[];
  matchedUnitId?: string;
  weightedMatch?: {
    barcode: string;
    itemCode: string;
    mode: "WEIGHT" | "PRICE";
    quantity: number;
    weightKg: number | null;
    totalPrice: number | null;
  };
  stock?: Array<{
    warehouseId: string;
    availableQuantity: number | string;
  }>;
}

export default function POSPage() {
  const { data: session } = useSession();
  const [cart, setCart] = useState<CartItem[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [searchResults, setSearchResults] = useState<ProductSearchResult[]>([]);
  const [isSearchingProducts, setIsSearchingProducts] = useState(false);
  const [barcodeInput, setBarcodeInput] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodAmount[]>([
    { method: "CASH", amount: 0 },
  ]);
  const [invoiceDiscountType, setInvoiceDiscountType] = useState<
    "PERCENT" | "AMOUNT"
  >("PERCENT");
  const [invoiceDiscountValue, setInvoiceDiscountValue] = useState<number>(0);

  // Promotions & Loyalty
  const [promotions, setPromotions] = useState<PromotionCandidate[]>([]);
  const [redeemLoyaltyPoints, setRedeemLoyaltyPoints] = useState<number>(0);

  // Customer modal state
  const [showCustomerDialog, setShowCustomerDialog] = useState(false);
  const [customersList, setCustomersList] = useState<Customer[]>([]);
  const [customerSearch, setCustomerSearch] = useState("");
  const [isLoadingCustomers, setIsLoadingCustomers] = useState(false);
  const [showInlineNewCustomer, setShowInlineNewCustomer] = useState(false);
  const [newCustomerForm, setNewCustomerForm] = useState({
    nameAr: "",
    phone: "",
    creditLimit: 0,
  });
  const [isCreatingCustomer, setIsCreatingCustomer] = useState(false);

  const [isProcessing, setIsProcessing] = useState(false);
  const [heldCarts, setHeldCarts] = useState<HeldSaleRecord[]>([]);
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
    initialStock: 1,
  });
  const [categories, setCategories] = useState<any[]>([]);
  const [units, setUnits] = useState<any[]>([]);
  const [isCreatingProduct, setIsCreatingProduct] = useState(false);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>("");
  const [settings, setSettings] = useState<Record<string, string>>({});

  const barcodeInputRef = useRef<HTMLInputElement>(null);

  // Step 1: Subtotal & Manual discounts
  const subtotal = roundMoney(
    cart.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
  );
  const itemDiscountTotal = roundMoney(
    cart.reduce((sum, item) => sum + item.discount, 0)
  );
  const afterItemDiscTotal = roundMoney(Math.max(0, subtotal - itemDiscountTotal));

  const extraInvoiceDiscount =
    invoiceDiscountType === "PERCENT"
      ? roundMoney(
          afterItemDiscTotal *
            (Math.min(100, Math.max(0, invoiceDiscountValue)) / 100)
        )
      : roundMoney(
          Math.min(afterItemDiscTotal, Math.max(0, invoiceDiscountValue))
        );

  // Allocate manual invoice discount per item
  const manualLineExtras: number[] = [];
  if (cart.length > 0) {
    let remainingExtra = extraInvoiceDiscount;
    for (let i = 0; i < cart.length; i++) {
      const item = cart[i];
      const lineAfterItem = Math.max(
        0,
        item.quantity * item.unitPrice - item.discount
      );
      let share = 0;
      if (extraInvoiceDiscount > 0 && afterItemDiscTotal > 0) {
        if (i === cart.length - 1) {
          share = roundMoney(Math.min(remainingExtra, lineAfterItem));
        } else {
          share = roundMoney(
            Math.min(
              (lineAfterItem / afterItemDiscTotal) * extraInvoiceDiscount,
              remainingExtra,
              lineAfterItem
            )
          );
          remainingExtra = roundMoney(remainingExtra - share);
        }
      }
      manualLineExtras.push(share);
    }
  }

  // Step 2: Evaluate active promotions
  const promoResult = evaluatePromotions(
    cart.map((item) => ({
      key: item.id,
      productId: item.productId,
      categoryId: item.categoryId,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
    })),
    promotions
  );

  const netAfterLinePromo: number[] = [];
  const appliedLinePromos: number[] = [];
  let totalAfterLinePromo = 0;

  for (let i = 0; i < cart.length; i++) {
    const item = cart[i];
    const remainingBeforePromo = roundMoney(
      Math.max(
        0,
        item.quantity * item.unitPrice - item.discount - manualLineExtras[i]
      )
    );
    const rawLinePromo = promoResult.linePromotions[item.id]?.discount || 0;
    const cappedLinePromo = roundMoney(
      Math.min(remainingBeforePromo, rawLinePromo)
    );
    appliedLinePromos.push(cappedLinePromo);

    const netLine = roundMoney(remainingBeforePromo - cappedLinePromo);
    netAfterLinePromo.push(netLine);
    totalAfterLinePromo = roundMoney(totalAfterLinePromo + netLine);
  }

  const appliedInvoicePromo = roundMoney(
    Math.min(promoResult.invoiceDiscount, totalAfterLinePromo)
  );
  const promotionDiscountTotal = roundMoney(
    appliedLinePromos.reduce((s, d) => s + d, 0) + appliedInvoicePromo
  );

  // Pre-loyalty totals for max redeemable calculation
  const preLoyaltyLineNets: number[] = [];
  let preLoyaltyTax = 0;
  let remInvPromo = appliedInvoicePromo;
  for (let i = 0; i < cart.length; i++) {
    const netBeforeInvPromo = netAfterLinePromo[i];
    let invPromoShare = 0;
    if (appliedInvoicePromo > 0 && totalAfterLinePromo > 0) {
      if (i === cart.length - 1) {
        invPromoShare = roundMoney(Math.min(remInvPromo, netBeforeInvPromo));
      } else {
        invPromoShare = roundMoney(
          Math.min(
            (netBeforeInvPromo / totalAfterLinePromo) * appliedInvoicePromo,
            remInvPromo,
            netBeforeInvPromo
          )
        );
        remInvPromo = roundMoney(remInvPromo - invPromoShare);
      }
    }
    const net = roundMoney(netBeforeInvPromo - invPromoShare);
    preLoyaltyLineNets.push(net);
    preLoyaltyTax = roundMoney(
      preLoyaltyTax + calculateTax(net, cart[i].taxRate)
    );
  }

  const totalPreLoyaltyPreTax = roundMoney(
    preLoyaltyLineNets.reduce((s, v) => s + v, 0)
  );
  const preLoyaltyGrandTotal = roundMoney(
    totalPreLoyaltyPreTax + preLoyaltyTax
  );

  // Step 3: Loyalty calculation
  const loyaltyEnabled = settings.enableLoyalty !== "false";
  const pointValue = Math.max(0, Number(settings.loyaltyPointValue || 0.25));
  const minRedeemPoints = Math.max(
    0,
    Math.round(Number(settings.loyaltyMinRedeemPoints || 20))
  );
  const maxRedeemPct = Math.min(
    100,
    Math.max(0, Number(settings.loyaltyMaxRedeemPercent || 50))
  );
  const spendPerPoint = Math.max(
    0.01,
    Number(settings.loyaltySpendPerPoint || 10)
  );

  const customerLoyaltyPoints = Number(selectedCustomer?.loyaltyPoints || 0);
  const maxAllowedDiscountAmount = roundMoney(
    Math.min(
      preLoyaltyGrandTotal * (maxRedeemPct / 100),
      totalPreLoyaltyPreTax
    )
  );
  const maxRedeemablePoints =
    loyaltyEnabled &&
    selectedCustomer &&
    pointValue > 0 &&
    customerLoyaltyPoints >= minRedeemPoints
      ? Math.min(
          customerLoyaltyPoints,
          Math.floor(maxAllowedDiscountAmount / pointValue)
        )
      : 0;

  const effectiveRedeemPoints =
    selectedCustomer &&
    loyaltyEnabled &&
    redeemLoyaltyPoints >= minRedeemPoints &&
    redeemLoyaltyPoints <= maxRedeemablePoints
      ? redeemLoyaltyPoints
      : 0;
  const loyaltyDiscount = roundMoney(
    Math.min(effectiveRedeemPoints * pointValue, totalPreLoyaltyPreTax)
  );

  // Step 4: Final tax & grand total
  let totalTax = 0;
  let remLoyalty = loyaltyDiscount;
  for (let i = 0; i < cart.length; i++) {
    const netAfterPromo = preLoyaltyLineNets[i];
    let loyaltyShare = 0;
    if (loyaltyDiscount > 0 && totalPreLoyaltyPreTax > 0) {
      if (i === cart.length - 1) {
        loyaltyShare = roundMoney(Math.min(remLoyalty, netAfterPromo));
      } else {
        loyaltyShare = roundMoney(
          Math.min(
            (netAfterPromo / totalPreLoyaltyPreTax) * loyaltyDiscount,
            remLoyalty,
            netAfterPromo
          )
        );
        remLoyalty = roundMoney(remLoyalty - loyaltyShare);
      }
    }
    const netPreTax = roundMoney(netAfterPromo - loyaltyShare);
    totalTax = roundMoney(totalTax + calculateTax(netPreTax, cart[i].taxRate));
  }

  const totalDiscount = roundMoney(
    itemDiscountTotal +
      extraInvoiceDiscount +
      promotionDiscountTotal +
      loyaltyDiscount
  );
  const grandTotal = roundMoney(
    Math.max(0, subtotal - totalDiscount + totalTax)
  );
  const estimatedEarnedPoints =
    selectedCustomer && loyaltyEnabled && grandTotal > 0
      ? Math.floor(grandTotal / spendPerPoint)
      : 0;

  // Payment breakdown
  const nonCreditPaid = roundMoney(
    paymentMethods
      .filter((pm) => pm.method !== "CREDIT")
      .reduce((sum, pm) => sum + (pm.amount || 0), 0)
  );
  const hasCredit = paymentMethods.some((pm) => pm.method === "CREDIT");
  const creditAmount = roundMoney(
    paymentMethods.find((pm) => pm.method === "CREDIT")?.amount || 0
  );
  const totalEnteredPayment = roundMoney(nonCreditPaid + creditAmount);
  const change = roundMoney(nonCreditPaid - grandTotal);

  useEffect(() => {
    barcodeInputRef.current?.focus();
  }, []);

  // Debounced product search
  useEffect(() => {
    const q = searchTerm.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(() => {
      setIsSearchingProducts(true);
      fetch(`/api/products/search?q=${encodeURIComponent(q)}`)
        .then((res) => (res.ok ? res.json() : []))
        .then((data) => {
          setSearchResults(Array.isArray(data) ? data : []);
        })
        .catch(() => setSearchResults([]))
        .finally(() => setIsSearchingProducts(false));
    }, 250);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Fetch customers when modal opens
  useEffect(() => {
    if (!showCustomerDialog) return;
    const timer = setTimeout(() => {
      setIsLoadingCustomers(true);
      const params = new URLSearchParams({ limit: "30" });
      if (customerSearch.trim()) {
        params.set("search", customerSearch.trim());
      }
      fetch(`/api/customers?${params.toString()}`)
        .then((res) => (res.ok ? res.json() : { customers: [] }))
        .then((data) => {
          setCustomersList(data.customers || []);
        })
        .catch(() => setCustomersList([]))
        .finally(() => setIsLoadingCustomers(false));
    }, 200);
    return () => clearTimeout(timer);
  }, [showCustomerDialog, customerSearch]);

  // Reset loyalty points when customer changes
  useEffect(() => {
    setRedeemLoyaltyPoints(0);
  }, [selectedCustomer?.id]);

  // Quick add categories & units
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

  // Fetch warehouses, settings, and active promotions on mount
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

    fetch("/api/settings")
      .then((res) => res.json())
      .then((data) => setSettings(data.settings || {}))
      .catch(() => {});

    fetch("/api/promotions?activeOnly=true")
      .then((res) => (res.ok ? res.json() : { promotions: [] }))
      .then((data) => {
        const list = (data.promotions || []).map((p: any) => ({
          id: p.id,
          name: p.name,
          nameAr: p.nameAr,
          type: p.type as PromotionTypeValue,
          value: Number(p.value),
          minQuantity: Number(p.minQuantity),
          minPurchase: Number(p.minPurchase),
          maxDiscount: p.maxDiscount !== null ? Number(p.maxDiscount) : null,
          productId: p.productId,
          categoryId: p.categoryId,
          startDate: p.startDate,
          endDate: p.endDate,
          isActive: p.isActive,
          priority: Number(p.priority || 0),
        }));
        setPromotions(list);
      })
      .catch(() => {});
  }, []);

  const handleQuickCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustomerForm.nameAr.trim()) {
      toast.error("يرجى إدخال اسم العميل");
      return;
    }
    setIsCreatingCustomer(true);
    try {
      const res = await fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nameAr: newCustomerForm.nameAr.trim(),
          name: newCustomerForm.nameAr.trim(),
          phone: newCustomerForm.phone.trim() || undefined,
          creditLimit: newCustomerForm.creditLimit || 0,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "فشل في إنشاء العميل");
      }
      const created: Customer = await res.json();
      setSelectedCustomer(created);
      setShowInlineNewCustomer(false);
      setNewCustomerForm({ nameAr: "", phone: "", creditLimit: 0 });
      setShowCustomerDialog(false);
      toast.success("تم إضافة العميل واختياره");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "فشل في إضافة العميل");
    } finally {
      setIsCreatingCustomer(false);
    }
  };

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

      const product: ProductSearchResult = await response.json();
      if (product.weightedMatch) {
        addToCart(product, {
          quantityOverride: product.weightedMatch.quantity,
          isWeighted: true,
        });
      } else if (product.matchedUnitId) {
        addToCart(product, { unitIdOverride: product.matchedUnitId });
      } else {
        addToCart(product);
      }

      setBarcodeInput("");
      barcodeInputRef.current?.focus();
    } catch {
      toast.error("حدث خطأ في البحث عن المنتج");
    }
  };

  const handleQuickAddProduct = async () => {
    if (
      !quickAddForm.nameAr ||
      !quickAddForm.sellingPrice ||
      !quickAddForm.categoryId ||
      !quickAddForm.unitId
    ) {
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
          initialStock: quickAddForm.initialStock ?? 0,
          warehouseId: selectedWarehouseId || undefined,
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
      setQuickAddForm({
        nameAr: "",
        name: "",
        sellingPrice: 0,
        costPrice: 0,
        categoryId: "",
        unitId: "",
        taxRate: 0,
        initialStock: 1,
      });
      setNewBarcode("");
      barcodeInputRef.current?.focus();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "فشل في إنشاء المنتج");
    } finally {
      setIsCreatingProduct(false);
    }
  };

  const addToCart = (
    product: ProductSearchResult,
    options?: {
      quantityOverride?: number;
      unitIdOverride?: string;
      isWeighted?: boolean;
    }
  ) => {
    const availableUnits: CartUnitOption[] = [
      {
        unitId: product.unitId,
        nameAr: product.unit?.nameAr || "قطعة",
        sellingPrice: Number(product.sellingPrice),
        factor: 1,
        isDecimal: Boolean(product.unit?.isDecimal),
      },
      ...(product.productUnits || []).map((pu) => ({
        unitId: pu.unitId,
        nameAr: pu.unit?.nameAr || "وحدة",
        sellingPrice: Number(pu.sellingPrice),
        factor: Number(pu.conversionFactor) || 1,
        isDecimal: Boolean(pu.unit?.isDecimal),
      })),
    ];

    const chosenUnit =
      availableUnits.find((u) => u.unitId === options?.unitIdOverride) ||
      availableUnits[0];
    const addQty =
      options?.quantityOverride && options.quantityOverride > 0
        ? options.quantityOverride
        : 1;

    const existingItem = cart.find(
      (item) =>
        item.productId === product.id && item.unitId === chosenUnit.unitId
    );

    if (existingItem) {
      updateQuantity(
        existingItem.id,
        roundQty(existingItem.quantity + addQty)
      );
      toast.success(
        options?.isWeighted
          ? `تم تحديث وزن الصنف (${addQty})`
          : "تم تحديث الكمية"
      );
    } else {
      const unitPrice = chosenUnit.sellingPrice;
      const taxRate = Number(product.taxRate);
      const itemTotal = roundMoney(addQty * unitPrice);
      const taxAmount = calculateTax(itemTotal, taxRate);
      const baseCostPrice = Number(product.costPrice);

      const newItem: CartItem = {
        id: `cart-${Date.now()}-${Math.random()}`,
        productId: product.id,
        categoryId: product.categoryId || null,
        name: product.name,
        nameAr: product.nameAr,
        barcode: product.barcode,
        quantity: addQty,
        unitPrice,
        discount: 0,
        discountPercent: 0,
        taxRate,
        taxAmount,
        total: roundMoney(itemTotal + taxAmount),
        costPrice: roundMoney(baseCostPrice * chosenUnit.factor),
        baseCostPrice,
        unitId: chosenUnit.unitId,
        unitNameAr: chosenUnit.nameAr,
        isDecimal: chosenUnit.isDecimal,
        availableUnits,
      };

      setCart((prev) => [...prev, newItem]);
      toast.success(
        options?.isWeighted
          ? `تمت إضافة الصنف الموزون (${addQty})`
          : `تم إضافة ${product.nameAr} (${chosenUnit.nameAr})`
      );
    }
  };

  const updateItemUnit = (itemId: string, nextUnitId: string) => {
    setCart((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        const unitOpt = item.availableUnits.find(
          (u) => u.unitId === nextUnitId
        );
        if (!unitOpt) return item;
        const lineGross = item.quantity * unitOpt.sellingPrice;
        const discount = roundMoney((lineGross * item.discountPercent) / 100);
        const afterDiscount = lineGross - discount;
        const taxAmount = calculateTax(afterDiscount, item.taxRate);
        return {
          ...item,
          unitId: unitOpt.unitId,
          unitNameAr: unitOpt.nameAr,
          unitPrice: unitOpt.sellingPrice,
          costPrice: roundMoney(item.baseCostPrice * unitOpt.factor),
          isDecimal: unitOpt.isDecimal,
          discount,
          taxAmount,
          total: roundMoney(afterDiscount + taxAmount),
        };
      })
    );
  };

  const updateQuantity = (itemId: string, newQuantity: number) => {
    if (newQuantity <= 0) {
      removeFromCart(itemId);
      return;
    }

    setCart((prev) =>
      prev.map((item) => {
        if (item.id === itemId) {
          const itemSubtotal = newQuantity * item.unitPrice;
          const discount = roundMoney((itemSubtotal * item.discountPercent) / 100);
          const afterDiscount = itemSubtotal - discount;
          const taxAmount = calculateTax(afterDiscount, item.taxRate);

          return {
            ...item,
            quantity: newQuantity,
            discount,
            taxAmount,
            total: roundMoney(afterDiscount + taxAmount),
          };
        }
        return item;
      })
    );
  };

  const removeFromCart = (itemId: string) => {
    setCart((prev) => prev.filter((item) => item.id !== itemId));
    toast.info("تم حذف المنتج من السلة");
  };

  const applyItemDiscount = (itemId: string, discountPercent: number) => {
    setCart((prev) =>
      prev.map((item) => {
        if (item.id === itemId) {
          const itemSubtotal = item.quantity * item.unitPrice;
          const discount = roundMoney((itemSubtotal * discountPercent) / 100);
          const afterDiscount = itemSubtotal - discount;
          const taxAmount = calculateTax(afterDiscount, item.taxRate);

          return {
            ...item,
            discountPercent,
            discount,
            taxAmount,
            total: roundMoney(afterDiscount + taxAmount),
          };
        }
        return item;
      })
    );
  };

  const clearCart = () => {
    if (cart.length === 0) return;

    if (confirm("هل تريد حذف جميع المنتجات من السلة؟")) {
      setCart([]);
      setSelectedCustomer(null);
      setPaymentMethods([{ method: "CASH", amount: 0 }]);
      setInvoiceDiscountValue(0);
      setRedeemLoyaltyPoints(0);
      toast.info("تم إفراغ السلة");
    }
  };

  const fetchHeldCarts = async () => {
    try {
      const res = await fetch("/api/sales/held");
      if (!res.ok) return;
      const data = await res.json();
      setHeldCarts(data.heldSales || []);
    } catch (error) {
      console.error("Error loading held carts:", error);
    }
  };

  useEffect(() => {
    if (session) {
      fetchHeldCarts();
    }
  }, [session]);

  const holdCart = async () => {
    if (cart.length === 0) {
      toast.error("السلة فارغة - لا يمكن تعليقها");
      return;
    }

    try {
      const res = await fetch("/api/sales/held", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: selectedCustomer?.id || null,
          warehouseId: selectedWarehouseId || null,
          items: cart,
          payments: paymentMethods,
          subtotal,
          discount: totalDiscount,
          taxAmount: totalTax,
          total: grandTotal,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "فشل تعليق السلة");
      }

      const data = await res.json();
      setCart([]);
      setSelectedCustomer(null);
      setPaymentMethods([{ method: "CASH", amount: 0 }]);
      setInvoiceDiscountValue(0);
      setRedeemLoyaltyPoints(0);
      await fetchHeldCarts();
      toast.success(`تم تعليق السلة - رقم: ${data.holdNumber || data.holdId}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "فشل تعليق السلة");
    }
  };

  const resumeCart = async (held: HeldSaleRecord) => {
    try {
      const res = await fetch(
        `/api/sales/held?id=${encodeURIComponent(held.id)}`,
        {
          method: "DELETE",
        }
      );
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "فشل استعادة السلة");
      }

      setCart(Array.isArray(held.items) ? held.items : []);
      setSelectedCustomer(held.customer || null);
      setPaymentMethods(
        Array.isArray(held.payments) && held.payments.length > 0
          ? held.payments
          : [{ method: "CASH", amount: 0 }]
      );
      setInvoiceDiscountValue(0);
      setRedeemLoyaltyPoints(0);
      setHeldCarts((prev) => prev.filter((item) => item.id !== held.id));
      setShowHeldCarts(false);
      toast.success(`تم استعادة السلة: ${held.holdNumber}`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "فشل استعادة السلة"
      );
    }
  };

  const deleteHeldCart = async (held: HeldSaleRecord) => {
    if (!confirm("هل تريد حذف هذه السلة المعلقة؟")) return;
    try {
      const res = await fetch(
        `/api/sales/held?id=${encodeURIComponent(held.id)}`,
        {
          method: "DELETE",
        }
      );
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "فشل حذف السلة المعلقة");
      }
      setHeldCarts((prev) => prev.filter((item) => item.id !== held.id));
      toast.info(`تم حذف السلة المعلقة: ${held.holdNumber}`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "فشل حذف السلة المعلقة"
      );
    }
  };

  const processSale = async () => {
    if (cart.length === 0) {
      toast.error("السلة فارغة");
      return;
    }

    const normalizedPayments: PaymentMethodAmount[] = paymentMethods.map(
      (pm) => {
        if (
          pm.method === "CREDIT" &&
          pm.amount <= 0 &&
          paymentMethods.length === 1
        ) {
          return { method: "CREDIT", amount: grandTotal };
        }
        return { method: pm.method, amount: roundMoney(pm.amount || 0) };
      }
    );

    const activeNonCredit = normalizedPayments.filter(
      (pm) => pm.method !== "CREDIT" && pm.amount > 0
    );
    const activeNonCreditSum = roundMoney(
      activeNonCredit.reduce((sum, pm) => sum + pm.amount, 0)
    );
    const activeCredit = normalizedPayments.filter(
      (pm) => pm.method === "CREDIT" && pm.amount > 0
    );
    const activeCreditSum = roundMoney(
      activeCredit.reduce((sum, pm) => sum + pm.amount, 0)
    );

    if (!hasCredit && activeNonCreditSum + 0.01 < grandTotal) {
      toast.error("المبلغ المدفوع أقل من الإجمالي");
      return;
    }

    if (hasCredit && !selectedCustomer) {
      toast.error("يرجى اختيار عميل للبيع الآجل");
      return;
    }

    const totalDue = roundMoney(Math.max(0, grandTotal - activeNonCreditSum));

    if (
      hasCredit &&
      totalEnteredPayment + 0.01 < grandTotal &&
      activeCreditSum + activeNonCreditSum + 0.01 < grandTotal
    ) {
      toast.error("يرجى تحديد المبلغ المدفوع ومبلغ الآجل بالكامل");
      return;
    }

    if (hasCredit && selectedCustomer && totalDue > 0) {
      if (
        Number(selectedCustomer.currentBalance) + totalDue >
        Number(selectedCustomer.creditLimit)
      ) {
        toast.error("تجاوز الحد الائتماني للعميل");
        return;
      }
    }

    setIsProcessing(true);

    try {
      const paymentsPayload = [...activeNonCredit, ...activeCredit].map(
        (pm) => ({
          paymentMethod: pm.method,
          amount: pm.amount,
        })
      );

      const topPaymentMethod =
        totalDue > 0
          ? activeNonCreditSum > 0
            ? "MIXED"
            : "CREDIT"
          : activeNonCredit.length > 1
            ? "MIXED"
            : activeNonCredit[0]?.method || "CASH";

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
        invoiceDiscount:
          invoiceDiscountType === "AMOUNT" ? extraInvoiceDiscount : 0,
        invoiceDiscountPercent:
          invoiceDiscountType === "PERCENT"
            ? Math.min(100, Math.max(0, invoiceDiscountValue))
            : 0,
        taxAmount: totalTax,
        total: grandTotal,
        paymentMethod: topPaymentMethod,
        payments: paymentsPayload,
        amountPaid: roundMoney(Math.min(activeNonCreditSum, grandTotal)),
        amountDue: totalDue,
        redeemLoyaltyPoints: effectiveRedeemPoints,
        applyPromotions: true,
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
      toast.success(
        `تمت عملية البيع بنجاح - فاتورة رقم: ${sale.invoiceNumber}`
      );
      window.dispatchEvent(new Event("notifications-updated"));

      const serverTotal = Number(sale.total ?? grandTotal);
      const receiptPaid = Number(sale.amountPaid ?? activeNonCreditSum);
      const receiptChange =
        activeNonCreditSum > serverTotal
          ? roundMoney(activeNonCreditSum - serverTotal)
          : 0;

      const receiptItems = cart.map((item, idx) => ({
        nameAr: item.nameAr,
        unitNameAr: item.unitNameAr,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        discount: item.discount,
        promotionDiscount: appliedLinePromos[idx] || 0,
        total: item.total,
        isDecimal: item.isDecimal,
      }));

      await printThermalReceipt(
        {
          invoiceNumber: sale.invoiceNumber,
          saleDate: sale.saleDate || new Date(),
          items: receiptItems,
          subtotal: Number(sale.subtotal ?? subtotal),
          discount: Number(sale.discount ?? totalDiscount),
          promotionDiscount: Number(
            sale.promotionDiscount ?? promotionDiscountTotal
          ),
          loyaltyDiscount: Number(sale.loyaltyDiscount ?? loyaltyDiscount),
          loyaltyPointsEarned: Number(sale.loyaltyPointsEarned || 0),
          loyaltyPointsRedeemed: Number(sale.loyaltyPointsRedeemed || 0),
          taxAmount: Number(sale.taxAmount ?? totalTax),
          total: serverTotal,
          customer: selectedCustomer,
          paymentMethod: sale.paymentMethod || topPaymentMethod,
          amountPaid: receiptPaid,
          amountDue: Number(sale.amountDue ?? totalDue),
          change: receiptChange,
          userFullName:
            session?.user?.fullName || session?.user?.username || "مستخدم",
        },
        settings
      );

      setCart([]);
      setSelectedCustomer(null);
      setPaymentMethods([{ method: "CASH", amount: 0 }]);
      setInvoiceDiscountValue(0);
      setRedeemLoyaltyPoints(0);
      barcodeInputRef.current?.focus();
    } catch (error) {
      console.error("Error processing sale:", error);
      toast.error("حدث خطأ أثناء معالجة عملية البيع");
    } finally {
      setIsProcessing(false);
    }
  };

  const actionsRef = useRef({
    processSale,
    clearCart,
    holdCart,
    showCustomerDialog,
    showHeldCarts,
    showQuickAdd,
  });
  actionsRef.current = {
    processSale,
    clearCart,
    holdCart,
    showCustomerDialog,
    showHeldCarts,
    showQuickAdd,
  };

  useEffect(() => {
    const handleKeyPress = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const isEditable =
        tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";

      if (e.key === "F2") {
        e.preventDefault();
        barcodeInputRef.current?.focus();
        return;
      }

      if (e.key === "F9") {
        e.preventDefault();
        actionsRef.current.processSale();
        return;
      }

      if (e.key === "Escape") {
        e.preventDefault();
        if (actionsRef.current.showQuickAdd) {
          setShowQuickAdd(false);
          setNewBarcode("");
          return;
        }
        if (actionsRef.current.showCustomerDialog) {
          setShowCustomerDialog(false);
          return;
        }
        if (actionsRef.current.showHeldCarts) {
          setShowHeldCarts(false);
          return;
        }
        if (!isEditable || target === barcodeInputRef.current) {
          actionsRef.current.clearCart();
        }
      }
    };

    window.addEventListener("keydown", handleKeyPress);
    return () => window.removeEventListener("keydown", handleKeyPress);
  }, []);

  return (
    <div className="min-h-[calc(100vh-8rem)] flex flex-col lg:flex-row gap-4">
      {/* Left Panel - Products and Cart */}
      <div className="flex-1 flex flex-col gap-4">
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
                  <option key={w.id} value={w.id}>
                    {w.nameAr}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Search Bars: Barcode (with Scale Support) + Live Product Search */}
        <div className="bg-card rounded-lg border border-border p-4 space-y-3">
          <div className="flex gap-2">
            <div className="flex-1 relative">
              <Barcode className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
              <input
                ref={barcodeInputRef}
                type="text"
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleBarcodeSearch()}
                placeholder="امسح الباركود أو باركود الميزان الإلكتروني... (F2)"
                className="w-full pr-10 pl-4 py-3 bg-background border border-input rounded-md focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <button
              type="button"
              onClick={handleBarcodeSearch}
              className="px-6 bg-primary text-primary-foreground rounded-md hover:bg-primary/90 transition-colors"
              aria-label="بحث بالباركود"
            >
              <Search className="w-5 h-5" />
            </button>
          </div>

          <div className="relative">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="ابحث باسم المنتج أو الكود (SKU) لإضافته مباشرة..."
              className="w-full pr-10 pl-8 py-2 bg-background border border-input rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm("");
                  setSearchResults([]);
                }}
                className="absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="w-4 h-4" />
              </button>
            )}

            {searchTerm.trim() && (
              <div className="absolute left-0 right-0 top-full mt-1 bg-card border border-border rounded-lg shadow-lg z-30 max-h-64 overflow-y-auto">
                {isSearchingProducts ? (
                  <p className="p-3 text-sm text-muted-foreground text-center">
                    جاري البحث...
                  </p>
                ) : searchResults.length === 0 ? (
                  <p className="p-3 text-sm text-muted-foreground text-center">
                    لا توجد منتجات مطابقة
                  </p>
                ) : (
                  <div className="divide-y divide-border">
                    {searchResults.map((p) => {
                      const whStock = p.stock?.find(
                        (s) => s.warehouseId === selectedWarehouseId
                      );
                      const available = whStock
                        ? Number(whStock.availableQuantity)
                        : p.stock?.reduce(
                            (sum, s) => sum + Number(s.availableQuantity),
                            0
                          ) ?? 0;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            addToCart(p);
                            setSearchTerm("");
                            setSearchResults([]);
                            barcodeInputRef.current?.focus();
                          }}
                          className="w-full px-4 py-2.5 text-right hover:bg-accent transition-colors flex items-center justify-between gap-2"
                        >
                          <div>
                            <p className="font-medium text-sm">{p.nameAr}</p>
                            <p className="text-xs text-muted-foreground">
                              {p.sku} {p.barcode ? `• ${p.barcode}` : ""}
                              {p.productUnits && p.productUnits.length > 0
                                ? ` • ${p.productUnits.length + 1} وحدات`
                                : ""}
                            </p>
                          </div>
                          <div className="text-left">
                            <p className="font-semibold text-sm text-primary">
                              {formatCurrency(Number(p.sellingPrice))}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              المتوفر:{" "}
                              {formatNumber(available, p.unit?.isDecimal ? 2 : 0)}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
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
              <div className="flex flex-col items-center justify-center h-full py-12 text-muted-foreground">
                <ShoppingCart className="w-16 h-16 mb-4 opacity-20" />
                <p>السلة فارغة</p>
                <p className="text-sm mt-1">امسح منتج أو ابحث بالاسم لإضافته</p>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {cart.map((item, idx) => {
                  const appliedLinePromo = promoResult.linePromotions[item.id];
                  return (
                    <div
                      key={item.id}
                      className="p-4 hover:bg-accent/50 transition-colors"
                    >
                      <div className="flex items-start justify-between mb-2">
                        <div className="flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-medium text-foreground">
                              {item.nameAr}
                            </p>
                            {appliedLinePromo && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-green-100 text-green-700 font-medium">
                                <Gift className="w-3 h-3" />
                                {appliedLinePromo.promotionNameAr} (-
                                {formatCurrency(appliedLinePromos[idx] || 0)})
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {item.barcode}
                          </p>
                        </div>
                        <button
                          onClick={() => removeFromCart(item.id)}
                          className="text-destructive hover:bg-destructive/10 p-1 rounded-md"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() =>
                              updateQuantity(
                                item.id,
                                item.quantity - (item.isDecimal ? 0.25 : 1)
                              )
                            }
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
                            min={item.isDecimal ? "0.01" : "1"}
                            className="w-16 text-center font-medium bg-background border border-input rounded-md px-1 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                          />
                          <button
                            onClick={() =>
                              updateQuantity(
                                item.id,
                                item.quantity + (item.isDecimal ? 0.25 : 1)
                              )
                            }
                            className="w-8 h-8 bg-secondary hover:bg-secondary/80 rounded-md flex items-center justify-center"
                          >
                            <Plus className="w-4 h-4" />
                          </button>

                          {item.availableUnits.length > 1 ? (
                            <select
                              value={item.unitId}
                              onChange={(e) =>
                                updateItemUnit(item.id, e.target.value)
                              }
                              className="px-2 py-1 border rounded text-xs bg-background"
                            >
                              {item.availableUnits.map((u) => (
                                <option key={u.unitId} value={u.unitId}>
                                  {u.nameAr}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="text-xs text-muted-foreground px-1">
                              {item.unitNameAr}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 text-xs">
                          <span className="text-muted-foreground">خصم %</span>
                          <input
                            type="number"
                            value={item.discountPercent || ""}
                            onChange={(e) => {
                              const pct = Math.min(
                                100,
                                Math.max(0, Number(e.target.value) || 0)
                              );
                              applyItemDiscount(item.id, pct);
                            }}
                            min="0"
                            max="100"
                            placeholder="0"
                            className="w-14 text-center bg-background border border-input rounded px-1 py-1 text-xs"
                          />
                        </div>

                        <div className="text-left">
                          <p className="text-sm text-muted-foreground">
                            {formatCurrency(item.unitPrice)} ×{" "}
                            {formatNumber(
                              item.quantity,
                              item.isDecimal ? 3 : 0
                            )}
                          </p>
                          <p className="font-bold text-primary">
                            {formatCurrency(item.total)}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Right Panel - Customer, Loyalty & Payment */}
      <div className="w-full lg:w-96 flex flex-col gap-4">
        {/* Customer Selection */}
        <div className="bg-card rounded-lg border border-border p-4 space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-sm font-medium text-muted-foreground">
              العميل
            </label>
            <button
              type="button"
              onClick={() => setShowCustomerDialog(true)}
              className="text-xs text-primary hover:underline"
            >
              تغيير العميل
            </button>
          </div>
          {selectedCustomer ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between p-3 bg-accent rounded-md">
                <div>
                  <p className="font-medium">{selectedCustomer.nameAr}</p>
                  <p className="text-xs text-muted-foreground">
                    {selectedCustomer.phone || "بدون هاتف"} • الرصيد:{" "}
                    {formatCurrency(Number(selectedCustomer.currentBalance))}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCustomer(null)}
                  className="text-destructive hover:bg-destructive/10 p-1 rounded-md"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {loyaltyEnabled && (
                <div className="p-3 bg-amber-50/60 border border-amber-200 rounded-md space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1 font-medium text-amber-800">
                      <Award className="w-4 h-4" />
                      نقاط الولاء المتاحة: {customerLoyaltyPoints}
                    </span>
                    <span className="text-amber-700">
                      ({formatCurrency(customerLoyaltyPoints * pointValue)})
                    </span>
                  </div>
                  {customerLoyaltyPoints >= minRedeemPoints &&
                  maxRedeemablePoints >= minRedeemPoints ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min="0"
                        max={maxRedeemablePoints}
                        value={redeemLoyaltyPoints || ""}
                        onChange={(e) =>
                          setRedeemLoyaltyPoints(
                            Math.min(
                              maxRedeemablePoints,
                              Math.max(0, Math.floor(Number(e.target.value) || 0))
                            )
                          )
                        }
                        placeholder={`الحد الأدنى ${minRedeemPoints}`}
                        className="flex-1 px-2 py-1 border rounded bg-background text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setRedeemLoyaltyPoints(maxRedeemablePoints)
                        }
                        className="px-2 py-1 bg-amber-600 text-white rounded text-xs hover:bg-amber-700"
                      >
                        أقصى ({maxRedeemablePoints})
                      </button>
                    </div>
                  ) : (
                    <p className="text-muted-foreground">
                      الحد الأدنى للاستبدال: {minRedeemPoints} نقطة
                    </p>
                  )}
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowCustomerDialog(true)}
              className="w-full p-3 bg-secondary hover:bg-secondary/80 rounded-md flex items-center justify-center gap-2 transition-colors"
            >
              <User className="w-4 h-4" />
              <span>عميل نقدي (اضغط لاختيار عميل)</span>
            </button>
          )}
        </div>

        {/* Totals, Promotions & Invoice Discount */}
        <div className="bg-card rounded-lg border border-border p-4 space-y-2.5">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">المجموع الفرعي</span>
            <span className="font-medium">{formatCurrency(subtotal)}</span>
          </div>

          <div className="flex items-center justify-between gap-2 text-sm">
            <span className="text-muted-foreground">خصم الفاتورة</span>
            <div className="flex items-center gap-1">
              <select
                value={invoiceDiscountType}
                onChange={(e) => {
                  setInvoiceDiscountType(
                    e.target.value as "PERCENT" | "AMOUNT"
                  );
                  setInvoiceDiscountValue(0);
                }}
                className="px-2 py-1 border rounded text-xs bg-background"
              >
                <option value="PERCENT">%</option>
                <option value="AMOUNT">{settings.currencySymbol || "ج.م"}</option>
              </select>
              <input
                type="number"
                value={invoiceDiscountValue || ""}
                onChange={(e) =>
                  setInvoiceDiscountValue(
                    Math.max(0, Number(e.target.value) || 0)
                  )
                }
                min="0"
                max={invoiceDiscountType === "PERCENT" ? "100" : undefined}
                placeholder="0"
                className="w-20 px-2 py-1 border rounded text-xs bg-background text-center"
              />
            </div>
          </div>

          {promotionDiscountTotal > 0 && (
            <div className="flex justify-between text-sm text-green-700 bg-green-50 px-2 py-1 rounded">
              <span className="flex items-center gap-1">
                <Gift className="w-3.5 h-3.5" />
                خصم العروض الترويجية
                {promoResult.invoicePromotion
                  ? ` (${promoResult.invoicePromotion.promotionNameAr})`
                  : ""}
              </span>
              <span>- {formatCurrency(promotionDiscountTotal)}</span>
            </div>
          )}

          {loyaltyDiscount > 0 && (
            <div className="flex justify-between text-sm text-amber-700 bg-amber-50 px-2 py-1 rounded">
              <span>خصم نقاط الولاء ({effectiveRedeemPoints} نقطة)</span>
              <span>- {formatCurrency(loyaltyDiscount)}</span>
            </div>
          )}

          {totalDiscount > 0 && (
            <div className="flex justify-between text-sm text-green-600">
              <span>إجمالي الخصومات</span>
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

          {selectedCustomer && estimatedEarnedPoints > 0 && (
            <p className="text-xs text-muted-foreground text-center">
              سيكتسب العميل +{estimatedEarnedPoints} نقطة ولاء بعد هذه الفاتورة
            </p>
          )}
        </div>

        {/* Payment Methods */}
        <div className="bg-card rounded-lg border border-border p-4 space-y-4">
          <label className="text-sm font-medium text-muted-foreground block">
            طرق الدفع
          </label>

          {paymentMethods.map((pm, index) => {
            const otherSum = roundMoney(
              paymentMethods
                .filter((_, idx) => idx !== index)
                .reduce((s, item) => s + (item.amount || 0), 0)
            );
            const remainingForMethod = roundMoney(
              Math.max(0, grandTotal - otherSum)
            );

            return (
              <div
                key={index}
                className="p-3 bg-secondary/50 rounded-lg space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {pm.method === "CASH" && <DollarSign className="w-4 h-4" />}
                    {pm.method === "CARD" && <CreditCard className="w-4 h-4" />}
                    {pm.method === "CREDIT" && <User className="w-4 h-4" />}
                    <select
                      value={pm.method}
                      onChange={(e) => {
                        const nextMethod = e.target.value as
                          | "CASH"
                          | "CARD"
                          | "CREDIT";
                        const updated = [...paymentMethods];
                        updated[index] = {
                          method: nextMethod,
                          amount:
                            pm.amount > 0 ? pm.amount : remainingForMethod,
                        };
                        setPaymentMethods(updated);
                      }}
                      className="text-sm font-medium bg-background border border-input rounded px-2 py-0.5"
                    >
                      <option value="CASH">نقدي</option>
                      <option value="CARD">بطاقة</option>
                      <option value="CREDIT">آجل</option>
                    </select>
                  </div>
                  <button
                    type="button"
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

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs text-muted-foreground">
                      {pm.method === "CREDIT" ? "المبلغ الآجل" : "المبلغ"}
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const newMethods = [...paymentMethods];
                        newMethods[index] = {
                          ...newMethods[index],
                          amount: remainingForMethod,
                        };
                        setPaymentMethods(newMethods);
                      }}
                      className="text-xs text-primary hover:underline"
                    >
                      ملء المتبقي
                    </button>
                  </div>
                  <input
                    type="number"
                    value={pm.amount || ""}
                    onChange={(e) => {
                      const newMethods = [...paymentMethods];
                      newMethods[index] = {
                        ...newMethods[index],
                        amount: Number(e.target.value) || 0,
                      };
                      setPaymentMethods(newMethods);
                    }}
                    placeholder="0.00"
                    className="w-full p-2 bg-background border border-input rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>

                {pm.method === "CREDIT" && (
                  <div className="text-xs text-muted-foreground">
                    {selectedCustomer ? (
                      <>
                        <p>
                          الرصيد الحالي:{" "}
                          {formatCurrency(
                            Number(selectedCustomer.currentBalance)
                          )}
                        </p>
                        <p>
                          الحد الائتماني:{" "}
                          {formatCurrency(Number(selectedCustomer.creditLimit))}
                        </p>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowCustomerDialog(true)}
                        className="text-yellow-600 underline"
                      >
                        يرجى اختيار عميل للبيع الآجل
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          <button
            type="button"
            onClick={() => {
              const availableMethods = (
                ["CASH", "CARD", "CREDIT"] as const
              ).filter(
                (m) => !paymentMethods.some((pm) => pm.method === m)
              );
              if (availableMethods.length > 0) {
                const remaining = roundMoney(
                  Math.max(0, grandTotal - totalEnteredPayment)
                );
                setPaymentMethods([
                  ...paymentMethods,
                  { method: availableMethods[0], amount: remaining },
                ]);
              }
            }}
            disabled={paymentMethods.length >= 3}
            className="w-full p-2 text-sm bg-primary/10 text-primary rounded-md hover:bg-primary/20 transition-colors disabled:opacity-50"
          >
            + إضافة طريقة دفع أخرى
          </button>
        </div>

        {/* Total Paid and Change */}
        <div className="bg-card rounded-lg border border-border p-4 space-y-2">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">المدفوع (نقدي/بطاقة)</span>
            <span className="font-medium">{formatCurrency(nonCreditPaid)}</span>
          </div>
          {hasCredit && (
            <div className="flex justify-between text-sm text-amber-600">
              <span>المبلغ الآجل</span>
              <span className="font-medium">
                {formatCurrency(
                  creditAmount > 0
                    ? creditAmount
                    : paymentMethods.length === 1
                      ? grandTotal
                      : 0
                )}
              </span>
            </div>
          )}
          {change > 0 && (
            <div className="p-2 bg-green-500/10 rounded-md text-center">
              <p className="text-sm text-muted-foreground">الباقي</p>
              <p className="text-xl font-bold text-green-600">
                {formatCurrency(change)}
              </p>
            </div>
          )}
          {!hasCredit && change < 0 && grandTotal > 0 && (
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
            type="button"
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
            type="button"
            onClick={() => setShowHeldCarts(true)}
            disabled={heldCarts.length === 0}
            className="p-3 bg-secondary text-foreground rounded-lg font-semibold hover:bg-secondary/80 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-1 text-sm"
          >
            <PlayCircle className="w-4 h-4" />
            <span>استعادة ({heldCarts.length})</span>
          </button>
          <button
            type="button"
            onClick={holdCart}
            disabled={cart.length === 0}
            className="p-3 bg-amber-600 text-white rounded-lg font-semibold hover:bg-amber-600/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-1 text-sm"
          >
            <PauseCircle className="w-4 h-4" />
            <span>تعليق</span>
          </button>
        </div>

        <button
          type="button"
          onClick={clearCart}
          disabled={cart.length === 0}
          className="w-full p-3 bg-destructive text-destructive-foreground rounded-lg font-semibold hover:bg-destructive/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2 mt-2"
        >
          <X className="w-4 h-4" />
          <span>إلغاء السلة (ESC)</span>
        </button>

        {/* Keyboard Shortcuts */}
        <div className="bg-muted rounded-lg p-3 text-xs text-muted-foreground space-y-1">
          <p>
            <kbd className="px-2 py-1 bg-background rounded">F2</kbd> البحث عن
            منتج
          </p>
          <p>
            <kbd className="px-2 py-1 bg-background rounded">F9</kbd> إتمام البيع
          </p>
          <p>
            <kbd className="px-2 py-1 bg-background rounded">ESC</kbd> إغلاق /
            إلغاء السلة
          </p>
        </div>

        {/* Customer Selection Dialog */}
        {showCustomerDialog && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-card rounded-xl border border-border p-6 max-w-lg w-full max-h-[85vh] overflow-y-auto space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">اختيار العميل</h2>
                <button
                  type="button"
                  onClick={() => setShowCustomerDialog(false)}
                  className="p-1 hover:bg-muted rounded-md"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder="ابحث بالاسم أو رقم الهاتف أو الكود..."
                  className="flex-1 px-3 py-2 border rounded-lg text-sm bg-background focus:outline-none focus:ring-2 focus:ring-primary"
                />
                <button
                  type="button"
                  onClick={() => setShowInlineNewCustomer((prev) => !prev)}
                  className="flex items-center gap-1 px-3 py-2 bg-primary text-primary-foreground rounded-lg text-sm hover:bg-primary/90"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>عميل جديد</span>
                </button>
              </div>

              {showInlineNewCustomer && (
                <form
                  onSubmit={handleQuickCreateCustomer}
                  className="p-3 bg-muted/50 rounded-lg border space-y-2"
                >
                  <p className="text-sm font-medium">إضافة عميل سريع</p>
                  <input
                    type="text"
                    value={newCustomerForm.nameAr}
                    onChange={(e) =>
                      setNewCustomerForm({
                        ...newCustomerForm,
                        nameAr: e.target.value,
                      })
                    }
                    placeholder="اسم العميل *"
                    className="w-full px-3 py-2 border rounded-md text-sm bg-background"
                    required
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={newCustomerForm.phone}
                      onChange={(e) =>
                        setNewCustomerForm({
                          ...newCustomerForm,
                          phone: e.target.value,
                        })
                      }
                      placeholder="رقم الهاتف"
                      className="w-full px-3 py-2 border rounded-md text-sm bg-background"
                    />
                    <input
                      type="number"
                      value={newCustomerForm.creditLimit || ""}
                      onChange={(e) =>
                        setNewCustomerForm({
                          ...newCustomerForm,
                          creditLimit: Number(e.target.value) || 0,
                        })
                      }
                      placeholder="الحد الائتماني"
                      min="0"
                      className="w-full px-3 py-2 border rounded-md text-sm bg-background"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowInlineNewCustomer(false)}
                      className="px-3 py-1.5 border rounded-md text-xs hover:bg-muted"
                    >
                      إلغاء
                    </button>
                    <button
                      type="submit"
                      disabled={isCreatingCustomer}
                      className="px-3 py-1.5 bg-primary text-primary-foreground rounded-md text-xs disabled:opacity-50"
                    >
                      {isCreatingCustomer ? "جاري الحفظ..." : "حفظ واختيار"}
                    </button>
                  </div>
                </form>
              )}

              <button
                type="button"
                onClick={() => {
                  setSelectedCustomer(null);
                  setShowCustomerDialog(false);
                }}
                className="w-full p-2.5 text-sm border rounded-lg hover:bg-accent text-center"
              >
                عميل نقدي (بدون حساب عميل)
              </button>

              {isLoadingCustomers ? (
                <p className="text-center py-6 text-sm text-muted-foreground">
                  جاري تحميل العملاء...
                </p>
              ) : customersList.length === 0 ? (
                <p className="text-center py-6 text-sm text-muted-foreground">
                  لا يوجد عملاء مطابقون
                </p>
              ) : (
                <div className="divide-y border rounded-lg max-h-64 overflow-y-auto">
                  {customersList.map((customer) => (
                    <button
                      key={customer.id}
                      type="button"
                      onClick={() => {
                        setSelectedCustomer(customer);
                        setShowCustomerDialog(false);
                      }}
                      className="w-full p-3 text-right hover:bg-accent transition-colors flex items-center justify-between"
                    >
                      <div>
                        <p className="font-medium text-sm">{customer.nameAr}</p>
                        <p className="text-xs text-muted-foreground">
                          {customer.code}{" "}
                          {customer.phone ? `• ${customer.phone}` : ""}
                          {customer.loyaltyPoints
                            ? ` • نقاط: ${customer.loyaltyPoints}`
                            : ""}
                        </p>
                      </div>
                      <div className="text-left text-xs">
                        <p>
                          الرصيد:{" "}
                          {formatCurrency(Number(customer.currentBalance))}
                        </p>
                        <p className="text-muted-foreground">
                          الحد: {formatCurrency(Number(customer.creditLimit))}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Held Carts Modal */}
        {showHeldCarts && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-card rounded-lg border border-border p-6 max-w-2xl w-full max-h-[80vh] overflow-y-auto">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-semibold">العمليات المعلقة</h2>
                <button
                  type="button"
                  onClick={() => setShowHeldCarts(false)}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {heldCarts.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <Package className="w-12 h-12 mx-auto mb-4 opacity-50" />
                  <p>لا توجد عمليات معلقة</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {heldCarts.map((held) => (
                    <div
                      key={held.id}
                      className="p-4 bg-secondary/50 rounded-lg border border-border"
                    >
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <p className="font-medium">{held.holdNumber}</p>
                          <p className="text-sm text-muted-foreground">
                            {Array.isArray(held.items) ? held.items.length : 0}{" "}
                            منتج
                            {held.customer && (
                              <>, العميل: {held.customer.nameAr}</>
                            )}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => resumeCart(held)}
                            className="px-3 py-1 bg-primary text-primary-foreground rounded-md text-sm hover:bg-primary/90"
                          >
                            استعادة
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteHeldCart(held)}
                            className="px-3 py-1 bg-destructive text-destructive-foreground rounded-md text-sm hover:bg-destructive/90"
                          >
                            حذف
                          </button>
                        </div>
                      </div>
                      <div className="text-sm">
                        <p>
                          إجمالي:{" "}
                          <span className="font-semibold">
                            {formatCurrency(Number(held.total))}
                          </span>
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex justify-end gap-2 mt-6">
                <button
                  type="button"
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
                <h3 className="text-lg font-semibold text-foreground">
                  إضافة منتج جديد بالباركود
                </h3>
                <button
                  type="button"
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
                  <label className="block text-sm font-medium mb-1">
                    اسم المنتج بالعربي *
                  </label>
                  <input
                    type="text"
                    value={quickAddForm.nameAr}
                    onChange={(e) =>
                      setQuickAddForm({
                        ...quickAddForm,
                        nameAr: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                    placeholder="مثال: عبوة شيبسي"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium mb-1">
                      سعر البيع *
                    </label>
                    <input
                      type="number"
                      value={quickAddForm.sellingPrice || ""}
                      onChange={(e) =>
                        setQuickAddForm({
                          ...quickAddForm,
                          sellingPrice: Number(e.target.value),
                        })
                      }
                      className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                      min="0"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">
                      سعر التكلفة
                    </label>
                    <input
                      type="number"
                      value={quickAddForm.costPrice || ""}
                      onChange={(e) =>
                        setQuickAddForm({
                          ...quickAddForm,
                          costPrice: Number(e.target.value),
                        })
                      }
                      className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                      min="0"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium mb-1">
                      الفئة *
                    </label>
                    <select
                      value={quickAddForm.categoryId}
                      onChange={(e) =>
                        setQuickAddForm({
                          ...quickAddForm,
                          categoryId: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                    >
                      <option value="">اختر الفئة</option>
                      {categories.map((cat: any) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.nameAr}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">
                      الوحدة *
                    </label>
                    <select
                      value={quickAddForm.unitId}
                      onChange={(e) =>
                        setQuickAddForm({
                          ...quickAddForm,
                          unitId: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                    >
                      <option value="">اختر الوحدة</option>
                      {units.map((unit: any) => (
                        <option key={unit.id} value={unit.id}>
                          {unit.nameAr}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium mb-1">
                      نسبة الضريبة (%)
                    </label>
                    <input
                      type="number"
                      value={quickAddForm.taxRate || ""}
                      onChange={(e) =>
                        setQuickAddForm({
                          ...quickAddForm,
                          taxRate: Number(e.target.value),
                        })
                      }
                      className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                      min="0"
                      max="100"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">
                      الرصيد الافتتاحي
                    </label>
                    <input
                      type="number"
                      value={quickAddForm.initialStock}
                      onChange={(e) =>
                        setQuickAddForm({
                          ...quickAddForm,
                          initialStock: Math.max(
                            0,
                            Number(e.target.value) || 0
                          ),
                        })
                      }
                      className="w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                      min="0"
                    />
                  </div>
                </div>
              </div>

              <div className="flex gap-2 mt-6">
                <button
                  type="button"
                  onClick={handleQuickAddProduct}
                  disabled={isCreatingProduct}
                  className="flex-1 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-50"
                >
                  {isCreatingProduct ? "جاري الإنشاء..." : "إنشاء وإضافة للسلة"}
                </button>
                <button
                  type="button"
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
