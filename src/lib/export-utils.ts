import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export function exportToExcel(
  data: any[],
  filename: string,
  sheetName: string = "Sheet1"
) {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(data);
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  XLSX.writeFile(wb, `${filename}.xlsx`);
}

export function exportToPDF(
  data: any[],
  filename: string,
  title: string,
  columns: { header: string; key: string }[]
) {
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

  doc.save(`${filename}.pdf`);
}
