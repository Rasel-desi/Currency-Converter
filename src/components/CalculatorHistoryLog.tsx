import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Copy, History, Trash2 } from 'lucide-react';
import { BN_DIGITS } from '../currencies';

export const CALC_HISTORY_STORAGE_KEY = 'currency_converter_calc_history_v1';
export const CALC_HISTORY_EVENT = 'calc-history-updated';
export const MAX_CALC_HISTORY_ITEMS = 25;

export interface CalcHistoryEntry {
  id: string;
  expression: string;
  result: string;
  numericResult: number;
  timestamp: number;
}

export function loadCalcHistory(): CalcHistoryEntry[] {
  try {
    const raw = localStorage.getItem(CALC_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is CalcHistoryEntry =>
          typeof item === 'object' &&
          item !== null &&
          typeof item.id === 'string' &&
          typeof item.expression === 'string' &&
          typeof item.result === 'string' &&
          typeof item.numericResult === 'number' &&
          Number.isFinite(item.numericResult) &&
          typeof item.timestamp === 'number' &&
          Number.isFinite(item.timestamp)
      )
      .slice(0, MAX_CALC_HISTORY_ITEMS);
  } catch {
    return [];
  }
}

export function saveCalcHistory(entries: CalcHistoryEntry[]): void {
  try {
    localStorage.setItem(
      CALC_HISTORY_STORAGE_KEY,
      JSON.stringify(entries.slice(0, MAX_CALC_HISTORY_ITEMS))
    );
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(CALC_HISTORY_EVENT));
    }
  } catch {
    // ignore storage errors
  }
}

function toBnDigitsStr(str: string): string {
  return str.replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]);
}

function formatEntryTime(ts: number): string {
  const timeStr = new Date(ts).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return toBnDigitsStr(timeStr);
}

interface CalculatorHistoryLogProps {
  history: CalcHistoryEntry[];
  onSelectEntry: (entry: CalcHistoryEntry) => void;
  onClearHistory: () => void;
}

export default function CalculatorHistoryLog({
  history,
  onSelectEntry,
  onClearHistory,
}: CalculatorHistoryLogProps) {
  const [showAll, setShowAll] = useState<boolean>(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const visibleEntries = showAll ? history : history.slice(0, 5);

  const handleCopyResult = async (entry: CalcHistoryEntry) => {
    const plainValue =
      Math.abs(entry.numericResult) < 1e15
        ? entry.numericResult.toLocaleString('en-US', {
            useGrouping: false,
            maximumFractionDigits: 10,
          })
        : String(entry.numericResult);

    let copied = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(plainValue);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = plainValue;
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

    if (copied) {
      setCopiedId(entry.id);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedId(null);
        copyTimerRef.current = null;
      }, 1800);
    }
  };

  return (
    <div
      aria-label="Recent Calculations"
      className="mt-3.5 border-t border-emerald-950/10 pt-3 dark:border-white/10"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <History
            className="h-4 w-4 text-[#059669] dark:text-[#6ee7b7]"
            aria-hidden="true"
          />
          <h3 className="text-[13px] font-bold text-[#0f172a] sm:text-sm dark:text-[#f8fafc]">
            Recent Calculations · সাম্প্রতিক হিসাব
          </h3>
          {history.length > 0 && (
            <span className="text-xs font-semibold text-[#64748b] tabular-nums dark:text-[#cbd5e1]">
              ({toBnDigitsStr(String(Math.min(history.length, 5)))})
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {history.length > 5 && (
            <button
              type="button"
              onClick={() => setShowAll((prev) => !prev)}
              className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-xl border border-white/80 bg-white/80 px-2.5 py-1 text-xs font-semibold text-[#334155] shadow-[0_2px_0_rgba(15,23,42,0.06)] backdrop-blur-md transition-all hover:bg-white active:translate-y-[1px] dark:border-white/20 dark:bg-[#1a2923] dark:text-[#f1f5f9] dark:hover:bg-[#23372f]"
            >
              <span>
                {showAll
                  ? 'শেষ ৫টি'
                  : `সব (${toBnDigitsStr(String(history.length))})`}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-150 ${
                  showAll ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>
          )}

          {history.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              aria-label="সব হিসাবের হিস্টোরি মুছুন"
              title="হিস্টোরি মুছুন"
              className="inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-rose-200/90 bg-rose-50/85 px-2.5 py-1 text-xs font-semibold text-[#be123c] shadow-[0_2px_0_rgba(190,18,60,0.08)] backdrop-blur-md transition-all hover:bg-rose-100 active:translate-y-[1px] dark:border-rose-400/35 dark:bg-[#3a1620] dark:text-[#fecdd3] dark:hover:bg-[#4d1c29]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>মুছুন</span>
            </button>
          )}
        </div>
      </div>

      <div
        id="calc-history-log-panel"
        className="app-scroll max-h-56 overflow-y-auto rounded-2xl border border-emerald-950/8 bg-slate-100/55 p-1.5 shadow-[inset_0_1px_4px_rgba(15,23,42,0.04)] backdrop-blur-sm dark:border-white/15 dark:bg-[#070f0c]"
      >
        {visibleEntries.length === 0 ? (
          <p className="py-2.5 text-center text-sm font-medium text-[#52635a] dark:text-[#cbd5e1]">
            এখনো কোনো হিসাব সংরক্ষিত নেই। &lsquo;=&rsquo; চাপলে শেষ ৫টি হিসাব এখানে দেখাবে।
          </p>
        ) : (
          <ul className="space-y-1.5">
            {visibleEntries.map((entry) => {
              const isCopied = copiedId === entry.id;
              return (
                <li
                  key={entry.id}
                  className="flex items-center gap-1.5 rounded-xl border border-white/85 bg-white/80 p-1 shadow-[0_2px_6px_rgba(15,23,42,0.03)] backdrop-blur-md transition-colors hover:border-emerald-300 dark:border-white/15 dark:bg-[#14221c] dark:hover:border-emerald-400/45"
                >
                  <button
                    type="button"
                    onClick={() => onSelectEntry(entry)}
                    title="এই ফলাফল ক্যালকুলেটরে বসান"
                    className="flex min-h-[38px] min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1 text-left transition-colors hover:bg-emerald-50/70 dark:hover:bg-emerald-500/15"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-[#334155] tabular-nums dark:text-[#e2e8f0]">
                        {entry.expression}
                      </div>
                      <div className="text-xs font-medium text-[#64748b] tabular-nums dark:text-[#cbd5e1]">
                        {formatEntryTime(entry.timestamp)}
                      </div>
                    </div>
                    <div className="shrink-0 text-right text-base font-bold text-[#059669] tabular-nums dark:text-[#6ee7b7]">
                      = {entry.result}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleCopyResult(entry)}
                    aria-label={`${entry.result} ফলাফল কপি করুন`}
                    title={isCopied ? 'কপি হয়েছে' : 'ফলাফল কপি করুন'}
                    className={`inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold shadow-[0_2px_0_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.85)] transition-all duration-100 active:translate-y-[1px] active:shadow-none ${
                      isCopied
                        ? 'border-emerald-400 bg-emerald-500/15 text-[#059669] dark:border-emerald-400/60 dark:bg-emerald-500/25 dark:text-[#a7f3d0]'
                        : 'border-white/90 bg-slate-50/90 text-[#334155] hover:border-emerald-300 hover:bg-emerald-50 hover:text-[#047857] dark:border-white/20 dark:bg-[#1e3128] dark:text-[#f8fafc] dark:shadow-[0_2px_0_rgba(0,0,0,0.5)] dark:hover:bg-[#274034]'
                    }`}
                  >
                    {isCopied ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
