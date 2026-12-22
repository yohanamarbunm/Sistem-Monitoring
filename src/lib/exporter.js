// Modul export laporan SISHUM (client-side, jujur & fungsional).
// PDF: jsPDF (terpasang). Spreadsheet: CSV multi-sheet (dibuka Excel/Sheets).
// Dokumen: HTML-based .doc (dibuka Word). Semua export dicatat ke ReportExport.

import { base44 } from "@/api/base44Client";
import { logAudit } from "@/lib/audit";
import { formatTanggalID, toISODate } from "@/lib/sikom";

function download(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function csvCell(v) {
  if (v === null || v === undefined) return "";
  const s = String(v).replace(/"/g, '""');
  return `"${s}"`;
}
function rowsToCsv(rows) {
  if (!rows.length) return "";
  const header = rows[0].map(csvCell).join(",");
  const body = rows
    .slice(1)
    .map((r) => r.map(csvCell).join(","))
    .join("\n");
  return header + "\n" + body;
}

async function recordExport(format, reportId, status, filePath) {
  try {
    const me = await base44.auth.me();
    await base44.entities.ReportExport.create({
      user_id: me?.id || "",
      report_id: reportId || "",
      format,
      file_path: filePath || "",
      status,
    });
    await logAudit(`Download Laporan ${format}`, {
      entity_type: "MonitoringReport",
      entity_id: reportId || "",
      detail: filePath || "",
    });
  } catch (e) {
    console.warn("recordExport gagal", e?.message);
  }
}

// ============ PDF ============
export async function exportPDF(opts) {
  const { title, periode, executiveSummary, sections, tables, fileName } = opts;
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const M = 40;
  let y = 56;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("SISHUM — Sistem Informasi Monitoring Kehumasan", M, y);
  y += 22;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(13);
  doc.text(title, M, y);
  y += 18;
  doc.setFontSize(10);
  doc.setTextColor(90);
  doc.text(`Periode: ${periode}`, M, y);
  y += 14;
  doc.text(`Dibuat: ${formatTanggalID(new Date(), true)}`, M, y);
  y += 22;
  doc.setTextColor(0);

  if (executiveSummary) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("Executive Summary", M, y);
    y += 16;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    const lines = doc.splitTextToSize(executiveSummary, W - M * 2);
    doc.text(lines, M, y);
    y += lines.length * 13 + 12;
  }

  (sections || []).forEach((s) => {
    if (y > 760) {
      doc.addPage();
      y = 56;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text(s.title, M, y);
    y += 16;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    if (s.text) {
      const l = doc.splitTextToSize(s.text, W - M * 2);
      doc.text(l, M, y);
      y += l.length * 13 + 6;
    }
    if (s.items) {
      s.items.forEach(([k, v]) => {
        const l = doc.splitTextToSize(`${k}: ${v}`, W - M * 2);
        doc.text(l, M, y);
        y += l.length * 13;
      });
      y += 6;
    }
  });

  (tables || []).forEach((t) => {
    if (y > 720) {
      doc.addPage();
      y = 56;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text(t.title, M, y);
    y += 14;
    const cols = t.rows[0];
    const colW = (W - M * 2) / cols.length;
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    cols.forEach((c, i) => doc.text(String(c).slice(0, 40), M + i * colW, y));
    y += 12;
    doc.setFont("helvetica", "normal");
    t.rows.slice(1, 200).forEach((row) => {
      if (y > 780) {
        doc.addPage();
        y = 56;
      }
      row.forEach((c, i) => doc.text(String(c ?? "").slice(0, 40), M + i * colW, y));
      y += 11;
    });
    y += 12;
  });

  doc.setFontSize(8);
  doc.setTextColor(120);
  doc.text("Dokumen ini dihasilkan otomatis oleh SISHUM — RSUP H. Adam Malik Medan", M, 820);

  const fname = (fileName || "laporan") + ".pdf";
  doc.save(fname);
  await recordExport("PDF", opts.reportId, "Completed", fname);
}

// ============ XLSX (CSV multi-sheet) ============
export async function exportXLSX(opts) {
  const { sheets, fileName } = opts; // sheets: [{ name, rows }]
  // Gabungkan multi-sheet dalam satu file CSV dengan pemisah sheet.
  let content = "";
  sheets.forEach((s, idx) => {
    if (idx > 0) content += "\n\n";
    content += `### Sheet: ${s.name} ###\n`;
    content += rowsToCsv(s.rows);
  });
  const fname = (fileName || "laporan") + ".csv";
  download(fname, "\uFEFF" + content, "text/csv;charset=utf-8");
  await recordExport("XLSX", opts.reportId, "Completed", fname);
}

// ============ DOCX (HTML .doc) ============
export async function exportDOCX(opts) {
  const { title, periode, executiveSummary, sections, tables, fileName } = opts;
  let html = `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'><head><meta charset='utf-8'><title>${title}</title>
  <style>body{font-family:Calibri,sans-serif;color:#1a2233}h1{font-size:20pt}h2{font-size:14pt;border-bottom:1px solid #ccc}table{border-collapse:collapse;width:100%;font-size:9pt}td,th{border:1px solid #999;padding:4px 6px}</style></head><body>`;
  html += `<h1>SISHUM — Sistem Informasi Monitoring Kehumasan</h1>`;
  html += `<h2>${title}</h2>`;
  html += `<p><b>Periode:</b> ${periode}<br><b>Dibuat:</b> ${formatTanggalID(new Date(), true)}</p>`;
  if (executiveSummary) html += `<h2>Executive Summary</h2><p>${executiveSummary}</p>`;
  (sections || []).forEach((s) => {
    html += `<h2>${s.title}</h2>`;
    if (s.text) html += `<p>${s.text}</p>`;
    if (s.items)
      html += "<ul>" + s.items.map(([k, v]) => `<li><b>${k}:</b> ${v}</li>`).join("") + "</ul>";
  });
  (tables || []).forEach((t) => {
    html +=
      `<h2>${t.title}</h2><table><tr>` + t.rows[0].map((c) => `<th>${c}</th>`).join("") + "</tr>";
    t.rows
      .slice(1)
      .forEach((r) => (html += "<tr>" + r.map((c) => `<td>${c ?? ""}</td>`).join("") + "</tr>"));
    html += "</table>";
  });
  html += `<p style="font-size:8pt;color:#888;margin-top:24px">Dokumen dihasilkan otomatis oleh SISHUM — RSUP H. Adam Malik Medan</p>`;
  html += "</body></html>";
  const fname = (fileName || "laporan") + ".doc";
  download(fname, html, "application/msword");
  await recordExport("DOCX", opts.reportId, "Completed", fname);
}

export { toISODate };
