import React, { useState } from "react";
import { Outlet, useLocation, Link } from "@/lib/navigation";
import { Menu, LogOut, ChevronRight, User as UserIcon } from "lucide-react";
import Sidebar from "@/components/Sidebar";
import { useAuth } from "@/lib/AuthContext";
import { logAudit } from "@/lib/audit";

const ROLE_LABEL = { admin: "Admin", user_kehumasan: "User Kehumasan" };

function buildBreadcrumb(pathname) {
  const map = {
    "/": ["Dashboard"],
    "/media-monitoring": ["Monitoring Media Informasi"],
    "/news-monitoring": ["Monitoring Media Online"],
    "/keywords": ["Kata Kunci"],
    "/media-sources": ["Sumber Media"],
    "/users": ["User Management"],
    "/audit-log": ["Audit Log"],
    "/settings": ["Pengaturan"],
  };
  return map[pathname] || [];
}

export default function Layout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, logout } = useAuth();
  const location = useLocation();
  const crumbs = buildBreadcrumb(location.pathname);

  const handleLogout = async () => {
    await logAudit("Logout");
    logout();
  };

  return (
    <div className="min-h-screen flex bg-background">
      <Sidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-primary text-primary-foreground border-b-2 border-highlight shadow-sm">
          <div className="flex items-center justify-between px-4 lg:px-8 h-16">
            <div className="flex items-center gap-3 min-w-0">
              <button
                className="lg:hidden p-2 rounded-md hover:bg-card/10"
                onClick={() => setMobileOpen(true)}
              >
                <Menu className="h-5 w-5" />
              </button>
              <nav className="hidden sm:flex items-center gap-1.5 text-sm text-primary-foreground/70 min-w-0">
                <Link to="/" className="hover:text-primary-foreground">Beranda</Link>
                {crumbs.map((c, i) => (
                  <span key={i} className="inline-flex items-center gap-1.5">
                    <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                    <span className={i === crumbs.length - 1 ? "text-primary-foreground font-medium truncate" : "text-primary-foreground/75 truncate"}>{c}</span>
                  </span>
                ))}
              </nav>
            </div>

            <div className="flex items-center gap-3">
              <div className="hidden md:flex flex-col items-end leading-tight">
                <span className="text-sm font-medium text-primary-foreground">{user?.full_name || user?.email || "Pengguna"}</span>
                <span className="text-[11px] text-primary-foreground/70">{ROLE_LABEL[user?.role] || "-"}</span>
              </div>
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-card/15 border border-primary-foreground/30 text-primary-foreground">
                <UserIcon className="h-4 w-4" />
              </div>
              <button
                onClick={handleLogout}
                title="Keluar"
                className="p-2 rounded-md text-primary-foreground/80 hover:bg-card/10 hover:text-primary-foreground"
              >
                <LogOut className="h-4.5 w-4.5" />
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}