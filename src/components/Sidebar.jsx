import React from "react";
import { Link, useLocation } from "@/lib/navigation";
import { useAuth } from "@/lib/AuthContext";
import {
  LayoutDashboard,
  Radio,
  Newspaper,
  Tags,
  Server,
  Users,
  ScrollText,
  Settings,
  ShieldCheck,
  ChevronDown,
} from "lucide-react";
import { cn } from "@/lib/utils";

const NAV = [
  { label: "Dashboard", to: "/", icon: LayoutDashboard, roles: ["admin", "user_kehumasan"] },
  {
    label: "Monitoring Media Informasi",
    icon: Radio,
    roles: ["admin", "user_kehumasan"],
    children: [
      { label: "Dashboard Media", to: "/media-monitoring?tab=dashboard" },
      { label: "Data Konten", to: "/media-monitoring?tab=content" },
      { label: "Statistik", to: "/media-monitoring?tab=stats" },
      { label: "Perbandingan Media", to: "/media-monitoring?tab=compare" },
      { label: "Laporan", to: "/media-monitoring?tab=report" },
    ],
  },
  {
    label: "Monitoring Media Online",
    icon: Newspaper,
    roles: ["admin", "user_kehumasan"],
    children: [
      { label: "Pencarian Berita", to: "/news-monitoring?tab=search" },
      { label: "Hasil Berita", to: "/news-monitoring?tab=results" },
      { label: "Analisis Tone", to: "/news-monitoring?tab=tone" },
      { label: "Statistik Media", to: "/news-monitoring?tab=stats" },
      { label: "Laporan", to: "/news-monitoring?tab=report" },
    ],
  },
  { label: "Kata Kunci", to: "/keywords", icon: Tags, roles: ["admin", "user_kehumasan"] },
  { label: "Sumber Media", to: "/media-sources", icon: Server, roles: ["admin"] },
  { label: "User Management", to: "/users", icon: Users, roles: ["admin"] },
  { label: "Audit Log", to: "/audit-log", icon: ScrollText, roles: ["admin"] },
  { label: "Pengaturan", to: "/settings", icon: Settings, roles: ["admin"] },
];

export default function Sidebar({ mobileOpen, onClose }) {
  const { user } = useAuth();
  const role = user?.role || "user_kehumasan";
  const location = useLocation();

  const isActive = (to) => {
    if (!to) return false;
    const [path, query] = to.split("?");
    if ((location.pathname === "/dashboard" ? "/" : location.pathname) !== path) return false;
    if (!query) return true;
    return location.search === "?" + query;
  };

  const content = (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex shrink-0 items-center gap-3 border-b border-sidebar-border px-5 py-5">
        <img
          src="/adam-malik-logo.png"
          alt=""
          aria-hidden="true"
          className="h-10 w-10 shrink-0 rounded-lg bg-white p-1 object-contain"
        />
        <div className="min-w-0">
          <p className="text-base font-bold tracking-wide text-primary-foreground leading-tight">
            SISHUM
          </p>
          <p className="text-[13px] leading-snug text-sidebar-foreground">
            Sistem Informasi Monitoring Kehumasan
          </p>
        </div>
      </div>

      <nav className="scrollbar-thin flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain px-3 py-4">
        {NAV.filter((item) => item.roles.includes(role)).map((item) => (
          <NavGroup key={item.label} item={item} isActive={isActive} />
        ))}
      </nav>

      <div className="shrink-0 border-t border-sidebar-border px-4 py-3">
        <div className="flex items-center gap-2 text-[11px] text-sidebar-foreground">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>RSUP H. Adam Malik · v1.0</span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:flex w-64 shrink-0 h-screen sticky top-0">{content}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-overlay/50" onClick={onClose} />
          <aside className="absolute left-0 top-0 h-full w-72 shadow-xl">{content}</aside>
        </div>
      )}
    </>
  );
}

function NavGroup({ item, isActive }) {
  const [open, setOpen] = React.useState(true);
  const Icon = item.icon;
  const location = useLocation();

  React.useEffect(() => {
    if (item.children && item.children.some((c) => location.pathname === c.to.split("?")[0])) {
      setOpen(true);
    }
  }, [item.children, location.pathname]);

  if (item.children) {
    const parentActive = item.children.some((c) => isActive(c.to));
    return (
      <div className="border-b border-white/20 pb-2 last:border-0 last:pb-0">
        <button
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className={cn(
            "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-[15px] font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70",
            parentActive
              ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-sm"
              : "text-sidebar-foreground hover:bg-white/10 hover:text-primary-foreground",
          )}
        >
          <Icon className="h-5 w-5 shrink-0" />
          <span className="flex-1 text-left leading-snug">{item.label}</span>
          <ChevronDown
            className={cn(
              "h-4 w-4 shrink-0 transition-transform duration-200",
              open && "rotate-180",
            )}
          />
        </button>
        {open && (
          <div className="ml-4 mt-2 space-y-1 rounded-lg border border-white/15 border-l-2 border-l-white/30 bg-white/10 p-2">
            {item.children.map((child) => (
              <Link
                key={child.to}
                to={child.to}
                onClick={() => {}}
                className={cn(
                  "block rounded-md border-l-2 border-transparent px-3 py-2 text-[13px] leading-snug transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70",
                  isActive(child.to)
                    ? "border-l-[#ffb900] bg-white/25 font-semibold text-primary-foreground shadow-sm"
                    : "text-sidebar-foreground hover:bg-white/15 hover:text-primary-foreground",
                )}
              >
                {child.label}
              </Link>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="border-b border-white/20 pb-2 last:border-0 last:pb-0">
      <Link
        to={item.to}
        className={cn(
          "flex items-center gap-3 rounded-lg px-3 py-2.5 text-[15px] font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70",
          isActive(item.to)
            ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-sm"
            : "text-sidebar-foreground hover:bg-white/10 hover:text-primary-foreground",
        )}
      >
        <Icon className="h-5 w-5 shrink-0" />
        <span>{item.label}</span>
      </Link>
    </div>
  );
}
