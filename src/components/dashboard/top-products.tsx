import { TrendingUp } from "lucide-react";
import { formatNumber } from "@/lib/utils";

interface TopProductsProps {
  products: any[];
}

export default function TopProducts({ products }: TopProductsProps) {
  return (
    <div className="bg-card rounded-lg border border-border p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-foreground">
          أكثر المنتجات مبيعاً
        </h3>
        <TrendingUp className="w-5 h-5 text-green-500" />
      </div>

      <div className="space-y-4">
        {products.length === 0 ? (
          <p className="text-center text-muted-foreground py-8">
            لا توجد بيانات حتى الآن
          </p>
        ) : (
          products.map((product, index) => (
            <div
              key={product.id}
              className="flex items-center justify-between pb-4 border-b border-border last:border-0"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center">
                  <span className="text-sm font-bold text-primary">
                    {index + 1}
                  </span>
                </div>
                <div>
                  <p className="font-medium text-foreground">
                    {product.nameAr}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {product.category.nameAr}
                  </p>
                </div>
              </div>
              <div className="text-left">
                <p className="font-semibold text-foreground">
                  {formatNumber(product.totalSold, 0)} وحدة
                </p>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
