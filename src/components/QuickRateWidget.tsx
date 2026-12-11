import React, { useState } from 'react';
import { ChevronDown, ChevronUp, SlidersHorizontal, TrendingUp } from 'lucide-react';
import { bnNum } from '../currencies';

interface QuickRateWidgetProps {
  buyRate: number;
  sellRate: number;
  activeMode: 'buy' | 'sell';
  isBdInrActive: boolean;
  onSelectMode: (mode: 'buy' | 'sell') => void;
  onOpenRates: () => void;
}

export default function QuickRateWidget({
  buyRate,
  sellRate,
  activeMode,
  isBdInrActive,
  onSelectMode,
  onOpenRates,
}: QuickRateWidgetProps) {
  const [minimized, setMinimized] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : true
  );

  const safeBuy = buyRate > 0 ? buyRate : 1;
  const safeSell = sellRate > 0 ? sellRate : 1;

  if (minimized) {
    return (
      <aside
        aria-label="কুইক রেট উইজেট (BDT/INR)"
        className="fixed right-3 bottom-[76px] z-30 lg:right-5 lg:bottom-5"
      >
        <button
          type="button"
          onClick={() => setMinimized(false)}
          aria-expanded={false}
          aria-label="BDT/INR কুইক রেট উইজেট বড় করুন"
          className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-2xl border border-emerald-500/30 bg-white/95 px-3.5 py-2 text-xs font-bold text-[#0f172a] shadow-[0_10px_28px_rgba(6,78,59,0.16)] backdrop-blur-xl transition-all duration-150 hover:-translate-y-0.5 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#059669] tabular-nums dark:border-white/15 dark:bg-[#0d1914]/95 dark:text-[#ecf3ef] dark:shadow-[0_12px_32px_rgba(0,0,0,0.45)]"
        >
          <TrendingUp
            className="h-3.5 w-3.5 shrink-0 text-[#059669] dark:text-[#34d399]"
            aria-hidden="true"
          />
          <span className="whitespace-nowrap font-extrabold">BDT/INR</span>
          <span className="text-[#94a3b8] dark:text-[#64748b]" aria-hidden="true">
            ·
          </span>
          <span className="whitespace-nowrap text-[#047857] dark:text-[#34d399]">
            {bnNum(safeBuy, 2)}
          </span>
          <span className="text-[#94a3b8] dark:text-[#64748b]" aria-hidden="true">
            /
          </span>
          <span className="whitespace-nowrap text-[#b45309] dark:text-[#fbbf24]">
            {bnNum(safeSell, 2)}
          </span>
          <ChevronUp
            className="h-3.5 w-3.5 shrink-0 text-[#475569] dark:text-[#94a89d]"
            aria-hidden="true"
          />
        </button>
      </aside>
    );
  }

  return (
    <aside
      aria-label="কুইক রেট উইজেট (BDT/INR)"
      className="fixed right-3 bottom-[76px] z-30 w-[240px] overflow-hidden rounded-2xl border border-emerald-500/30 bg-white/95 text-[#0f172a] shadow-[0_16px_38px_rgba(6,78,59,0.18)] backdrop-blur-xl transition-opacity duration-200 sm:w-[260px] lg:right-5 lg:bottom-5 dark:border-white/15 dark:bg-[#0d1914]/95 dark:text-[#ecf3ef] dark:shadow-[0_16px_38px_rgba(0,0,0,0.5)]"
    >
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 bg-gradient-to-r from-[#064e3b] via-[#047857] to-[#0f3d4c] px-3 py-1.5 text-white dark:border-white/10 dark:from-[#0b231a] dark:via-[#102e22] dark:to-[#0d2736]">
        <div className="flex min-w-0 items-center gap-1.5">
          <TrendingUp className="h-3.5 w-3.5 shrink-0 text-[#6ee7b7]" aria-hidden="true" />
          <span className="truncate text-[11px] font-bold tracking-tight sm:text-xs">
            কুইক রেট · BDT / INR
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onOpenRates}
            title="রেট বোর্ডে যান"
            aria-label="আজকের রেট বোর্ডে যান"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-white/85 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-white"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setMinimized(true)}
            title="ছোট করুন"
            aria-expanded={true}
            aria-label="কুইক রেট উইজেট ছোট করুন"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-white/85 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-white"
          >
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Live Buy & Sell Rates Grid (100 BDT = X INR + 1 INR = X BDT) */}
      <div className="grid grid-cols-2 divide-x divide-slate-200/80 tabular-nums dark:divide-white/10">
        <button
          type="button"
          onClick={() => onSelectMode('buy')}
          title="BDT/INR কেনা রেটে হিসাব করুন"
          className={`min-h-[56px] cursor-pointer px-2.5 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#059669] ${
            isBdInrActive && activeMode === 'buy'
              ? 'bg-emerald-50/90 dark:bg-emerald-500/15'
              : 'hover:bg-slate-50/90 dark:hover:bg-white/5'
          }`}
        >
          <div className="flex items-center justify-between gap-1 text-[10px] font-bold text-[#047857] sm:text-[11px] dark:text-[#34d399]">
            <span>কেনা রেট</span>
            {isBdInrActive && activeMode === 'buy' && (
              <span className="text-[9px] font-extrabold text-[#059669] dark:text-[#6ee7b7]">
                চালু
              </span>
            )}
          </div>
          <div className="mt-0.5 text-xs font-extrabold whitespace-nowrap text-[#0f172a] sm:text-[13px] dark:text-[#f8fafc]">
            ১০০৳ = {bnNum(safeBuy, 2)}₹
          </div>
          <div className="text-[10px] font-medium whitespace-nowrap text-[#475569] dark:text-[#94a89d]">
            ১₹ = {bnNum(100 / safeBuy, 2)}৳
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSelectMode('sell')}
          title="BDT/INR বিক্রি রেটে হিসাব করুন"
          className={`min-h-[56px] cursor-pointer px-2.5 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#d97706] ${
            isBdInrActive && activeMode === 'sell'
              ? 'bg-amber-50/90 dark:bg-amber-500/15'
              : 'hover:bg-slate-50/90 dark:hover:bg-white/5'
          }`}
        >
          <div className="flex items-center justify-between gap-1 text-[10px] font-bold text-[#b45309] sm:text-[11px] dark:text-[#fbbf24]">
            <span>বিক্রি রেট</span>
            {isBdInrActive && activeMode === 'sell' && (
              <span className="text-[9px] font-extrabold text-[#b45309] dark:text-[#fde68a]">
                চালু
              </span>
            )}
          </div>
          <div className="mt-0.5 text-xs font-extrabold whitespace-nowrap text-[#0f172a] sm:text-[13px] dark:text-[#f8fafc]">
            ১০০৳ = {bnNum(safeSell, 2)}₹
          </div>
          <div className="text-[10px] font-medium whitespace-nowrap text-[#475569] dark:text-[#94a89d]">
            ১₹ = {bnNum(100 / safeSell, 2)}৳
          </div>
        </button>
      </div>
    </aside>
  );
}
