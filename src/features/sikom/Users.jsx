import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { UserPlus, Power, Pencil, Users as UsersIcon, Mail } from "lucide-react";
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
import { useToast } from "@/components/ui/use-toast";

const ROLE_LABEL = { admin: "Admin", user_kehumasan: "User Kehumasan" };

export default function Users() {
  const { toast } = useToast();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [editUser, setEditUser] = useState(null);
  const [invite, setInvite] = useState({ email: "", role: "user_kehumasan" });
  const [editForm, setEditForm] = useState({ role: "user_kehumasan", status: "Active" });
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    try { setUsers(await base44.entities.User.list() || []); } catch (e) { console.error(e); }
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const doInvite = async () => {
    if (!invite.email.trim()) return;
    setBusy(true);
    try {
      await base44.users.inviteUser(invite.email.trim(), invite.role);
      await logAudit("Invite User", { entity_type: "User", detail: `${invite.email} (${invite.role})` });
      toast({ title: "Undangan terkirim", description: invite.email });
      setInviteOpen(false); setInvite({ email: "", role: "user_kehumasan" }); load();
    } catch (e) {
      toast({ title: "Gagal mengundang", description: e.message, variant: "destructive" });
    }
    setBusy(false);
  };

  const openEdit = (u) => { setEditUser(u); setEditForm({ role: u.role || "user_kehumasan", status: u.status || "Active" }); };
  const saveEdit = async () => {
    await base44.entities.User.update(editUser.id, editForm);
    await logAudit("Update User", { entity_type: "User", entity_id: editUser.id, detail: `role=${editForm.role}, status=${editForm.status}` });
    setEditUser(null); load();
  };
  const toggleStatus = async (u) => {
    const status = u.status === "Active" ? "Inactive" : "Active";
    await base44.entities.User.update(u.id, { status });
    await logAudit("Ubah Status User", { entity_type: "User", entity_id: u.id, detail: status });
    load();
  };

  return (
    <div className="space-y-6">
      <PageHeader title="User Management" subtitle="Kelola pengguna & role akses aplikasi"
        actions={<Button onClick={()=>setInviteOpen(true)} className="gap-2"><UserPlus className="h-4 w-4" /> Tambah User</Button>} />

      <Card>
        <CardContent className="p-0">
          {loading ? <div className="p-10 text-center text-muted-foreground">Memuat…</div> :
           users.length === 0 ? <div className="p-6"><EmptyState icon={UsersIcon} title="Belum ada user." /></div> : (
            <div className="overflow-x-auto scrollbar-thin">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 border-b border-border">
                  <tr className="text-left text-xs text-muted-foreground">
                    <th className="px-3 py-3 font-medium">Nama</th>
                    <th className="px-3 py-3 font-medium">Email</th>
                    <th className="px-3 py-3 font-medium">Role</th>
                    <th className="px-3 py-3 font-medium">Status</th>
                    <th className="px-3 py-3 font-medium">Last Login</th>
                    <th className="px-3 py-3 font-medium">Dibuat</th>
                    <th className="px-3 py-3 font-medium text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map(u => (
                    <tr key={u.id} className="border-b border-border hover:bg-muted/30">
                      <td className="px-3 py-3 font-medium">{u.full_name || "-"}</td>
                      <td className="px-3 py-3 text-muted-foreground">{u.email}</td>
                      <td className="px-3 py-3"><Badge variant={u.role === "admin" ? "default" : "secondary"}>{ROLE_LABEL[u.role] || u.role}</Badge></td>
                      <td className="px-3 py-3"><Badge variant={u.status === "Active" ? "default" : "outline"}>{u.status === "Active" ? "Aktif" : "Nonaktif"}</Badge></td>
                      <td className="px-3 py-3 whitespace-nowrap text-muted-foreground">{u.last_login ? formatTanggalID(u.last_login, true) : "-"}</td>
                      <td className="px-3 py-3 whitespace-nowrap text-muted-foreground">{u.created_date ? formatTanggalID(u.created_date) : "-"}</td>
                      <td className="px-3 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={()=>openEdit(u)} className="rounded p-1.5 hover:bg-muted"><Pencil className="h-3.5 w-3.5" /></button>
                          <button onClick={()=>toggleStatus(u)} className="rounded p-1.5 hover:bg-muted"><Power className="h-3.5 w-3.5" /></button>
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

      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Mail className="h-4 w-4" /> Undang User Baru</DialogTitle>
            <DialogDescription>Undangan akan dikirim ke email pengguna.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div><Label>Email</Label><Input type="email" value={invite.email} onChange={e=>setInvite({...invite,email:e.target.value})} placeholder="nama@email.com" /></div>
            <div>
              <Label>Role</Label>
              <Select value={invite.role} onValueChange={(v)=>setInvite({...invite,role:v})}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="user_kehumasan">User Kehumasan</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={()=>setInviteOpen(false)}>Batal</Button>
            <Button onClick={doInvite} disabled={busy}>{busy ? "Mengirim…" : "Kirim Undangan"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editUser} onOpenChange={(o)=>!o&&setEditUser(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit User</DialogTitle>
            <DialogDescription>{editUser?.email}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Role</Label>
              <Select value={editForm.role} onValueChange={(v)=>setEditForm({...editForm,role:v})}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="user_kehumasan">User Kehumasan</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Status</Label>
              <Select value={editForm.status} onValueChange={(v)=>setEditForm({...editForm,status:v})}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="Active">Active</SelectItem><SelectItem value="Inactive">Inactive</SelectItem></SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={()=>setEditUser(null)}>Batal</Button>
            <Button onClick={saveEdit}>Simpan</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}