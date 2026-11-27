import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function printHtmlDocument(html: string): boolean {
  if (typeof window === "undefined") return false;
  const printWindow = window.open("", "_blank");
  if (!printWindow) return false;
  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  return true;
}

export async function exportToExcel(
  data: Record<string, unknown>[],
  filename: string,
  sheetName: string = "Sheet1"
): Promise<void> {
  const ExcelJSModule = await import("exceljs");
  const WorkbookConstructor =
    ExcelJSModule.Workbook ?? ExcelJSModule.default?.Workbook;

  if (!WorkbookConstructor) {
    throw new Error("ExcelJS Workbook constructor is unavailable");
  }

  const workbook = new WorkbookConstructor();
  const worksheet = workbook.addWorksheet(sheetName, {
    views: [{ rightToLeft: true }],
  });

  if (data.length > 0) {
    const columnKeys = Array.from(
      new Set(data.flatMap((row) => Object.keys(row)))
    );

    worksheet.columns = columnKeys.map((key) => ({
      header: key,
      key,
      width: Math.max(15, key.length + 4),
    }));

    worksheet.getRow(1).font = { bold: true };

    for (const row of data) {
      worksheet.addRow(row);
    }
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${filename}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportToPDF(
  data: Record<string, unknown>[],
  _filename: string,
  title: string,
  columns: { header: string; key: string }[]
) {
  if (typeof window !== "undefined") {
    const headerCells = columns
      .map((col) => `<th>${escapeHtml(col.header)}</th>`)
      .join("");
    const bodyRows = data
      .map((row) => {
        const cells = columns
          .map((col) => `<td>${escapeHtml(row[col.key] ?? "")}</td>`)
          .join("");
        return `<tr>${cells}</tr>`;
      })
      .join("");

    const printedAt = new Date().toLocaleString("ar-EG");
    const html = `<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="UTF-8">
  <title>${escapeHtml(title)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body { font-family: 'Cairo', 'Segoe UI', Tahoma, Arial, sans-serif; color: #111827; direction: rtl; margin: 0; padding: 16px; font-size: 12px; }
    .header { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 2px solid #1f2937; padding-bottom: 10px; margin-bottom: 16px; }
    h1 { margin: 0; font-size: 18px; }
    .meta { color: #6b7280; font-size: 11px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th, td { border: 1px solid #d1d5db; padding: 7px 10px; text-align: right; }
    thead th { background: #f3f4f6; font-weight: 700; }
    tbody tr:nth-child(even) { background: #f9fafb; }
    .footer { margin-top: 16px; font-size: 11px; color: #6b7280; text-align: center; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <div class="header">
    <h1>${escapeHtml(title)}</h1>
    <div class="meta">تاريخ الطباعة: ${escapeHtml(printedAt)}</div>
  </div>
  <table>
    <thead><tr>${headerCells}</tr></thead>
    <tbody>${bodyRows || `<tr><td colspan="${columns.length}" style="text-align:center">لا توجد بيانات</td></tr>`}</tbody>
  </table>
  <div class="footer">عدد السجلات: ${data.length}</div>
  <script>window.onload = function() { window.print(); }</script>
</body>
</html>`;

    if (printHtmlDocument(html)) {
      return;
    }
  }

  // Fallback if popup is blocked or unavailable
  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.text(title, 14, 22);
  const headers = columns.map((col) => col.header);
  const keys = columns.map((col) => col.key);
  const rows = data.map((row) =>
    keys.map((key) => {
      const val = row[key];
      return val !== null && val !== undefined ? String(val) : "";
    })
  );
  autoTable(doc, {
    head: [headers],
    body: rows,
    startY: 30,
    styles: { fontSize: 10 },
    headStyles: { fillColor: [66, 66, 66] },
  });
  doc.save(`${_filename}.pdf`);
}
