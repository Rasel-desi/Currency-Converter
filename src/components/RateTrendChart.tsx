import React, { useEffect, useMemo, useState } from 'react';
import { CalendarRange, RotateCcw } from 'lucide-react';
import {
  RateHistoryEntry,
  RatePairSnapshot,
  bnNum,
  toLocalDateKey,
} from '../currencies';

export type TrendViewMode = 'weekly' | 'monthly';
export type ChartPairKey = 'bdInr' | 'usdInr' | 'usdBdt';

export interface TrendCustomRange {
  startKey: string;
  endKey: string;
  label?: string;
}

interface RateTrendChartProps {
  rateHistory: RateHistoryEntry[];
  trendView?: TrendViewMode;
  onTrendViewChange?: (mode: TrendViewMode) => void;
  preferredPair?: ChartPairKey | null;
  customRange?: TrendCustomRange | null;
  onDateRangeChange?: (next: { startKey: string; endKey: string } | null) => void;
  minDateKey?: string;
  maxDateKey?: string;
}

interface DayPoint {
  dateKey: string;
  shortLabel: string;
  fullLabel: string;
  isToday: boolean;
  hasData: boolean;
  isUpdatedOnDay: boolean;
  buy: number | null;
  sell: number | null;
}

const PAIR_OPTIONS: { key: ChartPairKey; label: string; unitHint: string }[] = [
  { key: 'bdInr', label: 'বিডি (BDT⇄INR)', unitHint: '১০০ বিডি = রুপি' },
  { key: 'usdInr', label: 'রুপি (USD⇄INR)', unitHint: '১ ডলার = রুপি' },
  { key: 'usdBdt', label: 'ডলার (USD⇄BDT)', unitHint: '১ ডলার = বিডি' },
];

function pickPair(entry: RateHistoryEntry, pairKey: ChartPairKey): RatePairSnapshot {
  return entry[pairKey];
}

function parseDateKeyLocal(key: string): Date | null {
  const parts = key.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  const [y, m, d] = parts;
  const dt = new Date(y, m - 1, d, 0, 0, 0, 0);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return dt;
}

function shiftDateKey(key: string, deltaDays: number): string {
  const d = parseDateKeyLocal(key) ?? new Date();
  return toLocalDateKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + deltaDays).getTime());
}

function formatRangeLabelBn(startKey: string, endKey: string): string {
  const s = parseDateKeyLocal(startKey);
  const e = parseDateKeyLocal(endKey);
  if (!s || !e) return `${startKey} – ${endKey}`;
  const fmtOpts: Intl.DateTimeFormatOptions = {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  };
  const sLabel = s.toLocaleDateString('bn-BD', fmtOpts);
  if (startKey === endKey) return sLabel;
  const eLabel = e.toLocaleDateString('bn-BD', fmtOpts);
  return `${sLabel} – ${eLabel}`;
}

export default function RateTrendChart({
  rateHistory,
  trendView: controlledTrendView,
  onTrendViewChange,
  preferredPair = null,
  customRange: controlledCustomRange,
  onDateRangeChange,
  minDateKey,
  maxDateKey,
}: RateTrendChartProps) {
  const [selectedPair, setSelectedPair] = useState<ChartPairKey>('bdInr');
  const [internalTrendView, setInternalTrendView] = useState<TrendViewMode>('weekly');
  const [internalRange, setInternalRange] = useState<TrendCustomRange | null>(null);

  const effectiveTrendView = controlledTrendView ?? internalTrendView;
  const activeCustomRange =
    controlledCustomRange !== undefined ? controlledCustomRange : internalRange;

  const todayKey = toLocalDateKey(Date.now());
  const effectiveMaxKey = maxDateKey ?? todayKey;

  useEffect(() => {
    if (preferredPair) {
      setSelectedPair(preferredPair);
    }
  }, [preferredPair]);

  const setTrendMode = (mode: TrendViewMode) => {
    if (onTrendViewChange) {
      onTrendViewChange(mode);
    } else {
      setInternalTrendView(mode);
    }
  };

  const commitDateRange = (next: { startKey: string; endKey: string } | null) => {
    if (onDateRangeChange) {
      onDateRangeChange(next);
    } else {
      setInternalRange(next);
    }
  };

  const applyOrderedRange = (a: string, b: string) => {
    const orderedStart = a <= b ? a : b;
    const orderedEnd = a <= b ? b : a;
    const clampedEnd = orderedEnd > effectiveMaxKey ? effectiveMaxKey : orderedEnd;
    const clampedStart = orderedStart > clampedEnd ? clampedEnd : orderedStart;
    commitDateRange({ startKey: clampedStart, endKey: clampedEnd });
  };

  const handleStartDateChange = (nextStart: string) => {
    if (!nextStart) {
      if (
        activeCustomRange?.endKey &&
        activeCustomRange.startKey !== activeCustomRange.endKey
      ) {
        commitDateRange({
          startKey: activeCustomRange.endKey,
          endKey: activeCustomRange.endKey,
        });
      } else {
        commitDateRange(null);
      }
      return;
    }
    const endKey = activeCustomRange?.endKey || effectiveMaxKey;
    applyOrderedRange(nextStart, endKey);
  };

  const handleEndDateChange = (nextEnd: string) => {
    if (!nextEnd) {
      if (
        activeCustomRange?.startKey &&
        activeCustomRange.startKey !== activeCustomRange.endKey
      ) {
        commitDateRange({
          startKey: activeCustomRange.startKey,
          endKey: activeCustomRange.startKey,
        });
      } else {
        commitDateRange(null);
      }
      return;
    }
    const clampedEnd = nextEnd > effectiveMaxKey ? effectiveMaxKey : nextEnd;
    let startKey = activeCustomRange?.startKey;
    if (!startKey) {
      const sixDaysBefore = shiftDateKey(clampedEnd, -6);
      startKey =
        minDateKey && minDateKey <= clampedEnd && minDateKey > sixDaysBefore
          ? minDateKey
          : sixDaysBefore;
    }
    applyOrderedRange(startKey, clampedEnd);
  };

  const handleSelectDateRangeTab = () => {
    if (activeCustomRange) return;
    const defaultStart = shiftDateKey(effectiveMaxKey, -6);
    const clampedStart =
      minDateKey && minDateKey <= effectiveMaxKey && minDateKey > defaultStart
        ? minDateKey
        : defaultStart;
    commitDateRange({ startKey: clampedStart, endKey: effectiveMaxKey });
  };

  const handlePresetDays = (mode: TrendViewMode) => {
    commitDateRange(null);
    setTrendMode(mode);
  };

  const defaultDaysCount = effectiveTrendView === 'monthly' ? 30 : 7;

  const sortedDesc = useMemo(
    () => [...rateHistory].sort((a, b) => b.timestamp - a.timestamp),
    [rateHistory]
  );

  const dayPoints = useMemo<DayPoint[]>(() => {
    const now = new Date();
    const currentTodayKey = toLocalDateKey(now.getTime());
    const dates: Date[] = [];

    if (activeCustomRange) {
      const startDt = parseDateKeyLocal(activeCustomRange.startKey);
      const endDt = parseDateKeyLocal(activeCustomRange.endKey);
      if (startDt && endDt) {
        const orderedStart = startDt <= endDt ? startDt : endDt;
        const orderedEnd = startDt <= endDt ? endDt : startDt;
        const diffDays = Math.round(
          (orderedEnd.getTime() - orderedStart.getTime()) / (24 * 60 * 60 * 1000)
        );
        const totalDays = Math.min(366, Math.max(1, diffDays + 1));
        const clampedStart =
          diffDays + 1 > 366
            ? new Date(
                orderedEnd.getFullYear(),
                orderedEnd.getMonth(),
                orderedEnd.getDate() - 365
              )
            : orderedStart;

        if (totalDays === 1) {
          const singleKey = toLocalDateKey(clampedStart.getTime());
          const sameDayAsc = sortedDesc
            .filter((entry) => toLocalDateKey(entry.timestamp) === singleKey)
            .sort((a, b) => a.timestamp - b.timestamp);

          if (sameDayAsc.length >= 2) {
            return sameDayAsc.map((entry) => {
              const pair = pickPair(entry, selectedPair);
              const dt = new Date(entry.timestamp);
              const timeStr = dt.toLocaleTimeString('bn-BD', {
                hour: '2-digit',
                minute: '2-digit',
              });
              const fullStr = dt.toLocaleString('bn-BD', {
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
              });
              return {
                dateKey: `${singleKey}-${entry.id}`,
                shortLabel: timeStr,
                fullLabel: fullStr,
                isToday: singleKey === currentTodayKey,
                hasData: true,
                isUpdatedOnDay: true,
                buy: pair.buy,
                sell: pair.sell,
              };
            });
          }
        }

        for (let i = 0; i < totalDays; i++) {
          dates.push(
            new Date(
              clampedStart.getFullYear(),
              clampedStart.getMonth(),
              clampedStart.getDate() + i
            )
          );
        }
      }
    }

    if (dates.length === 0) {
      for (let daysAgo = defaultDaysCount - 1; daysAgo >= 0; daysAgo--) {
        dates.push(new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo));
      }
    }

    return dates.map((d) => {
      const dayEnd = new Date(
        d.getFullYear(),
        d.getMonth(),
        d.getDate(),
        23,
        59,
        59,
        999
      ).getTime();
      const dateKey = toLocalDateKey(d.getTime());
      const isToday = dateKey === currentTodayKey;

      const sameDayEntry = sortedDesc.find(
        (entry) => toLocalDateKey(entry.timestamp) === dateKey
      );
      const effectiveEntry =
        sameDayEntry ?? sortedDesc.find((entry) => entry.timestamp <= dayEnd);

      const pair = effectiveEntry ? pickPair(effectiveEntry, selectedPair) : null;

      const shortLabel = isToday
        ? 'আজ'
        : d.toLocaleDateString('bn-BD', { day: 'numeric', month: 'short' });

      const fullLabel = d.toLocaleDateString('bn-BD', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      });

      return {
        dateKey,
        shortLabel,
        fullLabel,
        isToday,
        hasData: Boolean(pair),
        isUpdatedOnDay: Boolean(sameDayEntry),
        buy: pair ? pair.buy : null,
        sell: pair ? pair.sell : null,
      };
    });
  }, [sortedDesc, selectedPair, defaultDaysCount, activeCustomRange]);

  const [activeIndex, setActiveIndex] = useState<number>(Math.max(0, dayPoints.length - 1));

  useEffect(() => {
    setActiveIndex(Math.max(0, dayPoints.length - 1));
  }, [dayPoints.length, activeCustomRange?.startKey, activeCustomRange?.endKey]);

  const chartGeom = useMemo(() => {
    const width = 360;
    const height = 148;
    const padLeft = 38;
    const padRight = 18;
    const padTop = 14;
    const padBottom = 26;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;
    const divisor = Math.max(1, dayPoints.length - 1);

    const getX = (idx: number) =>
      dayPoints.length <= 1
        ? padLeft + plotW / 2
        : padLeft + (idx / divisor) * plotW;

    const values: number[] = [];
    for (const p of dayPoints) {
      if (p.buy !== null) values.push(p.buy);
      if (p.sell !== null) values.push(p.sell);
    }

    if (values.length === 0) {
      return {
        width,
        height,
        padLeft,
        padRight,
        padTop,
        padBottom,
        plotW,
        plotH,
        divisor,
        minY: 0,
        maxY: 100,
        midY: 50,
        coords: dayPoints.map((p, idx) => ({
          ...p,
          x: getX(idx),
          buyY: null as number | null,
          sellY: null as number | null,
        })),
        buyPath: '',
        sellPath: '',
        buyAreaPath: '',
      };
    }

    const rawMin = Math.min(...values);
    const rawMax = Math.max(...values);
    const span = rawMax - rawMin;
    const padding = span > 0 ? span * 0.25 : Math.max(rawMax * 0.02, 0.5);
    const minY = Math.max(0, rawMin - padding);
    const maxY = rawMax + padding;
    const range = maxY - minY || 1;
    const midY = minY + range / 2;

    const toY = (val: number) => padTop + plotH - ((val - minY) / range) * plotH;

    const coords = dayPoints.map((p, idx) => ({
      ...p,
      x: getX(idx),
      buyY: p.buy !== null ? toY(p.buy) : null,
      sellY: p.sell !== null ? toY(p.sell) : null,
    }));

    const buildLinePath = (key: 'buyY' | 'sellY') => {
      let d = '';
      let started = false;
      for (const pt of coords) {
        const y = pt[key];
        if (y === null) {
          started = false;
          continue;
        }
        d += `${started ? 'L' : 'M'} ${pt.x.toFixed(1)} ${y.toFixed(1)} `;
        started = true;
      }
      return d.trim();
    };

    const buyPath = buildLinePath('buyY');
    const sellPath = buildLinePath('sellY');

    const validBuyPts = coords.filter((c) => c.buyY !== null);
    let buyAreaPath = '';
    if (validBuyPts.length >= 2) {
      const first = validBuyPts[0];
      const last = validBuyPts[validBuyPts.length - 1];
      const baseY = (padTop + plotH).toFixed(1);
      buyAreaPath = `${buyPath} L ${last.x.toFixed(1)} ${baseY} L ${first.x.toFixed(1)} ${baseY} Z`;
    }

    return {
      width,
      height,
      padLeft,
      padRight,
      padTop,
      padBottom,
      plotW,
      plotH,
      divisor,
      minY,
      maxY,
      midY,
      coords,
      buyPath,
      sellPath,
      buyAreaPath,
    };
  }, [dayPoints]);

  const safeActiveIdx = Math.min(activeIndex, Math.max(0, chartGeom.coords.length - 1));
  const activePoint =
    chartGeom.coords[safeActiveIdx] ?? chartGeom.coords[chartGeom.coords.length - 1];
  const pairMeta = PAIR_OPTIONS.find((o) => o.key === selectedPair) ?? PAIR_OPTIONS[0];
  const dataPointCount = dayPoints.filter((p) => p.hasData).length;
  const visibleLabelIndices = useMemo(() => {
    const n = dayPoints.length;
    if (n <= 7) {
      return new Set(Array.from({ length: n }, (_, i) => i));
    }
    const ticks = new Set<number>([0, n - 1]);
    const steps = 5;
    for (let s = 1; s < steps; s++) {
      ticks.add(Math.round((s * (n - 1)) / steps));
    }
    return ticks;
  }, [dayPoints.length]);

  const resolvedRangeLabel = activeCustomRange
    ? activeCustomRange.label ||
      formatRangeLabelBn(activeCustomRange.startKey, activeCustomRange.endKey)
    : null;

  const chartTitle = activeCustomRange
    ? `তারিখ রেঞ্জ লাইন চার্ট (${resolvedRangeLabel})`
    : effectiveTrendView === 'monthly'
      ? 'বিগত ৩০ দিনের রেট ট্রেন্ড চার্ট'
      : 'বিগত ৭ দিনের রেট ট্রেন্ড চার্ট';

  const isRangeMode = Boolean(activeCustomRange);

  return (
    <div className="mb-2.5 rounded-xl border border-slate-300/75 bg-white/85 p-2.5 dark:border-white/12 dark:bg-black/30">
      {/* Header + Timeframe Mode Switcher + Pair Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-extrabold text-[#0f172a] sm:text-xs dark:text-[#f1f5f9]">
              {chartTitle}
            </span>
          </div>
          <div className="text-[10px] font-medium text-[#64748b] dark:text-[#94a89d]">
            {pairMeta.unitHint}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Timeframe Filter Tabs: 7D | 30D | Date Range */}
          <div
            role="tablist"
            aria-label="চার্টের সময়কাল ফিল্টার"
            className="flex items-center gap-0.5 rounded-lg border border-sky-200/90 bg-sky-50/75 p-0.5 dark:border-sky-400/20 dark:bg-black/40"
          >
            <button
              type="button"
              role="tab"
              aria-selected={!isRangeMode && effectiveTrendView === 'weekly'}
              onClick={() => handlePresetDays('weekly')}
              className={`cursor-pointer rounded-md px-2 py-1 text-[10px] font-bold whitespace-nowrap transition-colors ${
                !isRangeMode && effectiveTrendView === 'weekly'
                  ? 'bg-[#0284c7] text-white shadow-2xs dark:bg-[#38bdf8] dark:text-[#042116]'
                  : 'text-[#475569] hover:text-[#0f172a] dark:text-[#94a89d] dark:hover:text-white'
              }`}
            >
              ৭ দিন
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={!isRangeMode && effectiveTrendView === 'monthly'}
              onClick={() => handlePresetDays('monthly')}
              className={`cursor-pointer rounded-md px-2 py-1 text-[10px] font-bold whitespace-nowrap transition-colors ${
                !isRangeMode && effectiveTrendView === 'monthly'
                  ? 'bg-[#0284c7] text-white shadow-2xs dark:bg-[#38bdf8] dark:text-[#042116]'
                  : 'text-[#475569] hover:text-[#0f172a] dark:text-[#94a89d] dark:hover:text-white'
              }`}
            >
              ৩০ দিন
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isRangeMode}
              onClick={handleSelectDateRangeTab}
              className={`cursor-pointer rounded-md px-2 py-1 text-[10px] font-bold whitespace-nowrap transition-colors ${
                isRangeMode
                  ? 'bg-gradient-to-r from-[#0284c7] to-[#059669] text-white shadow-2xs dark:from-[#38bdf8] dark:to-[#34d399] dark:text-[#042116]'
                  : 'text-[#0369a1] hover:text-[#0f172a] dark:text-[#7dd3fc] dark:hover:text-white'
              }`}
            >
              তারিখ রেঞ্জ
            </button>
          </div>

          {/* Currency Pair Switcher */}
          <div
            role="tablist"
            aria-label="চার্টের মুদ্রা জোড়া নির্বাচন"
            className="flex items-center gap-0.5 rounded-lg border border-slate-200/90 bg-slate-100/85 p-0.5 dark:border-white/12 dark:bg-black/35"
          >
            {PAIR_OPTIONS.map((opt) => {
              const active = selectedPair === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedPair(opt.key)}
                  className={`cursor-pointer rounded-md px-2 py-1 text-[10px] font-bold whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[#059669] text-white shadow-2xs dark:bg-[#34d399] dark:text-[#042116]'
                      : 'text-[#475569] hover:text-[#0f172a] dark:text-[#94a89d] dark:hover:text-white'
                  }`}
                >
                  {opt.label.split(' ')[0]}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Date Range Filter Inputs (Start Date & End Date) — Auto-updates chart data on change */}
      <div className="mt-2 rounded-xl border border-sky-200/85 bg-sky-50/55 p-2 dark:border-sky-400/20 dark:bg-sky-500/[0.07]">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#0369a1] dark:text-[#7dd3fc]">
            <CalendarRange className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Date Range ফিল্টার</span>
          </span>
          {activeCustomRange && (
            <button
              type="button"
              onClick={() => commitDateRange(null)}
              aria-label="চার্টের তারিখ রেঞ্জ রিসেট করুন"
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-300/85 bg-white px-2 py-0.5 text-[10px] font-bold text-[#475569] transition-colors hover:border-rose-300 hover:text-[#be123c] dark:border-white/15 dark:bg-white/10 dark:text-[#cbd5e1] dark:hover:text-[#fda4af]"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>রিসেট</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label htmlFor="rate-chart-start-date" className="block">
            <span className="mb-1 block text-[10px] font-bold text-[#334155] dark:text-[#cbd5e1]">
              শুরুর তারিখ (Start Date)
            </span>
            <input
              id="rate-chart-start-date"
              type="date"
              min={minDateKey}
              max={effectiveMaxKey}
              value={activeCustomRange?.startKey ?? ''}
              onChange={(e) => handleStartDateChange(e.target.value)}
              aria-label="চার্টের শুরুর তারিখ (Start Date)"
              className="min-h-[40px] w-full rounded-lg border border-sky-300/85 bg-white px-2.5 py-1 text-xs font-semibold text-[#0f172a] tabular-nums outline-none transition-colors [color-scheme:light] focus:border-[#0284c7] focus:ring-2 focus:ring-sky-400/30 dark:border-white/15 dark:bg-[#08120e] dark:text-[#f1f5f9] dark:[color-scheme:dark] dark:focus:border-[#38bdf8]"
            />
          </label>

          <label htmlFor="rate-chart-end-date" className="block">
            <span className="mb-1 block text-[10px] font-bold text-[#334155] dark:text-[#cbd5e1]">
              শেষের তারিখ (End Date)
            </span>
            <input
              id="rate-chart-end-date"
              type="date"
              min={minDateKey}
              max={effectiveMaxKey}
              value={activeCustomRange?.endKey ?? ''}
              onChange={(e) => handleEndDateChange(e.target.value)}
              aria-label="চার্টের শেষের তারিখ (End Date)"
              className="min-h-[40px] w-full rounded-lg border border-sky-300/85 bg-white px-2.5 py-1 text-xs font-semibold text-[#0f172a] tabular-nums outline-none transition-colors [color-scheme:light] focus:border-[#0284c7] focus:ring-2 focus:ring-sky-400/30 dark:border-white/15 dark:bg-[#08120e] dark:text-[#f1f5f9] dark:[color-scheme:dark] dark:focus:border-[#38bdf8]"
            />
          </label>
        </div>
      </div>

      {/* Inline Legend & Selected Day Readout */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-y border-slate-200/75 py-1.5 text-[10px] tabular-nums dark:border-white/10">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 font-bold text-[#047857] dark:text-[#34d399]">
            <span className="inline-block h-0.5 w-3.5 bg-[#059669] dark:bg-[#34d399]" aria-hidden="true" />
            <span>কেনা</span>
          </span>
          <span className="inline-flex items-center gap-1.5 font-bold text-[#b45309] dark:text-[#fbbf24]">
            <span
              className="inline-block h-0.5 w-3.5 border-t-2 border-dashed border-[#d97706] dark:border-[#fbbf24]"
              aria-hidden="true"
            />
            <span>বিক্রি</span>
          </span>
        </div>

        <div className="font-semibold text-[#334155] dark:text-[#cbd5e1]">
          {activePoint?.hasData ? (
            <>
              <span>{activePoint.fullLabel}</span>
              <span className="mx-1 text-[#94a3b8]" aria-hidden="true">
                ·
              </span>
              <span className="text-[#047857] dark:text-[#34d399]">
                কেনা {bnNum(activePoint.buy ?? 0, 2)}
              </span>
              <span className="mx-1 text-[#94a3b8]" aria-hidden="true">
                /
              </span>
              <span className="text-[#b45309] dark:text-[#fbbf24]">
                বিক্রি {bnNum(activePoint.sell ?? 0, 2)}
              </span>
            </>
          ) : (
            <span className="text-[#64748b] dark:text-[#94a89d]">
              {activePoint ? `${activePoint.fullLabel} · সংরক্ষিত রেট নেই` : 'সংরক্ষিত রেট নেই'}
            </span>
          )}
        </div>
      </div>

      {/* Responsive SVG Line Chart */}
      <div className="mt-2">
        <svg
          viewBox={`0 0 ${chartGeom.width} ${chartGeom.height}`}
          role="img"
          aria-label={`${pairMeta.label} ${chartTitle} কেনা ও বিক্রি রেটের লাইন চার্ট`}
          className="h-auto w-full overflow-visible select-none"
        >
          <defs>
            <linearGradient id="buyTrendAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Horizontal Y-Axis Gridlines & Labels */}
          {[
            { val: chartGeom.maxY, y: chartGeom.padTop },
            { val: chartGeom.midY, y: chartGeom.padTop + chartGeom.plotH / 2 },
            { val: chartGeom.minY, y: chartGeom.padTop + chartGeom.plotH },
          ].map((tick, i) => (
            <g key={i}>
              <line
                x1={chartGeom.padLeft}
                x2={chartGeom.width - chartGeom.padRight}
                y1={tick.y}
                y2={tick.y}
                stroke="currentColor"
                strokeOpacity={i === 2 ? 0.18 : 0.1}
                strokeDasharray={i === 2 ? undefined : '3 3'}
                className="text-slate-500 dark:text-slate-300"
              />
              <text
                x={chartGeom.padLeft - 5}
                y={tick.y + 3}
                textAnchor="end"
                fontSize="9"
                fontWeight="600"
                className="fill-[#64748b] tabular-nums dark:fill-[#94a89d]"
              >
                {bnNum(tick.val, 1)}
              </text>
            </g>
          ))}

          {/* Active Day Vertical Guide */}
          {activePoint && (
            <line
              x1={activePoint.x}
              x2={activePoint.x}
              y1={chartGeom.padTop}
              y2={chartGeom.padTop + chartGeom.plotH}
              stroke="currentColor"
              strokeOpacity={0.22}
              strokeDasharray="2 2"
              className="text-[#059669] dark:text-[#34d399]"
            />
          )}

          {/* Soft Gradient Area under Buy Line */}
          {chartGeom.buyAreaPath && (
            <path d={chartGeom.buyAreaPath} fill="url(#buyTrendAreaGrad)" />
          )}

          {/* Sell Line (Amber Dashed for clear visual + colorblind separation) */}
          {chartGeom.sellPath && (
            <path
              d={chartGeom.sellPath}
              fill="none"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="4 2.5"
              className="stroke-[#d97706] dark:stroke-[#fbbf24]"
            />
          )}

          {/* Buy Line (Emerald Solid) */}
          {chartGeom.buyPath && (
            <path
              d={chartGeom.buyPath}
              fill="none"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="stroke-[#059669] dark:stroke-[#34d399]"
            />
          )}

          {/* Data Points & Interactive Hit Targets */}
          {chartGeom.coords.map((pt, idx) => {
            const isSelected = idx === safeActiveIdx;
            const colWidth =
              dayPoints.length <= 1 ? chartGeom.plotW : chartGeom.plotW / chartGeom.divisor;
            const showLabel = visibleLabelIndices.has(idx);
            const showDot =
              dayPoints.length <= 10 || pt.isUpdatedOnDay || isSelected;

            return (
              <g key={pt.dateKey}>
                {/* Sell Marker */}
                {showDot && pt.sellY !== null && (
                  <circle
                    cx={pt.x}
                    cy={pt.sellY}
                    r={isSelected ? 4.2 : pt.isUpdatedOnDay ? 3 : 2.1}
                    className={`${
                      pt.isUpdatedOnDay
                        ? 'fill-[#d97706] stroke-white dark:fill-[#fbbf24] dark:stroke-[#0d1914]'
                        : 'fill-white stroke-[#d97706] dark:fill-[#0d1914] dark:stroke-[#fbbf24]'
                    }`}
                    strokeWidth="1.6"
                  />
                )}

                {/* Buy Marker */}
                {showDot && pt.buyY !== null && (
                  <circle
                    cx={pt.x}
                    cy={pt.buyY}
                    r={isSelected ? 4.5 : pt.isUpdatedOnDay ? 3.2 : 2.2}
                    className={`${
                      pt.isUpdatedOnDay
                        ? 'fill-[#059669] stroke-white dark:fill-[#34d399] dark:stroke-[#0d1914]'
                        : 'fill-white stroke-[#059669] dark:fill-[#0d1914] dark:stroke-[#34d399]'
                    }`}
                    strokeWidth="1.6"
                  />
                )}

                {/* X-Axis Short Bengali Date Label */}
                {showLabel && (
                  <text
                    x={pt.x}
                    y={chartGeom.height - 6}
                    textAnchor="middle"
                    fontSize="9"
                    fontWeight={isSelected ? '800' : '600'}
                    className={
                      isSelected
                        ? 'fill-[#047857] dark:fill-[#34d399]'
                        : 'fill-[#64748b] dark:fill-[#94a89d]'
                    }
                  >
                    {pt.shortLabel}
                  </text>
                )}

                {/* Invisible Interactive Hit Target Column */}
                <rect
                  x={pt.x - colWidth / 2}
                  y={0}
                  width={colWidth}
                  height={chartGeom.height}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onFocus={() => setActiveIndex(idx)}
                  onClick={() => setActiveIndex(idx)}
                  tabIndex={0}
                  role="button"
                  aria-label={`${pt.fullLabel}: ${
                    pt.hasData
                      ? `কেনা ${bnNum(pt.buy ?? 0, 2)}, বিক্রি ${bnNum(pt.sell ?? 0, 2)}`
                      : 'সংরক্ষিত রেট নেই'
                  }`}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveIndex(idx);
                    }
                  }}
                />
              </g>
            );
          })}
        </svg>
      </div>

      {dataPointCount === 0 ? (
        <p className="mt-1 text-center text-[10px] font-semibold text-[#b45309] dark:text-[#fbbf24]">
          {activeCustomRange
            ? `নির্বাচিত তারিখ রেঞ্জে (${resolvedRangeLabel}) কোনো সংরক্ষিত রেট পাওয়া যায়নি।`
            : 'এই সময়কালে কোনো সংরক্ষিত রেট পাওয়া যায়নি।'}
        </p>
      ) : dataPointCount < 2 ? (
        <p className="mt-1 text-center text-[10px] font-medium text-[#64748b] dark:text-[#94a89d]">
          {activeCustomRange
            ? 'একাধিক দিনে রেট সেভ থাকলে নির্বাচিত তারিখ রেঞ্জের পরিবর্তনের ট্রেন্ড লাইন দেখা যাবে।'
            : effectiveTrendView === 'monthly'
              ? 'একাধিক দিনে রেট সেভ করলে ৩০ দিনের পরিবর্তনের ট্রেন্ড লাইন দেখা যাবে।'
              : 'একাধিক দিনে রেট সেভ করলে ৭ দিনের পরিবর্তনের ট্রেন্ড লাইন দেখা যাবে।'}
        </p>
      ) : null}
    </div>
  );
}
