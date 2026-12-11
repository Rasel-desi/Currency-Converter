import React, { useState } from 'react';
import { Check, ChevronDown, Radio, RefreshCw, Settings2, WifiOff } from 'lucide-react';
import {
  MarketSyncSettingsState,
  formatSyncTimeBn,
} from '../marketRatesSync';

interface MarketSyncSettingsProps {
  settings: MarketSyncSettingsState;
  isSyncing: boolean;
  isOnline: boolean;
  onToggleEnabled: () => void;
  onSyncNow: () => void;
}

export default function MarketSyncSettings({
  settings,
  isSyncing,
  isOnline,
  onToggleEnabled,
  onSyncNow,
}: MarketSyncSettingsProps) {
  const [isOpen, setIsOpen] = useState<boolean>(false);

  const isLive = isOnline && settings.enabled && settings.lastSyncedAt !== null && !settings.lastError;

  const statusLine = (() => {
    if (!isOnline) return 'অফলাইন · ইন্টারনেট না থাকায় মার্কেট রেট আপডেট হচ্ছে না';
    if (!settings.enabled) return 'অটো-সিঙ্ক বন্ধ আছে · ম্যানুয়াল রেট সক্রিয়';
    if (isSyncing) return 'সর্বশেষ মার্কেট রেট আনা হচ্ছে...';
    if (settings.lastError) return 'সর্বশেষ সিঙ্ক ব্যর্থ হয়েছে — আবার চেষ্টা করুন';
    if (settings.lastSyncedAt !== null) {
      return `চালু · প্রতি ৬০ মিনিটে সিঙ্ক (শেষ: ${formatSyncTimeBn(settings.lastSyncedAt)})`;
    }
    return 'চালু · প্রতি ৬০ মিনিটে অটো আপডেট';
  })();

  return (
    <div className="mt-2.5 border-t border-slate-200/75 pt-2.5 dark:border-white/10">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-controls="market-sync-settings-panel"
        className="flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-200/85 bg-white/80 px-3 py-2 text-left transition-colors hover:bg-white dark:border-white/12 dark:bg-white/5 dark:hover:bg-white/10"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
              !isOnline
                ? 'bg-amber-500/15 text-[#b45309] dark:bg-amber-400/20 dark:text-[#fbbf24]'
                : settings.enabled
                  ? 'bg-emerald-500/15 text-[#047857] dark:bg-emerald-400/20 dark:text-[#34d399]'
                  : 'bg-slate-200/80 text-[#475569] dark:bg-white/10 dark:text-[#94a89d]'
            }`}
            aria-hidden="true"
          >
            {!isOnline ? <WifiOff className="h-3.5 w-3.5" /> : <Settings2 className="h-3.5 w-3.5" />}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-xs font-bold text-[#0f172a] dark:text-[#f1f5f9]">
                সেটিংস · মার্কেট অটো-সিঙ্ক
              </span>
              {!isOnline ? (
                <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/65 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-[#b45309] dark:border-amber-400/35 dark:bg-amber-400/20 dark:text-[#fcd34d]">
                  <WifiOff className="h-2.5 w-2.5" aria-hidden="true" />
                  <span>অফলাইন</span>
                </span>
              ) : (
                isLive && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-emerald-400/55 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-[#047857] dark:border-emerald-400/35 dark:bg-emerald-400/20 dark:text-[#6ee7b7]">
                    <Radio className="h-2.5 w-2.5" aria-hidden="true" />
                    <span>Live</span>
                  </span>
                )
              )}
            </div>
            <div className="truncate text-[11px] font-medium text-[#475569] tabular-nums dark:text-[#94a89d]">
              {statusLine}
            </div>
          </div>
        </div>

        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#475569] transition-transform duration-200 dark:text-[#94a89d] ${
            isOpen ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div
          id="market-sync-settings-panel"
          className="mt-2 rounded-2xl border border-slate-200/85 bg-white/90 p-3.5 shadow-2xs dark:border-white/12 dark:bg-black/30"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-[#0f172a] dark:text-[#f1f5f9]">
                ব্যাকগ্রাউন্ড মার্কেট রেট সিঙ্ক (প্রতি ৬০ মিনিটে)
              </div>
              <p className="mt-0.5 text-[11px] leading-relaxed text-[#475569] dark:text-[#94a89d]">
                চালু থাকলে প্রতি ৬০ মিনিটে স্বয়ংক্রিয়ভাবে সর্বশেষ মার্কেট রেট এনে আপডেট করবে এবং Live ব্যাজ দেখাবে। চাইলে এখান থেকে বন্ধ রাখতে পারেন।
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={settings.enabled}
              aria-label="মার্কেট অটো-সিঙ্ক চালু বা বন্ধ করুন"
              onClick={onToggleEnabled}
              className={`inline-flex min-h-[42px] shrink-0 cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold transition-all active:scale-95 ${
                settings.enabled
                  ? 'border-emerald-500/70 bg-[#059669] text-white shadow-xs hover:bg-[#047857] dark:border-emerald-400/50 dark:bg-[#34d399] dark:text-[#042116] dark:hover:bg-[#10b981]'
                  : 'border-slate-300 bg-white text-[#334155] hover:bg-slate-50 dark:border-white/15 dark:bg-white/8 dark:text-[#e2e8f0] dark:hover:bg-white/15'
              }`}
            >
              {settings.enabled ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>চালু আছে</span>
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>বন্ধ আছে</span>
                </>
              )}
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-3 dark:border-white/10">
            <div className="text-[11px] font-medium text-[#475569] tabular-nums dark:text-[#94a89d]">
              {settings.lastSyncedAt !== null ? (
                <span>
                  সর্বশেষ সিঙ্ক: <strong className="text-[#0f172a] dark:text-[#f1f5f9]">{formatSyncTimeBn(settings.lastSyncedAt)}</strong>
                </span>
              ) : (
                <span>এখনো সিঙ্ক করা হয়নি</span>
              )}
            </div>

            <button
              type="button"
              disabled={isSyncing || !isOnline}
              onClick={onSyncNow}
              className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-sky-300/90 bg-sky-50/90 px-3 py-1.5 text-xs font-bold text-[#0369a1] transition-colors hover:bg-sky-100 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60 dark:border-sky-400/35 dark:bg-sky-500/15 dark:text-[#7dd3fc] dark:hover:bg-sky-500/25"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{!isOnline ? 'অফলাইন' : isSyncing ? 'সিঙ্ক হচ্ছে...' : 'এখনই সিঙ্ক করুন'}</span>
            </button>
          </div>

          {!isOnline ? (
            <div
              role="status"
              className="mt-2.5 rounded-xl border border-amber-300/80 bg-amber-50/90 px-3 py-2 text-[11px] font-semibold text-[#92400e] dark:border-amber-400/35 dark:bg-amber-500/15 dark:text-[#fde68a]"
            >
              আপনি বর্তমানে অফলাইনে আছেন। ইন্টারনেট সংযোগ ফিরে এলেই সর্বশেষ মার্কেট রেট সিঙ্ক হবে।
            </div>
          ) : (
            settings.lastError && (
              <div
                role="status"
                className="mt-2.5 rounded-xl border border-rose-300/75 bg-rose-50/85 px-3 py-2 text-[11px] font-semibold text-[#b91c1c] dark:border-rose-400/30 dark:bg-rose-500/15 dark:text-[#fda4af]"
              >
                সর্বশেষ মার্কেট সিঙ্ক ব্যর্থ হয়েছে ({settings.lastError})। ইন্টারনেট সংযোগ পরীক্ষা করুন।
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
}
