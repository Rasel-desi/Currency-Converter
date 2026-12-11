import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  Check,
  ChevronDown,
  Download,
  History,
  Lock,
  RotateCcw,
  Search,
  Share2,
  X,
} from 'lucide-react';
import {
  BN_DIGITS,
  EXTRA_CODES,
  ExtraCode,
  RateHistoryEntry,
  RatePairSnapshot,
  bnNum,
  getCurrencyMeta,
  toLocalDateKey,
} from '../currencies';
import DateRangePicker, { DateRangeSelection } from './DateRangePicker';
import RateTrendChart, { TrendViewMode } from './RateTrendChart';

type ReportPeriod = 'daily' | 'weekly' | 'monthly' | 'yearly';

interface RateHistoryReportProps {
  rateHistory: RateHistoryEntry[];
  isOpen: boolean;
  onToggleOpen: () => void;
  onApplyEntry: (entry: RateHistoryEntry) => void;
}

interface PairStats {
  avgBuy: number;
  avgSell: number;
  minBuy: number;
  maxBuy: number;
  minSell: number;
  maxSell: number;
  latestBuy: number;
  latestSell: number;
  earliestBuy: number;
  earliestSell: number;
}

interface PeriodGroup {
  key: string;
  label: string;
  isCurrent: boolean;
  entries: RateHistoryEntry[];
  bdInr: PairStats;
  usdInr: PairStats;
  usdBdt: PairStats;
}

function computePairStats(
  entries: RateHistoryEntry[],
  picker: (e: RateHistoryEntry) => RatePairSnapshot
): PairStats {
  let sumBuy = 0;
  let sumSell = 0;
  let minBuy = Infinity;
  let maxBuy = -Infinity;
  let minSell = Infinity;
  let maxSell = -Infinity;

  for (const entry of entries) {
    const { buy, sell } = picker(entry);
    sumBuy += buy;
    sumSell += sell;
    if (buy < minBuy) minBuy = buy;
    if (buy > maxBuy) maxBuy = buy;
    if (sell < minSell) minSell = sell;
    if (sell > maxSell) maxSell = sell;
  }

  const count = entries.length || 1;
  const newest = picker(entries[0]);
  const oldest = picker(entries[entries.length - 1]);

  return {
    avgBuy: sumBuy / count,
    avgSell: sumSell / count,
    minBuy,
    maxBuy,
    minSell,
    maxSell,
    latestBuy: newest.buy,
    latestSell: newest.sell,
    earliestBuy: oldest.buy,
    earliestSell: oldest.sell,
  };
}

function parseDateKeyLocal(dateKey: string): { start: number; end: number; date: Date } | null {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  const [y, m, d] = parts;
  const startDate = new Date(y, m - 1, d, 0, 0, 0, 0);
  const endDate = new Date(y, m - 1, d, 23, 59, 59, 999);
  if (
    startDate.getFullYear() !== y ||
    startDate.getMonth() !== m - 1 ||
    startDate.getDate() !== d
  ) {
    return null;
  }
  return {
    start: startDate.getTime(),
    end: endDate.getTime(),
    date: startDate,
  };
}

function getWeekBoundsSaturday(ts: number): { key: string; start: Date; end: Date } {
  const d = new Date(ts);
  const diffFromSat = (d.getDay() + 1) % 7;
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate() - diffFromSat, 0, 0, 0, 0);
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6, 23, 59, 59, 999);
  return {
    key: toLocalDateKey(start.getTime()),
    start,
    end,
  };
}

function formatShortBnDate(d: Date): string {
  return d.toLocaleDateString('bn-BD', { day: 'numeric', month: 'short' });
}

function escapeCsvCell(value: string | number): string {
  const raw = String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function formatLocalTime24(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function toEnDigitsKeepSpaces(str: string): string {
  return str.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
}

function getEntryDateSearchTokens(ts: number): string {
  const d = new Date(ts);
  const iso = toLocalDateKey(ts);
  const enMedium = d.toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const enLong = d.toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const bnMed = d.toLocaleDateString('bn-BD', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const bnLong = d.toLocaleDateString('bn-BD', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const dSlash = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(
    2,
    '0'
  )}/${d.getFullYear()}`;
  return [iso, enMedium, enLong, bnMed, bnLong, toEnDigitsKeepSpaces(bnMed), toEnDigitsKeepSpaces(bnLong), dSlash]
    .join(' ')
    .toLowerCase();
}

export default function RateHistoryReport({
  rateHistory,
  isOpen,
  onToggleOpen,
  onApplyEntry,
}: RateHistoryReportProps) {
  const [period, setPeriod] = useState<ReportPeriod>('daily');
  const [chartTrendView, setChartTrendView] = useState<TrendViewMode>('weekly');
  const [quickQuery, setQuickQuery] = useState<string>('');
  const [customDateRange, setCustomDateRange] = useState<DateRangeSelection | null>(null);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [exportDone, setExportDone] = useState<boolean>(false);
  const [shareDone, setShareDone] = useState<boolean>(false);
  const [sharedEntryId, setSharedEntryId] = useState<string | null>(null);
  const exportTimerRef = useRef<number | null>(null);
  const shareTimerRef = useRef<number | null>(null);
  const entryShareTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (exportTimerRef.current !== null) {
        window.clearTimeout(exportTimerRef.current);
      }
      if (shareTimerRef.current !== null) {
        window.clearTimeout(shareTimerRef.current);
      }
      if (entryShareTimerRef.current !== null) {
        window.clearTimeout(entryShareTimerRef.current);
      }
    };
  }, []);

  const sortedHistory = useMemo(
    () => [...rateHistory].sort((a, b) => b.timestamp - a.timestamp),
    [rateHistory]
  );

  const quickSearchAnalysis = useMemo(() => {
    const normalized = toEnDigitsKeepSpaces(quickQuery.trim().toLowerCase());
    if (!normalized) {
      return {
        active: false,
        entries: sortedHistory,
        pairHighlights: null as { bdInr: boolean; usdInr: boolean; usdBdt: boolean } | null,
      };
    }

    const tokens = normalized.split(/\s+/).filter(Boolean);

    // Check whether query targets specific currency pairs for visual emphasis
    const joined = normalized.replace(/\s+/g, '');
    let bdInrHit = false;
    let usdInrHit = false;
    let usdBdtHit = false;
    let hasCurrencyIntent = false;

    const pairPatterns = {
      bdInr: ['bdt/inr', 'bdt-inr', 'bdt⇄inr', 'inr/bdt', 'বিডি', 'bdinr', 'বিডি/রুপি'],
      usdInr: ['usd/inr', 'usd-inr', 'usd⇄inr', 'inr/usd', 'usdinr', 'ডলার/রুপি'],
      usdBdt: ['usd/bdt', 'usd-bdt', 'usd⇄bdt', 'bdt/usd', 'usdbdt', 'ডলার/বিডি'],
    };

    if (pairPatterns.bdInr.some((p) => joined.includes(p))) {
      bdInrHit = true;
      hasCurrencyIntent = true;
    }
    if (pairPatterns.usdInr.some((p) => joined.includes(p))) {
      usdInrHit = true;
      hasCurrencyIntent = true;
    }
    if (pairPatterns.usdBdt.some((p) => joined.includes(p))) {
      usdBdtHit = true;
      hasCurrencyIntent = true;
    }

    if (!hasCurrencyIntent) {
      for (const tok of tokens) {
        if (tok === 'bdt' || tok === 'টাকা' || tok === 'বিডি') {
          bdInrHit = true;
          usdBdtHit = true;
          hasCurrencyIntent = true;
        } else if (tok === 'inr' || tok === 'রুপি' || tok === 'ভারতীয়' || tok === 'ভারতীয়') {
          bdInrHit = true;
          usdInrHit = true;
          hasCurrencyIntent = true;
        } else if (tok === 'usd' || tok === 'ডলার') {
          usdInrHit = true;
          usdBdtHit = true;
          hasCurrencyIntent = true;
        }
      }
    }

    const filtered = sortedHistory.filter((entry) => {
      const dateStr = getEntryDateSearchTokens(entry.timestamp);
      const basePairsStr = [
        'bd bdt inr bdt/inr bdt-inr bdt⇄inr বিডি টাকা রুপি',
        'usd inr usd/inr usd-inr usd⇄inr ডলার রুপি',
        'usd bdt usd/bdt usd-bdt usd⇄bdt ডলার বিডি',
        entry.bdInr.buy,
        entry.bdInr.sell,
        entry.usdInr.buy,
        entry.usdInr.sell,
        entry.usdBdt.buy,
        entry.usdBdt.sell,
      ]
        .join(' ')
        .toLowerCase();

      const extraStr = entry.extraRates
        ? (Object.entries(entry.extraRates) as [ExtraCode, RatePairSnapshot][])
            .map(([code, pair]) => {
              const meta = getCurrencyMeta(code);
              return `${code} ${code}/bdt ${code}-bdt ${meta.shortBn} ${meta.nameBn} ${pair.buy} ${pair.sell}`;
            })
            .join(' ')
            .toLowerCase()
        : '';

      const fullSearchable = `${dateStr} ${basePairsStr} ${extraStr}`;
      return tokens.every((tok) => fullSearchable.includes(tok));
    });

    return {
      active: true,
      entries: filtered,
      pairHighlights: hasCurrencyIntent
        ? { bdInr: bdInrHit, usdInr: usdInrHit, usdBdt: usdBdtHit }
        : null,
    };
  }, [quickQuery, sortedHistory]);

  const quickFilteredEntries = quickSearchAnalysis.entries;

  const todayKey = toLocalDateKey(Date.now());

  const availableDateKeys = useMemo(() => {
    const set = new Set<string>();
    for (const entry of sortedHistory) {
      set.add(toLocalDateKey(entry.timestamp));
    }
    return set;
  }, [sortedHistory]);

  const earliestHistoryKey = useMemo(() => {
    if (sortedHistory.length === 0) return undefined;
    return toLocalDateKey(sortedHistory[sortedHistory.length - 1].timestamp);
  }, [sortedHistory]);

  const customRangeDetails = useMemo(() => {
    if (!customDateRange) return null;
    const orderedStartKey =
      customDateRange.startKey <= customDateRange.endKey
        ? customDateRange.startKey
        : customDateRange.endKey;
    const orderedEndKey =
      customDateRange.startKey <= customDateRange.endKey
        ? customDateRange.endKey
        : customDateRange.startKey;

    const parsedStart = parseDateKeyLocal(orderedStartKey);
    const parsedEnd = parseDateKeyLocal(orderedEndKey);
    if (!parsedStart || !parsedEnd) return null;

    const entries = quickFilteredEntries.filter(
      (entry) => entry.timestamp >= parsedStart.start && entry.timestamp <= parsedEnd.end
    );
    const priorActiveEntry =
      entries.length === 0
        ? quickFilteredEntries.find((entry) => entry.timestamp < parsedStart.start) ?? null
        : null;

    const startLabel = parsedStart.date.toLocaleDateString('bn-BD', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    const endLabel = parsedEnd.date.toLocaleDateString('bn-BD', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    const label = orderedStartKey === orderedEndKey ? startLabel : `${startLabel} – ${endLabel}`;

    return {
      startKey: orderedStartKey,
      endKey: orderedEndKey,
      label,
      entries,
      priorActiveEntry,
    };
  }, [customDateRange, quickFilteredEntries]);

  const activeEntries = customRangeDetails ? customRangeDetails.entries : quickFilteredEntries;

  const weeklyGroups = useMemo<PeriodGroup[]>(() => {
    const map = new Map<string, { start: Date; end: Date; entries: RateHistoryEntry[] }>();
    const currentWeekKey = getWeekBoundsSaturday(Date.now()).key;

    for (const entry of activeEntries) {
      const bounds = getWeekBoundsSaturday(entry.timestamp);
      const existing = map.get(bounds.key);
      if (existing) {
        existing.entries.push(entry);
      } else {
        map.set(bounds.key, { start: bounds.start, end: bounds.end, entries: [entry] });
      }
    }

    return Array.from(map.entries()).map(([key, g]) => ({
      key: `w-${key}`,
      label: `${formatShortBnDate(g.start)} – ${formatShortBnDate(g.end)}, ${bnNum(g.end.getFullYear()).replace(/,/g, '')}`,
      isCurrent: key === currentWeekKey,
      entries: g.entries,
      bdInr: computePairStats(g.entries, (e) => e.bdInr),
      usdInr: computePairStats(g.entries, (e) => e.usdInr),
      usdBdt: computePairStats(g.entries, (e) => e.usdBdt),
    }));
  }, [activeEntries]);

  const monthlyGroups = useMemo<PeriodGroup[]>(() => {
    const map = new Map<string, { date: Date; entries: RateHistoryEntry[] }>();
    const now = new Date();
    const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    for (const entry of activeEntries) {
      const d = new Date(entry.timestamp);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const existing = map.get(key);
      if (existing) {
        existing.entries.push(entry);
      } else {
        map.set(key, { date: new Date(d.getFullYear(), d.getMonth(), 1), entries: [entry] });
      }
    }

    return Array.from(map.entries()).map(([key, g]) => ({
      key: `m-${key}`,
      label: g.date.toLocaleDateString('bn-BD', { month: 'long', year: 'numeric' }),
      isCurrent: key === currentMonthKey,
      entries: g.entries,
      bdInr: computePairStats(g.entries, (e) => e.bdInr),
      usdInr: computePairStats(g.entries, (e) => e.usdInr),
      usdBdt: computePairStats(g.entries, (e) => e.usdBdt),
    }));
  }, [activeEntries]);

  const yearlyGroups = useMemo<PeriodGroup[]>(() => {
    const map = new Map<string, { year: number; entries: RateHistoryEntry[] }>();
    const currentYearKey = String(new Date().getFullYear());

    for (const entry of activeEntries) {
      const y = new Date(entry.timestamp).getFullYear();
      const key = String(y);
      const existing = map.get(key);
      if (existing) {
        existing.entries.push(entry);
      } else {
        map.set(key, { year: y, entries: [entry] });
      }
    }

    return Array.from(map.entries()).map(([key, g]) => ({
      key: `y-${key}`,
      label: `${bnNum(g.year).replace(/,/g, '')} সাল`,
      isCurrent: key === currentYearKey,
      entries: g.entries,
      bdInr: computePairStats(g.entries, (e) => e.bdInr),
      usdInr: computePairStats(g.entries, (e) => e.usdInr),
      usdBdt: computePairStats(g.entries, (e) => e.usdBdt),
    }));
  }, [activeEntries]);

  const overallStats = useMemo(() => {
    if (activeEntries.length === 0) return null;
    return {
      bdInr: computePairStats(activeEntries, (e) => e.bdInr),
      usdInr: computePairStats(activeEntries, (e) => e.usdInr),
      usdBdt: computePairStats(activeEntries, (e) => e.usdBdt),
    };
  }, [activeEntries]);

  const toggleGroup = (key: string) => {
    setExpandedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleExportCsv = () => {
    const entriesToExport = activeEntries;
    const filename = customRangeDetails
      ? `rate-history-${customRangeDetails.startKey}-to-${customRangeDetails.endKey}.csv`
      : `rate-history-${todayKey}.csv`;

    if (entriesToExport.length === 0) return;

    const usedExtraCodes = EXTRA_CODES.filter((code) =>
      entriesToExport.some((entry) => Boolean(entry.extraRates?.[code]))
    );

    const headers = [
      'Date',
      'Time',
      'ISO Timestamp',
      'BDT->INR Buy (100 BDT)',
      'BDT->INR Sell (100 BDT)',
      'USD->INR Buy',
      'USD->INR Sell',
      'USD->BDT Buy',
      'USD->BDT Sell',
      ...usedExtraCodes.flatMap((code) => [`${code}->BDT Buy`, `${code}->BDT Sell`]),
    ];

    const rows = entriesToExport.map((entry) => {
      const base: (string | number)[] = [
        toLocalDateKey(entry.timestamp),
        formatLocalTime24(entry.timestamp),
        new Date(entry.timestamp).toISOString(),
        entry.bdInr.buy,
        entry.bdInr.sell,
        entry.usdInr.buy,
        entry.usdInr.sell,
        entry.usdBdt.buy,
        entry.usdBdt.sell,
      ];
      const extras = usedExtraCodes.flatMap<string | number>((code) => {
        const pair = entry.extraRates?.[code];
        return pair ? [pair.buy, pair.sell] : ['', ''];
      });
      return [...base, ...extras].map(escapeCsvCell).join(',');
    });

    const csvContent = '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setExportDone(true);
    if (exportTimerRef.current !== null) {
      window.clearTimeout(exportTimerRef.current);
    }
    exportTimerRef.current = window.setTimeout(() => {
      setExportDone(false);
      exportTimerRef.current = null;
    }, 2200);
  };

  const shareOrCopyText = async (title: string, text: string): Promise<boolean> => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text });
        return true;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return false;
        }
      }
    }

    let copied = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        copied = false;
      }
    }

    return copied;
  };

  const formatEntryLines = (entry: RateHistoryEntry): string[] => {
    const dt = new Date(entry.timestamp).toLocaleString('bn-BD', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
    const lines = [
      `📅 ${dt}`,
      `• বিডি (১০০ BDT = INR): কেনা ${bnNum(entry.bdInr.buy)} | বিক্রি ${bnNum(entry.bdInr.sell)}`,
      `• রুপি (১ USD = INR): কেনা ${bnNum(entry.usdInr.buy)} | বিক্রি ${bnNum(entry.usdInr.sell)}`,
      `• ডলার (১ USD = BDT): কেনা ${bnNum(entry.usdBdt.buy)} | বিক্রি ${bnNum(entry.usdBdt.sell)}`,
    ];
    if (entry.extraRates) {
      const extras = (Object.entries(entry.extraRates) as [ExtraCode, RatePairSnapshot][]).map(
        ([code, pair]) => `${code}: কেনা ${bnNum(pair.buy)} / বিক্রি ${bnNum(pair.sell)}`
      );
      if (extras.length > 0) {
        lines.push(`• অন্যান্য: ${extras.join(' | ')}`);
      }
    }
    return lines;
  };

  const handleShareReport = async () => {
    if (activeEntries.length === 0) return;

    const headerParts = ['📊 রেট হিস্টোরি রিপোর্ট (কারেন্সি কনভার্টার)'];
    if (customRangeDetails) {
      headerParts.push(`সময়কাল: ${customRangeDetails.label}`);
    }
    if (quickQuery.trim()) {
      headerParts.push(`ফিল্টার: ${quickQuery.trim()}`);
    }
    headerParts.push(`মোট রেকর্ড: ${bnNum(activeEntries.length)}টি`);

    const summaryLines: string[] = [];
    if (overallStats) {
      summaryLines.push(
        '',
        'গড় রেট (কেনা / বিক্রি):',
        `• বিডি: ${bnNum(overallStats.bdInr.avgBuy, 2)} / ${bnNum(overallStats.bdInr.avgSell, 2)}`,
        `• রুপি: ${bnNum(overallStats.usdInr.avgBuy, 2)} / ${bnNum(overallStats.usdInr.avgSell, 2)}`,
        `• ডলার: ${bnNum(overallStats.usdBdt.avgBuy, 2)} / ${bnNum(overallStats.usdBdt.avgSell, 2)}`
      );
    }

    const recentSlice = activeEntries.slice(0, 5);
    const entryBlocks = recentSlice.flatMap((entry) => ['', ...formatEntryLines(entry)]);
    if (activeEntries.length > 5) {
      entryBlocks.push('', `...এবং আরও ${bnNum(activeEntries.length - 5)}টি সংরক্ষিত রেকর্ড।`);
    }

    const fullText = [...headerParts, ...summaryLines, ...entryBlocks].join('\n');
    const shared = await shareOrCopyText('রেট হিস্টোরি রিপোর্ট', fullText);
    if (shared) {
      setShareDone(true);
      if (shareTimerRef.current !== null) {
        window.clearTimeout(shareTimerRef.current);
      }
      shareTimerRef.current = window.setTimeout(() => {
        setShareDone(false);
        shareTimerRef.current = null;
      }, 2200);
    }
  };

  const handleShareEntry = async (entry: RateHistoryEntry) => {
    const text = ['💱 সংরক্ষিত মুদ্রার রেট', ...formatEntryLines(entry)].join('\n');
    const shared = await shareOrCopyText('সংরক্ষিত মুদ্রার রেট', text);
    if (shared) {
      setSharedEntryId(entry.id);
      if (entryShareTimerRef.current !== null) {
        window.clearTimeout(entryShareTimerRef.current);
      }
      entryShareTimerRef.current = window.setTimeout(() => {
        setSharedEntryId(null);
        entryShareTimerRef.current = null;
      }, 2000);
    }
  };

  const renderDelta = (curr: number, prev?: number) => {
    if (prev === undefined || Math.abs(curr - prev) < 1e-9) return null;
    const up = curr > prev;
    return (
      <span
        className={`ml-0.5 text-[9px] font-bold ${
          up ? 'text-[#059669] dark:text-[#34d399]' : 'text-[#dc2626] dark:text-[#f87171]'
        }`}
        aria-label={up ? 'বেড়েছে' : 'কমেছে'}
      >
        {up ? '▲' : '▼'}
      </span>
    );
  };

  const renderSummaryStrip = (stats: {
    bdInr: PairStats;
    usdInr: PairStats;
    usdBdt: PairStats;
  }) => (
    <div className="mb-2 grid grid-cols-3 gap-1 rounded-xl border border-emerald-300/60 bg-emerald-50/65 p-1.5 text-[10px] tabular-nums dark:border-emerald-400/20 dark:bg-emerald-500/8">
      <div className="rounded-lg bg-white/80 px-1.5 py-1 dark:bg-black/25">
        <div className="font-bold text-[#065f46] dark:text-[#6ee7b7]">বিডি গড়</div>
        <div className="font-semibold text-[#0f172a] dark:text-[#f1f5f9]">
          {bnNum(stats.bdInr.avgBuy, 1)} / {bnNum(stats.bdInr.avgSell, 1)}
        </div>
        <div className="text-[9px] text-[#64748b] dark:text-[#94a89d]">
          {bnNum(stats.bdInr.minBuy)}–{bnNum(stats.bdInr.maxBuy)}
        </div>
      </div>
      <div className="rounded-lg bg-white/80 px-1.5 py-1 dark:bg-black/25">
        <div className="font-bold text-[#065f46] dark:text-[#6ee7b7]">রুপি গড়</div>
        <div className="font-semibold text-[#0f172a] dark:text-[#f1f5f9]">
          {bnNum(stats.usdInr.avgBuy, 1)} / {bnNum(stats.usdInr.avgSell, 1)}
        </div>
        <div className="text-[9px] text-[#64748b] dark:text-[#94a89d]">
          {bnNum(stats.usdInr.minBuy)}–{bnNum(stats.usdInr.maxBuy)}
        </div>
      </div>
      <div className="rounded-lg bg-white/80 px-1.5 py-1 dark:bg-black/25">
        <div className="font-bold text-[#065f46] dark:text-[#6ee7b7]">ডলার গড়</div>
        <div className="font-semibold text-[#0f172a] dark:text-[#f1f5f9]">
          {bnNum(stats.usdBdt.avgBuy, 1)} / {bnNum(stats.usdBdt.avgSell, 1)}
        </div>
        <div className="text-[9px] text-[#64748b] dark:text-[#94a89d]">
          {bnNum(stats.usdBdt.minBuy)}–{bnNum(stats.usdBdt.maxBuy)}
        </div>
      </div>
    </div>
  );

  const renderEntryCard = (entry: RateHistoryEntry, older?: RateHistoryEntry) => {
    const dt = new Date(entry.timestamp);
    const dateOnlyLabel = dt.toLocaleDateString('bn-BD', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    const timeOnlyLabel = dt.toLocaleTimeString('bn-BD', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const isTodayEntry = toLocalDateKey(entry.timestamp) === todayKey;

    return (
      <li
        key={entry.id}
        className={`rounded-xl border p-2 transition-colors ${
          isTodayEntry
            ? 'border-emerald-300/80 bg-gradient-to-b from-emerald-50/50 to-white/90 dark:border-emerald-400/30 dark:from-emerald-500/10 dark:to-black/25'
            : 'border-slate-300/75 bg-white/90 dark:border-white/10 dark:bg-black/25'
        }`}
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-extrabold tracking-tight tabular-nums ${
                isTodayEntry
                  ? 'border-emerald-400/80 bg-gradient-to-r from-[#059669] via-[#0d9488] to-[#0284c7] text-white shadow-[0_3px_10px_rgba(5,150,105,0.28),inset_0_1px_0_rgba(255,255,255,0.3)] dark:border-emerald-300/60 dark:from-[#10b981] dark:via-[#14b8a6] dark:to-[#0ea5e9] dark:text-[#031d16] dark:shadow-[0_3px_12px_rgba(16,185,129,0.32)]'
                  : 'border-indigo-400/75 bg-gradient-to-r from-[#2563eb] via-[#0284c7] to-[#0d9488] text-white shadow-[0_3px_10px_rgba(37,99,235,0.24),inset_0_1px_0_rgba(255,255,255,0.28)] dark:border-sky-300/50 dark:from-[#0284c7] dark:via-[#2563eb] dark:to-[#4f46e5] dark:text-white dark:shadow-[0_3px_12px_rgba(56,189,248,0.28)]'
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{dateOnlyLabel}</span>
              {isTodayEntry && (
                <span className="rounded-md bg-white/25 px-1.5 py-px text-[10px] font-extrabold text-white dark:bg-[#031d16]/20 dark:text-[#031d16]">
                  আজ
                </span>
              )}
            </span>
            <span className="text-[11px] font-semibold text-[#475569] tabular-nums dark:text-[#cbd5e1]">
              {timeOnlyLabel}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => void handleShareEntry(entry)}
              title="এই রেট শেয়ার বা কপি করুন"
              aria-label="এই তারিখের রেট শেয়ার করুন"
              className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold transition-colors active:scale-95 ${
                sharedEntryId === entry.id
                  ? 'border-emerald-400 bg-emerald-500/15 text-[#047857] dark:border-emerald-400/50 dark:text-[#6ee7b7]'
                  : 'border-slate-300/80 bg-white text-[#334155] hover:border-sky-400 hover:bg-sky-50 hover:text-[#0369a1] dark:border-white/15 dark:bg-white/10 dark:text-[#e2e8f0] dark:hover:bg-white/15'
              }`}
            >
              {sharedEntryId === entry.id ? (
                <>
                  <Check className="h-3 w-3" aria-hidden="true" />
                  <span>কপি হয়েছে</span>
                </>
              ) : (
                <>
                  <Share2 className="h-3 w-3" aria-hidden="true" />
                  <span>শেয়ার</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => onApplyEntry(entry)}
              className="cursor-pointer rounded-md border border-emerald-300/80 bg-emerald-50/90 px-2.5 py-0.5 text-[10px] font-bold text-[#047857] transition-colors hover:bg-emerald-100 active:scale-95 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-[#6ee7b7] dark:hover:bg-emerald-500/25"
            >
              প্রয়োগ করুন
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1 text-[10px] tabular-nums sm:text-[11px]">
          <div
            className={`rounded-lg border px-1.5 py-1 transition-colors ${
              quickSearchAnalysis.pairHighlights?.bdInr
                ? 'border-emerald-400 bg-emerald-50/90 ring-1 ring-emerald-400/50 dark:border-emerald-400/50 dark:bg-emerald-500/15'
                : 'border-slate-200/80 bg-slate-50/80 dark:border-white/10 dark:bg-white/5'
            }`}
          >
            <div className="font-bold text-[#0f172a] dark:text-[#f1f5f9]">বিডি</div>
            <div className="text-[#059669] dark:text-[#34d399]">
              কেনা: {bnNum(entry.bdInr.buy)}
              {renderDelta(entry.bdInr.buy, older?.bdInr.buy)}
            </div>
            <div className="text-[#d97706] dark:text-[#fbbf24]">
              বিক্রি: {bnNum(entry.bdInr.sell)}
              {renderDelta(entry.bdInr.sell, older?.bdInr.sell)}
            </div>
          </div>

          <div
            className={`rounded-lg border px-1.5 py-1 transition-colors ${
              quickSearchAnalysis.pairHighlights?.usdInr
                ? 'border-emerald-400 bg-emerald-50/90 ring-1 ring-emerald-400/50 dark:border-emerald-400/50 dark:bg-emerald-500/15'
                : 'border-slate-200/80 bg-slate-50/80 dark:border-white/10 dark:bg-white/5'
            }`}
          >
            <div className="font-bold text-[#0f172a] dark:text-[#f1f5f9]">রুপি</div>
            <div className="text-[#059669] dark:text-[#34d399]">
              কেনা: {bnNum(entry.usdInr.buy)}
              {renderDelta(entry.usdInr.buy, older?.usdInr.buy)}
            </div>
            <div className="text-[#d97706] dark:text-[#fbbf24]">
              বিক্রি: {bnNum(entry.usdInr.sell)}
              {renderDelta(entry.usdInr.sell, older?.usdInr.sell)}
            </div>
          </div>

          <div
            className={`rounded-lg border px-1.5 py-1 transition-colors ${
              quickSearchAnalysis.pairHighlights?.usdBdt
                ? 'border-emerald-400 bg-emerald-50/90 ring-1 ring-emerald-400/50 dark:border-emerald-400/50 dark:bg-emerald-500/15'
                : 'border-slate-200/80 bg-slate-50/80 dark:border-white/10 dark:bg-white/5'
            }`}
          >
            <div className="font-bold text-[#0f172a] dark:text-[#f1f5f9]">ডলার</div>
            <div className="text-[#059669] dark:text-[#34d399]">
              কেনা: {bnNum(entry.usdBdt.buy)}
              {renderDelta(entry.usdBdt.buy, older?.usdBdt.buy)}
            </div>
            <div className="text-[#d97706] dark:text-[#fbbf24]">
              বিক্রি: {bnNum(entry.usdBdt.sell)}
              {renderDelta(entry.usdBdt.sell, older?.usdBdt.sell)}
            </div>
          </div>
        </div>

        {entry.extraRates && Object.keys(entry.extraRates).length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1 text-[10px] tabular-nums">
            {(Object.entries(entry.extraRates) as [ExtraCode, RatePairSnapshot][]).map(
              ([code, pair]) => (
                <span
                  key={code}
                  className="rounded-md border border-emerald-300/60 bg-emerald-50/75 px-1.5 py-0.5 font-semibold text-[#065f46] dark:border-emerald-400/25 dark:bg-emerald-500/12 dark:text-[#6ee7b7]"
                >
                  {code}: {bnNum(pair.buy)}/{bnNum(pair.sell)}
                </span>
              )
            )}
          </div>
        )}
      </li>
    );
  };

  const renderGroupList = (groups: PeriodGroup[]) => (
    <div className="app-scroll max-h-72 space-y-2 overflow-y-auto pr-0.5">
      {groups.map((group, idx) => {
        const isGroupExpanded = expandedGroups[group.key] ?? idx === 0;
        const renderStatCol = (title: string, stats: PairStats) => (
          <div className="rounded-lg border border-slate-200/85 bg-slate-50/85 px-1.5 py-1.5 dark:border-white/10 dark:bg-white/5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#0f172a] dark:text-[#f1f5f9]">{title}</span>
              <span className="text-[9px] font-semibold text-[#64748b] dark:text-[#94a89d]">
                শেষ {bnNum(stats.latestBuy)}/{bnNum(stats.latestSell)}
              </span>
            </div>
            <div className="mt-0.5 text-[#059669] dark:text-[#34d399]">
              গড় কেনা: {bnNum(stats.avgBuy, 2)}
              {renderDelta(stats.latestBuy, stats.earliestBuy)}
            </div>
            <div className="text-[#d97706] dark:text-[#fbbf24]">
              গড় বিক্রি: {bnNum(stats.avgSell, 2)}
              {renderDelta(stats.latestSell, stats.earliestSell)}
            </div>
            <div className="mt-0.5 text-[9px] text-[#64748b] dark:text-[#94a89d]">
              সীমা: {bnNum(stats.minBuy)}–{bnNum(stats.maxBuy)}
            </div>
          </div>
        );

        return (
          <div
            key={group.key}
            className="rounded-xl border border-slate-300/75 bg-white/80 p-2.5 dark:border-white/10 dark:bg-black/25"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <span
                  className={`inline-flex min-w-0 items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-extrabold tracking-tight tabular-nums ${
                    group.isCurrent
                      ? 'border-emerald-400/80 bg-gradient-to-r from-[#059669] via-[#0d9488] to-[#0284c7] text-white shadow-[0_3px_10px_rgba(5,150,105,0.25),inset_0_1px_0_rgba(255,255,255,0.28)] dark:border-emerald-300/60 dark:from-[#10b981] dark:via-[#14b8a6] dark:to-[#0ea5e9] dark:text-[#031d16]'
                      : 'border-indigo-400/75 bg-gradient-to-r from-[#2563eb] via-[#0284c7] to-[#0d9488] text-white shadow-[0_3px_10px_rgba(37,99,235,0.22),inset_0_1px_0_rgba(255,255,255,0.26)] dark:border-sky-300/50 dark:from-[#0284c7] dark:via-[#2563eb] dark:to-[#4f46e5] dark:text-white'
                  }`}
                >
                  <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{group.label}</span>
                  {group.isCurrent && (
                    <span className="shrink-0 rounded-md bg-white/25 px-1.5 py-px text-[10px] font-extrabold text-white dark:bg-[#031d16]/20 dark:text-[#031d16]">
                      চলতি
                    </span>
                  )}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <span className="rounded-md bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-bold text-[#475569] tabular-nums dark:bg-white/10 dark:text-[#94a89d]">
                  {bnNum(group.entries.length)}টি
                </span>
                <button
                  type="button"
                  onClick={() => toggleGroup(group.key)}
                  aria-expanded={isGroupExpanded}
                  className="inline-flex cursor-pointer items-center gap-0.5 rounded-md border border-sky-300/70 bg-sky-50/80 px-1.5 py-0.5 text-[10px] font-semibold text-[#0369a1] transition-colors hover:bg-sky-100 dark:border-sky-400/25 dark:bg-sky-500/15 dark:text-[#7dd3fc]"
                >
                  <span>{isGroupExpanded ? 'সংক্ষিপ্ত' : 'বিস্তারিত'}</span>
                  <ChevronDown
                    className={`h-3 w-3 transition-transform duration-200 ${
                      isGroupExpanded ? 'rotate-180' : 'rotate-0'
                    }`}
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1 text-[10px] tabular-nums sm:text-[11px]">
              {renderStatCol('বিডি', group.bdInr)}
              {renderStatCol('রুপি', group.usdInr)}
              {renderStatCol('ডলার', group.usdBdt)}
            </div>

            {isGroupExpanded && (
              <ul
                className="mt-2 space-y-1.5 border-t border-slate-200/80 pt-2 dark:border-white/10"
                aria-label={`${group.label}-এর দৈনিক রেকর্ড`}
              >
                {group.entries.map((entry, entryIdx) =>
                  renderEntryCard(entry, group.entries[entryIdx + 1])
                )}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );

  const periodTabs: { id: ReportPeriod; label: string }[] = [
    { id: 'daily', label: 'দৈনিক' },
    { id: 'weekly', label: 'সাপ্তাহিক' },
    { id: 'monthly', label: 'মাসিক' },
    { id: 'yearly', label: 'বাৎসরিক' },
  ];

  const exportableCount = activeEntries.length;

  return (
    <div className="mt-2.5 overflow-hidden rounded-2xl border border-slate-200/90 bg-white/80 backdrop-blur-md dark:border-white/12 dark:bg-white/5">
      <button
        type="button"
        onClick={onToggleOpen}
        aria-expanded={isOpen}
        aria-controls="rate-history-report-panel"
        className="flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left transition-colors hover:bg-white dark:hover:bg-white/5"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-500/12 text-[#0284c7] dark:bg-sky-400/15 dark:text-[#38bdf8]"
            aria-hidden="true"
          >
            <History className="h-3.5 w-3.5" />
          </span>
          <span className="truncate text-xs font-bold text-[#0f172a] sm:text-sm dark:text-[#f1f5f9]">
            রেট হিস্টোরি রিপোর্ট
          </span>
          <span className="text-[11px] font-semibold text-[#0369a1] tabular-nums dark:text-[#7dd3fc]">
            ({bnNum(sortedHistory.length)})
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {!isOpen && sortedHistory.length > 0 && (
            <span className="hidden max-w-[205px] truncate text-[10px] font-medium text-[#475569] tabular-nums sm:inline dark:text-[#94a89d]">
              বিডি {bnNum(sortedHistory[0].bdInr.buy)}/{bnNum(sortedHistory[0].bdInr.sell)} · ডলার{' '}
              {bnNum(sortedHistory[0].usdBdt.buy)}/{bnNum(sortedHistory[0].usdBdt.sell)}
            </span>
          )}
          <ChevronDown
            className={`h-4 w-4 text-[#475569] transition-transform duration-300 ease-in-out motion-reduce:transition-none dark:text-[#94a89d] ${
              isOpen ? 'rotate-180' : 'rotate-0'
            }`}
            aria-hidden="true"
          />
        </div>
      </button>

      <div
        id="rate-history-report-panel"
        aria-hidden={!isOpen}
        className={`grid transition-[grid-template-rows,opacity,visibility] duration-300 ease-in-out motion-reduce:transition-none ${
          isOpen ? 'visible grid-rows-[1fr] opacity-100' : 'invisible grid-rows-[0fr] opacity-0'
        }`}
      >
        <div className="overflow-hidden">
          <div className="border-t border-slate-300/60 px-2.5 py-2.5 dark:border-white/10">
            {sortedHistory.length > 0 && (
              <div className="mb-2.5">
                <div className="relative flex items-center">
                  <Search
                    className="pointer-events-none absolute left-3 h-4 w-4 text-[#64748b] dark:text-[#94a89d]"
                    aria-hidden="true"
                  />
                  <input
                    id="rate-history-quick-search"
                    type="search"
                    value={quickQuery}
                    onChange={(e) => setQuickQuery(e.target.value)}
                    placeholder="তারিখ বা মুদ্রা খুঁজুন (যেমন: ২৬ নভে, 2026-11, USD, BDT/INR, SAR)..."
                    aria-label="তারিখ বা মুদ্রা দিয়ে রেট হিস্টোরি ফিল্টার করুন"
                    className="min-h-[40px] w-full rounded-xl border border-slate-300/85 bg-white/90 py-1.5 pr-9 pl-9 text-xs font-semibold text-[#0f172a] placeholder:text-[#64748b]/80 outline-none transition-colors focus:border-[#059669] dark:border-white/15 dark:bg-black/35 dark:text-[#f1f5f9] dark:placeholder:text-[#94a89d]/70 dark:focus:border-[#34d399]"
                  />
                  {quickQuery && (
                    <button
                      type="button"
                      onClick={() => setQuickQuery('')}
                      aria-label="সার্চ পরিষ্কার করুন"
                      title="মুছুন"
                      className="absolute right-2 flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[#475569] transition-colors hover:bg-slate-200/70 hover:text-[#0f172a] dark:text-[#cbd5e1] dark:hover:bg-white/10"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
                {quickSearchAnalysis.active && (
                  <div className="mt-1 flex items-center justify-between px-1 text-[11px] font-semibold text-[#475569] tabular-nums dark:text-[#94a89d]">
                    <span>
                      ফলাফল: {bnNum(activeEntries.length)}টি রেকর্ড পাওয়া গেছে
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuickQuery('')}
                      className="cursor-pointer font-bold text-[#047857] hover:underline dark:text-[#6ee7b7]"
                    >
                      ফিল্টার সরান
                    </button>
                  </div>
                )}
              </div>
            )}

            {sortedHistory.length > 0 && (
              <div className="mb-2.5 flex flex-wrap items-center justify-end gap-2 rounded-xl border border-slate-200/85 bg-white/80 px-2.5 py-2 dark:border-white/10 dark:bg-black/25">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={exportableCount === 0}
                    onClick={() => void handleShareReport()}
                    title="ফিল্টার করা রেট হিস্টোরি রিপোর্ট শেয়ার বা কপি করুন"
                    aria-label="রেট হিস্টোরি রিপোর্ট শেয়ার করুন"
                    className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-all disabled:cursor-not-allowed disabled:opacity-45 ${
                      shareDone
                        ? 'cursor-pointer border-emerald-400 bg-emerald-500/15 text-[#059669] dark:border-emerald-400/50 dark:bg-emerald-400/20 dark:text-[#6ee7b7]'
                        : 'cursor-pointer border-teal-300/90 bg-teal-50/90 text-[#0f766e] shadow-2xs hover:border-teal-400 hover:bg-teal-100 active:scale-95 dark:border-teal-400/35 dark:bg-teal-500/15 dark:text-[#5eead4] dark:hover:bg-teal-500/25'
                    }`}
                  >
                    {shareDone ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>শেয়ার/কপি হয়েছে</span>
                      </>
                    ) : (
                      <>
                        <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>শেয়ার করুন</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={exportableCount === 0}
                    onClick={handleExportCsv}
                    title="বিগত দিনের রেট CSV ফাইল হিসেবে ডাউনলোড করুন"
                    aria-label="Export History — CSV ফাইল ডাউনলোড করুন"
                    className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-bold whitespace-nowrap transition-all disabled:cursor-not-allowed disabled:opacity-45 ${
                      exportDone
                        ? 'cursor-pointer border-emerald-400 bg-emerald-500/15 text-[#059669] dark:border-emerald-400/50 dark:bg-emerald-400/20 dark:text-[#34d399]'
                        : 'cursor-pointer border-sky-300/90 bg-sky-50/90 text-[#0369a1] shadow-2xs hover:border-sky-400 hover:bg-sky-100 active:scale-95 dark:border-sky-400/35 dark:bg-sky-500/15 dark:text-[#7dd3fc] dark:hover:bg-sky-500/25'
                    }`}
                  >
                    {exportDone ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>ডাউনলোড হয়েছে</span>
                      </>
                    ) : (
                      <>
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Export History</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* Line Chart with Built-in Date Range Filter (Start Date & End Date) */}
            {sortedHistory.length > 0 && (
              <RateTrendChart
                rateHistory={quickFilteredEntries}
                trendView={chartTrendView}
                onTrendViewChange={setChartTrendView}
                preferredPair={
                  quickSearchAnalysis.pairHighlights
                    ? quickSearchAnalysis.pairHighlights.bdInr &&
                      !quickSearchAnalysis.pairHighlights.usdInr &&
                      !quickSearchAnalysis.pairHighlights.usdBdt
                      ? 'bdInr'
                      : quickSearchAnalysis.pairHighlights.usdInr &&
                          !quickSearchAnalysis.pairHighlights.bdInr &&
                          !quickSearchAnalysis.pairHighlights.usdBdt
                        ? 'usdInr'
                        : quickSearchAnalysis.pairHighlights.usdBdt &&
                            !quickSearchAnalysis.pairHighlights.bdInr &&
                            !quickSearchAnalysis.pairHighlights.usdInr
                          ? 'usdBdt'
                          : null
                    : null
                }
                customRange={
                  customRangeDetails
                    ? {
                        startKey: customRangeDetails.startKey,
                        endKey: customRangeDetails.endKey,
                        label: customRangeDetails.label,
                      }
                    : null
                }
                onDateRangeChange={setCustomDateRange}
                minDateKey={earliestHistoryKey}
                maxDateKey={todayKey}
              />
            )}

            {/* Quick Range Presets & Interactive Calendar Grid */}
            {sortedHistory.length > 0 && (
              <DateRangePicker
                value={customDateRange}
                onChange={setCustomDateRange}
                availableDateKeys={availableDateKeys}
                maxDateKey={todayKey}
                minDateKey={earliestHistoryKey}
                showDateInputs={false}
              />
            )}

            {sortedHistory.length === 0 ? (
              <p className="py-3 text-center text-xs font-medium text-[#475569] dark:text-[#94a89d]">
                কোনো রেট হিস্টোরি নেই। উপরে রেট লিখে &apos;রেট সেভ করুন&apos; বাটনে চাপ দিলে তারিখ অনুযায়ী রেট হিস্টোরি সংরক্ষিত হবে।
              </p>
            ) : activeEntries.length === 0 ? (
              <div className="space-y-2.5">
                {customRangeDetails && customRangeDetails.priorActiveEntry ? (
                  <div className="space-y-1.5 rounded-xl border border-emerald-300/65 bg-emerald-50/70 p-2.5 dark:border-emerald-400/25 dark:bg-emerald-500/10">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#065f46] dark:text-[#6ee7b7]">
                        {customRangeDetails.label}
                      </span>
                      <button
                        type="button"
                        onClick={() => setCustomDateRange(null)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-300/80 bg-white px-2 py-0.5 text-[10px] font-bold text-[#047857] dark:border-emerald-400/30 dark:bg-black/30 dark:text-[#6ee7b7]"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        <span>সব তারিখ দেখুন</span>
                      </button>
                    </div>
                    <p className="text-[11px] font-medium text-[#475569] dark:text-[#94a89d]">
                      নির্বাচিত তারিখের মধ্যে নতুন রেট সেভ হয়নি; তবে পূর্ববর্তী আপডেট অনুযায়ী সে সময় নিচের রেট কার্যকর ছিল:
                    </p>
                    <ul className="space-y-1.5">
                      {renderEntryCard(customRangeDetails.priorActiveEntry)}
                    </ul>
                  </div>
                ) : (
                  <div className="rounded-xl border border-slate-200/80 bg-white/75 px-3 py-4 text-center dark:border-white/10 dark:bg-black/20">
                    <p className="text-xs font-semibold text-[#475569] dark:text-[#94a89d]">
                      {customRangeDetails && quickQuery
                        ? `"${quickQuery}" এবং নির্বাচিত তারিখ রেঞ্জ (${customRangeDetails.label})-এর জন্য কোনো রেট রেকর্ড পাওয়া যায়নি।`
                        : customRangeDetails
                          ? `নির্বাচিত তারিখ রেঞ্জ (${customRangeDetails.label})-এ কোনো রেট রেকর্ড পাওয়া যায়নি।`
                          : `“${quickQuery}”-এর জন্য কোনো রেট হিস্টোরি পাওয়া যায়নি।`}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setQuickQuery('');
                        setCustomDateRange(null);
                      }}
                      className="mt-2 inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg border border-emerald-300/80 bg-emerald-50 px-3 py-1 text-xs font-bold text-[#047857] transition-colors hover:bg-emerald-100 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-[#6ee7b7]"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      <span>সব রেকর্ড দেখুন</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              /* Filtered Period Report View (Daily / Weekly / Monthly / Yearly) */
              <>
                {customRangeDetails && (
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-300/65 bg-sky-50/80 px-2.5 py-1.5 text-[11px] dark:border-sky-400/25 dark:bg-sky-500/12">
                    <span className="font-bold text-[#0369a1] dark:text-[#7dd3fc]">
                      ফিল্টারকৃত সময়কাল: {customRangeDetails.label}
                    </span>
                    <span className="rounded-md bg-white/90 px-2 py-0.5 text-[10px] font-bold text-[#0284c7] tabular-nums dark:bg-black/30 dark:text-[#bae6fd]">
                      {bnNum(activeEntries.length)}টি রেকর্ড
                    </span>
                  </div>
                )}

                <div
                  role="tablist"
                  aria-label="রেট হিস্টোরি রিপোর্ট সময়কাল"
                  className="mb-2 grid grid-cols-4 gap-1 rounded-xl border border-slate-300/70 bg-slate-100/75 p-1 dark:border-white/10 dark:bg-black/30"
                >
                  {periodTabs.map((tab) => {
                    const active = period === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setPeriod(tab.id)}
                        className={`cursor-pointer rounded-lg px-2 py-1.5 text-[11px] font-bold transition-all ${
                          active
                            ? 'bg-gradient-to-r from-[#059669] to-[#0284c7] text-white shadow-xs dark:from-[#34d399] dark:to-[#38bdf8] dark:text-[#042116]'
                            : 'text-[#475569] hover:bg-white/75 dark:text-[#94a89d] dark:hover:bg-white/10'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {overallStats && renderSummaryStrip(overallStats)}

                {period === 'daily' && (
                  <ul
                    className="app-scroll max-h-72 space-y-1.5 overflow-y-auto pr-0.5"
                    aria-label="দৈনিক রেট হিস্টোরি তালিকা"
                  >
                    {activeEntries.map((entry, idx) =>
                      renderEntryCard(entry, activeEntries[idx + 1])
                    )}
                  </ul>
                )}

                {period === 'weekly' && renderGroupList(weeklyGroups)}
                {period === 'monthly' && renderGroupList(monthlyGroups)}
                {period === 'yearly' && renderGroupList(yearlyGroups)}

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-300/60 pt-2 dark:border-white/10">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span className="text-[11px] font-medium text-[#475569] dark:text-[#94a89d]">
                      মোট {bnNum(activeEntries.length)}টি রেকর্ড ({bnNum(weeklyGroups.length)} সপ্তাহ · {bnNum(monthlyGroups.length)} মাস)
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#047857] dark:text-[#6ee7b7]">
                      <Lock className="h-3 w-3" aria-hidden="true" />
                      <span>স্থায়ীভাবে সংরক্ষিত</span>
                    </span>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
