import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  getListWeekNotesQueryKey, useSaveWeekNote, useDeleteWeekNote,
  type WeekNote, type ListWeekNotesParams,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { errMsg } from "@/lib/format";
import { cn } from "@/lib/utils";

const SCORES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

export function WeekNoteEditor({ weekStart, note, range, onDirtyChange, onBusyChange }: {
  weekStart: string;
  note?: WeekNote;
  range: ListWeekNotesParams;
  onDirtyChange: (dirty: boolean) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const qc = useQueryClient();
  const save = useSaveWeekNote();
  const remove = useDeleteWeekNote();
  const [learned, setLearned] = useState(note?.learned ?? "");
  const [didWell, setDidWell] = useState(note?.didWell ?? "");
  const [rating, setRating] = useState<number | null>(note?.rating ?? null);
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const busy = save.isPending || remove.isPending;

  // Focus/background refreshes must never overwrite an unsaved draft.
  useEffect(() => {
    if (!dirty) {
      setLearned(note?.learned ?? "");
      setDidWell(note?.didWell ?? "");
      setRating(note?.rating ?? null);
    }
  }, [note?.learned, note?.didWell, note?.rating, dirty]);
  useEffect(() => { onBusyChange(busy); }, [busy, onBusyChange]);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    if (dirty || busy) window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, busy]);
  useEffect(() => {
    const guardLink = (event: MouseEvent) => {
      if (!(event.target instanceof Element) || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const link = event.target.closest<HTMLAnchorElement>("a[href]");
      if (!link || link.target === "_blank" || link.hasAttribute("download")) return;
      if (busy || (dirty && !window.confirm("Leave this page and discard your unsaved weekly review?"))) {
        event.preventDefault(); event.stopPropagation();
      }
    };
    if (dirty || busy) document.addEventListener("click", guardLink, true);
    return () => document.removeEventListener("click", guardLink, true);
  }, [dirty, busy]);

  function touched() { setDirty(true); onDirtyChange(true); setStatus(""); setError(""); }
  async function persist(deleting = false) {
    if (deleting && !window.confirm("Remove this week's review? This cannot be undone.")) return;
    setError(""); setStatus("");
    // Block week changes immediately, before React renders the mutation state.
    onBusyChange(true);
    try {
      const saved = deleting ? (await remove.mutateAsync({ weekStart }), undefined)
        : await save.mutateAsync({ weekStart, data: { learned, didWell, rating } });
      qc.setQueryData<WeekNote[]>(getListWeekNotesQueryKey(range), (current) => {
        const rest = (current ?? []).filter((n) => n.weekStart !== weekStart);
        return saved ? [...rest, saved].sort((a, b) => a.weekStart.localeCompare(b.weekStart)) : rest;
      });
      void qc.invalidateQueries({ queryKey: getListWeekNotesQueryKey() });
      setDirty(false); onDirtyChange(false);
      setStatus(deleting ? "Review removed." : "Review saved.");
    } catch (e) {
      setError(errMsg(e));
    } finally {
      onBusyChange(false);
    }
  }

  const empty = !learned.trim() && !didWell.trim() && rating === null;
  return (
    <form className="p-5 space-y-4 border-b border-card-border" onSubmit={(e) => { e.preventDefault(); void persist(); }} data-testid="form-week-note">
      <div>
        <h3 className="text-sm font-semibold">Weekly review</h3>
        <p className="text-xs text-muted-foreground mt-1">Look back on the whole week, independent of filters.</p>
      </div>
      <fieldset className="space-y-2" disabled={busy}>
        <legend className="text-xs font-medium flex items-center justify-between w-full">
          <span>Score for the week</span>
          <span className="tabular-nums text-muted-foreground" data-testid="text-week-rating">{rating === null ? "Not rated" : `${rating}/10`}</span>
        </legend>
        <div className="grid grid-cols-10 gap-1" role="radiogroup" aria-label="Score out of 10">
          {SCORES.map((n) => (
            <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} out of 10`}
              onClick={() => { setRating(rating === n ? null : n); touched(); }}
              className={cn("h-8 rounded-lg text-[12.5px] font-semibold tabular-nums transition-all border",
                rating === n ? "brand-gradient text-white border-transparent shadow-[0_6px_16px_-8px_hsl(215_90%_55%/.8)]"
                  : rating !== null && n < rating ? "border-[hsl(217_90%_60%/.35)] bg-[hsl(217_90%_60%/.12)] text-[hsl(205_95%_80%)]"
                    : "border-border text-muted-foreground hover:text-foreground hover:border-[hsl(217_90%_60%/.5)]")}
              data-testid={`button-week-rating-${n}`}>{n}</button>
          ))}
        </div>
        <p className="text-[11px] text-muted-foreground/80">Click the selected score again to clear it.</p>
      </fieldset>
      <div className="space-y-1.5">
        <label htmlFor={`learned-${weekStart}`} className="text-xs font-medium">What I learned</label>
        <Textarea id={`learned-${weekStart}`} value={learned} onChange={(e) => { setLearned(e.target.value); touched(); }} maxLength={10000} rows={4} disabled={busy} placeholder="Lessons from the market, your setups, your mistakes…" data-testid="input-week-learned" />
      </div>
      <div className="space-y-1.5">
        <label htmlFor={`did-well-${weekStart}`} className="text-xs font-medium">What I did well</label>
        <Textarea id={`did-well-${weekStart}`} value={didWell} onChange={(e) => { setDidWell(e.target.value); touched(); }} maxLength={10000} rows={4} disabled={busy} placeholder="Discipline, patience, risk management, following the plan…" data-testid="input-week-did-well" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" size="sm" disabled={busy || !dirty || empty} data-testid="button-save-week-note">{save.isPending ? "Saving…" : "Save review"}</Button>
        {note && <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => void persist(true)} data-testid="button-remove-week-note">{remove.isPending ? "Removing…" : "Remove review"}</Button>}
        {dirty && <span className="text-xs text-muted-foreground">Unsaved changes</span>}
      </div>
      <p role="status" className="text-xs text-muted-foreground">{status}</p>
      {error && <p role="alert" className="text-xs text-destructive">{error} Your draft has not been cleared.</p>}
    </form>
  );
}
