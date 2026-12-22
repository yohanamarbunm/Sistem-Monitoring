import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Save,
  Settings as SettingsIcon,
  Bot,
  Globe,
  FileText,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import PageHeader from "@/components/sikom/PageHeader";
import { logAudit } from "@/lib/audit";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/use-toast";

const DEFAULTS = [
  {
    key: "app_name",
    value: "SISHUM — Sistem Informasi Monitoring Kehumasan",
    description: "Nama aplikasi",
  },
  { key: "hospital_name", value: "RSUP H. Adam Malik Medan", description: "Nama rumah sakit" },
  { key: "default_timezone", value: "Asia/Jakarta", description: "Zona waktu default" },
  { key: "default_period", value: "30_hari", description: "Periode laporan default" },
  {
    key: "report_footer",
    value: "Dokumen dihasilkan otomatis oleh SISHUM — RSUP H. Adam Malik Medan",
    description: "Footer laporan",
  },
  { key: "report_format_default", value: "PDF", description: "Format laporan default" },
  { key: "ai_provider_status", value: "Tersedia (InvokeLLM)", description: "Status AI provider" },
  { key: "ai_model", value: "automatic", description: "Model AI" },
  { key: "scraping_status", value: "Belum terhubung", description: "Status connector scraping" },
  { key: "sync_interval", value: "Manual", description: "Interval sinkronisasi" },
  { key: "rate_limit", value: "10 req/menit", description: "Rate limit scraping" },
  { key: "demo_data_enabled", value: "true", description: "Aktifkan data demo" },
];

export default function Settings() {
  const { toast } = useToast();
  const [settings, setSettings] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const list = (await base44.entities.AppSettings.list()) || [];
      const map = {};
      list.forEach((s) => (map[s.key] = s));
      setSettings(map);
    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  };
  useEffect(() => {
    load();
  }, []);

  const update = (key, value) =>
    setSettings((prev) => ({ ...prev, [key]: { ...prev[key], value } }));

  const saveAll = async () => {
    setSaving(true);
    try {
      const me = await base44.auth.me();
      for (const k of Object.keys(settings)) {
        const s = settings[k];
        if (s.id)
          await base44.entities.AppSettings.update(s.id, {
            value: s.value,
            updated_by: me?.id || "admin",
          });
      }
      await logAudit("Ubah Konfigurasi", { entity_type: "AppSettings", detail: "Update settings" });
      toast({ title: "Pengaturan disimpan" });
    } catch (e) {
      toast({ title: "Gagal menyimpan", description: e.message, variant: "destructive" });
    }
    setSaving(false);
  };

  const val = (k) => settings[k]?.value || "";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pengaturan"
        subtitle="Konfigurasi aplikasi, AI, scraping, dan laporan"
        actions={
          <Button onClick={saveAll} disabled={saving} className="gap-2">
            <Save className="h-4 w-4" /> {saving ? "Menyimpan…" : "Simpan"}
          </Button>
        }
      />

      {loading ? (
        <div className="py-10 text-center text-muted-foreground">Memuat…</div>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <SettingsIcon className="h-4 w-4" /> General
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field label="Nama Aplikasi">
                <Input
                  value={val("app_name")}
                  onChange={(e) => update("app_name", e.target.value)}
                />
              </Field>
              <Field label="Nama Rumah Sakit">
                <Input
                  value={val("hospital_name")}
                  onChange={(e) => update("hospital_name", e.target.value)}
                />
              </Field>
              <Field label="Default Timezone">
                <Input
                  value={val("default_timezone")}
                  onChange={(e) => update("default_timezone", e.target.value)}
                />
              </Field>
              <Field label="Periode Laporan Default">
                <Select
                  value={val("default_period")}
                  onValueChange={(v) => update("default_period", v)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[
                      ["30_hari", "30 Hari"],
                      ["hari_ini", "Hari Ini"],
                      ["minggu_ini", "Minggu Ini"],
                      ["bulan_ini", "Bulan Ini"],
                      ["tahun_ini", "Tahun Ini"],
                    ].map(([v, l]) => (
                      <SelectItem key={v} value={v}>
                        {l}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Bot className="h-4 w-4" /> AI
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-success" />
                <Badge variant="secondary">{val("ai_provider_status")}</Badge>
              </div>
              <Field label="Model AI">
                <Input
                  value={val("ai_model")}
                  onChange={(e) => update("ai_model", e.target.value)}
                />
              </Field>
              <p className="text-[11px] text-muted-foreground">
                API key/credential AI dikelola aman di server dan tidak ditampilkan di frontend.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Globe className="h-4 w-4" /> Scraping / API
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 text-warning" />
                <Badge variant="outline">{val("scraping_status")}</Badge>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Field label="Interval Sinkronisasi">
                  <Input
                    value={val("sync_interval")}
                    onChange={(e) => update("sync_interval", e.target.value)}
                  />
                </Field>
                <Field label="Rate Limit">
                  <Input
                    value={val("rate_limit")}
                    onChange={(e) => update("rate_limit", e.target.value)}
                  />
                </Field>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Connector scraping/API belum dikonfigurasi. Tambahkan kredensial via connector atau
                secret untuk mengaktifkan pengambilan data real.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <FileText className="h-4 w-4" /> Reports
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field label="Footer Laporan">
                <Input
                  value={val("report_footer")}
                  onChange={(e) => update("report_footer", e.target.value)}
                />
              </Field>
              <Field label="Format Default">
                <Select
                  value={val("report_format_default")}
                  onValueChange={(v) => update("report_format_default", v)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {["PDF", "XLSX", "DOCX"].map((f) => (
                      <SelectItem key={f} value={f}>
                        {f}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Aktifkan Data Demo">
                <Select
                  value={val("demo_data_enabled")}
                  onValueChange={(v) => update("demo_data_enabled", v)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="true">Aktif</SelectItem>
                    <SelectItem value="false">Nonaktif</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div>
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <div className="mt-1.5">{children}</div>
    </div>
  );
}
