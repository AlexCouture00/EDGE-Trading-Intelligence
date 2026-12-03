import { useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { usePrivateAuth } from "@/lib/auth";
import { BarChart3, BookOpen, CalendarDays, Gauge, LineChart, LogOut, Menu, NotebookPen, Plus, Brain, Briefcase, Settings, ShieldAlert, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useMode } from "@/lib/mode";

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

const NAV = [
  { group: "Analyze", items: [
    { href: "/", label: "Overview", icon: Gauge },
    { href: "/performance", label: "Performance", icon: LineChart },
    { href: "/risk", label: "Risk", icon: ShieldAlert },
    { href: "/psychology", label: "Psychology", icon: Brain },
  ]},
  { group: "Record", items: [
    { href: "/journal", label: "Journal", icon: NotebookPen },
    { href: "/calendar", label: "Calendar", icon: CalendarDays },
    { href: "/prop-manager", label: "Prop Manager", icon: Briefcase },
  ]},
  { group: "Method", items: [
    { href: "/strategies", label: "Strategies", icon: BarChart3 },
    { href: "/playbook", label: "Playbook", icon: BookOpen },
    { href: "/settings", label: "Settings", icon: Settings },
  ]},
];

function Mark() {
  return (
    <Link href="/" className="flex items-center gap-2.5 px-2" data-testid="link-home">
      <svg viewBox="0 0 32 32" className="h-8 w-8 drop-shadow-[0_6px_14px_hsl(215_90%_55%/.55)]"><defs><linearGradient id="mark-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="hsl(232 88% 64%)" /><stop offset="100%" stopColor="hsl(199 92% 56%)" /></linearGradient></defs><rect width="32" height="32" rx="9" fill="url(#mark-g)" /><path d="M9 22 L15 10 L18 17 L23 12" stroke="white" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
      <div className="leading-none">
        <div className="text-[17px] font-bold tracking-[0.12em] text-gradient">EDGE</div>
        <div className="text-[9.5px] font-medium tracking-[0.14em] text-muted-foreground mt-1">TRADING INTELLIGENCE</div>
      </div>
    </Link>
  );
}

function Nav({ onNav }: { onNav?: () => void }) {
  const [loc] = useLocation();
  const { canWrite } = useMode();
  return (
    <nav className="flex flex-col gap-5 mt-7">
      {canWrite && (
        <Link href="/trades/new" onClick={onNav} className="mx-1 flex items-center justify-center rounded-xl brand-gradient text-white px-3 h-10 text-[13px] font-semibold shadow-[0_8px_20px_-8px_hsl(215_90%_55%/.8)] transition-transform hover:brightness-110 active:scale-[.98]" data-testid="link-new-trade">
          <span className="flex items-center gap-2"><Plus className="h-4 w-4" /> Log trade</span>
        </Link>
      )}
      {NAV.map((g) => (
        <div key={g.group}>
          <div className="px-3 mb-2 text-[11.5px] font-medium text-muted-foreground/80">{g.group}</div>
          {g.items.map((it) => {
            const active = it.href === "/" ? loc === "/" : loc.startsWith(it.href);
            const Icon = it.icon;
            return (
              <Link key={it.href} href={it.href} onClick={onNav}
                className={cn("group relative flex items-center gap-3 mx-1 mb-0.5 px-3 h-10 rounded-xl text-[13.5px] transition-all", active ? "brand-gradient text-white font-medium shadow-[0_8px_20px_-10px_hsl(215_90%_55%/.9)]" : "text-sidebar-foreground/75 hover:text-foreground hover:bg-sidebar-accent")}
                data-testid={`link-nav-${it.label.toLowerCase()}`}>
                <Icon className={cn("h-[17px] w-[17px]", active ? "opacity-100" : "opacity-75 group-hover:opacity-100")} strokeWidth={1.8} />
                {it.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

function Identity() {
  const { signedIn } = useMode();
  const { session, signOut } = usePrivateAuth();
  if (!signedIn) {
    return (
      <div className="space-y-2">
        <Button asChild size="sm" variant="outline" className="w-full"><Link href="/sign-in" data-testid="link-signin">Sign in</Link></Button>
      </div>
    );
  }
  const initials = (session?.user.email?.[0] ?? "U").toUpperCase();
  return (
    <div className="rounded-xl border border-sidebar-border bg-sidebar-accent/60 p-3 space-y-2">
      <div className="text-[11px] font-medium text-muted-foreground">Private journal</div>
      <div className="flex items-center gap-2.5">
        <div className="h-8 w-8 rounded-full brand-gradient flex items-center justify-center text-[12px] font-semibold text-white shrink-0">{initials}</div>
        <div className="min-w-0 flex-1 text-[12px] truncate text-muted-foreground" data-testid="text-user-email">{session?.user.email ?? "Signed in"}</div>
        <button onClick={() => void signOut()} className="text-muted-foreground hover:text-foreground transition-colors" title="Sign out" data-testid="button-signout">
          <LogOut className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}


export function Shell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="min-h-[100dvh] flex bg-background">
      <aside className="hidden md:flex w-[248px] shrink-0 flex-col border-r border-sidebar-border bg-sidebar/90 backdrop-blur px-3 py-6 sticky top-0 h-[100dvh]">
        <Mark />
        <div className="flex-1 overflow-y-auto"><Nav /></div>
        <div className="pt-4"><Identity /></div>
      </aside>
      {open && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 bg-background/80 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <aside className="absolute left-0 top-0 bottom-0 w-[260px] bg-sidebar border-r border-sidebar-border px-3 py-5 flex flex-col">
            <div className="flex items-center justify-between"><Mark /><button onClick={() => setOpen(false)} data-testid="button-close-menu"><X className="h-4 w-4" /></button></div>
            <div className="flex-1 overflow-y-auto"><Nav onNav={() => setOpen(false)} /></div>
            <div className="pt-4"><Identity /></div>
          </aside>
        </div>
      )}
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="md:hidden flex items-center justify-between px-4 h-14 border-b border-border bg-sidebar/80 backdrop-blur sticky top-0 z-40">
          <Mark />
          <button onClick={() => setOpen(true)} data-testid="button-open-menu"><Menu className="h-5 w-5" /></button>
        </div>
        <main className="flex-1 px-4 md:px-8 py-6 md:py-8 max-w-[1440px] w-full">{children}</main>
      </div>
    </div>
  );
}

