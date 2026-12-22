// Utilitas format Indonesia + helper umum SISHUM

export const BULAN_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];
export const BULAN_ID_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

export function formatTanggalID(value, withTime = false) {
  if (!value) return "-";
  const d = new Date(value);
  if (isNaN(d.getTime())) return "-";
  const tgl = d.getDate();
  const bln = BULAN_ID[d.getMonth()];
  const thn = d.getFullYear();
  if (withTime) {
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `${tgl} ${bln} ${thn}, ${hh}:${mm}`;
  }
  return `${tgl} ${bln} ${thn}`;
}

export function formatTanggalShortID(value) {
  if (!value) return "-";
  const d = new Date(value);
  if (isNaN(d.getTime())) return "-";
  return `${String(d.getDate()).padStart(2, "0")} ${BULAN_ID_SHORT[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatAngkaID(value) {
  if (value === null || value === undefined || value === "" || isNaN(Number(value))) return "N/A";
  return new Intl.NumberFormat("id-ID").format(Number(value));
}

export function formatPersenID(value, digits = 1) {
  if (value === null || value === undefined || isNaN(Number(value))) return "N/A";
  return (
    new Intl.NumberFormat("id-ID", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(Number(value)) + "%"
  );
}

export function formatRupiah(value) {
  if (value === null || value === undefined || isNaN(Number(value))) return "N/A";
  return "Rp " + new Intl.NumberFormat("id-ID").format(Number(value));
}

export function clampDateRange(awal, akhir) {
  if (!awal || !akhir) return { awal, akhir, valid: true };
  const a = new Date(awal);
  const b = new Date(akhir);
  if (a > b) return { awal, akhir, valid: false };
  return { awal, akhir, valid: true };
}

export function periodePreset(preset) {
  const now = new Date();
  const akhir = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
  let awal;
  switch (preset) {
    case "hari_ini":
      awal = new Date(akhir);
      break;
    case "minggu_ini":
      awal = new Date(akhir);
      awal.setDate(awal.getDate() - 6);
      break;
    case "bulan_ini":
      awal = new Date(now.getFullYear(), now.getMonth(), 1);
      break;
    case "tahun_ini":
      awal = new Date(now.getFullYear(), 0, 1);
      break;
    case "30_hari":
      awal = new Date(akhir);
      awal.setDate(awal.getDate() - 29);
      break;
    case "90_hari":
      awal = new Date(akhir);
      awal.setDate(awal.getDate() - 89);
      break;
    default:
      awal = new Date(akhir);
      awal.setDate(awal.getDate() - 29);
  }
  awal.setHours(0, 0, 0, 0);
  return { awal: awal.toISOString(), akhir: akhir.toISOString() };
}

export function toISODate(d) {
  const dt = new Date(d);
  return dt.toISOString().split("T")[0];
}

export function isWithinRange(dateStr, awalISO, akhirISO) {
  if (!dateStr) return false;
  const t = new Date(dateStr).getTime();
  if (awalISO && t < new Date(awalISO).getTime()) return false;
  if (akhirISO && t > new Date(akhirISO).getTime()) return false;
  return true;
}

export function groupByDate(items, dateField, awal, akhir, metricFn) {
  const map = {};
  items.forEach((it) => {
    const d = new Date(it[dateField]);
    if (!d || isNaN(d.getTime())) return;
    const key = d.toISOString().split("T")[0];
    map[key] = (map[key] || 0) + (metricFn ? metricFn(it) : 1);
  });
  return map;
}

export function dayKey(d) {
  const dt = new Date(d);
  return dt.toISOString().split("T")[0];
}

export function toneLabel(tone) {
  if (!tone) return "Belum dianalisis";
  return { Positive: "Positif", Neutral: "Netral", Negative: "Negatif" }[tone] || tone;
}

export function effectiveTone(article) {
  if (!article) return null;
  const finalTone = String(article.tone_final || "").trim();
  if (article.tone_reviewed && finalTone) return finalTone;
  const localTone = String(article.tone || "").trim();
  return localTone || null;
}

export function confidenceLevel(score) {
  if (score === null || score === undefined)
    return { label: "N/A", cls: "bg-muted text-muted-foreground" };
  if (score >= 80) return { label: "Tinggi", cls: "bg-success/15 text-success" };
  if (score >= 60) return { label: "Sedang", cls: "bg-warning/15 text-warning" };
  return { label: "Rendah", cls: "bg-destructive/15 text-destructive" };
}
