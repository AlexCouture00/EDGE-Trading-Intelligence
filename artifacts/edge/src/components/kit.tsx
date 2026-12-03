import { type ReactNode } from "react";
import { Link } from "wouter";
import { AlertTriangle, Lock, RotateCw } from "lucide-react";
import type { GroupMetrics } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { errMsg, money, pf, ratio, rFmt, tone } from "@/lib/format";
import { useMode } from "@/lib/mode";

export const MIN_SAMPLE = 20;

export function PageHeader({ eyebrow, title, sub, actions }: { eyebrow: string; title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between pb-5 rise">
      <div className="min-w-0">
        <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-[hsl(217_90%_60%/.3)] bg-[hsl(217_90%_60%/.1)] px-2.5 py-0.5 text-[11px] font-medium text-[hsl(205_95%_78%)]">{eyebrow}</div>
        <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.02em]" data-testid="text-page-title">{title}</h1>
        {sub && <p className="mt-1.5 text-sm text-muted-foreground max-w-2xl">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, meta, children, className, bodyClass, actions }: { title?: ReactNode; meta?: ReactNode; children: ReactNode; className?: string; bodyClass?: string; actions?: ReactNode }) {
  return (
    <section className={cn("panel rise min-w-0", className)}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-3 px-5 h-14">
          <div className="flex items-baseline gap-3 min-w-0">
            <h2 className="text-[15px] font-semibold truncate">{title}</h2>
            {meta && <span className="text-[11px] text-muted-foreground truncate">{meta}</span>}
          </div>
          {actions}
        </header>
      )}
      <div className={cn("px-5 pb-5 pt-1", bodyClass)}>{children}</div>
    </section>
  );
}

export function Stat({ label, value, sub, valueClass, testId, hint, icon }: { label: string; value: ReactNode; sub?: ReactNode; valueClass?: string; testId?: string; hint?: string; icon?: ReactNode }) {
  const body = (
    <div className="stat-tile px-4 py-4 min-w-0 h-full">
      {icon && <div className="stat-icon mb-3 [&_svg]:h-4 [&_svg]:w-4">{icon}</div>}
      <div className={cn("tabular-nums text-[26px] font-semibold leading-tight tracking-[-0.02em] [overflow-wrap:anywhere]", valueClass)} data-testid={testId}>{value}</div>
      <div className="mt-1.5 flex items-center gap-2 text-[12px] text-muted-foreground break-words">{!icon && <span className="stat-dot" />}{label}</div>
      {sub && <div className="text-[11px] text-muted-foreground/80 mt-1.5 break-words">{sub}</div>}
    </div>
  );
  if (!hint) return body;
  return (
    <Tooltip>
      <TooltipTrigger asChild><div className="cursor-help min-w-0 h-full">{body}</div></TooltipTrigger>
      <TooltipContent className="max-w-xs text-xs">{hint}</TooltipContent>
    </Tooltip>
  );
}

export function StatStrip({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("panel rise stat-grid grid gap-3 p-3 grid-cols-[repeat(auto-fit,minmax(min(100%,180px),1fr))]", className)}>{children}</div>;
}

export function SampleBadge({ n, min = MIN_SAMPLE }: { n: number; min?: number }) {
  min = Math.max(MIN_SAMPLE, min);
  if (n >= min) return null;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex items-center gap-1 rounded-full border border-[hsl(var(--caution)/.3)] bg-[hsl(var(--caution)/.08)] px-2 py-px text-[10px] font-mono uppercase tracking-wider text-caution">
          n&lt;{min}
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs text-xs">Only {n} closed trade{n === 1 ? "" : "s"}. Observed results at this sample size are highly sensitive to single outcomes.</TooltipContent>
    </Tooltip>
  );
}

export function Caution({ children }: { children: ReactNode }) {
  return (
    <div className="flex gap-2.5 rounded-xl border border-[hsl(var(--caution)/.25)] bg-[hsl(var(--caution)/.07)] px-4 py-3 text-[12.5px] text-[hsl(38_60%_80%)]">
      <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0 text-caution" />
      <div>{children}</div>
    </div>
  );
}

export function LoadingBlock({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn("space-y-2.5", className)} data-testid="status-loading">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-8 w-full bg-muted/70" style={{ opacity: 1 - i * 0.15 }} />
      ))}
    </div>
  );
}

export function ErrorBlock({ error, retry }: { error: unknown; retry?: () => void }) {
  return (
    <div className="panel p-6 flex flex-col items-start gap-3" data-testid="status-error">
      <div className="eyebrow text-neg">Request failed</div>
      <p className="text-sm text-muted-foreground">{errMsg(error)}</p>
      {retry && (
        <Button size="sm" variant="outline" onClick={retry} data-testid="button-retry">
          <RotateCw className="h-3.5 w-3.5 mr-1.5" /> Retry
        </Button>
      )}
    </div>
  );
}

export function Empty({ title, body, action, icon }: { title: string; body: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center text-center py-12 px-6 grid-bg rounded-xl" data-testid="status-empty">
      <div className="h-12 w-12 rounded-full brand-gradient flex items-center justify-center text-white mb-4 shadow-[0_8px_24px_-8px_hsl(215_90%_55%/.7)]">
        {icon ?? <span className="num text-xs">0</span>}
      </div>
      <div className="text-sm font-medium">{title}</div>
      <p className="text-[13px] text-muted-foreground mt-1.5 max-w-sm">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Money({ v, currency, signed = true, className }: { v: string | number | null | undefined; currency: string; signed?: boolean; className?: string }) {
  return <span className={cn("num", tone(v), className)}>{money(v, currency, { signed })}</span>;
}

export function R({ v, className }: { v: string | number | null | undefined; className?: string }) {
  return <span className={cn("num", tone(v), className)}>{rFmt(v)}</span>;
}

/** Shows write action when permitted, otherwise a sign-in / switch prompt. */
export function WriteGate({ children, compact }: { children?: ReactNode; compact?: boolean }) {
  const { canWrite, signedIn, setDemo } = useMode();
  if (canWrite) return <>{children ?? null}</>;
  if (signedIn) {
    return (
      <Button size="sm" variant="outline" onClick={() => setDemo(false)} data-testid="button-switch-own">
        <Lock className="h-3.5 w-3.5 mr-1.5" /> {compact ? "Read-only" : "Read-only demo · switch to your workspace"}
      </Button>
    );
  }
  return (
    <Button size="sm" variant="outline" asChild>
      <Link href="/sign-in" data-testid="link-signin-to-edit">
        <Lock className="h-3.5 w-3.5 mr-1.5" /> {compact ? "Sign in to edit" : "Read-only demo · sign in to edit"}
      </Link>
    </Button>
  );
}

export function GroupTable({ rows, currency, label = "Group", empty, onRowClick, minSample = MIN_SAMPLE, showColor, winningAverage = false }: {
  rows: GroupMetrics[]; currency: string; label?: string; empty?: ReactNode; onRowClick?: (g: GroupMetrics) => void; minSample?: number; showColor?: boolean; winningAverage?: boolean;
}) {
  if (!rows.length) return <>{empty ?? <div className="text-sm text-muted-foreground py-6 text-center">No closed trades in scope.</div>}</>;
  return (
    <div className="overflow-x-auto -mx-5">
      <table className="w-full text-[12.5px]">
        <thead>
          <tr className="text-left text-muted-foreground bg-[hsl(233_24%_15%)] text-[11.5px]">
            <th className="font-medium px-5 py-2.5">{label}</th>
            <th className="font-medium px-3 py-2.5 text-right">Trades</th>
            <th className="font-medium px-3 py-2.5 text-right">Win rate</th>
            <th className="font-medium px-3 py-2.5 text-right">{winningAverage ? "Avg winning R" : "Avg R"}</th>
            <th className="font-medium px-3 py-2.5 text-right">Total R</th>
            <th className="font-medium px-5 py-2.5 text-right">PF (R)</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((g) => {
            const low = g.sampleWarning || g.totalTrades < Math.max(MIN_SAMPLE, minSample);
            return (
              <tr key={g.id} onClick={onRowClick ? () => onRowClick(g) : undefined} className={cn("border-b border-card-border/60 last:border-0 row-hover", onRowClick && "cursor-pointer")} data-testid={`row-group-${g.id}`}>
                <td className="px-5 py-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    {showColor && <span className="h-2 w-2 rounded-full shrink-0" style={{ background: g.color ?? "hsl(var(--muted-foreground))" }} />}
                    <span className="truncate max-w-[260px]">{g.name}</span>
                    {low && <SampleBadge n={g.totalTrades} min={minSample} />}
                  </div>
                </td>
                <td className="px-3 py-2.5 text-right num">{g.totalTrades}</td>
                <td className={cn("px-3 py-2.5 text-right num", low && "text-muted-foreground")}>{ratio(g.winRate)}</td>
                <td className="px-3 py-2.5 text-right"><R v={winningAverage ? g.averageWinningR ?? null : g.averageR} /></td>
                <td className="px-3 py-2.5 text-right"><R v={g.rSample ? g.totalR : null} /></td>
                <td className="px-5 py-2.5 text-right num">{pf(g)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function StatusPill({ status }: { status: string }) {
  const cls = status === "closed" ? "text-foreground/80 border-border" : status === "open" ? "text-signal border-[hsl(var(--signal)/.35)] bg-[hsl(var(--signal)/.1)]" : "text-muted-foreground border-dashed border-border";
  return <span className={cn("inline-flex items-center rounded-full border px-2 py-px text-[10px] font-mono uppercase tracking-wider", cls)}>{status}</span>;
}

export function DirPill({ d }: { d?: string }) {
  if (!d) return <span className="text-muted-foreground">—</span>;
  return <span className={cn("num inline-flex rounded-full px-2 py-px text-[10.5px] uppercase tracking-wider", d === "long" ? "text-pos bg-[hsl(var(--pos)/.12)]" : "text-neg bg-[hsl(var(--neg)/.12)]")}>{d === "long" ? "Long" : "Short"}</span>;
}
