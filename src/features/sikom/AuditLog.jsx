import React, { useEffect, useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ScrollText, Search, ChevronLeft, ChevronRight } from "lucide-react";
import PageHeader from "@/components/sikom/PageHeader";
import EmptyState from "@/components/sikom/EmptyState";
import { formatTanggalID } from "@/lib/sikom";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";

export default function AuditLog() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [fActivity, setFActivity] = useState("all");
  const [fUser, setFUser] = useState("all");
  const [page, setPage] = useState(1);
  const pageSize = 15;

  useEffect(() => {
    (async () => {
      try { setLogs(await base44.entities.AuditLog.list("-created_date", 500) || []); } catch (e) { console.error(e); }
      setLoading(false);
    })();
  }, []);

  const activities = useMemo(() => Array.from(new Set(logs.map(l=>l.aktivitas).filter(Boolean))), [logs]);
  const users = useMemo(() => Array.from(new Set(logs.map(l=>l.user_name).filter(Boolean))), [logs]);

  const filtered = useMemo(() => {
    let r = logs;
    if (search) r = r.filter(l => (l.detail||l.aktivitas||"").toLowerCase().includes(search.toLowerCase()));
    if (fActivity !== "all") r = r.filter(l => l.aktivitas === fActivity);
    if (fUser !== "all") r = r.filter(l => l.user_name === fUser);
    return r;
  }, [logs, search, fActivity, fUser]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const items = filtered.slice((page-1)*pageSize, page*pageSize);

  return (
    <div className="space-y-6">
      <PageHeader title="Audit Log" subtitle="Riwayat aktivitas penting di seluruh aplikasi" />

      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Cari aktivitas / detail…" value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}} className="pl-9" />
            </div>
            <Select value={fUser} onValueChange={(v)=>{setFUser(v);setPage(1);}}>
              <SelectTrigger className="w-44"><SelectValue placeholder="User" /></SelectTrigger>
              <SelectContent><SelectItem value="all">Semua User</SelectItem>{users.map(u=><SelectItem key={u} value={u}>{u}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={fActivity} onValueChange={(v)=>{setFActivity(v);setPage(1);}}>
              <SelectTrigger className="w-52"><SelectValue placeholder="Aktivitas" /></SelectTrigger>
              <SelectContent><SelectItem value="all">Semua Aktivitas</SelectItem>{activities.map(a=><SelectItem key={a} value={a}>{a}</SelectItem>)}</SelectContent>
            </Select>
          </div>

          {loading ? <div className="py-10 text-center text-muted-foreground">Memuat…</div> :
           filtered.length === 0 ? <EmptyState icon={ScrollText} title="Belum ada audit log." description="Aktivitas penting akan tercatat otomatis." /> : (
            <>
              <div className="overflow-x-auto scrollbar-thin rounded-lg border border-border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50 border-b border-border">
                    <tr className="text-left text-xs text-muted-foreground">
                      <th className="px-3 py-3 font-medium">Waktu</th>
                      <th className="px-3 py-3 font-medium">User</th>
                      <th className="px-3 py-3 font-medium">Aktivitas</th>
                      <th className="px-3 py-3 font-medium">Entity</th>
                      <th className="px-3 py-3 font-medium">Detail</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map(l => (
                      <tr key={l.id} className="border-b border-border hover:bg-muted/30">
                        <td className="px-3 py-3 whitespace-nowrap text-muted-foreground">{l.created_date ? formatTanggalID(l.created_date, true) : "-"}</td>
                        <td className="px-3 py-3 font-medium">{l.user_name || "-"}</td>
                        <td className="px-3 py-3"><span className="rounded-md bg-primary/8 px-2 py-0.5 text-xs text-primary">{l.aktivitas}</span></td>
                        <td className="px-3 py-3 text-muted-foreground">{l.entity_type || "-"}</td>
                        <td className="px-3 py-3 max-w-[360px] text-muted-foreground">{l.detail || "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {filtered.length > pageSize && (
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Menampilkan {(page-1)*pageSize+1}–{Math.min(page*pageSize,filtered.length)} dari {filtered.length}</span>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" disabled={page===1} onClick={()=>setPage(p=>p-1)}><ChevronLeft className="h-4 w-4" /></Button>
                    <span className="text-sm">Hal {page}/{totalPages}</span>
                    <Button variant="outline" size="sm" disabled={page===totalPages} onClick={()=>setPage(p=>p+1)}><ChevronRight className="h-4 w-4" /></Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}