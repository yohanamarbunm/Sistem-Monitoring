import React, { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";
import { Search, RotateCcw, Calendar } from "lucide-react";
import { periodePreset, formatTanggalShortID } from "@/lib/sikom";

const PRESETS = [
  { value: "30_hari", label: "30 Hari Terakhir" },
  { value: "hari_ini", label: "Hari Ini" },
  { value: "minggu_ini", label: "Minggu Ini" },
  { value: "bulan_ini", label: "Bulan Ini" },
  { value: "tahun_ini", label: "Tahun Ini" },
  { value: "90_hari", label: "90 Hari Terakhir" },
  { value: "custom", label: "Custom" },
];

export default function FilterBar({ mediaSources = [], onApply, defaultPreset = "30_hari", showMedia = true, multiMedia = true, applyLabel = "Tampilkan Laporan" }) {
  const [preset, setPreset] = useState(defaultPreset);
  const [awal, setAwal] = useState("");
  const [akhir, setAkhir] = useState("");
  const [mediaIds, setMediaIds] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (preset !== "custom") {
      const { awal: a, akhir: b } = periodePreset(preset);
      setAwal(a.split("T")[0]);
      setAkhir(b.split("T")[0]);
    }
  }, [preset]);

  const toggleMedia = (id) => {
    setMediaIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const handleApply = () => {
    setError("");
    if (!awal || !akhir) { setError("Tanggal awal dan akhir wajib diisi."); return; }
    if (new Date(awal) > new Date(akhir)) { setError("Tanggal awal tidak boleh lebih besar dari tanggal akhir."); return; }
    onApply?.({ mediaIds, awal, akhir, preset });
  };

  const handleReset = () => {
    setMediaIds([]); setPreset(defaultPreset); setError("");
    const { awal: a, akhir: b } = periodePreset(defaultPreset);
    setAwal(a.split("T")[0]); setAkhir(b.split("T")[0]);
    onApply?.({ mediaIds: [], awal: a.split("T")[0], akhir: b.split("T")[0], preset: defaultPreset });
  };

  return (
    <div className="rounded-xl border border-border bg-card p-4 sm:p-5 shadow-sm">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {showMedia && (
          <div className="lg:col-span-1">
            <Label className="text-xs text-muted-foreground">Media</Label>
            <div className="mt-1.5 max-h-32 overflow-y-auto scrollbar-thin rounded-lg border border-input p-2 space-y-1.5">
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input type="checkbox" checked={mediaIds.length === 0} onChange={() => setMediaIds([])} className="accent-[hsl(var(--primary))]" />
                <span>Semua Media</span>
              </label>
              {mediaSources.map(m => (
                <label key={m.id} className="flex items-center gap-2 text-sm cursor-pointer">
                  <input type="checkbox" checked={mediaIds.includes(m.id)} onChange={() => toggleMedia(m.id)} className="accent-[hsl(var(--primary))]" />
                  <span className="truncate">{m.nama_media}</span>
                </label>
              ))}
              {mediaSources.length === 0 && <p className="text-xs text-muted-foreground">Tidak ada sumber media.</p>}
            </div>
          </div>
        )}

        <div>
          <Label className="text-xs text-muted-foreground">Periode</Label>
          <Select value={preset} onValueChange={setPreset}>
            <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
            <SelectContent>
              {PRESETS.map(p => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label className="text-xs text-muted-foreground flex items-center gap-1"><Calendar className="h-3 w-3" /> Tanggal Awal</Label>
          <Input type="date" value={awal} onChange={e => { setAwal(e.target.value); setPreset("custom"); }} className="mt-1.5" />
        </div>
        <div>
          <Label className="text-xs text-muted-foreground flex items-center gap-1"><Calendar className="h-3 w-3" /> Tanggal Akhir</Label>
          <Input type="date" value={akhir} onChange={e => { setAkhir(e.target.value); setPreset("custom"); }} className="mt-1.5" />
        </div>
      </div>

      {error && <p className="mt-3 text-sm text-destructive">{error}</p>}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button onClick={handleApply} className="gap-2"><Search className="h-4 w-4" /> {applyLabel}</Button>
        <Button variant="outline" onClick={handleReset} className="gap-2"><RotateCcw className="h-4 w-4" /> Reset</Button>
        {awal && akhir && (
          <span className="text-xs text-muted-foreground ml-auto">
            {formatTanggalShortID(awal)} — {formatTanggalShortID(akhir)}
          </span>
        )}
      </div>
    </div>
  );
}