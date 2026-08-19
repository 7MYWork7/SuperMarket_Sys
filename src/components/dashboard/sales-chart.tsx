"use client";

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";

const data = [
  { name: "السبت", مبيعات: 4000, مشتريات: 2400 },
  { name: "الأحد", مبيعات: 3000, مشتريات: 1398 },
  { name: "الاثنين", مبيعات: 2000, مشتريات: 9800 },
  { name: "الثلاثاء", مبيعات: 2780, مشتريات: 3908 },
  { name: "الأربعاء", مبيعات: 1890, مشتريات: 4800 },
  { name: "الخميس", مبيعات: 2390, مشتريات: 3800 },
  { name: "الجمعة", مبيعات: 3490, مشتريات: 4300 },
];

export default function SalesChart() {
  return (
    <div className="bg-card rounded-lg border border-border p-6">
      <h3 className="text-lg font-semibold text-foreground mb-4">
        المبيعات والمشتريات الأسبوعية
      </h3>
      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
          <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" />
          <YAxis stroke="hsl(var(--muted-foreground))" />
          <Tooltip
            contentStyle={{
              backgroundColor: "hsl(var(--card))",
              border: "1px solid hsl(var(--border))",
              borderRadius: "6px",
            }}
          />
          <Legend />
          <Line
            type="monotone"
            dataKey="مبيعات"
            stroke="hsl(var(--primary))"
            strokeWidth={2}
            dot={{ fill: "hsl(var(--primary))" }}
          />
          <Line
            type="monotone"
            dataKey="مشتريات"
            stroke="hsl(142.1 76.2% 36.3%)"
            strokeWidth={2}
            dot={{ fill: "hsl(142.1 76.2% 36.3%)" }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
