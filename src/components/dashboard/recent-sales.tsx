import { formatCurrency, formatDateTime } from "@/lib/utils";
import { Receipt } from "lucide-react";

interface RecentSalesProps {
  sales: any[];
}

export default function RecentSales({ sales }: RecentSalesProps) {
  return (
    <div className="bg-card rounded-lg border border-border p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-foreground">أحدث المبيعات</h3>
        <Receipt className="w-5 h-5 text-muted-foreground" />
      </div>

      <div className="space-y-4">
        {sales.length === 0 ? (
          <p className="text-center text-muted-foreground py-8">
            لا توجد مبيعات حتى الآن
          </p>
        ) : (
          sales.map((sale) => (
            <div
              key={sale.id}
              className="flex items-center justify-between pb-4 border-b border-border last:border-0"
            >
              <div>
                <p className="font-medium text-foreground">
                  {sale.invoiceNumber}
                </p>
                <p className="text-sm text-muted-foreground">
                  {sale.customer?.name || "عميل نقدي"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {formatDateTime(sale.saleDate)}
                </p>
              </div>
              <div className="text-left">
                <p className="font-semibold text-green-600">
                  {formatCurrency(Number(sale.total))}
                </p>
                <p className="text-xs text-muted-foreground">
                  {sale.user?.fullName}
                </p>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
