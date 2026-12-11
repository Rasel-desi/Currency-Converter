import React, { useMemo, useState } from 'react';
import {
  CalendarRange,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  X,
} from 'lucide-react';
import { BN_DIGITS, bnNum, toLocalDateKey } from '../currencies';

export interface DateRangeSelection {
  startKey: string;
  endKey: string;
}

interface DateRangePickerProps {
  value: DateRangeSelection | null;
  onChange: (next: DateRangeSelection | null) => void;
  availableDateKeys: Set<string>;
  maxDateKey: string;
  minDateKey?: string;
  showDateInputs?: boolean;
}

const BN_WEEKDAYS = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহ', 'শুক্র', 'শনি'];

function toBnDigitsStr(str: string): string {
  return str.replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]);
}

function parseLocalDateKey(key: string): Date | null {
  const parts = key.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  const [y, m, d] = parts;
  const dt = new Date(y, m - 1, d, 0, 0, 0, 0);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) {
    return null;
  }
  return dt;
}

function formatDateBadgeBn(key: string): string {
  const d = parseLocalDateKey(key);
  if (!d) return key;
  return d.toLocaleDateString('bn-BD', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatShortMonthDayBn(key: string): string {
  const d = parseLocalDateKey(key);
  if (!d) return key;
  return d.toLocaleDateString('bn-BD', {
    day: 'numeric',
    month: 'short',
  });
}

function countInclusiveDays(startKey: string, endKey: string): number {
  const s = parseLocalDateKey(startKey);
  const e = parseLocalDateKey(endKey);
  if (!s || !e) return 0;
  const diff = Math.round((e.getTime() - s.getTime()) / (24 * 60 * 60 * 1000));
  return Math.max(1, diff + 1);
}

function getOffsetDateKey(daysAgo: number): string {
  const now = new Date();
  return toLocalDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo).getTime());
}

export default function DateRangePicker({
  value,
  onChange,
  availableDateKeys,
  maxDateKey,
  minDateKey,
  showDateInputs = true,
}: DateRangePickerProps) {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [draftStart, setDraftStart] = useState<string | null>(null);
  const [hoverDateKey, setHoverDateKey] = useState<string | null>(null);

  const [viewMonth, setViewMonth] = useState<{ year: number; month: number }>(() => {
    const base = value ? parseLocalDateKey(value.endKey) : parseLocalDateKey(maxDateKey);
    const d = base ?? new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });

  const yesterdayKey = getOffsetDateKey(1);
  const last7Key = getOffsetDateKey(6);
  const last14Key = getOffsetDateKey(13);
  const last30Key = getOffsetDateKey(29);
  const monthStartKey = useMemo(() => {
    const now = new Date();
    return toLocalDateKey(new Date(now.getFullYear(), now.getMonth(), 1).getTime());
  }, []);
  const prevMonthRange = useMemo(() => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const end = new Date(now.getFullYear(), now.getMonth(), 0);
    return {
      startKey: toLocalDateKey(start.getTime()),
      endKey: toLocalDateKey(end.getTime()),
    };
  }, []);

  const presets: { id: string; label: string; startKey: string; endKey: string }[] = [
    { id: 'today', label: 'আজ', startKey: maxDateKey, endKey: maxDateKey },
    { id: 'yesterday', label: 'গতকাল', startKey: yesterdayKey, endKey: yesterdayKey },
    { id: '7d', label: 'গত ৭ দিন', startKey: last7Key, endKey: maxDateKey },
    { id: '14d', label: 'গত ১৪ দিন', startKey: last14Key, endKey: maxDateKey },
    { id: '30d', label: 'গত ৩০ দিন', startKey: last30Key, endKey: maxDateKey },
    { id: 'this-month', label: 'চলতি মাস', startKey: monthStartKey, endKey: maxDateKey },
    {
      id: 'prev-month',
      label: 'গত মাস',
      startKey: prevMonthRange.startKey,
      endKey: prevMonthRange.endKey,
    },
  ];

  const monthCells = useMemo(() => {
    const firstOfMonth = new Date(viewMonth.year, viewMonth.month, 1);
    const leadingBlanks = firstOfMonth.getDay();
    const daysInMonth = new Date(viewMonth.year, viewMonth.month + 1, 0).getDate();

    const cells: ({ key: string; day: number } | null)[] = [];
    for (let i = 0; i < leadingBlanks; i++) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const dt = new Date(viewMonth.year, viewMonth.month, day);
      cells.push({
        key: toLocalDateKey(dt.getTime()),
        day,
      });
    }
    return cells;
  }, [viewMonth]);

  const monthTitleBn = useMemo(() => {
    const d = new Date(viewMonth.year, viewMonth.month, 1);
    return d.toLocaleDateString('bn-BD', { month: 'long', year: 'numeric' });
  }, [viewMonth]);

  const canGoNextMonth = useMemo(() => {
    const maxDate = parseLocalDateKey(maxDateKey);
    if (!maxDate) return false;
    return (
      viewMonth.year < maxDate.getFullYear() ||
      (viewMonth.year === maxDate.getFullYear() && viewMonth.month < maxDate.getMonth())
    );
  }, [viewMonth, maxDateKey]);

  const shiftMonth = (delta: number) => {
    setViewMonth((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };

  const applyOrderedRange = (a: string, b: string) => {
    const startKey = a <= b ? a : b;
    const endKey = a <= b ? b : a;
    const clampedEnd = endKey > maxDateKey ? maxDateKey : endKey;
    const clampedStart = startKey > clampedEnd ? clampedEnd : startKey;
    onChange({ startKey: clampedStart, endKey: clampedEnd });
    const focusDate = parseLocalDateKey(clampedEnd);
    if (focusDate) {
      setViewMonth({ year: focusDate.getFullYear(), month: focusDate.getMonth() });
    }
  };

  const handleDayClick = (dayKey: string) => {
    if (dayKey > maxDateKey) return;
    if (draftStart === null) {
      setDraftStart(dayKey);
      return;
    }
    applyOrderedRange(draftStart, dayKey);
    setDraftStart(null);
    setHoverDateKey(null);
  };

  const handleStartInputChange = (nextStart: string) => {
    setDraftStart(null);
    if (!nextStart) {
      if (value?.endKey) {
        onChange({ startKey: value.endKey, endKey: value.endKey });
      } else {
        onChange(null);
      }
      return;
    }
    const end = value?.endKey || nextStart;
    applyOrderedRange(nextStart, end);
  };

  const handleEndInputChange = (nextEnd: string) => {
    setDraftStart(null);
    if (!nextEnd) {
      if (value?.startKey) {
        onChange({ startKey: value.startKey, endKey: value.startKey });
      } else {
        onChange(null);
      }
      return;
    }
    const start = value?.startKey || nextEnd;
    applyOrderedRange(start, nextEnd);
  };

  const handleClear = () => {
    setDraftStart(null);
    setHoverDateKey(null);
    onChange(null);
  };

  const previewRange = useMemo<DateRangeSelection | null>(() => {
    if (draftStart !== null) {
      const target = hoverDateKey && hoverDateKey <= maxDateKey ? hoverDateKey : draftStart;
      return draftStart <= target
        ? { startKey: draftStart, endKey: target }
        : { startKey: target, endKey: draftStart };
    }
    return value;
  }, [draftStart, hoverDateKey, maxDateKey, value]);

  const activePresetId = useMemo(() => {
    if (!value) return null;
    const found = presets.find(
      (p) => p.startKey === value.startKey && p.endKey === value.endKey
    );
    return found ? found.id : null;
  }, [value, presets]);

  const summaryLabel = useMemo(() => {
    if (!value) return 'কাস্টম তারিখ রেঞ্জ নির্বাচন করুন';
    if (value.startKey === value.endKey) {
      return `${formatDateBadgeBn(value.startKey)} (১ দিন)`;
    }
    const days = countInclusiveDays(value.startKey, value.endKey);
    return `${formatShortMonthDayBn(value.startKey)} – ${formatDateBadgeBn(value.endKey)} (${bnNum(days)} দিন)`;
  }, [value]);

  return (
    <div className="mb-2.5 rounded-2xl border border-sky-300/65 bg-gradient-to-b from-sky-50/85 to-white/75 p-2.5 shadow-[0_6px_18px_rgba(2,132,199,0.06)] backdrop-blur-md dark:border-sky-400/25 dark:from-sky-500/10 dark:to-black/25">
      {/* Trigger + Quick Presets Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          id="rate-history-date-range-trigger"
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-controls="rate-history-advanced-datepicker"
          className={`inline-flex min-h-[38px] max-w-full flex-1 cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-left text-xs font-bold transition-all ${
            value
              ? 'border-sky-400/80 bg-white/95 text-[#0369a1] shadow-[0_2px_0_rgba(2,132,199,0.12)] dark:border-sky-400/45 dark:bg-sky-500/15 dark:text-[#7dd3fc]'
              : 'border-sky-200/90 bg-white/90 text-[#0f172a] hover:border-sky-400 dark:border-white/15 dark:bg-white/8 dark:text-[#e2e8f0] dark:hover:border-sky-400/40'
          }`}
        >
          <span className="flex min-w-0 items-center gap-2">
            <CalendarRange
              className="h-4 w-4 shrink-0 text-[#0284c7] dark:text-[#38bdf8]"
              aria-hidden="true"
            />
            <span className="truncate tabular-nums">{summaryLabel}</span>
          </span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-[#64748b] transition-transform duration-200 dark:text-[#94a89d] ${
              isOpen ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {value && (
          <button
            type="button"
            onClick={handleClear}
            aria-label="তারিখ রেঞ্জ ফিল্টার সরান"
            title="সব তারিখ দেখুন"
            className="inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-slate-300/85 bg-white/95 px-2.5 py-1 text-[11px] font-bold text-[#475569] shadow-[0_2px_0_rgba(15,23,42,0.06)] transition-all hover:border-rose-300 hover:text-[#be123c] active:translate-y-[1px] dark:border-white/15 dark:bg-white/10 dark:text-[#cbd5e1] dark:hover:text-[#fda4af]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>রিসেট</span>
          </button>
        )}
      </div>

      {/* Quick Range Chips */}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {presets.map((preset) => {
          const isSelected = activePresetId === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setDraftStart(null);
                applyOrderedRange(preset.startKey, preset.endKey);
              }}
              aria-pressed={isSelected}
              className={`min-h-[30px] cursor-pointer rounded-lg border px-2.5 py-0.5 text-[11px] font-bold transition-all active:scale-95 ${
                isSelected
                  ? 'border-sky-500 border-b-[#0369a1] bg-gradient-to-b from-[#38bdf8] to-[#0284c7] text-white shadow-[0_2px_0_#0369a1] dark:border-sky-300/60 dark:from-[#7dd3fc] dark:to-[#0ea5e9] dark:text-[#042116]'
                  : 'border-sky-200/85 bg-white/90 text-[#0369a1] hover:border-sky-400 hover:bg-sky-50 dark:border-white/12 dark:bg-white/8 dark:text-[#bae6fd] dark:hover:bg-white/15'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {/* Expandable Advanced Dual-Input + Interactive Calendar Grid */}
      {isOpen && (
        <div
          id="rate-history-advanced-datepicker"
          className="mt-2.5 space-y-2.5 rounded-xl border border-sky-200/80 bg-white/90 p-3 shadow-inner dark:border-white/12 dark:bg-black/35"
        >
          {/* Explicit Start / End Date Inputs */}
          {showDateInputs && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[11px] font-bold text-[#0369a1] dark:text-[#7dd3fc]">
                  শুরুর তারিখ (Start Date)
                </span>
                <input
                  id="rate-history-start-date"
                  type="date"
                  min={minDateKey}
                  max={maxDateKey}
                  value={value?.startKey ?? ''}
                  onChange={(e) => handleStartInputChange(e.target.value)}
                  aria-label="শুরুর তারিখ নির্বাচন করুন"
                  className="min-h-[38px] w-full rounded-xl border border-sky-300/80 bg-slate-50/75 px-2.5 py-1 text-xs font-semibold text-[#0f172a] outline-none transition-colors [color-scheme:light] focus:border-[#0284c7] focus:bg-white dark:border-white/15 dark:bg-black/40 dark:text-[#f1f5f9] dark:[color-scheme:dark] dark:focus:border-[#38bdf8]"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-[11px] font-bold text-[#0369a1] dark:text-[#7dd3fc]">
                  শেষের তারিখ (End Date)
                </span>
                <input
                  id="rate-history-end-date"
                  type="date"
                  min={minDateKey}
                  max={maxDateKey}
                  value={value?.endKey ?? ''}
                  onChange={(e) => handleEndInputChange(e.target.value)}
                  aria-label="শেষের তারিখ নির্বাচন করুন"
                  className="min-h-[38px] w-full rounded-xl border border-sky-300/80 bg-slate-50/75 px-2.5 py-1 text-xs font-semibold text-[#0f172a] outline-none transition-colors [color-scheme:light] focus:border-[#0284c7] focus:bg-white dark:border-white/15 dark:bg-black/40 dark:text-[#f1f5f9] dark:[color-scheme:dark] dark:focus:border-[#38bdf8]"
                />
              </label>
            </div>
          )}

          {/* Interactive Calendar Navigation */}
          <div className="rounded-xl border border-slate-200/85 bg-slate-50/70 p-2.5 dark:border-white/10 dark:bg-white/[0.04]">
            <div className="mb-2 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="পূর্ববর্তী মাস"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200/90 bg-white text-[#334155] transition-colors hover:border-sky-300 hover:text-[#0284c7] active:scale-95 dark:border-white/15 dark:bg-white/10 dark:text-[#cbd5e1]"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>

              <div className="text-center">
                <div className="text-xs font-extrabold text-[#0f172a] dark:text-[#f1f5f9]">
                  {monthTitleBn}
                </div>
                <div className="text-[10px] font-semibold text-[#0369a1] dark:text-[#7dd3fc]">
                  {draftStart
                    ? `${formatShortMonthDayBn(draftStart)} নির্বাচিত — এখন শেষের তারিখ দিন`
                    : 'ক্যালেন্ডারে শুরু ও শেষের তারিখ নির্বাচন করুন'}
                </div>
              </div>

              <button
                type="button"
                disabled={!canGoNextMonth}
                onClick={() => shiftMonth(1)}
                aria-label="পরবর্তী মাস"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200/90 bg-white text-[#334155] transition-colors hover:border-sky-300 hover:text-[#0284c7] active:scale-95 disabled:cursor-not-allowed disabled:opacity-35 dark:border-white/15 dark:bg-white/10 dark:text-[#cbd5e1]"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Weekday Headers */}
            <div className="mb-1 grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-[#64748b] dark:text-[#94a89d]">
              {BN_WEEKDAYS.map((wd) => (
                <div key={wd} className="py-0.5">
                  {wd}
                </div>
              ))}
            </div>

            {/* Day Grid */}
            <div
              className="grid grid-cols-7 gap-1"
              onMouseLeave={() => setHoverDateKey(null)}
            >
              {monthCells.map((cell, idx) => {
                if (!cell) {
                  return <div key={`blank-${idx}`} className="h-8" aria-hidden="true" />;
                }

                const isFuture = cell.key > maxDateKey;
                const isBeforeMin = Boolean(minDateKey && cell.key < minDateKey);
                const disabled = isFuture || isBeforeMin;
                const hasSavedData = availableDateKeys.has(cell.key);
                const isToday = cell.key === maxDateKey;

                const isStart = previewRange?.startKey === cell.key;
                const isEnd = previewRange?.endKey === cell.key;
                const isEndpoint = isStart || isEnd;
                const isInRange =
                  Boolean(previewRange) &&
                  cell.key > previewRange!.startKey &&
                  cell.key < previewRange!.endKey;

                return (
                  <button
                    key={cell.key}
                    type="button"
                    disabled={disabled}
                    onClick={() => handleDayClick(cell.key)}
                    onMouseEnter={() => {
                      if (draftStart !== null && !disabled) {
                        setHoverDateKey(cell.key);
                      }
                    }}
                    aria-label={`${formatDateBadgeBn(cell.key)}${hasSavedData ? ' — সংরক্ষিত রেট আছে' : ''}`}
                    aria-pressed={isEndpoint}
                    className={`relative flex h-8 flex-col items-center justify-center rounded-lg text-[11px] font-bold tabular-nums transition-all ${
                      disabled
                        ? 'cursor-not-allowed text-[#94a3b8]/45 dark:text-[#64748b]/40'
                        : isEndpoint
                          ? 'cursor-pointer bg-gradient-to-b from-[#0ea5e9] to-[#0284c7] text-white shadow-xs dark:from-[#38bdf8] dark:to-[#0284c7] dark:text-[#042116]'
                          : isInRange
                            ? 'cursor-pointer bg-sky-100/90 text-[#0369a1] hover:bg-sky-200/80 dark:bg-sky-500/22 dark:text-[#bae6fd]'
                            : isToday
                              ? 'cursor-pointer border border-emerald-400/80 bg-emerald-50/85 text-[#047857] hover:bg-emerald-100 dark:border-emerald-400/45 dark:bg-emerald-500/20 dark:text-[#6ee7b7]'
                              : hasSavedData
                                ? 'cursor-pointer border border-teal-400/80 bg-gradient-to-b from-teal-100 to-emerald-100/90 text-[#065f46] shadow-2xs hover:from-teal-200/80 hover:to-emerald-200/80 dark:border-teal-400/50 dark:from-teal-500/30 dark:to-emerald-500/20 dark:text-[#a7f3d0] dark:hover:from-teal-500/40'
                                : 'cursor-pointer text-[#0f172a] hover:bg-white dark:text-[#e2e8f0] dark:hover:bg-white/10'
                    }`}
                  >
                    <span>{toBnDigitsStr(String(cell.day))}</span>
                    {hasSavedData && (
                      <span
                        aria-hidden="true"
                        className={`h-1 w-1 rounded-full ${
                          isEndpoint
                            ? 'bg-white dark:bg-[#042116]'
                            : 'bg-[#059669] dark:bg-[#34d399]'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-medium text-[#64748b] dark:text-[#94a89d]">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#059669] dark:bg-[#34d399]" />
              <span>সবুজ ডট = রেট সেভ করা দিন</span>
            </span>

            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-lg border border-slate-200/90 bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#334155] transition-colors hover:bg-slate-50 dark:border-white/15 dark:bg-white/10 dark:text-[#e2e8f0]"
            >
              <X className="h-3 w-3" aria-hidden="true" />
              <span>বন্ধ করুন</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
