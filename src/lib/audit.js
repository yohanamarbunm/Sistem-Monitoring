import { base44 } from "@/api/base44Client";

// Helper untuk mencatat audit log dari sisi klien.
export async function logAudit(aktivitas, { entity_type = "", entity_id = "", detail = "" } = {}) {
  try {
    const me = await base44.auth.me();
    await base44.entities.AuditLog.create({
      user_id: me?.id || "",
      user_name: me?.full_name || me?.email || "Sistem",
      aktivitas,
      entity_type,
      entity_id,
      detail,
      ip_address: "",
      device: navigator.userAgent?.slice(0, 120) || ""
    });
  } catch (e) {
    // audit log best-effort, jangan ganggu flow utama
    console.warn("Audit log gagal:", e?.message);
  }
}