import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Plus, Trash2, Power, Save, Tags, X, Pencil } from "lucide-react";
import PageHeader from "@/components/sikom/PageHeader";
import EmptyState from "@/components/sikom/EmptyState";
import ConfirmDialog from "@/components/sikom/ConfirmDialog";
import { logAudit } from "@/lib/audit";
import { formatTanggalID } from "@/lib/sikom";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription
} from "@/components/ui/dialog";

export default function Keywords() {
  const [keywords, setKeywords] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [newKw, setNewKw] = useState("");
  const [delTarget, setDelTarget] = useState(null);
  const [editTpl, setEditTpl] = useState(null);
  const [tplName, setTplName] = useState("");
  const [tplKws, setTplKws] = useState([]);
  const [tplKwInput, setTplKwInput] = useState("");

  const load = async () => {
    try {
      const [k, t] = await Promise.all([base44.entities.Keyword.list(), base44.entities.KeywordTemplate.list()]);
      setKeywords(k || []); setTemplates(t || []);
    } catch (e) { console.error(e); }
  };
  useEffect(() => { load(); }, []);

  const addKeyword = async () => {
    const v = newKw.trim();
    if (!v) return;
    try {
      const me = await base44.auth.me();
      await base44.entities.Keyword.create({ keyword: v, status: "Active", is_default: false, created_by: me?.id || "" });
      await logAudit("Tambah Keyword", { entity_type: "Keyword", detail: v });
      setNewKw(""); load();
    } catch (e) { console.error(e); }
  };
  const toggleKw = async (k) => {
    await base44.entities.Keyword.update(k.id, { status: k.status === "Active" ? "Inactive" : "Active" });
    await logAudit("Ubah Status Keyword", { entity_type: "Keyword", entity_id: k.id, detail: k.keyword });
    load();
  };
  const deleteKw = async () => {
    await base44.entities.Keyword.delete(delTarget.id);
    await logAudit("Hapus Keyword", { entity_type: "Keyword", entity_id: delTarget.id, detail: delTarget.keyword });
    setDelTarget(null); load();
  };

  const openNewTpl = () => { setEditTpl({}); setTplName(""); setTplKws([]); };
  const openEditTpl = (t) => { setEditTpl(t); setTplName(t.nama_template); setTplKws(t.keywords || []); };
  const addTplKw = () => { const v = tplKwInput.trim(); if (v && !tplKws.includes(v)) setTplKws([...tplKws, v]); setTplKwInput(""); };
  const saveTpl = async () => {
    if (!tplName.trim()) return;
    if (editTpl.id) {
      await base44.entities.KeywordTemplate.update(editTpl.id, { nama_template: tplName.trim(), keywords: tplKws });
      await logAudit("Edit Template Keyword", { entity_type: "KeywordTemplate", entity_id: editTpl.id, detail: tplName.trim() });
    } else {
      await base44.entities.KeywordTemplate.create({ nama_template: tplName.trim(), keywords: tplKws });
      await logAudit("Buat Template Keyword", { entity_type: "KeywordTemplate", detail: tplName.trim() });
    }
    setEditTpl(null); load();
  };
  const deleteTpl = async (t) => {
    await base44.entities.KeywordTemplate.delete(t.id);
    await logAudit("Hapus Template Keyword", { entity_type: "KeywordTemplate", entity_id: t.id, detail: t.nama_template });
    load();
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Kata Kunci" subtitle="Kelola kata kunci & template pencarian monitoring berita"
        actions={<Button onClick={openNewTpl} className="gap-2"><Plus className="h-4 w-4" /> Template Baru</Button>} />

      <Card>
        <CardHeader><CardTitle className="text-base">Daftar Kata Kunci</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex gap-2">
            <Input placeholder="Tambah kata kunci baru…" value={newKw} onChange={e=>setNewKw(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();addKeyword();}}}/>
            <Button onClick={addKeyword} className="gap-2"><Plus className="h-4 w-4" /> Tambah</Button>
          </div>
          {keywords.length === 0 ? (
            <EmptyState icon={Tags} title="Belum ada kata kunci." description="Tambahkan kata kunci untuk pencarian monitoring berita." />
          ) : (
            <div className="flex flex-wrap gap-2">
              {keywords.map(k => (
                <div key={k.id} className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5">
                  <span className="text-sm font-medium">{k.keyword}</span>
                  {k.is_default && <Badge variant="secondary" className="text-[10px]">Default</Badge>}
                  <Badge variant={k.status === "Active" ? "default" : "outline"} className="text-[10px]">{k.status === "Active" ? "Aktif" : "Nonaktif"}</Badge>
                  <button onClick={()=>toggleKw(k)} title="Aktif/Nonaktifkan" className="rounded p-0.5 hover:bg-muted"><Power className="h-3.5 w-3.5" /></button>
                  <button onClick={()=>setDelTarget(k)} title="Hapus" className="rounded p-0.5 hover:bg-muted text-destructive"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Template Kata Kunci</CardTitle></CardHeader>
        <CardContent>
          {templates.length === 0 ? (
            <EmptyState icon={Tags} title="Belum ada template." description="Buat template untuk sekumpulan kata kunci yang sering digunakan." />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {templates.map(t => (
                <div key={t.id} className="rounded-xl border border-border p-4">
                  <div className="flex items-start justify-between">
                    <h3 className="font-semibold text-sm">{t.nama_template}</h3>
                    <div className="flex gap-1">
                      <button onClick={()=>openEditTpl(t)} className="rounded p-1 hover:bg-muted"><Pencil className="h-3.5 w-3.5" /></button>
                      <button onClick={()=>deleteTpl(t)} className="rounded p-1 hover:bg-muted text-destructive"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(t.keywords || []).map((k,i) => <Badge key={i} variant="secondary" className="text-[11px]">{k}</Badge>)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!editTpl} onOpenChange={(o)=>!o&&setEditTpl(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editTpl?.id ? "Edit Template" : "Template Baru"}</DialogTitle>
            <DialogDescription>Kumpulan kata kunci untuk pencarian berita.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Nama Template</Label>
              <Input value={tplName} onChange={e=>setTplName(e.target.value)} placeholder="mis. Pencarian RS Adam Malik" />
            </div>
            <div>
              <Label>Kata Kunci</Label>
              <div className="flex flex-wrap gap-1.5 min-h-[40px] rounded-lg border border-input p-2">
                {tplKws.map(k => (
                  <Badge key={k} variant="secondary" className="gap-1">{k}<button onClick={()=>setTplKws(tplKws.filter(x=>x!==k))}><X className="h-3 w-3" /></button></Badge>
                ))}
                {tplKws.length === 0 && <span className="text-xs text-muted-foreground px-1">Belum ada kata kunci.</span>}
              </div>
              <div className="mt-2 flex gap-2">
                <Input value={tplKwInput} onChange={e=>setTplKwInput(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();addTplKw();}}} placeholder="Tambah kata kunci…" />
                <Button variant="outline" onClick={addTplKw}><Plus className="h-4 w-4" /></Button>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={()=>setEditTpl(null)}>Batal</Button>
            <Button onClick={saveTpl} className="gap-2"><Save className="h-4 w-4" /> Simpan</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog open={!!delTarget} onOpenChange={(o)=>!o&&setDelTarget(null)} title="Hapus Kata Kunci"
        description={`Hapus "${delTarget?.keyword}"? Tindakan ini tidak dapat dibatalkan.`}
        destructive onConfirm={deleteKw} confirmText="Hapus" />
    </div>
  );
}