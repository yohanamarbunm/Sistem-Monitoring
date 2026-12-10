import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Plus, Pencil, Trash2, Power, RefreshCw, Server, Globe } from "lucide-react";
import PageHeader from "@/components/sikom/PageHeader";
import EmptyState from "@/components/sikom/EmptyState";
import ConfirmDialog from "@/components/sikom/ConfirmDialog";
import { logAudit } from "@/lib/audit";
import { formatTanggalID } from "@/lib/sikom";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription
} from "@/components/ui/dialog";

const TIPE = ["Website", "Instagram", "Facebook", "X", "Media Online"];

export default function MediaSources() {
  const [items, setItems] = useState([]);
  const [edit, setEdit] = useState(null);
  const [del, setDel] = useState(null);
  const [syncing, setSyncing] = useState(null);
  const [form, setForm] = useState({ nama_media: "", tipe_media: "Media Online", url: "", identifier: "", status: "Active" });

  const load = async () => {
    try { setItems(await base44.entities.MediaSource.list() || []); } catch (e) { console.error(e); }
  };
  useEffect(() => { load(); }, []);

  const openNew = () => { setEdit({}); setForm({ nama_media: "", tipe_media: "Media Online", url: "", identifier: "", status: "Active" }); };
  const openEdit = (m) => { setEdit(m); setForm({ nama_media: m.nama_media, tipe_media: m.tipe_media, url: m.url||"", identifier: m.identifier||"", status: m.status }); };

  const save = async () => {
    if (!form.nama_media.trim()) return;
    if (edit.id) {
      await base44.entities.MediaSource.update(edit.id, form);
      await logAudit("Edit Sumber Media", { entity_type: "MediaSource", entity_id: edit.id, detail: form.nama_media });
    } else {
      await base44.entities.MediaSource.create({ ...form, sync_status: "Never", is_demo: false });
      await logAudit("Tambah Sumber Media", { entity_type: "MediaSource", detail: form.nama_media });
    }
    setEdit(null); load();
  };
  const toggle = async (m) => {
    await base44.entities.MediaSource.update(m.id, { status: m.status === "Active" ? "Inactive" : "Active" });
    await logAudit("Ubah Status Sumber Media", { entity_type: "MediaSource", entity_id: m.id, detail: m.nama_media });
    load();
  };
  const remove = async () => {
    await base44.entities.MediaSource.delete(del.id);
    await logAudit("Hapus Sumber Media", { entity_type: "MediaSource", entity_id: del.id, detail: del.nama_media });
    setDel(null); load();
  };
  const syncNow = async (m) => {
    setSyncing(m.id);
    try {
      await base44.entities.SyncLog.create({
        media_source_id: m.id, media_name: m.nama_media, status: "Failed",
        records_found: 0, records_created: 0, records_updated: 0, records_failed: 0,
        error_message: "Integrasi scraping belum dikonfigurasi. Sinkronisasi manual memerlukan kredensial API/connector."
      });
      await base44.entities.MediaSource.update(m.id, { sync_status: "Failed", last_sync_at: new Date().toISOString() });
      await logAudit("Sync Sekarang", { entity_type: "MediaSource", entity_id: m.id, detail: `${m.nama_media} - integrasi belum terhubung` });
      load();
    } catch (e) { console.error(e); }
    setSyncing(null);
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Sumber Media" subtitle="Kelola sumber media informasi & media online"
        actions={<Button onClick={openNew} className="gap-2"><Plus className="h-4 w-4" /> Tambah Sumber</Button>} />

      <Card>
        <CardContent className="p-0">
          {items.length === 0 ? (
            <div className="p-6"><EmptyState icon={Server} title="Belum ada sumber media." description="Tambahkan sumber media untuk monitoring." /></div>
          ) : (
            <div className="overflow-x-auto scrollbar-thin">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 border-b border-border">
                  <tr className="text-left text-xs text-muted-foreground">
                    <th className="px-3 py-3 font-medium">Nama Media</th>
                    <th className="px-3 py-3 font-medium">Tipe</th>
                    <th className="px-3 py-3 font-medium">URL/Identifier</th>
                    <th className="px-3 py-3 font-medium">Status</th>
                    <th className="px-3 py-3 font-medium">Sync</th>
                    <th className="px-3 py-3 font-medium">Last Sync</th>
                    <th className="px-3 py-3 font-medium text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map(m => (
                    <tr key={m.id} className="border-b border-border hover:bg-muted/30">
                      <td className="px-3 py-3 font-medium">{m.nama_media} {m.is_demo && <Badge variant="outline" className="ml-1 text-[10px]">Demo</Badge>}</td>
                      <td className="px-3 py-3"><Badge variant="secondary">{m.tipe_media}</Badge></td>
                      <td className="px-3 py-3 max-w-[220px] truncate text-muted-foreground">{m.url || m.identifier || "-"}</td>
                      <td className="px-3 py-3"><Badge variant={m.status === "Active" ? "default" : "outline"}>{m.status === "Active" ? "Aktif" : "Nonaktif"}</Badge></td>
                      <td className="px-3 py-3"><SyncBadge status={m.sync_status} /></td>
                      <td className="px-3 py-3 whitespace-nowrap text-muted-foreground">{m.last_sync_at ? formatTanggalID(m.last_sync_at, true) : "Belum pernah"}</td>
                      <td className="px-3 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="ghost" size="sm" onClick={()=>syncNow(m)} disabled={syncing === m.id} className="gap-1.5"><RefreshCw className={`h-3.5 w-3.5 ${syncing===m.id?"animate-spin":""}`} /> Sync</Button>
                          <button onClick={()=>openEdit(m)} className="rounded p-1.5 hover:bg-muted"><Pencil className="h-3.5 w-3.5" /></button>
                          <button onClick={()=>toggle(m)} className="rounded p-1.5 hover:bg-muted"><Power className="h-3.5 w-3.5" /></button>
                          <button onClick={()=>setDel(m)} className="rounded p-1.5 hover:bg-muted text-destructive"><Trash2 className="h-3.5 w-3.5" /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!edit} onOpenChange={(o)=>!o&&setEdit(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{edit?.id ? "Edit Sumber Media" : "Tambah Sumber Media"}</DialogTitle>
            <DialogDescription>Konfigurasi sumber media untuk monitoring.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div><Label>Nama Media</Label><Input value={form.nama_media} onChange={e=>setForm({...form,nama_media:e.target.value})} placeholder="mis. hariansib.com" /></div>
            <div>
              <Label>Tipe Media</Label>
              <Select value={form.tipe_media} onValueChange={(v)=>setForm({...form,tipe_media:v})}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{TIPE.map(t=><SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label>URL</Label><Input value={form.url} onChange={e=>setForm({...form,url:e.target.value})} placeholder="https://..." /></div>
            <div><Label>Identifier</Label><Input value={form.identifier} onChange={e=>setForm({...form,identifier:e.target.value})} placeholder="username / handle / domain" /></div>
            <div>
              <Label>Status</Label>
              <Select value={form.status} onValueChange={(v)=>setForm({...form,status:v})}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="Active">Active</SelectItem><SelectItem value="Inactive">Inactive</SelectItem></SelectContent>
              </Select>
            </div>
            <p className="text-[11px] text-muted-foreground">Konfigurasi API/credential disimpan aman di server dan tidak ditampilkan di sini.</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={()=>setEdit(null)}>Batal</Button>
            <Button onClick={save}>Simpan</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog open={!!del} onOpenChange={(o)=>!o&&setDel(null)} title="Hapus Sumber Media"
        description={`Hapus "${del?.nama_media}"?`} destructive onConfirm={remove} confirmText="Hapus" />
    </div>
  );
}

function SyncBadge({ status }) {
  const map = {
    Success: "bg-success/15 text-success", Partial: "bg-warning/15 text-warning",
    Failed: "bg-destructive/15 text-destructive", Running: "bg-primary/15 text-primary",
    Pending: "bg-muted text-muted-foreground", Never: "bg-muted text-muted-foreground"
  };
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${map[status] || map.Never}`}>{status || "Never"}</span>;
}