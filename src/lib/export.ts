import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { AssessmentIndicator, Institution, PerformanceAssessment } from '../types/eduhr.ts';

export function exportToExcel(
  filename: string,
  sheetName: string,
  columns: { header: string; key: string }[],
  rows: Record<string, unknown>[],
): void {
  const mappedRows = rows.map((row) => {
    const out: Record<string, unknown> = {};
    columns.forEach((col) => {
      out[col.header] = row[col.key] ?? '';
    });
    return out;
  });

  const worksheet = XLSX.utils.json_to_sheet(mappedRows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export function exportToPdf(params: {
  title: string;
  subtitle?: string;
  institution?: Institution | null;
  headers: string[];
  rows: (string | number)[][];
  filename: string;
  orientation?: 'portrait' | 'landscape';
}): void {
  const doc = new jsPDF({
    orientation: params.orientation ?? 'landscape',
    unit: 'pt',
    format: 'a4',
  });

  const instName = params.institution?.name || 'Lembaga Pendidikan EduHR';
  const instAddr = params.institution?.address || '';

  doc.setFillColor(15, 39, 68);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 64, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(instName, 36, 28);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(instAddr, 36, 46);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(params.title, 36, 92);

  if (params.subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(71, 85, 105);
    doc.text(params.subtitle, 36, 108);
  }

  autoTable(doc, {
    startY: params.subtitle ? 122 : 108,
    head: [params.headers],
    body: params.rows,
    theme: 'grid',
    styles: {
      fontSize: 8.5,
      cellPadding: 6,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.5,
    },
    headStyles: {
      fillColor: [15, 39, 68],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { left: 36, right: 36 },
  });

  const pageCount = doc.getNumberOfPages();
  const printDate = new Date().toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    const pageH = doc.internal.pageSize.getHeight();
    const pageW = doc.internal.pageSize.getWidth();
    doc.text(`Dicetak melalui EduHR pada ${printDate}`, 36, pageH - 22);
    doc.text(`Halaman ${i} dari ${pageCount}`, pageW - 105, pageH - 22);
  }

  doc.save(params.filename.endsWith('.pdf') ? params.filename : `${params.filename}.pdf`);
}

export function exportAssessmentPdf(
  assessment: PerformanceAssessment,
  indicators: AssessmentIndicator[],
  institution?: Institution | null,
): void {
  const rows = indicators.map((ind, idx) => {
    const found = assessment.scores.find((s) => s.indicatorId === ind.id);
    return [
      idx + 1,
      ind.name,
      ind.category,
      `${found?.score ?? 0} / 5`,
      `${(((found?.score ?? 0) / 5) * 100).toFixed(0)}%`,
    ];
  });

  exportToPdf({
    title: `Laporan Penilaian Kinerja Guru — ${assessment.employeeName ?? '-'}`,
    subtitle: `Periode: ${assessment.period} | NIP/NUPTK: ${assessment.employeeNip ?? '-'} | Rata-rata: ${assessment.averageScore} (${assessment.percentageScore}% · ${assessment.predicate})`,
    institution,
    headers: ['No', 'Aspek Penilaian', 'Kategori', 'Skor (1-5)', 'Capaian'],
    rows,
    filename: `PKG_${(assessment.employeeName || 'Guru').replace(/\s+/g, '_')}_${assessment.period.replace(/\s+/g, '_')}.pdf`,
    orientation: 'portrait',
  });
}

export function formatCurrencyIdr(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDateId(dateStr: string): string {
  if (!dateStr || dateStr === '-') return '-';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}
