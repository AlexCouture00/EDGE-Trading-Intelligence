import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { NSelect } from "@/components/nselect";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { RANGE_LABEL, useFilters, type Range } from "@/lib/filters";

export function FilterBar({ hideRange, marketRegime }: {
  hideRange?: boolean;
  marketRegime?: { value: string; onChange: (value: string) => void; options: string[] };
}) {
  const { filters, set, reset, currencies, currency, strategies, mixedCurrency } = useFilters();
  const [sym, setSym] = useState(filters.symbol);
  useEffect(() => setSym(filters.symbol), [filters.symbol]);
  useEffect(() => {
    const t = setTimeout(() => { if (sym !== filters.symbol) set({ symbol: sym }); }, 350);
    return () => clearTimeout(t);
  }, [sym, filters.symbol, set]);

  const dirty = filters.range !== "all" || filters.symbol || filters.strategyId || filters.direction || filters.currency || marketRegime?.value;

  return (
    <div className="flex flex-wrap items-center gap-2 pb-5 rise" data-testid="filter-bar">
      {mixedCurrency && <NSelect value={currency} onChange={(v) => set({ currency: v })}
        placeholder="Trade currency" className="w-[130px]" testId="select-trade-currency-filter"
        options={currencies.map(value => ({ value, label: value }))} />}
      {!hideRange && (
        <NSelect value={filters.range} onChange={(v) => set({ range: v as Range })} className="w-[130px]" testId="select-range"
          options={(Object.keys(RANGE_LABEL) as Range[]).map((k) => ({ value: k, label: RANGE_LABEL[k] }))} />
      )}
      <NSelect value={filters.strategyId} onChange={(v) => set({ strategyId: v })} allowNone noneLabel="All strategies" placeholder="Strategy" className="w-[160px]" testId="select-strategy"
        options={strategies.filter((s) => !s.archived).map((s) => ({ value: s.id, label: s.name }))} />
      <NSelect value={filters.direction} onChange={(v) => set({ direction: v as "" | "long" | "short" })} allowNone noneLabel="Both sides" className="w-[118px]" testId="select-direction"
        options={[{ value: "long", label: "Long" }, { value: "short", label: "Short" }]} />
      {marketRegime && <NSelect value={marketRegime.value} onChange={marketRegime.onChange}
        allowNone noneLabel="All market directions" placeholder="Market direction" className="w-[180px]" testId="select-market-regime-filter"
        options={marketRegime.options.map(value => ({ value, label: value }))} />}
      <Input value={sym} onChange={(e) => setSym(e.target.value)} placeholder="Symbol" className="h-8 w-[110px] text-[12.5px] bg-card uppercase placeholder:normal-case" data-testid="input-symbol-filter" />
      {dirty && (
        <Button size="sm" variant="ghost" onClick={() => { reset(); marketRegime?.onChange(""); }} className="text-muted-foreground" data-testid="button-reset-filters">
          <X className="h-3.5 w-3.5 mr-1" /> Reset
        </Button>
      )}
      {mixedCurrency && <span className="text-[11px] text-muted-foreground ml-1">Results include all trades in the selected currency. No currency conversion.</span>}
    </div>
  );
}
