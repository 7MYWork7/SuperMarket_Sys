import { AlertTriangle } from "lucide-react";
import { formatNumber } from "@/lib/utils";

interface LowStockAlertProps {
  products: any[];
}

export default function LowStockAlert({ products }: LowStockAlertProps) {
  return (
    <div className="bg-card rounded-lg border border-border p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-foreground">
          تنبيهات المخزون المنخفض
        </h3>
        <AlertTriangle className="w-5 h-5 text-orange-500" />
      </div>

      <div className="space-y-4">
        {products.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-muted-foreground">
              لا توجد منتجات منخفضة المخزون
            </p>
            <p className="text-sm text-muted-foreground mt-1">
              جميع المنتجات في المستوى الطبيعي
            </p>
          </div>
        ) : (
          products.map((stock) => (
            <div
              key={stock.id}
              className="flex items-center justify-between pb-4 border-b border-border last:border-0"
            >
              <div>
                <p className="font-medium text-foreground">
                  {stock.product.nameAr}
                </p>
                <p className="text-sm text-muted-foreground">
                  {stock.warehouse.nameAr}
                </p>
              </div>
              <div className="text-left">
                <p className="font-semibold text-orange-600">
                  {formatNumber(Number(stock.availableQuantity), 0)} وحدة
                </p>
                <p className="text-xs text-muted-foreground">
                  الحد الأدنى: {stock.product.reorderLevel}
                </p>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
