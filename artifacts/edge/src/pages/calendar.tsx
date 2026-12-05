import { useMemo, useState } from "react";
import { Link } from "wouter";
import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameMonth, isToday, startOfMonth, startOfWeek, subMonths } from "date-fns";
import { ChevronLeft, ChevronRight, NotebookPen } from "lucide-react";
import { useListTrades, useListDayNotes, useListWeekNotes, type Trade, type WeekNote } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { FilterBar } from "@/components/filter-bar";
import { DirPill, ErrorBlock, LoadingBlock, PageHeader, Panel, R } from "@/components/kit";
import { useFilters } from "@/lib/filters";
import { useMode } from "@/lib/mode";
import { rFmt } from "@/lib/format";
import { totalRecordedR } from "@/lib/journal-r";
import { cn } from "@/lib/utils";
import { useDateFormatter, useTimezone } from "@/lib/time";
import { DayNoteEditor } from "@/components/day-note-editor";
import { WeekNoteEditor } from "@/components/week-note-editor";

const COLS = "grid grid-cols-[repeat(7,minmax(0,1fr))_minmax(0,1.25fr)]";

type WeekSummary = { key: string; days: Date[]; trades: number; measured: number; wins: number; losses: number; totalR: number | null; best: number | null; worst: number | null };

/** Weekly performance over closed trades; win rate and W/L only count trades with a recorded R. */
function weekStats(ts: Trade[]): Omit<WeekSummary, "key" | "days"> {
  const rs = ts.filter((t) => t.status === "closed" && t.realizedR !== null).map((t) => Number(t.realizedR));
  return {
    trades: ts.length, measured: rs.length,
    wins: rs.filter((r) => r > 0).length, losses: rs.filter((r) => r < 0).length,
    totalR: totalRecordedR(ts),
    best: rs.length ? Math.max(...rs) : null, worst: rs.length ? Math.min(...rs) : null,
  };
}

function weekLabel(week: Pick<WeekSummary, "days">) {
  return `${format(week.days[0]!, "d MMM")} – ${format(week.days[6]!, "d MMM")}`;
}

function WeekCell({ week, note, selected, onSelect }: { week: WeekSummary; note?: WeekNote; selected: boolean; onSelect: () => void }) {
  const { totalR, trades, measured, wins, losses } = week;
  const current = week.days.some((d) => isToday(d));
  const label = weekLabel(week);
  const toneCls = totalR !== null && totalR > 0 ? "text-pos" : totalR !== null && totalR < 0 ? "text-neg" : "text-muted-foreground";
  return (
    <button type="button" onClick={onSelect} aria-pressed={selected}
      className={cn("min-h-[84px] border-b border-card-border/70 p-2 text-left flex flex-col transition-colors bg-[hsl(217_90%_60%/.05)] hover:bg-[hsl(217_90%_60%/.14)]",
        current && "bg-[hsl(217_90%_60%/.12)] ring-1 ring-inset ring-[hsl(217_90%_60%/.45)]",
        selected && "bg-[hsl(217_90%_60%/.2)] ring-2 ring-inset ring-[hsl(205_95%_62%)]")}
      aria-label={`Week ${label}: ${trades} trades, ${rFmt(totalR)}${note ? `, reviewed${note.rating !== null ? ` ${note.rating} out of 10` : ""}` : ""}. Open weekly review`} data-testid={`week-summary-${week.key}`}>
      <span className="flex w-full items-center justify-between gap-1">
        <span className="text-[10px] text-muted-foreground truncate">{current ? "This week" : label}</span>
        {note && (note.rating !== null
          ? <span className="shrink-0 rounded-full brand-gradient px-1.5 text-[10px] font-semibold tabular-nums text-white" data-testid={`week-rating-${week.key}`}>{note.rating}/10</span>
          : <NotebookPen aria-hidden="true" className="h-3 w-3 shrink-0 text-[hsl(205_95%_78%)]" data-testid={`indicator-week-note-${week.key}`} />)}
      </span>
      {trades > 0 ? (
        <span className="mt-auto">
          <span className={cn("block tabular-nums text-[15px] font-semibold leading-tight", toneCls)} data-testid={`week-total-r-${week.key}`}>{rFmt(totalR)}</span>
          <span className="block text-[10px] text-muted-foreground">{trades} trade{trades > 1 ? "s" : ""} · {wins}W {losses}L</span>
          {measured > 0 && (
            <span className="mt-1 flex items-center gap-1.5">
              <span className="h-1 flex-1 rounded-full bg-[hsl(var(--neg)/.35)] overflow-hidden"><span className="block h-full rounded-full bg-[hsl(var(--pos))]" style={{ width: `${(wins / measured) * 100}%` }} /></span>
              <span className="text-[10px] tabular-nums text-muted-foreground">{Math.round((wins / measured) * 100)}%</span>
            </span>
          )}
        </span>
      ) : <span className="mt-auto text-[10px] text-muted-foreground/70">No trades</span>}
    </button>
  );
}

export default function CalendarPage() {
  const dt = useDateFormatter();
  const timezone = useTimezone();
  const { demo } = useMode();
  const { tradeParams } = useFilters();
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [by, setBy] = useState<"exit" | "entry">("exit");
  const [day, setDay] = useState<string | null>(null);
  const [week, setWeek] = useState<string | null>(null);
  const [noteDirty, setNoteDirty] = useState(false);
  const [noteBusy, setNoteBusy] = useState(false);
  const { from: _from, ...rest } = tradeParams;
  void _from;
  const q = useListTrades({ ...rest, status: "closed" });

  const byDay = useMemo(() => {
    const m = new Map<string, Trade[]>();
    (q.data ?? []).forEach((t) => {
      const iso = by === "exit" ? t.exitAt : t.entryAt;
      if (!iso) return;
      const k = dt(iso, "yyyy-MM-dd");
      m.set(k, [...(m.get(k) ?? []), t]);
    });
    return m;
  }, [q.data, by, timezone]);

  const days = eachDayOfInterval({ start: startOfWeek(month, { weekStartsOn: 0 }), end: endOfWeek(endOfMonth(month), { weekStartsOn: 0 }) });
  const weeks = Array.from({ length: days.length / 7 }, (_, i) => {
    const wd = days.slice(i * 7, i * 7 + 7);
    return { key: format(wd[0]!, "yyyy-MM-dd"), days: wd, ...weekStats(wd.flatMap((d) => byDay.get(format(d, "yyyy-MM-dd")) ?? [])) };
  });
  const noteRange = { from: format(days[0]!, "yyyy-MM-dd"), to: format(days[days.length - 1]!, "yyyy-MM-dd") };
  const notes = useListDayNotes(noteRange);
  const notesByDay = new Map((notes.data ?? []).map((n) => [n.day, n]));
  const weekNotes = useListWeekNotes(noteRange);
  const notesByWeek = new Map((weekNotes.data ?? []).map((n) => [n.weekStart, n]));
  const selectedWeek = week ? weeks.find((w) => w.key === week) : undefined;
  const weekTrades = selectedWeek ? selectedWeek.days.flatMap((d) => byDay.get(format(d, "yyyy-MM-dd")) ?? []) : [];
  const monthTrades = days.filter((d) => isSameMonth(d, month)).flatMap((d) => byDay.get(format(d, "yyyy-MM-dd")) ?? []);
  const monthNet = totalRecordedR(monthTrades);
  const dayTrades = day ? byDay.get(day) ?? [] : [];
  function canLeaveNote() {
    return !noteBusy && (!noteDirty || window.confirm(`Discard unsaved changes to this ${week ? "week's review" : "day's note"}?`));
  }
  function chooseDay(next: string) {
    if ((next === day && !week) || !canLeaveNote()) return;
    setNoteDirty(false); setWeek(null); setDay(next);
  }
  function chooseWeek(next: string) {
    if (next === week || !canLeaveNote()) return;
    setNoteDirty(false); setDay(null); setWeek(next);
  }
  function changeMonth(next: Date) {
    if (!canLeaveNote()) return;
    setNoteDirty(false); setDay(null); setWeek(null); setMonth(next);
  }
  function chooseToday() {
    const today = new Date(), key = format(today, "yyyy-MM-dd");
    if (key === day && !week && isSameMonth(today, month)) return;
    if (!canLeaveNote()) return;
    setNoteDirty(false); setWeek(null); setMonth(startOfMonth(today)); setDay(key);
  }

  return (
    <div>
      <PageHeader eyebrow={demo ? "Demo workspace · Calendar" : "Calendar"} title="Closed trades by day" sub={`Days use ${timezone}. Choose whether a trade lands on its entry or exit date.`} />
      <FilterBar hideRange />
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="flex items-center gap-1">
          <Button size="icon" variant="ghost" aria-label="Previous month" className="h-8 w-8" onClick={() => changeMonth(subMonths(month, 1))} data-testid="button-prev-month"><ChevronLeft className="h-4 w-4" /></Button>
          <div className="w-36 text-center text-[15px] font-medium" data-testid="text-month">{format(month, "MMMM yyyy")}</div>
          <Button size="icon" variant="ghost" aria-label="Next month" className="h-8 w-8" onClick={() => changeMonth(addMonths(month, 1))} data-testid="button-next-month"><ChevronRight className="h-4 w-4" /></Button>
          <Button size="sm" variant="ghost" className="text-muted-foreground" onClick={chooseToday} data-testid="button-today">Today</Button>
        </div>
        <div className="grid grid-cols-2 rounded-md border border-border p-0.5 text-[12px]" data-testid="toggle-date-basis">
          {(["exit", "entry"] as const).map((b) => <button key={b} onClick={() => setBy(b)} className={cn("h-7 px-3 rounded-[4px] transition-colors", by === b ? "bg-secondary" : "text-muted-foreground hover:text-foreground")} data-testid={`button-basis-${b}`}>By {b} date</button>)}
        </div>
        <span className="ml-auto text-[12.5px] num text-muted-foreground">{monthTrades.length} trades · <R v={monthNet} /></span>
      </div>
      {q.isLoading && <LoadingBlock rows={2} />}
      {q.error && <ErrorBlock error={q.error} retry={() => q.refetch()} />}
        <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
          <div className="panel overflow-hidden rise">
            <div className={cn(COLS, "border-b border-card-border")}>{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d} className="eyebrow px-2 py-2">{d}</div>)}<div className="eyebrow px-2 py-2 bg-[hsl(217_90%_60%/.08)] text-[hsl(205_95%_78%)]">Week</div></div>
            <div className={COLS}>
              {weeks.flatMap((wk) => [...wk.days.map((d) => {
                const k = format(d, "yyyy-MM-dd");
                const ts = byDay.get(k) ?? [];
                const net = totalRecordedR(ts);
                const inMonth = isSameMonth(d, month);
                return (
                  <button key={k} onClick={() => chooseDay(k)} aria-pressed={day === k && !week} aria-label={`${format(d, "EEEE, d MMMM yyyy")}${notesByDay.has(k) ? ", has daily note" : ""}`} className={cn("min-h-[84px] border-r border-b border-card-border/70 p-2 text-left transition-colors flex flex-col hover:bg-secondary/40", !inMonth && "opacity-30", day === k && "bg-secondary/60")} data-testid={`button-day-${k}`}>
                    <span className="flex w-full items-center justify-between gap-1">
                      <span className={cn("num text-[11px]", isToday(d) ? "text-foreground font-semibold" : "text-muted-foreground")}>{format(d, "d")}</span>
                      {notesByDay.has(k) && <NotebookPen aria-hidden="true" className="h-3 w-3 shrink-0 text-muted-foreground" data-testid={`indicator-note-${k}`} />}
                    </span>
                    {ts.length > 0 && (
                      <span className="mt-auto">
                        <span className={cn("block num text-[12px]", net !== null && net > 0 ? "text-pos" : net !== null && net < 0 ? "text-neg" : "text-muted-foreground")}>{rFmt(net)}</span>
                        <span className="block text-[10px] text-muted-foreground">{ts.length} trade{ts.length > 1 ? "s" : ""}</span>
                      </span>
                    )}
                    {net !== null && <span className="h-px w-full mt-1.5" style={{ background: net >= 0 ? "hsl(var(--pos) / .5)" : "hsl(var(--neg) / .5)" }} />}
                  </button>
                );
              }), <WeekCell key={`week-${wk.key}`} week={wk} note={notesByWeek.get(wk.key)} selected={week === wk.key} onSelect={() => chooseWeek(wk.key)} />])}
            </div>
          </div>
          {selectedWeek ? (
          <Panel title={`Week of ${weekLabel(selectedWeek)}`} meta={`By ${by} date`} bodyClass="p-0">
            <div className="grid grid-cols-3 gap-2 p-4 pb-0" data-testid="week-detail-stats">
              <div className="stat-tile px-3 py-2.5"><div className={cn("tabular-nums text-[17px] font-semibold", selectedWeek.totalR !== null && selectedWeek.totalR > 0 ? "text-pos" : selectedWeek.totalR !== null && selectedWeek.totalR < 0 ? "text-neg" : "")}>{rFmt(selectedWeek.totalR)}</div><div className="text-[10.5px] text-muted-foreground">Total R</div></div>
              <div className="stat-tile px-3 py-2.5"><div className="tabular-nums text-[17px] font-semibold">{selectedWeek.measured ? `${Math.round((selectedWeek.wins / selectedWeek.measured) * 100)}%` : "—"}</div><div className="text-[10.5px] text-muted-foreground">{selectedWeek.wins}W · {selectedWeek.losses}L</div></div>
              <div className="stat-tile px-3 py-2.5"><div className="tabular-nums text-[17px] font-semibold">{selectedWeek.trades}</div><div className="text-[10.5px] text-muted-foreground">Trades</div></div>
            </div>
            {weekNotes.error && <div className="p-4"><ErrorBlock error={weekNotes.error} retry={() => weekNotes.refetch()} /></div>}
            {weekNotes.data ? <WeekNoteEditor key={selectedWeek.key} weekStart={selectedWeek.key} note={notesByWeek.get(selectedWeek.key)} range={noteRange} onDirtyChange={setNoteDirty} onBusyChange={setNoteBusy} /> : !weekNotes.error && <div className="p-4"><LoadingBlock rows={4} /></div>}
            {!q.isLoading && !q.error && weekTrades.length === 0 && <p className="px-5 py-4 text-xs text-muted-foreground">No closed trades this week with the current filters.</p>}
            {weekTrades.map((t) => (
              <Link key={t.id} href={`/trades/${t.id}`} className="block px-5 py-3 border-b border-card-border/60 last:border-0 row-hover" data-testid={`link-week-trade-${t.id}`}>
                <div className="flex items-center justify-between"><span className="font-medium text-[13px]">{t.symbol} <DirPill d={t.direction} /></span><R v={t.realizedR} className="text-[13px]" /></div>
                <div className="text-[11.5px] text-muted-foreground mt-1">{dt((by === "exit" ? t.exitAt : t.entryAt)!, "EEE d MMM")} · {t.strategyName ?? "No strategy"}</div>
              </Link>
            ))}
          </Panel>
          ) : (
          <Panel title={day ? format(new Date(day + "T00:00:00"), "EEEE, d MMMM") : "Day detail"} meta={day ? `By ${by} date` : undefined} bodyClass="p-0">
            {!day ? <div className="p-6 text-sm text-muted-foreground">Select any day to write a daily reflection, or click a week in the <span className="text-foreground/90">Week</span> column to write your weekly review and give it a score out of 10.</div> : <>
              {notes.error && <div className="p-4"><ErrorBlock error={notes.error} retry={() => notes.refetch()} /></div>}
              {notes.data ? <DayNoteEditor key={day} day={day} note={notesByDay.get(day)} range={noteRange} onDirtyChange={setNoteDirty} onBusyChange={setNoteBusy} /> : !notes.error && <LoadingBlock rows={4} />}
              {!q.isLoading && !q.error && dayTrades.length === 0 && <p className="px-4 py-4 text-xs text-muted-foreground">No closed trades for this day with the current filters.</p>}
              {dayTrades.map((t) => (
              <Link key={t.id} href={`/trades/${t.id}`} className="block px-4 py-3 border-b border-card-border/60 last:border-0 row-hover" data-testid={`link-day-trade-${t.id}`}>
                <div className="flex items-center justify-between"><span className="font-medium text-[13px]">{t.symbol} <DirPill d={t.direction} /></span><R v={t.realizedR} className="text-[13px]" /></div>
                <div className="text-[11.5px] text-muted-foreground mt-1">{t.strategyName ?? "No strategy"}</div>
              </Link>
              ))}
            </>}
          </Panel>
          )}
        </div>
    </div>
  );
}
