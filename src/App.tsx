/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpDown,
  ArrowUpRight,
  BellRing,
  Building2,
  Calculator as CalcIcon,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  HelpCircle,
  Mic,
  Moon,
  Radio,
  RefreshCw,
  Share2,
  SlidersHorizontal,
  Square,
  Sun,
  Trash2,
  TrendingUp,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import Calculator from './components/Calculator';
import CompanyProfile from './components/CompanyProfile';
import DailyRateReminder, { TriggeredReminderPayload } from './components/DailyRateReminder';
import DeveloperInfo from './components/DeveloperInfo';
import InlineBoxCalculator from './components/InlineBoxCalculator';
import MarketSyncSettings from './components/MarketSyncSettings';
import QuickRateWidget from './components/QuickRateWidget';
import RateHistoryReport from './components/RateHistoryReport';
import {
  MARKET_SYNC_INTERVAL_MS,
  MarketSyncSettingsState,
  fetchLiveMarketRates,
  formatSyncTimeBn,
  loadMarketSyncSettings,
  saveMarketSyncSettings,
} from './marketRatesSync';
import {
  CURRENCIES,
  CurrencyCode,
  EXTRA_CODES,
  ExtraCode,
  MAX_RATE_HISTORY_ITEMS,
  RateHistoryEntry,
  RatePairSnapshot,
  RatesState,
  bnNum,
  computePairProfit,
  fmt,
  getCurrencyMeta,
  getExchangeMultiplier,
  isSameCalendarDay,
  isSameRateSnapshot,
  loadRateHistory,
  loadRatesState,
  parseNum,
  saveRateHistory,
  saveRatesState,
} from './currencies';
import {
  SpeechRecognitionInstance,
  VoiceLang,
  getSpeechRecognitionConstructor,
  mapSpeechErrorMessage,
  parseSpokenAmount,
} from './voiceInput';

const THEME_STORAGE_KEY = 'currency_converter_theme_v1';
const PAIR_STORAGE_KEY = 'currency_converter_pair_v3';
const AVATAR_STORAGE_KEY = 'currency_converter_avatar_v1';
const UNIT_SCALE_STORAGE_KEY = 'currency_converter_unit_scale_v1';

function loadUnitScale(): 1 | 100 {
  try {
    return localStorage.getItem(UNIT_SCALE_STORAGE_KEY) === '100' ? 100 : 1;
  } catch {
    return 1;
  }
}

function loadAvatar(): string | null {
  try {
    const val = localStorage.getItem(AVATAR_STORAGE_KEY);
    return val && val.startsWith('data:image/') ? val : null;
  } catch {
    return null;
  }
}

function compressAvatarFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Read failed'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image'));
      img.onload = () => {
        const size = 240;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No canvas context'));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, size, size);
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

type RateMode = 'buy' | 'sell';

function getInitialDarkMode(): boolean {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return false;
}

function getInitialPair(): { from: CurrencyCode; to: CurrencyCode } {
  try {
    const raw = localStorage.getItem(PAIR_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const validFrom = CURRENCIES.some((c) => c.code === parsed?.from);
      const validTo = CURRENCIES.some((c) => c.code === parsed?.to);
      if (validFrom && validTo && parsed.from !== parsed.to) {
        return { from: parsed.from, to: parsed.to };
      }
    }
  } catch {
    // ignore
  }
  // Default pair: BDT <-> INR
  return { from: 'BDT', to: 'INR' };
}

export default function App() {
  const initialPair = getInitialPair();
  const [now, setNow] = useState<Date>(() => new Date());
  const [isDark, setIsDark] = useState<boolean>(getInitialDarkMode);
  const [rates, setRates] = useState<RatesState>(loadRatesState);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(loadAvatar);
  const [avatarMenuOpen, setAvatarMenuOpen] = useState<boolean>(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const avatarButtonRef = useRef<HTMLButtonElement>(null);
  const avatarMenuRef = useRef<HTMLDivElement>(null);

  const [fromCode, setFromCode] = useState<CurrencyCode>(initialPair.from);
  const [toCode, setToCode] = useState<CurrencyCode>(initialPair.to);

  // Draft strings for the 3 preset boxes (বিডি, রুপি, ডলার)
  const [bdInrBuyInput, setBdInrBuyInput] = useState<string>(String(rates.bdInr.buy));
  const [bdInrSellInput, setBdInrSellInput] = useState<string>(String(rates.bdInr.sell));

  const [usdInrBuyInput, setUsdInrBuyInput] = useState<string>(String(rates.usdInr.buy));
  const [usdInrSellInput, setUsdInrSellInput] = useState<string>(String(rates.usdInr.sell));

  const [usdBdtBuyInput, setUsdBdtBuyInput] = useState<string>(String(rates.usdBdt.buy));
  const [usdBdtSellInput, setUsdBdtSellInput] = useState<string>(String(rates.usdBdt.sell));

  // Draft strings for any extra currencies (SAR, AED, MYR, SGD, EUR, GBP)
  const [extraDrafts, setExtraDrafts] = useState<Record<ExtraCode, { buy: string; sell: string }>>(
    () => ({
      SAR: { buy: String(rates.extraBdtRates.SAR.buy), sell: String(rates.extraBdtRates.SAR.sell) },
      AED: { buy: String(rates.extraBdtRates.AED.buy), sell: String(rates.extraBdtRates.AED.sell) },
      MYR: { buy: String(rates.extraBdtRates.MYR.buy), sell: String(rates.extraBdtRates.MYR.sell) },
      SGD: { buy: String(rates.extraBdtRates.SGD.buy), sell: String(rates.extraBdtRates.SGD.sell) },
      EUR: { buy: String(rates.extraBdtRates.EUR.buy), sell: String(rates.extraBdtRates.EUR.sell) },
      GBP: { buy: String(rates.extraBdtRates.GBP.buy), sell: String(rates.extraBdtRates.GBP.sell) },
    })
  );

  const [rateMode, setRateMode] = useState<RateMode>('buy');
  const [fromInput, setFromInput] = useState<string>('');
  const [toInput, setToInput] = useState<string>('');
  const [status, setStatus] = useState<{ text: string; isError: boolean } | null>(null);
  const [lastEdited, setLastEdited] = useState<'from' | 'to'>('from');
  const [activeMobileTab, setActiveMobileTab] = useState<'conv' | 'rate' | 'calc' | 'company'>('conv');
  const [rateHistory, setRateHistory] = useState<RateHistoryEntry[]>(() => loadRateHistory(rates));
  const [rateHistoryOpen, setRateHistoryOpen] = useState<boolean>(false);
  const [copiedSide, setCopiedSide] = useState<'from' | 'to' | 'sellPreview' | 'share' | null>(null);
  const [shareState, setShareState] = useState<'idle' | 'shared'>('idle');
  const [voiceSide, setVoiceSide] = useState<'from' | 'to' | null>(null);
  const [voiceLang, setVoiceLang] = useState<VoiceLang>('bn-BD');
  const [voiceTranscript, setVoiceTranscript] = useState<string>('');
  const [voiceNotice, setVoiceNotice] = useState<{ text: string; isError: boolean } | null>(null);
  const [voiceTipsOpen, setVoiceTipsOpen] = useState<boolean>(false);
  const [inAppReminder, setInAppReminder] = useState<TriggeredReminderPayload | null>(null);
  const [unitScale, setUnitScale] = useState<1 | 100>(loadUnitScale);
  const [marketSyncSettings, setMarketSyncSettings] = useState<MarketSyncSettingsState>(
    loadMarketSyncSettings
  );
  const [isMarketSyncing, setIsMarketSyncing] = useState<boolean>(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [openInlineCalc, setOpenInlineCalc] = useState<'from' | 'to' | null>(null);
  const [swapCount, setSwapCount] = useState<number>(0);

  const fromRef = useRef<HTMLInputElement>(null);
  const toRef = useRef<HTMLInputElement>(null);
  const copyTimerRef = useRef<number | null>(null);
  const shareTimerRef = useRef<number | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const voiceNoticeTimerRef = useRef<number | null>(null);
  const syncAbortRef = useRef<AbortController | null>(null);
  const syncInFlightRef = useRef<boolean>(false);
  const syncRef = useRef<{
    performSync: (manual: boolean) => Promise<void>;
    rates: RatesState;
    lastSyncedAt: number | null;
    enabled: boolean;
  }>({
    performSync: async () => {},
    rates,
    lastSyncedAt: marketSyncSettings.lastSyncedAt,
    enabled: marketSyncSettings.enabled,
  });
  const voiceApplyRef = useRef<{
    from: (val: string) => void;
    to: (val: string) => void;
  }>({
    from: () => {},
    to: () => {},
  });

  const isProgrammaticScrollRef = useRef<boolean>(false);
  const scrollLockTimerRef = useRef<number | null>(null);

  const fromCurrency = getCurrencyMeta(fromCode);
  const toCurrency = getCurrencyMeta(toCode);

  const scrollToSection = (
    tab: 'conv' | 'rate' | 'calc' | 'company',
    elementId: string
  ) => {
    setActiveMobileTab(tab);
    isProgrammaticScrollRef.current = true;
    if (scrollLockTimerRef.current !== null) {
      window.clearTimeout(scrollLockTimerRef.current);
    }
    scrollLockTimerRef.current = window.setTimeout(() => {
      isProgrammaticScrollRef.current = false;
      scrollLockTimerRef.current = null;
    }, 750);

    const el = document.getElementById(elementId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleToggleInlineCalc = (side: 'from' | 'to') => {
    setOpenInlineCalc((prev) => (prev === side ? null : side));
  };

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!status || status.isError) return;
    const timer = window.setTimeout(() => {
      setStatus(null);
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [status]);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const mapping: { id: string; tab: 'conv' | 'rate' | 'calc' | 'company' }[] = [
      { id: 'section-conv', tab: 'conv' },
      { id: 'section-rate', tab: 'rate' },
      { id: 'section-calc', tab: 'calc' },
      { id: 'section-company', tab: 'company' },
    ];
    const els = mapping
      .map((item) => ({ ...item, el: document.getElementById(item.id) }))
      .filter((item): item is { id: string; tab: 'conv' | 'rate' | 'calc' | 'company'; el: HTMLElement } =>
        Boolean(item.el)
      );

    if (els.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (isProgrammaticScrollRef.current) return;
        let bestTab: 'conv' | 'rate' | 'calc' | 'company' | null = null;
        let bestRatio = 0;
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= bestRatio) {
            const found = els.find((item) => item.el === entry.target);
            if (found) {
              bestRatio = entry.intersectionRatio;
              bestTab = found.tab;
            }
          }
        }
        if (bestTab) {
          setActiveMobileTab(bestTab);
        }
      },
      {
        rootMargin: '-22% 0px -48% 0px',
        threshold: [0.15, 0.4, 0.7],
      }
    );

    els.forEach(({ el }) => observer.observe(el));
    return () => {
      observer.disconnect();
      if (scrollLockTimerRef.current !== null) {
        window.clearTimeout(scrollLockTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [isDark]);

  useEffect(() => {
    saveMarketSyncSettings(marketSyncSettings);
  }, [marketSyncSettings]);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const isLiveMarketActive =
    isOnline &&
    marketSyncSettings.enabled &&
    marketSyncSettings.lastSyncedAt !== null &&
    !marketSyncSettings.lastError;

  const performMarketSync = async (manual = false) => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      if (manual) {
        setStatus({
          text: 'আপনি অফলাইনে আছেন — ইন্টারনেট সংযোগ চালু হলে রেট সিঙ্ক হবে',
          isError: true,
        });
      }
      return;
    }
    if (syncInFlightRef.current) return;
    syncInFlightRef.current = true;
    setIsMarketSyncing(true);

    const controller = new AbortController();
    syncAbortRef.current = controller;

    try {
      const { rates: nextRates, syncedAt } = await fetchLiveMarketRates(
        syncRef.current.rates,
        controller.signal
      );

      if (controller.signal.aborted) return;

      setRates(nextRates);
      saveRatesState(nextRates);
      setBdInrBuyInput(String(nextRates.bdInr.buy));
      setBdInrSellInput(String(nextRates.bdInr.sell));
      setUsdInrBuyInput(String(nextRates.usdInr.buy));
      setUsdInrSellInput(String(nextRates.usdInr.sell));
      setUsdBdtBuyInput(String(nextRates.usdBdt.buy));
      setUsdBdtSellInput(String(nextRates.usdBdt.sell));
      setExtraDrafts({
        SAR: {
          buy: String(nextRates.extraBdtRates.SAR.buy),
          sell: String(nextRates.extraBdtRates.SAR.sell),
        },
        AED: {
          buy: String(nextRates.extraBdtRates.AED.buy),
          sell: String(nextRates.extraBdtRates.AED.sell),
        },
        MYR: {
          buy: String(nextRates.extraBdtRates.MYR.buy),
          sell: String(nextRates.extraBdtRates.MYR.sell),
        },
        SGD: {
          buy: String(nextRates.extraBdtRates.SGD.buy),
          sell: String(nextRates.extraBdtRates.SGD.sell),
        },
        EUR: {
          buy: String(nextRates.extraBdtRates.EUR.buy),
          sell: String(nextRates.extraBdtRates.EUR.sell),
        },
        GBP: {
          buy: String(nextRates.extraBdtRates.GBP.buy),
          sell: String(nextRates.extraBdtRates.GBP.sell),
        },
      });

      const extraSnap: Partial<Record<ExtraCode, RatePairSnapshot>> = {};
      for (const code of EXTRA_CODES) {
        extraSnap[code] = {
          buy: nextRates.extraBdtRates[code].buy,
          sell: nextRates.extraBdtRates[code].sell,
        };
      }
      const newEntry: RateHistoryEntry = {
        id: `sync-${syncedAt}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: syncedAt,
        bdInr: { buy: nextRates.bdInr.buy, sell: nextRates.bdInr.sell },
        usdInr: { buy: nextRates.usdInr.buy, sell: nextRates.usdInr.sell },
        usdBdt: { buy: nextRates.usdBdt.buy, sell: nextRates.usdBdt.sell },
        extraRates: extraSnap,
      };
      setRateHistory((prev) => {
        let nextList: RateHistoryEntry[];
        if (
          prev.length > 0 &&
          isSameRateSnapshot(prev[0], newEntry) &&
          isSameCalendarDay(prev[0].timestamp, syncedAt)
        ) {
          nextList = [{ ...prev[0], timestamp: syncedAt }, ...prev.slice(1)];
        } else {
          nextList = [newEntry, ...prev].slice(0, MAX_RATE_HISTORY_ITEMS);
        }
        saveRateHistory(nextList);
        return nextList;
      });

      setMarketSyncSettings((prev) => ({
        ...prev,
        lastSyncedAt: syncedAt,
        lastError: null,
      }));

      if (manual) {
        setStatus({ text: 'মার্কেট রেট লাইভ সিঙ্ক হয়েছে', isError: false });
      }

      recalculate(fromCode, toCode, nextRates, rateMode, lastEdited, fromInput, toInput);
    } catch (err) {
      if (controller.signal.aborted) return;
      const msg = err instanceof Error ? err.message : 'সংযোগ ব্যর্থ';
      setMarketSyncSettings((prev) => ({
        ...prev,
        lastError: msg,
      }));
      if (manual) {
        setStatus({
          text: 'লাইভ মার্কেট রেট আনা যায়নি — ইন্টারনেট সংযোগ পরীক্ষা করুন',
          isError: true,
        });
      }
    } finally {
      if (syncAbortRef.current === controller) {
        syncAbortRef.current = null;
      }
      syncInFlightRef.current = false;
      setIsMarketSyncing(false);
    }
  };

  syncRef.current = {
    performSync: performMarketSync,
    rates,
    lastSyncedAt: marketSyncSettings.lastSyncedAt,
    enabled: marketSyncSettings.enabled,
  };

  useEffect(() => {
    if (!marketSyncSettings.enabled) {
      if (syncAbortRef.current) {
        syncAbortRef.current.abort();
        syncAbortRef.current = null;
      }
      return;
    }

    const maybeSyncIfDue = () => {
      if (!syncRef.current.enabled) return;
      const last = syncRef.current.lastSyncedAt;
      if (last === null || Date.now() - last >= MARKET_SYNC_INTERVAL_MS) {
        void syncRef.current.performSync(false);
      }
    };

    maybeSyncIfDue();

    const intervalId = window.setInterval(() => {
      void syncRef.current.performSync(false);
    }, MARKET_SYNC_INTERVAL_MS);

    const onVisibilityOrOnline = () => {
      if (document.visibilityState === 'visible') {
        maybeSyncIfDue();
      }
    };

    window.addEventListener('online', maybeSyncIfDue);
    document.addEventListener('visibilitychange', onVisibilityOrOnline);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('online', maybeSyncIfDue);
      document.removeEventListener('visibilitychange', onVisibilityOrOnline);
      if (syncAbortRef.current) {
        syncAbortRef.current.abort();
        syncAbortRef.current = null;
      }
    };
  }, [marketSyncSettings.enabled]);

  const handleToggleMarketSync = () => {
    setMarketSyncSettings((prev) => ({
      ...prev,
      enabled: !prev.enabled,
      lastError: !prev.enabled ? null : prev.lastError,
    }));
  };

  const savePairPreference = (nextFrom: CurrencyCode, nextTo: CurrencyCode) => {
    try {
      localStorage.setItem(PAIR_STORAGE_KEY, JSON.stringify({ from: nextFrom, to: nextTo }));
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!avatarMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        avatarMenuRef.current &&
        !avatarMenuRef.current.contains(target) &&
        !avatarButtonRef.current?.contains(target)
      ) {
        setAvatarMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [avatarMenuOpen]);

  useEffect(() => {
    if (!voiceTipsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setVoiceTipsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [voiceTipsOpen]);

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressAvatarFile(file);
      setAvatarUrl(dataUrl);
      setAvatarMenuOpen(false);
      try {
        localStorage.setItem(AVATAR_STORAGE_KEY, dataUrl);
      } catch {
        // ignore quota errors
      }
    } catch {
      // ignore invalid image
    }
  };

  const handleRemoveAvatar = () => {
    setAvatarUrl(null);
    setAvatarMenuOpen(false);
    try {
      localStorage.removeItem(AVATAR_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const recalculate = (
    nextFrom = fromCode,
    nextTo = toCode,
    nextRates = rates,
    nextMode = rateMode,
    edited = lastEdited,
    fVal = fromInput,
    tVal = toInput
  ) => {
    const mult = getExchangeMultiplier(nextFrom, nextTo, nextRates, nextMode);
    if (edited === 'to') {
      const parsed = parseNum(tVal);
      const valid = !Number.isNaN(parsed) && parsed >= 0;
      setFromInput(valid ? fmt(parsed / mult, 4).replace(/,/g, '') : '');
    } else {
      const parsed = parseNum(fVal);
      const valid = !Number.isNaN(parsed) && parsed >= 0;
      setToInput(valid ? fmt(parsed * mult, 4).replace(/,/g, '') : '');
    }
  };

  const handleFromCodeChange = (nextFrom: CurrencyCode) => {
    let nextTo = toCode;
    if (nextFrom === nextTo) {
      nextTo = fromCode;
      setToCode(nextTo);
      setSwapCount((prev) => prev + 1);
    }
    setFromCode(nextFrom);
    setOpenInlineCalc(null);
    savePairPreference(nextFrom, nextTo);
    recalculate(nextFrom, nextTo, rates, rateMode, lastEdited, fromInput, toInput);
  };

  const handleToCodeChange = (nextTo: CurrencyCode) => {
    let nextFrom = fromCode;
    if (nextTo === nextFrom) {
      nextFrom = toCode;
      setFromCode(nextFrom);
      setSwapCount((prev) => prev + 1);
    }
    setToCode(nextTo);
    setOpenInlineCalc(null);
    savePairPreference(nextFrom, nextTo);
    recalculate(nextFrom, nextTo, rates, rateMode, lastEdited, fromInput, toInput);
  };

  const handleSwapCurrencies = () => {
    const nextFrom = toCode;
    const nextTo = fromCode;
    setFromCode(nextFrom);
    setToCode(nextTo);
    setOpenInlineCalc(null);
    setSwapCount((prev) => prev + 1);
    savePairPreference(nextFrom, nextTo);
    recalculate(nextFrom, nextTo, rates, rateMode, lastEdited, fromInput, toInput);
  };

  const handleFromInputChange = (value: string) => {
    const sanitized = value.replace(/-/g, '');
    setFromInput(sanitized);
    setLastEdited('from');
    const parsed = parseNum(sanitized);
    const mult = getExchangeMultiplier(fromCode, toCode, rates, rateMode);
    setToInput(!Number.isNaN(parsed) && parsed >= 0 ? fmt(parsed * mult, 4).replace(/,/g, '') : '');
  };

  const handleToInputChange = (value: string) => {
    const sanitized = value.replace(/-/g, '');
    setToInput(sanitized);
    setLastEdited('to');
    const parsed = parseNum(sanitized);
    const mult = getExchangeMultiplier(fromCode, toCode, rates, rateMode);
    setFromInput(!Number.isNaN(parsed) && parsed >= 0 ? fmt(parsed / mult, 4).replace(/,/g, '') : '');
  };

  voiceApplyRef.current = {
    from: handleFromInputChange,
    to: handleToInputChange,
  };

  const handleModeSwitch = (nextMode: RateMode) => {
    setRateMode(nextMode);
    recalculate(fromCode, toCode, rates, nextMode, lastEdited, fromInput, toInput);
  };

  const handleQuickSelectBdInr = (nextMode: RateMode) => {
    const nextFrom: CurrencyCode = pairIsBdInr ? fromCode : 'BDT';
    const nextTo: CurrencyCode = pairIsBdInr ? toCode : 'INR';
    if (!pairIsBdInr) {
      setFromCode(nextFrom);
      setToCode(nextTo);
      savePairPreference(nextFrom, nextTo);
    }
    setRateMode(nextMode);
    recalculate(nextFrom, nextTo, rates, nextMode, lastEdited, fromInput, toInput);
    scrollToSection('conv', 'section-conv');
  };

  const handleQuickSelectBoardPair = (nextFrom: CurrencyCode, nextTo: CurrencyCode) => {
    const alreadyActive =
      (fromCode === nextFrom && toCode === nextTo) ||
      (fromCode === nextTo && toCode === nextFrom);
    if (!alreadyActive) {
      setFromCode(nextFrom);
      setToCode(nextTo);
      setOpenInlineCalc(null);
      savePairPreference(nextFrom, nextTo);
      recalculate(nextFrom, nextTo, rates, rateMode, lastEdited, fromInput, toInput);
    }
    scrollToSection('conv', 'section-conv');
  };

  const activeExtraCodes = Array.from(
    new Set(
      [fromCode, toCode].filter(
        (code): code is ExtraCode => code !== 'BDT' && code !== 'INR' && code !== 'USD'
      )
    )
  );

  const handleSaveAllRates = () => {
    const bdBuy = parseNum(bdInrBuyInput);
    const bdSell = parseNum(bdInrSellInput);
    const uiBuy = parseNum(usdInrBuyInput);
    const uiSell = parseNum(usdInrSellInput);
    const ubBuy = parseNum(usdBdtBuyInput);
    const ubSell = parseNum(usdBdtSellInput);

    if (
      [bdBuy, bdSell, uiBuy, uiSell, ubBuy, ubSell].some((v) => Number.isNaN(v) || v <= 0)
    ) {
      setStatus({
        text: 'বিডি, রুপি ও ডলার সব ঘরে সঠিক রেট লিখুন',
        isError: true,
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const nextExtra = { ...rates.extraBdtRates };

    for (const code of activeExtraCodes) {
      const eBuy = parseNum(extraDrafts[code].buy);
      const eSell = parseNum(extraDrafts[code].sell);
      if (Number.isNaN(eBuy) || eBuy <= 0 || Number.isNaN(eSell) || eSell <= 0) {
        setStatus({
          text: `${getCurrencyMeta(code).nameBn} (${code})-এর সঠিক রেট লিখুন`,
          isError: true,
        });
        return;
      }
      nextExtra[code] = { buy: eBuy, sell: eSell, updatedAt: nowIso };
    }

    const nextRates: RatesState = {
      bdInr: { buy: bdBuy, sell: bdSell, updatedAt: nowIso },
      usdInr: { buy: uiBuy, sell: uiSell, updatedAt: nowIso },
      usdBdt: { buy: ubBuy, sell: ubSell, updatedAt: nowIso },
      extraBdtRates: nextExtra,
    };

    setRates(nextRates);
    saveRatesState(nextRates);
    setBdInrBuyInput(String(bdBuy));
    setBdInrSellInput(String(bdSell));
    setUsdInrBuyInput(String(uiBuy));
    setUsdInrSellInput(String(uiSell));
    setUsdBdtBuyInput(String(ubBuy));
    setUsdBdtSellInput(String(ubSell));
    if (activeExtraCodes.length > 0) {
      setExtraDrafts((prev) => {
        const updated = { ...prev };
        for (const code of activeExtraCodes) {
          updated[code] = {
            buy: String(nextExtra[code].buy),
            sell: String(nextExtra[code].sell),
          };
        }
        return updated;
      });
    }
    setStatus({ text: 'সব রেট সফলভাবে সেভ হয়েছে', isError: false });

    // Record saved rates into Regular Rate History
    const extraSnap: Partial<Record<ExtraCode, RatePairSnapshot>> = {};
    for (const code of activeExtraCodes) {
      extraSnap[code] = { buy: nextExtra[code].buy, sell: nextExtra[code].sell };
    }
    const nowTs = Date.now();
    const newEntry: RateHistoryEntry = {
      id: `${nowTs}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: nowTs,
      bdInr: { buy: bdBuy, sell: bdSell },
      usdInr: { buy: uiBuy, sell: uiSell },
      usdBdt: { buy: ubBuy, sell: ubSell },
      ...(activeExtraCodes.length > 0 ? { extraRates: extraSnap } : {}),
    };
    setRateHistory((prev) => {
      let nextList: RateHistoryEntry[];
      if (
        prev.length > 0 &&
        isSameRateSnapshot(prev[0], newEntry) &&
        isSameCalendarDay(prev[0].timestamp, nowTs)
      ) {
        nextList = [{ ...prev[0], timestamp: nowTs }, ...prev.slice(1)];
      } else {
        nextList = [newEntry, ...prev].slice(0, MAX_RATE_HISTORY_ITEMS);
      }
      saveRateHistory(nextList);
      return nextList;
    });

    const focusSide =
      document.activeElement === toRef.current
        ? 'to'
        : document.activeElement === fromRef.current
          ? 'from'
          : lastEdited;

    recalculate(fromCode, toCode, nextRates, rateMode, focusSide, fromInput, toInput);
  };

  const handleApplyRateHistory = (entry: RateHistoryEntry) => {
    const nowIso = new Date().toISOString();
    const nextExtra = { ...rates.extraBdtRates };
    if (entry.extraRates) {
      for (const code of EXTRA_CODES) {
        const snap = entry.extraRates[code];
        if (snap) {
          nextExtra[code] = { buy: snap.buy, sell: snap.sell, updatedAt: nowIso };
        }
      }
    }

    const nextRates: RatesState = {
      bdInr: { buy: entry.bdInr.buy, sell: entry.bdInr.sell, updatedAt: nowIso },
      usdInr: { buy: entry.usdInr.buy, sell: entry.usdInr.sell, updatedAt: nowIso },
      usdBdt: { buy: entry.usdBdt.buy, sell: entry.usdBdt.sell, updatedAt: nowIso },
      extraBdtRates: nextExtra,
    };

    setRates(nextRates);
    saveRatesState(nextRates);
    setBdInrBuyInput(String(entry.bdInr.buy));
    setBdInrSellInput(String(entry.bdInr.sell));
    setUsdInrBuyInput(String(entry.usdInr.buy));
    setUsdInrSellInput(String(entry.usdInr.sell));
    setUsdBdtBuyInput(String(entry.usdBdt.buy));
    setUsdBdtSellInput(String(entry.usdBdt.sell));
    if (entry.extraRates) {
      setExtraDrafts((prev) => {
        const updated = { ...prev };
        for (const code of EXTRA_CODES) {
          const snap = entry.extraRates?.[code];
          if (snap) {
            updated[code] = { buy: String(snap.buy), sell: String(snap.sell) };
          }
        }
        return updated;
      });
    }
    setStatus({ text: 'হিস্টোরি থেকে রেট প্রয়োগ হয়েছে', isError: false });
    recalculate(fromCode, toCode, nextRates, rateMode, lastEdited, fromInput, toInput);
  };

  // Active multiplier & profit calculations
  const buyMult = getExchangeMultiplier(fromCode, toCode, rates, 'buy');
  const sellMult = getExchangeMultiplier(fromCode, toCode, rates, 'sell');
  const activeMult = rateMode === 'buy' ? buyMult : sellMult;
  const parsedFrom = parseNum(fromInput);
  const parsedTo = parseNum(toInput);
  const hasTransaction =
    (lastEdited === 'from' && !Number.isNaN(parsedFrom) && parsedFrom > 0) ||
    (lastEdited === 'to' && !Number.isNaN(parsedTo) && parsedTo > 0);

  const effectiveFromAmt = hasTransaction
    ? lastEdited === 'from'
      ? parsedFrom
      : parsedTo / activeMult
    : 1;
  const effectiveToAmt = hasTransaction
    ? lastEdited === 'to'
      ? parsedTo
      : parsedFrom * activeMult
    : activeMult;

  const profitInfo = computePairProfit(
    fromCode,
    toCode,
    effectiveFromAmt,
    effectiveToAmt,
    rates
  );

  const sellPreviewValue = hasTransaction
    ? lastEdited === 'from'
      ? parsedFrom * sellMult
      : parsedTo / sellMult
    : 0;
  const sellPreviewCopyText = hasTransaction ? fmt(sellPreviewValue, 4).replace(/,/g, '') : '';
  const sellPreviewDisplay = hasTransaction ? fmt(sellPreviewValue, 4) : '0';
  const sellPreviewCurrency = lastEdited === 'from' ? toCurrency : fromCurrency;
  const sellSourceCurrency = lastEdited === 'from' ? fromCurrency : toCurrency;
  const sellSourceAmountDisplay = hasTransaction
    ? fmt(lastEdited === 'from' ? parsedFrom : parsedTo, 4)
    : '0';
  const unitScaleLabelBn = unitScale === 100 ? '১০০' : '১';
  const unitScaleDecimals = unitScale === 100 ? 2 : 4;
  const sellPreviewUnitRateText =
    lastEdited === 'from'
      ? `${unitScaleLabelBn} ${fromCode} = ${bnNum(sellMult * unitScale, unitScaleDecimals)} ${toCode}`
      : `${unitScaleLabelBn} ${toCode} = ${bnNum((1 / sellMult) * unitScale, unitScaleDecimals)} ${fromCode}`;

  const handleToggleUnitScale = () => {
    setUnitScale((prev) => {
      const next = prev === 1 ? 100 : 1;
      try {
        localStorage.setItem(UNIT_SCALE_STORAGE_KEY, String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      if (shareTimerRef.current !== null) {
        window.clearTimeout(shareTimerRef.current);
      }
      if (voiceNoticeTimerRef.current !== null) {
        window.clearTimeout(voiceNoticeTimerRef.current);
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  const showVoiceNotice = (text: string, isError: boolean, durationMs = 4200) => {
    if (voiceNoticeTimerRef.current !== null) {
      window.clearTimeout(voiceNoticeTimerRef.current);
    }
    setVoiceNotice({ text, isError });
    voiceNoticeTimerRef.current = window.setTimeout(() => {
      setVoiceNotice(null);
      voiceNoticeTimerRef.current = null;
    }, durationMs);
  };

  const stopVoiceInput = () => {
    if (recognitionRef.current) {
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      rec.onstart = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.stop();
      } catch {
        // ignore
      }
    }
    setVoiceSide(null);
    setVoiceTranscript('');
  };

  const handleToggleVoice = (side: 'from' | 'to', langOverride?: VoiceLang) => {
    if (voiceNoticeTimerRef.current !== null) {
      window.clearTimeout(voiceNoticeTimerRef.current);
      voiceNoticeTimerRef.current = null;
    }

    if (voiceSide === side && !langOverride) {
      stopVoiceInput();
      return;
    }

    if (recognitionRef.current) {
      const prevRec = recognitionRef.current;
      recognitionRef.current = null;
      prevRec.onstart = null;
      prevRec.onresult = null;
      prevRec.onerror = null;
      prevRec.onend = null;
      try {
        prevRec.abort();
      } catch {
        // ignore
      }
    }

    const RecognitionCtor = getSpeechRecognitionConstructor();
    if (!RecognitionCtor) {
      setVoiceSide(null);
      showVoiceNotice(
        'এই ব্রাউজারে ভয়েস ইনপুট সমর্থিত নয়। অনুগ্রহ করে Chrome বা Edge ব্যবহার করুন।',
        true,
        5000
      );
      return;
    }

    const activeLang = langOverride ?? voiceLang;
    const recognition = new RecognitionCtor();
    recognition.lang = activeLang;
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 3;
    recognitionRef.current = recognition;

    recognition.onstart = () => {
      if (recognitionRef.current !== recognition) return;
      setVoiceSide(side);
      setVoiceTranscript('');
      setVoiceNotice(null);
    };

    recognition.onresult = (event) => {
      if (recognitionRef.current !== recognition) return;
      let latestTranscript = '';
      let isFinalResult = false;
      const finalAlternatives: string[] = [];

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.length > 0) {
          latestTranscript = result[0].transcript;
        }
        if (result.isFinal) {
          isFinalResult = true;
          for (let j = 0; j < result.length; j++) {
            finalAlternatives.push(result[j].transcript);
          }
        }
      }

      setVoiceTranscript(latestTranscript.trim());

      if (isFinalResult) {
        let parsedAmount: string | null = null;
        let matchedTranscript = latestTranscript.trim();

        for (const alt of finalAlternatives) {
          const candidate = parseSpokenAmount(alt);
          if (candidate !== null) {
            parsedAmount = candidate;
            matchedTranscript = alt.trim();
            break;
          }
        }

        if (parsedAmount !== null) {
          voiceApplyRef.current[side](parsedAmount);
          const targetMeta = side === 'from' ? fromCurrency : toCurrency;
          showVoiceNotice(
            `শোনা হয়েছে: "${matchedTranscript}" → ${parsedAmount} ${targetMeta.code}`,
            false,
            3800
          );
          stopVoiceInput();
        } else {
          showVoiceNotice(
            `"${matchedTranscript || '...'}" থেকে সংখ্যা বোঝা যায়নি। যেমন: "৫০০" বা "এক হাজার" বলুন।`,
            true,
            4500
          );
          stopVoiceInput();
        }
      }
    };

    recognition.onerror = (event) => {
      if (recognitionRef.current !== recognition) return;
      const msg = mapSpeechErrorMessage(event.error);
      recognitionRef.current = null;
      setVoiceSide(null);
      setVoiceTranscript('');
      if (msg) {
        showVoiceNotice(msg, true, 4800);
      }
    };

    recognition.onend = () => {
      if (recognitionRef.current !== recognition) return;
      recognitionRef.current = null;
      setVoiceSide(null);
      setVoiceTranscript('');
    };

    try {
      setVoiceSide(side);
      setVoiceTranscript('');
      setVoiceNotice(null);
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setVoiceSide(null);
      showVoiceNotice('ভয়েস ইনপুট চালু করা যায়নি। আবার চেষ্টা করুন।', true, 4500);
    }
  };

  const handleVoiceLangChange = (nextLang: VoiceLang) => {
    setVoiceLang(nextLang);
    if (voiceSide !== null) {
      handleToggleVoice(voiceSide, nextLang);
    }
  };

  const handleCopyAmount = async (
    side: 'from' | 'to' | 'sellPreview' | 'share',
    rawValue: string
  ) => {
    const trimmed = rawValue.trim();
    if (!trimmed) return;

    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(trimmed);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = trimmed;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        copied = document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      setCopiedSide(side);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedSide(null);
        copyTimerRef.current = null;
      }, 1800);
    }
  };

  const handleShareConversion = async () => {
    const shareText = `${fmt(effectiveFromAmt, 4)} ${fromCode} is ${fmt(effectiveToAmt, 4)} ${toCode}`;
    const shareData: ShareData = {
      title: 'কারেন্সি কনভার্টার',
      text: shareText,
    };

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share(shareData);
        setShareState('shared');
        if (shareTimerRef.current !== null) {
          window.clearTimeout(shareTimerRef.current);
        }
        shareTimerRef.current = window.setTimeout(() => {
          setShareState('idle');
          shareTimerRef.current = null;
        }, 2000);
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
      }
    }

    await handleCopyAmount('share', shareText);
  };

  const liveTimeStr = now.toLocaleTimeString('bn-BD', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });

  const liveDateStr = now.toLocaleDateString('bn-BD', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const compactDateStr = now.toLocaleDateString('bn-BD', {
    day: 'numeric',
    month: 'short',
  });

  const latestUpdate = rates.bdInr.updatedAt || rates.usdInr.updatedAt || rates.usdBdt.updatedAt;
  const updatedLabel = latestUpdate
    ? 'সর্বশেষ আপডেট: ' +
      new Date(latestUpdate).toLocaleString('bn-BD', {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : 'ডিফল্ট রেট ব্যবহার হচ্ছে';

  const pairIsBdInr =
    (fromCode === 'BDT' && toCode === 'INR') || (fromCode === 'INR' && toCode === 'BDT');
  const pairIsUsdInr =
    (fromCode === 'USD' && toCode === 'INR') || (fromCode === 'INR' && toCode === 'USD');
  const pairIsUsdBdt =
    (fromCode === 'USD' && toCode === 'BDT') || (fromCode === 'BDT' && toCode === 'USD');

  return (
    <div className="relative min-h-screen overflow-x-clip bg-gradient-to-br from-[#e7f3ec] via-[#eef3f7] to-[#f6efe6] text-[#111c16] transition-colors dark:from-[#07110d] dark:via-[#0a1316] dark:to-[#13100b] dark:text-[#ecf3ef]">
      {/* Ambient Blurred Orbs for Glassmorphism Depth */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-24 -left-20 h-72 w-72 rounded-full bg-[#10b981]/25 blur-3xl dark:bg-[#10b981]/15" />
        <div className="absolute top-1/3 -right-24 h-80 w-80 rounded-full bg-[#f59e0b]/20 blur-3xl dark:bg-[#f59e0b]/10" />
        <div className="absolute -bottom-24 left-1/4 h-72 w-72 rounded-full bg-[#0ea5e9]/15 blur-3xl dark:bg-[#38bdf8]/10" />
      </div>

      {/* Top Bar: Clean Executive Glass Title Bar */}
      <header className="fixed top-0 right-0 left-0 z-50 rounded-none border-b border-emerald-200/30 shadow-[0_10px_30px_rgba(4,61,46,0.2)] transition-shadow duration-500 ease-in-out dark:border-teal-300/30 dark:shadow-[0_12px_36px_rgba(13,148,136,0.28)]">
        <div className="relative overflow-x-clip rounded-none bg-gradient-to-r from-[#043d2e] via-[#065f46] to-[#0a3c4a] text-white backdrop-blur-xl">
          {/* Dark-mode inner header gradient crossfade layer */}
          <div
            className={`pointer-events-none absolute inset-0 bg-gradient-to-r from-[#093d42] via-[#0f766e] to-[#1e40af] transition-opacity duration-500 ease-in-out motion-reduce:transition-none ${
              isDark ? 'opacity-100' : 'opacity-0'
            }`}
            aria-hidden="true"
          />

          {/* Soft Ambient Radial Glow */}
          <div
            className={`pointer-events-none absolute inset-0 transition-opacity duration-500 motion-reduce:transition-none ${
              isDark
                ? 'bg-[radial-gradient(ellipse_at_15%_50%,rgba(45,212,191,0.28),transparent_55%),radial-gradient(ellipse_at_85%_45%,rgba(96,165,250,0.26),transparent_50%)]'
                : 'bg-[radial-gradient(ellipse_at_18%_50%,rgba(52,211,153,0.18),transparent_55%),radial-gradient(ellipse_at_85%_45%,rgba(56,189,248,0.14),transparent_50%)]'
            }`}
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-emerald-200/45 to-transparent dark:via-teal-300/55"
            aria-hidden="true"
          />

          <div className="relative z-10 mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-1.5 sm:gap-4 sm:px-6 sm:py-2">
            {/* Left Logo / Avatar Upload + Main Title */}
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3.5">
              <div className="relative flex items-center">
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarFileChange}
                  className="sr-only"
                  aria-label="প্রোফাইল পিকচার আপলোড করুন"
                />
                <button
                  ref={avatarButtonRef}
                  type="button"
                  onClick={() => {
                    if (avatarUrl) {
                      setAvatarMenuOpen((prev) => !prev);
                    } else {
                      avatarInputRef.current?.click();
                    }
                  }}
                  title={avatarUrl ? 'প্রোফাইল ছবি পরিবর্তন বা মুছুন' : 'প্রোফাইল ছবি আপলোড করুন'}
                  aria-label={avatarUrl ? 'প্রোফাইল ছবি মেনু খুলুন' : 'লোগো বা প্রোফাইল ছবি আপলোড করুন'}
                  className={`group relative flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-white/30 shadow-sm transition-all duration-300 hover:brightness-105 active:scale-95 sm:h-11 sm:w-11 dark:border-white/15 ${
                    avatarUrl
                      ? 'bg-[#064e3b]'
                      : 'bg-white/95 text-[#059669] dark:bg-[#0f241c] dark:text-[#34d399]'
                  }`}
                >
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt="প্রোফাইল ছবি"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Camera
                      className="h-4.5 w-4.5 transition-transform duration-300 group-hover:scale-110"
                      aria-hidden="true"
                    />
                  )}
                </button>

                {/* Frosted Popover Menu for Uploaded Profile Picture */}
                {avatarMenuOpen && avatarUrl && (
                  <div
                    ref={avatarMenuRef}
                    className="absolute top-full left-0 z-50 mt-2 w-48 overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 p-1.5 shadow-[0_14px_34px_rgba(6,78,59,0.22)] backdrop-blur-xl dark:border-white/15 dark:bg-[#101c17]/95 dark:shadow-[0_14px_34px_rgba(0,0,0,0.5)]"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setAvatarMenuOpen(false);
                        avatarInputRef.current?.click();
                      }}
                      className="flex min-h-[40px] w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-1.5 text-left text-xs font-semibold text-[#064e3b] transition-colors hover:bg-emerald-50 dark:text-[#ecf3ef] dark:hover:bg-white/10"
                    >
                      <Upload className="h-3.5 w-3.5 text-[#059669] dark:text-[#34d399]" aria-hidden="true" />
                      <span>নতুন ছবি আপলোড</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRemoveAvatar}
                      className="flex min-h-[40px] w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-1.5 text-left text-xs font-semibold text-[#dc2626] transition-colors hover:bg-rose-50 dark:text-[#f87171] dark:hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>ছবি মুছে ফেলুন</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="flex min-w-0 items-center gap-2 py-1">
                <h1 className="truncate bg-gradient-to-r from-white via-emerald-50 to-teal-100 bg-clip-text text-[17px] font-extrabold tracking-tight whitespace-nowrap text-transparent drop-shadow-[0_2px_6px_rgba(0,0,0,0.22)] sm:text-2xl lg:text-[1.6rem]">
                  কারেন্সি কনভার্টার
                </h1>
                {!isOnline && (
                  <span
                    role="status"
                    aria-live="polite"
                    title="ইন্টারনেট সংযোগ নেই — অফলাইন মোডে আগের সেভ করা রেট ব্যবহৃত হচ্ছে"
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-300/60 bg-amber-500/25 px-2 py-0.5 text-[11px] font-bold text-[#fde68a] backdrop-blur-sm"
                  >
                    <WifiOff className="h-3 w-3" aria-hidden="true" />
                    <span>অফলাইন</span>
                  </span>
                )}
              </div>
            </div>

            {/* Right Same-Line Live Date/Time + Single Theme Toggle */}
            <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
              <div
                className="flex items-center gap-1.5 rounded-xl border border-white/20 bg-black/20 px-2.5 py-1.5 backdrop-blur-md transition-colors duration-500 ease-in-out whitespace-nowrap tabular-nums sm:gap-2 sm:px-3 dark:border-white/12 dark:bg-black/35"
                aria-live="off"
              >
                <span className="text-[11px] font-semibold text-emerald-100 sm:hidden">
                  {compactDateStr}
                </span>
                <span className="hidden text-xs font-medium text-emerald-100/95 md:inline lg:text-sm">
                  {liveDateStr}
                </span>
                <span className="text-amber-300/80" aria-hidden="true">
                  ·
                </span>
                <span className="text-[11px] font-bold tracking-tight text-[#fde68a] transition-colors duration-500 ease-in-out sm:text-sm lg:text-base dark:text-[#34d399]">
                  {liveTimeStr}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setIsDark((prev) => !prev)}
                aria-pressed={isDark}
                aria-label={isDark ? 'লাইট মোড চালু করুন' : 'ডার্ক মোড চালু করুন'}
                title={isDark ? 'লাইট মোডে পরিবর্তন করুন' : 'ডার্ক মোডে পরিবর্তন করুন'}
                className="relative inline-flex min-h-[38px] shrink-0 cursor-pointer items-center overflow-hidden rounded-xl border border-white/20 bg-black/20 p-1 text-xs font-semibold whitespace-nowrap backdrop-blur-md transition-all duration-300 hover:border-white/35 active:scale-95 dark:border-white/15 dark:bg-black/35"
              >
                <span
                  className={`relative z-10 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 transition-all duration-300 motion-reduce:transition-none ${
                    isDark
                      ? 'bg-gradient-to-br from-[#34d399] to-[#10b981] text-[#042116] shadow-xs'
                      : 'bg-gradient-to-br from-white to-emerald-50 text-[#064e3b] shadow-xs'
                  }`}
                >
                  <span className="relative h-3.5 w-3.5">
                    <Sun
                      className={`absolute inset-0 h-3.5 w-3.5 transition-all duration-500 ease-out motion-reduce:transition-none ${
                        !isDark ? 'rotate-0 scale-100 opacity-100' : '-rotate-90 scale-75 opacity-0'
                      }`}
                      aria-hidden="true"
                    />
                    <Moon
                      className={`absolute inset-0 h-3.5 w-3.5 transition-all duration-500 ease-out motion-reduce:transition-none ${
                        isDark ? 'rotate-0 scale-100 opacity-100' : 'rotate-90 scale-75 opacity-0'
                      }`}
                      aria-hidden="true"
                    />
                  </span>
                  <span className="hidden md:inline">
                    {isDark ? 'ডার্ক' : 'লাইট'}
                  </span>
                </span>
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-4 pt-[72px] pb-24 sm:px-6 sm:pt-[86px] lg:pt-[92px] lg:pb-12">
        {inAppReminder && (
          <div
            role="status"
            aria-live="polite"
            className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400/55 bg-white/90 px-4 py-3 text-[#0f172a] shadow-[0_10px_28px_rgba(6,78,59,0.14)] backdrop-blur-xl dark:border-emerald-400/35 dark:bg-[#0e2018]/92 dark:text-[#ecf3ef]"
          >
            <div className="flex min-w-0 flex-1 items-start gap-2.5">
              <span
                className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-[#047857] dark:bg-emerald-400/20 dark:text-[#34d399]"
                aria-hidden="true"
              >
                <BellRing className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 text-xs font-extrabold text-[#064e3b] sm:text-sm dark:text-[#6ee7b7]">
                  <span>{inAppReminder.title}</span>
                  <span className="text-[11px] font-semibold text-[#64748b] tabular-nums dark:text-[#94a89d]">
                    ({inAppReminder.triggeredAt})
                  </span>
                </div>
                <p className="mt-0.5 text-xs font-medium text-[#334155] tabular-nums dark:text-[#cbd5e1]">
                  {inAppReminder.body}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  scrollToSection('rate', 'section-rate');
                  setInAppReminder(null);
                }}
                className="min-h-[36px] cursor-pointer rounded-xl bg-[#059669] px-3 py-1.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#047857] active:scale-95 dark:bg-[#34d399] dark:text-[#042116] dark:hover:bg-[#10b981]"
              >
                রেট দেখুন
              </button>
              <button
                type="button"
                onClick={() => setInAppReminder(null)}
                aria-label="রিমাইন্ডার বন্ধ করুন"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-slate-200 text-[#475569] transition-colors hover:bg-slate-100 dark:border-white/15 dark:text-[#cbd5e1] dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 sm:gap-6 lg:grid-cols-12 lg:items-start">
          {/* Primary Column: Buy/Sell Buttons + Converter + Rate Card + Profit Card */}
          <div className="space-y-4 lg:col-span-7">
            {/* Elevated Sculpted Glass Buy & Sell Rate Toggle Buttons */}
            <div
              role="group"
              aria-label="হিসাবের রেট নির্বাচন করুন"
              className="grid grid-cols-2 gap-2 rounded-3xl border border-white/75 bg-white/70 p-2 shadow-[0_14px_36px_rgba(6,78,59,0.08),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-2xl sm:gap-2.5 dark:border-white/12 dark:bg-[#0d1815]/90 dark:shadow-[0_16px_38px_rgba(0,0,0,0.45)]"
            >
              <button
                type="button"
                onClick={() => handleModeSwitch('buy')}
                aria-pressed={rateMode === 'buy'}
                className={`group relative flex min-h-[68px] cursor-pointer items-center gap-2.5 overflow-hidden rounded-2xl border px-3 py-2.5 text-left transition-all duration-150 active:translate-y-[2px] active:scale-[0.985] sm:gap-3 sm:px-4 ${
                  rateMode === 'buy'
                    ? 'border-cyan-200/80 border-b-[#0e7490] bg-gradient-to-br from-[#0284c7] via-[#0d9488] to-[#0f766e] text-white shadow-[0_4px_0_#0e7490,0_12px_26px_rgba(13,148,136,0.34),inset_0_1.5px_0_rgba(255,255,255,0.42)] active:shadow-[0_1px_0_#0e7490] dark:border-teal-200/70 dark:border-b-[#0f766e] dark:from-[#38bdf8] dark:via-[#2dd4bf] dark:to-[#14b8a6] dark:text-[#04242b] dark:shadow-[0_4px_0_#0f766e,0_12px_26px_rgba(45,212,191,0.28),inset_0_1.5px_0_rgba(255,255,255,0.55)]'
                    : 'border-teal-200/90 border-b-teal-300/90 bg-gradient-to-b from-sky-50/95 via-teal-50/90 to-teal-100/80 text-[#0f5257] shadow-[0_3px_0_rgba(13,148,136,0.13),0_5px_14px_rgba(14,116,144,0.06),inset_0_1.5px_0_rgba(255,255,255,0.95)] hover:-translate-y-[1px] hover:border-teal-400 hover:via-teal-100/80 hover:to-teal-200/70 hover:shadow-[0_4px_0_rgba(13,148,136,0.18),0_8px_18px_rgba(13,148,136,0.12)] active:shadow-none dark:border-teal-400/25 dark:border-b-black/75 dark:from-[#102b33] dark:via-[#0d2429] dark:to-[#0a1c20] dark:text-[#99f6e4] dark:shadow-[0_3px_0_rgba(0,0,0,0.55),inset_0_1px_0_rgba(45,212,191,0.16)] dark:hover:from-[#143742] dark:hover:via-[#102e34] dark:hover:to-[#0d2429]'
                }`}
              >
                {rateMode === 'buy' && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-6 -right-6 h-20 w-20 rounded-full bg-white/25 blur-md dark:bg-white/35"
                  />
                )}

                <span
                  className={`relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-transform duration-150 group-hover:scale-105 sm:h-10 sm:w-10 ${
                    rateMode === 'buy'
                      ? 'border-white/80 bg-white/95 text-[#0f766e] shadow-[0_2px_6px_rgba(14,116,144,0.25),inset_0_1px_0_rgba(255,255,255,1)] dark:border-teal-950/20 dark:bg-[#04242b] dark:text-[#2dd4bf]'
                      : 'border-teal-400/45 bg-gradient-to-br from-[#0284c7] to-[#0d9488] text-white shadow-[0_2px_6px_rgba(13,148,136,0.25),inset_0_1px_0_rgba(255,255,255,0.35)] dark:border-teal-400/30 dark:from-teal-500/30 dark:to-cyan-500/20 dark:text-[#5eead4] dark:shadow-none'
                  }`}
                  aria-hidden="true"
                >
                  <ArrowDownLeft className="h-4 w-4 sm:h-5 sm:w-5" />
                </span>

                <span className="relative z-10 min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-1.5">
                    <span className="truncate text-sm font-extrabold tracking-tight sm:text-base">
                      কেনা রেট
                    </span>
                    {rateMode === 'buy' && (
                      <span
                        aria-hidden="true"
                        className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-lg bg-white/25 text-white shadow-2xs dark:bg-[#04242b]/15 dark:text-[#04242b]"
                      >
                        <Check className="h-3 w-3 stroke-[2.75]" />
                      </span>
                    )}
                  </span>
                  <span
                    className={`mt-0.5 block truncate text-[11px] font-semibold tabular-nums ${
                      rateMode === 'buy'
                        ? 'text-cyan-50 dark:text-[#05333c]'
                        : 'text-[#0f766e] dark:text-[#a5f3fc]'
                    }`}
                  >
                    {unitScaleLabelBn} {fromCode} = {bnNum(buyMult * unitScale, 2)} {toCode}
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleModeSwitch('sell')}
                aria-pressed={rateMode === 'sell'}
                className={`group relative flex min-h-[68px] cursor-pointer items-center gap-2.5 overflow-hidden rounded-2xl border px-3 py-2.5 text-left transition-all duration-150 active:translate-y-[2px] active:scale-[0.985] sm:gap-3 sm:px-4 ${
                  rateMode === 'sell'
                    ? 'border-orange-200/85 border-b-[#9a3412] bg-gradient-to-br from-[#fb923c] via-[#ea580c] to-[#c2410c] text-white shadow-[0_4px_0_#9a3412,0_12px_26px_rgba(234,88,12,0.34),inset_0_1.5px_0_rgba(255,255,255,0.42)] active:shadow-[0_1px_0_#9a3412] dark:border-orange-200/70 dark:border-b-[#9a3412] dark:from-[#fed7aa] dark:via-[#fb923c] dark:to-[#ea580c] dark:text-[#2c1003] dark:shadow-[0_4px_0_#9a3412,0_12px_26px_rgba(251,146,60,0.28),inset_0_1.5px_0_rgba(255,255,255,0.55)]'
                    : 'border-orange-200/90 border-b-orange-300/90 bg-gradient-to-b from-orange-50/95 via-amber-50/85 to-orange-100/80 text-[#9a3412] shadow-[0_3px_0_rgba(194,65,12,0.13),0_5px_14px_rgba(194,65,12,0.06),inset_0_1.5px_0_rgba(255,255,255,0.95)] hover:-translate-y-[1px] hover:border-orange-400 hover:via-orange-100/75 hover:to-orange-200/70 hover:shadow-[0_4px_0_rgba(194,65,12,0.18),0_8px_18px_rgba(234,88,12,0.12)] active:shadow-none dark:border-orange-400/25 dark:border-b-black/75 dark:from-[#2e180c] dark:via-[#26140a] dark:to-[#1d0f07] dark:text-[#fed7aa] dark:shadow-[0_3px_0_rgba(0,0,0,0.55),inset_0_1px_0_rgba(251,146,60,0.16)] dark:hover:from-[#3a1e0f] dark:hover:via-[#2e180c] dark:hover:to-[#241209]'
                }`}
              >
                {rateMode === 'sell' && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-6 -right-6 h-20 w-20 rounded-full bg-white/25 blur-md dark:bg-white/35"
                  />
                )}

                <span
                  className={`relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-transform duration-150 group-hover:scale-105 sm:h-10 sm:w-10 ${
                    rateMode === 'sell'
                      ? 'border-white/80 bg-white/95 text-[#ea580c] shadow-[0_2px_6px_rgba(194,65,12,0.25),inset_0_1px_0_rgba(255,255,255,1)] dark:border-orange-950/20 dark:bg-[#2c1003] dark:text-[#fb923c]'
                      : 'border-orange-400/45 bg-gradient-to-br from-[#f97316] to-[#ea580c] text-white shadow-[0_2px_6px_rgba(234,88,12,0.25),inset_0_1px_0_rgba(255,255,255,0.35)] dark:border-orange-400/30 dark:from-orange-500/30 dark:to-amber-500/20 dark:text-[#fdba74] dark:shadow-none'
                  }`}
                  aria-hidden="true"
                >
                  <ArrowUpRight className="h-4 w-4 sm:h-5 sm:w-5" />
                </span>

                <span className="relative z-10 min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-1.5">
                    <span className="truncate text-sm font-extrabold tracking-tight sm:text-base">
                      বিক্রি রেট
                    </span>
                    {rateMode === 'sell' && (
                      <span
                        aria-hidden="true"
                        className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-lg bg-white/25 text-white shadow-2xs dark:bg-[#2c1003]/15 dark:text-[#2c1003]"
                      >
                        <Check className="h-3 w-3 stroke-[2.75]" />
                      </span>
                    )}
                  </span>
                  <span
                    className={`mt-0.5 block truncate text-[11px] font-semibold tabular-nums ${
                      rateMode === 'sell'
                        ? 'text-orange-50 dark:text-[#3d1706]'
                        : 'text-[#c2410c] dark:text-[#fdba74]'
                    }`}
                  >
                    {unitScaleLabelBn} {fromCode} = {bnNum(sellMult * unitScale, 2)} {toCode}
                  </span>
                </span>
              </button>
            </div>

            {/* Frosted Glass Currency Converter Inputs & Sell Rate Preview */}
            <section
              id="section-conv"
              aria-label="মুদ্রা রূপান্তর"
              className="scroll-mt-20 overflow-hidden rounded-3xl border border-emerald-950/10 bg-white/75 shadow-[0_12px_36px_rgba(6,78,59,0.07)] backdrop-blur-xl sm:scroll-mt-24 dark:border-white/12 dark:bg-[#101c17]/75 dark:shadow-[0_14px_38px_rgba(0,0,0,0.4)]"
            >
              <div className="p-4 sm:p-6">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold tracking-tight text-[#064e3b] sm:text-sm dark:text-[#6ee7b7]">
                      মুদ্রা রূপান্তর
                    </span>
                    {!isOnline ? (
                      <span
                        role="status"
                        title="ইন্টারনেট সংযোগ নেই — মার্কেট রেট আপডেট হচ্ছে না"
                        className="inline-flex items-center gap-1 rounded-md border border-amber-400/65 bg-amber-500/15 px-2 py-0.5 text-[11px] font-extrabold text-[#b45309] dark:border-amber-400/40 dark:bg-amber-400/20 dark:text-[#fcd34d]"
                      >
                        <WifiOff className="h-3 w-3" aria-hidden="true" />
                        <span>অফলাইন</span>
                      </span>
                    ) : (
                      isLiveMarketActive && (
                        <span
                          title={`লাইভ মার্কেট সিঙ্ক: ${formatSyncTimeBn(marketSyncSettings.lastSyncedAt!)}`}
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-400/60 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-extrabold tracking-wide text-[#047857] tabular-nums dark:border-emerald-400/40 dark:bg-emerald-400/20 dark:text-[#6ee7b7]"
                        >
                          <Radio className="h-3 w-3" aria-hidden="true" />
                          <span>Live</span>
                        </span>
                      )
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setVoiceTipsOpen(true)}
                    aria-haspopup="dialog"
                    aria-expanded={voiceTipsOpen}
                    aria-controls="voice-tips-dialog"
                    className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-300/80 bg-white/80 px-2.5 py-1 text-xs font-bold text-[#047857] shadow-2xs transition-colors hover:border-emerald-400 hover:bg-emerald-50 active:scale-95 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-[#6ee7b7] dark:hover:bg-emerald-500/25"
                  >
                    <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>ভয়েস টিপস</span>
                  </button>
                </div>

                {(voiceSide !== null || voiceNotice !== null) && (
                  <div
                    role="status"
                    aria-live="polite"
                    className={`mb-3 rounded-2xl border px-3.5 py-2.5 text-xs transition-colors sm:text-sm ${
                      voiceSide !== null
                        ? 'border-emerald-400/75 bg-emerald-50/90 text-[#064e3b] dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-[#d1fae5]'
                        : voiceNotice?.isError
                          ? 'border-rose-300/80 bg-rose-50/90 text-[#be123c] dark:border-rose-400/35 dark:bg-rose-500/15 dark:text-[#fda4af]'
                          : 'border-emerald-300/80 bg-emerald-50/85 text-[#065f46] dark:border-emerald-400/35 dark:bg-emerald-500/12 dark:text-[#6ee7b7]'
                    }`}
                  >
                    {voiceSide !== null ? (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 font-bold">
                            <Mic className="h-3.5 w-3.5 shrink-0 text-[#059669] dark:text-[#34d399]" aria-hidden="true" />
                            <span>
                              শুনছি ({voiceSide === 'from' ? fromCurrency.shortBn : toCurrency.shortBn}) — পরিমাণ বলুন
                            </span>
                          </div>
                          <div className="mt-0.5 truncate text-[11px] font-medium opacity-85">
                            {voiceTranscript
                              ? `"${voiceTranscript}"`
                              : voiceLang === 'bn-BD'
                                ? 'যেমন: "৫০০", "১২৫০", বা "এক হাজার"'
                                : 'Example: "500", "1250", or "two hundred"'}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <div
                            role="group"
                            aria-label="ভয়েস ভাষা নির্বাচন"
                            className="flex items-center rounded-lg border border-emerald-300/70 bg-white/80 p-0.5 dark:border-white/15 dark:bg-black/30"
                          >
                            <button
                              type="button"
                              onClick={() => handleVoiceLangChange('bn-BD')}
                              className={`cursor-pointer rounded-md px-2 py-1 text-[11px] font-bold transition-colors ${
                                voiceLang === 'bn-BD'
                                  ? 'bg-[#059669] text-white dark:bg-[#34d399] dark:text-[#042116]'
                                  : 'text-[#475569] hover:text-[#0f172a] dark:text-[#94a89d] dark:hover:text-white'
                              }`}
                            >
                              বাংলা
                            </button>
                            <button
                              type="button"
                              onClick={() => handleVoiceLangChange('en-US')}
                              className={`cursor-pointer rounded-md px-2 py-1 text-[11px] font-bold transition-colors ${
                                voiceLang === 'en-US'
                                  ? 'bg-[#059669] text-white dark:bg-[#34d399] dark:text-[#042116]'
                                  : 'text-[#475569] hover:text-[#0f172a] dark:text-[#94a89d] dark:hover:text-white'
                              }`}
                            >
                              EN
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={stopVoiceInput}
                            className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 rounded-lg border border-rose-400/70 bg-rose-500 px-2.5 py-1 text-[11px] font-bold text-white transition-colors hover:bg-rose-600 active:scale-95"
                          >
                            <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                            <span>বন্ধ</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2 font-semibold">
                        <span>{voiceNotice?.text}</span>
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-3">
                  {/* First Currency Box with Dropdown + Inline Calculator */}
                  <div
                    className={`relative z-10 rounded-2xl border border-emerald-500/35 bg-white/85 px-4 py-3.5 shadow-2xs backdrop-blur-md transition-[border-color,box-shadow,background-color] duration-200 focus-within:border-[#059669] focus-within:ring-3 focus-within:ring-emerald-500/15 dark:border-emerald-400/25 dark:bg-black/30 dark:focus-within:border-[#34d399] dark:focus-within:ring-emerald-400/15 ${
                      swapCount > 0
                        ? swapCount % 2 === 1
                          ? 'swap-slide-top-a'
                          : 'swap-slide-top-b'
                        : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <div className="relative min-w-0">
                          <select
                            id="from-currency"
                            aria-label="প্রথম মুদ্রা নির্বাচন করুন"
                            value={fromCode}
                            onChange={(e) => handleFromCodeChange(e.target.value as CurrencyCode)}
                            className="min-h-[40px] max-w-[180px] cursor-pointer appearance-none truncate rounded-xl border border-emerald-300/85 bg-emerald-50/90 py-1 pr-8 pl-3 text-xs font-bold text-[#064e3b] outline-none transition-colors focus:border-[#059669] sm:max-w-none dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-[#ecf3ef]"
                          >
                            {CURRENCIES.map((c) => (
                              <option
                                key={c.code}
                                value={c.code}
                                className="bg-white text-[#111c16] dark:bg-[#121c17] dark:text-[#ecf3ef]"
                              >
                                {c.nameBn
                                  ? `${c.code} (${c.symbol}) — ${c.nameBn}`
                                  : `${c.code} (${c.symbol})`}
                              </option>
                            ))}
                          </select>
                          <ChevronDown
                            className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#047857] dark:text-[#34d399]"
                            aria-hidden="true"
                          />
                        </div>

                        <button
                          type="button"
                          onClick={() => handleToggleInlineCalc('from')}
                          aria-expanded={openInlineCalc === 'from'}
                          title={`${fromCurrency.shortBn} ঘরের ক্যালকুলেটর খুলুন`}
                          aria-label={`${fromCurrency.nameBn || fromCurrency.code} ঘরের ক্যালকুলেটর খুলুন`}
                          className={`flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border transition-all duration-150 active:translate-y-[1.5px] active:scale-95 ${
                            openInlineCalc === 'from'
                              ? 'border-emerald-300/80 border-b-[#047857] bg-gradient-to-b from-[#34d399] to-[#059669] text-white shadow-[0_2.5px_0_#047857,0_6px_14px_rgba(5,150,105,0.28),inset_0_1px_0_rgba(255,255,255,0.45)] dark:border-emerald-200/60 dark:from-[#6ee7b7] dark:to-[#10b981] dark:text-[#042116]'
                              : 'border-emerald-200/95 border-b-emerald-300/90 bg-gradient-to-b from-white to-emerald-50/90 text-[#047857] shadow-[0_2.5px_0_rgba(5,150,105,0.12),inset_0_1px_0_rgba(255,255,255,0.95)] hover:border-emerald-400 hover:to-emerald-100 dark:border-emerald-400/30 dark:border-b-black/60 dark:bg-gradient-to-b dark:from-emerald-500/22 dark:to-emerald-500/10 dark:text-[#6ee7b7] dark:shadow-[0_2.5px_0_rgba(0,0,0,0.45)] dark:hover:from-emerald-500/30'
                          }`}
                        >
                          <CalcIcon className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5 text-sm font-bold text-[#059669] dark:text-[#34d399]">
                        {rateMode === 'sell' && lastEdited === 'to' && (
                          <span className="hidden text-xs font-bold text-[#b45309] sm:inline dark:text-[#fcd34d]">
                            বিক্রি রেট ·
                          </span>
                        )}
                        <span>{fromCurrency.symbol}</span>
                      </div>
                    </div>

                    <div className="relative mt-2.5">
                      <input
                        ref={fromRef}
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        placeholder="0"
                        aria-label={`${fromCurrency.nameBn || fromCurrency.code} পরিমাণ`}
                        value={fromInput}
                        onChange={(e) => handleFromInputChange(e.target.value)}
                        className={`w-full min-w-0 rounded-xl border border-emerald-300/75 bg-slate-50/60 py-2.5 pr-[5.75rem] pl-3.5 text-3xl font-bold text-[#0f172a] outline-none transition-colors placeholder:text-[#52635a]/40 focus:border-[#059669] focus:bg-white dark:border-emerald-400/25 dark:bg-black/35 dark:text-[#ecf3ef] dark:placeholder:text-[#94a89d]/40 dark:focus:border-[#34d399] tabular-nums sm:text-4xl ${
                          swapCount > 0
                            ? swapCount % 2 === 1
                              ? 'swap-input-pulse-emerald-a'
                              : 'swap-input-pulse-emerald-b'
                            : ''
                        }`}
                      />
                      <div className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleToggleVoice('from')}
                          aria-pressed={voiceSide === 'from'}
                          title={
                            voiceSide === 'from'
                              ? 'ভয়েস ইনপুট বন্ধ করুন'
                              : `${fromCurrency.shortBn} পরিমাণ ভয়েস দিয়ে বলুন`
                          }
                          aria-label={
                            voiceSide === 'from'
                              ? 'প্রথম মুদ্রার ভয়েস ইনপুট বন্ধ করুন'
                              : `${fromCurrency.nameBn || fromCurrency.code} পরিমাণ ভয়েস দিয়ে দিন`
                          }
                          className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border transition-all duration-150 active:translate-y-[1px] active:scale-95 ${
                            voiceSide === 'from'
                              ? 'border-rose-400 border-b-rose-700 bg-gradient-to-b from-rose-500 to-rose-600 text-white shadow-[0_2px_0_#be123c,inset_0_1px_0_rgba(255,255,255,0.3)] hover:from-rose-500 hover:to-rose-700'
                              : 'border-emerald-200/85 border-b-emerald-300/80 bg-gradient-to-b from-white to-emerald-50/60 text-[#047857] shadow-[0_2px_0_rgba(5,150,105,0.08),inset_0_1px_0_rgba(255,255,255,0.95)] hover:border-emerald-400 hover:to-emerald-100/75 dark:border-white/15 dark:border-b-black/50 dark:bg-gradient-to-b dark:from-white/15 dark:to-white/5 dark:text-[#6ee7b7] dark:hover:from-white/22'
                          }`}
                        >
                          {voiceSide === 'from' ? (
                            <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                          ) : (
                            <Mic className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={!fromInput.trim()}
                          onClick={() => handleCopyAmount('from', fromInput)}
                          title={copiedSide === 'from' ? 'কপি হয়েছে' : 'পরিমাণ কপি করুন'}
                          aria-label={copiedSide === 'from' ? 'পরিমাণ কপি হয়েছে' : 'প্রথম পরিমাণ কপি করুন'}
                          className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-all duration-150 ${
                            !fromInput.trim()
                              ? 'cursor-not-allowed border-transparent text-[#52635a]/30 dark:text-[#94a89d]/25'
                              : copiedSide === 'from'
                                ? 'cursor-pointer border-emerald-400 bg-emerald-500/15 text-[#059669] shadow-2xs dark:border-emerald-400/50 dark:bg-emerald-400/20 dark:text-[#34d399]'
                                : 'cursor-pointer border-emerald-200/85 border-b-emerald-300/80 bg-gradient-to-b from-white to-emerald-50/60 text-[#047857] shadow-[0_2px_0_rgba(5,150,105,0.08),inset_0_1px_0_rgba(255,255,255,0.95)] hover:border-emerald-400 hover:to-emerald-100/75 active:translate-y-[1px] active:scale-95 dark:border-white/15 dark:border-b-black/50 dark:bg-gradient-to-b dark:from-white/15 dark:to-white/5 dark:text-[#6ee7b7] dark:hover:from-white/22'
                          }`}
                        >
                          {copiedSide === 'from' ? (
                            <Check className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Copy className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>

                    {openInlineCalc === 'from' && (
                      <InlineBoxCalculator
                        currency={fromCurrency}
                        tone="emerald"
                        initialAmount={fromInput}
                        onApply={(val) => handleFromInputChange(String(val))}
                        onClose={() => setOpenInlineCalc(null)}
                      />
                    )}
                  </div>

                  {/* Swap & Clear Row */}
                  <div className="flex items-center justify-between gap-2.5">
                    <button
                      type="button"
                      onClick={handleSwapCurrencies}
                      className="group inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-2xl border border-emerald-200/95 border-b-emerald-300/90 bg-gradient-to-b from-white via-emerald-50/50 to-amber-50/75 pr-4 pl-2 text-xs font-bold text-[#064e3b] shadow-[0_3px_0_rgba(5,150,105,0.1),0_6px_16px_rgba(6,78,59,0.08),inset_0_1.5px_0_rgba(255,255,255,0.95)] backdrop-blur-md transition-all duration-150 hover:-translate-y-[1px] hover:border-emerald-300 hover:shadow-[0_4px_0_rgba(5,150,105,0.14),0_8px_20px_rgba(6,78,59,0.12)] active:translate-y-[2px] active:scale-[0.98] active:shadow-none sm:text-sm dark:border-emerald-400/30 dark:border-b-black/60 dark:bg-gradient-to-b dark:from-[#163628]/95 dark:via-[#132c21]/95 dark:to-[#11231b]/95 dark:text-[#ecf3ef] dark:shadow-[0_3px_0_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.14)]"
                    >
                      <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#10b981] to-[#d97706] text-white shadow-[0_2px_6px_rgba(5,150,105,0.28),inset_0_1px_0_rgba(255,255,255,0.35)] transition-transform duration-300 ease-out group-hover:scale-105 motion-reduce:transition-none dark:from-[#34d399] dark:to-[#fbbf24] dark:text-[#052014]"
                        style={{ transform: `rotate(${swapCount * 180}deg)` }}
                        aria-hidden="true"
                      >
                        <ArrowUpDown className="h-3.5 w-3.5" />
                      </span>
                      <span className="whitespace-nowrap">অদলবদল করুন</span>
                      <span className="hidden text-[11px] font-semibold text-[#52635a] sm:inline dark:text-[#94a89d]">
                        ({toCode} ⇄ {fromCode})
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setFromInput('');
                        setToInput('');
                        setOpenInlineCalc(null);
                      }}
                      className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-2xl border border-white/95 border-b-slate-300/80 bg-gradient-to-b from-white to-slate-100/85 px-3.5 text-xs font-bold text-[#475569] shadow-[0_3px_0_rgba(15,23,42,0.08),0_5px_12px_rgba(15,23,42,0.04),inset_0_1.5px_0_rgba(255,255,255,1)] backdrop-blur-md transition-all duration-150 hover:-translate-y-[1px] hover:border-rose-200 hover:to-rose-50/80 hover:text-[#dc2626] active:translate-y-[2px] active:scale-[0.98] active:shadow-none dark:border-white/15 dark:border-b-black/60 dark:bg-gradient-to-b dark:from-white/12 dark:to-white/5 dark:text-[#cbd5e1] dark:shadow-[0_3px_0_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.14)] dark:hover:text-[#fda4af]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      পরিষ্কার করুন
                    </button>
                  </div>

                  {/* Second Currency Box with Dropdown + Inline Calculator */}
                  <div
                    className={`relative z-0 rounded-2xl border border-amber-500/35 bg-white/85 px-4 py-3.5 shadow-2xs backdrop-blur-md transition-[border-color,box-shadow,background-color] duration-200 focus-within:border-[#d97706] focus-within:ring-3 focus-within:ring-amber-500/15 dark:border-amber-400/25 dark:bg-black/30 dark:focus-within:border-[#fbbf24] dark:focus-within:ring-amber-400/15 ${
                      swapCount > 0
                        ? swapCount % 2 === 1
                          ? 'swap-slide-bottom-a'
                          : 'swap-slide-bottom-b'
                        : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <div className="relative min-w-0">
                          <select
                            id="to-currency"
                            aria-label="দ্বিতীয় মুদ্রা নির্বাচন করুন"
                            value={toCode}
                            onChange={(e) => handleToCodeChange(e.target.value as CurrencyCode)}
                            className="min-h-[40px] max-w-[180px] cursor-pointer appearance-none truncate rounded-xl border border-amber-300/85 bg-amber-50/90 py-1 pr-8 pl-3 text-xs font-bold text-[#78350f] outline-none transition-colors focus:border-[#d97706] sm:max-w-none dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-[#ecf3ef]"
                          >
                            {CURRENCIES.map((c) => (
                              <option
                                key={c.code}
                                value={c.code}
                                className="bg-white text-[#111c16] dark:bg-[#121c17] dark:text-[#ecf3ef]"
                              >
                                {c.nameBn
                                  ? `${c.code} (${c.symbol}) — ${c.nameBn}`
                                  : `${c.code} (${c.symbol})`}
                              </option>
                            ))}
                          </select>
                          <ChevronDown
                            className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#b45309] dark:text-[#fbbf24]"
                            aria-hidden="true"
                          />
                        </div>

                        <button
                          type="button"
                          onClick={() => handleToggleInlineCalc('to')}
                          aria-expanded={openInlineCalc === 'to'}
                          title={`${toCurrency.shortBn} ঘরের ক্যালকুলেটর খুলুন`}
                          aria-label={`${toCurrency.nameBn || toCurrency.code} ঘরের ক্যালকুলেটর খুলুন`}
                          className={`flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border transition-all duration-150 active:translate-y-[1.5px] active:scale-95 ${
                            openInlineCalc === 'to'
                              ? 'border-amber-300/80 border-b-[#92400e] bg-gradient-to-b from-[#fbbf24] to-[#d97706] text-white shadow-[0_2.5px_0_#92400e,0_6px_14px_rgba(217,119,6,0.28),inset_0_1px_0_rgba(255,255,255,0.45)] dark:border-amber-200/60 dark:from-[#fde68a] dark:to-[#f59e0b] dark:text-[#2b1703]'
                              : 'border-amber-200/95 border-b-amber-300/90 bg-gradient-to-b from-white to-amber-50/90 text-[#b45309] shadow-[0_2.5px_0_rgba(180,83,9,0.12),inset_0_1px_0_rgba(255,255,255,0.95)] hover:border-amber-400 hover:to-amber-100 dark:border-amber-400/30 dark:border-b-black/60 dark:bg-gradient-to-b dark:from-amber-500/22 dark:to-amber-500/10 dark:text-[#fcd34d] dark:shadow-[0_2.5px_0_rgba(0,0,0,0.45)] dark:hover:from-amber-500/30'
                          }`}
                        >
                          <CalcIcon className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5 text-sm font-bold text-[#d97706] dark:text-[#fbbf24]">
                        {rateMode === 'sell' && lastEdited === 'from' && (
                          <span className="hidden text-xs font-bold text-[#b45309] sm:inline dark:text-[#fcd34d]">
                            বিক্রি রেট ·
                          </span>
                        )}
                        <span>{toCurrency.symbol}</span>
                      </div>
                    </div>

                    <div className="relative mt-2.5">
                      <input
                        ref={toRef}
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        placeholder="0"
                        aria-label={`${toCurrency.nameBn || toCurrency.code} পরিমাণ`}
                        value={toInput}
                        onChange={(e) => handleToInputChange(e.target.value)}
                        className={`w-full min-w-0 rounded-xl border border-amber-300/75 bg-slate-50/60 py-2.5 pr-[5.75rem] pl-3.5 text-3xl font-bold text-[#0f172a] outline-none transition-colors placeholder:text-[#52635a]/40 focus:border-[#d97706] focus:bg-white dark:border-amber-400/25 dark:bg-black/35 dark:text-[#ecf3ef] dark:placeholder:text-[#94a89d]/40 dark:focus:border-[#fbbf24] tabular-nums sm:text-4xl ${
                          swapCount > 0
                            ? swapCount % 2 === 1
                              ? 'swap-input-pulse-amber-a'
                              : 'swap-input-pulse-amber-b'
                            : ''
                        }`}
                      />
                      <div className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleToggleVoice('to')}
                          aria-pressed={voiceSide === 'to'}
                          title={
                            voiceSide === 'to'
                              ? 'ভয়েস ইনপুট বন্ধ করুন'
                              : `${toCurrency.shortBn} পরিমাণ ভয়েস দিয়ে বলুন`
                          }
                          aria-label={
                            voiceSide === 'to'
                              ? 'দ্বিতীয় মুদ্রার ভয়েস ইনপুট বন্ধ করুন'
                              : `${toCurrency.nameBn || toCurrency.code} পরিমাণ ভয়েস দিয়ে দিন`
                          }
                          className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border transition-all duration-150 active:translate-y-[1px] active:scale-95 ${
                            voiceSide === 'to'
                              ? 'border-rose-400 border-b-rose-700 bg-gradient-to-b from-rose-500 to-rose-600 text-white shadow-[0_2px_0_#be123c,inset_0_1px_0_rgba(255,255,255,0.3)] hover:from-rose-500 hover:to-rose-700'
                              : 'border-amber-200/85 border-b-amber-300/80 bg-gradient-to-b from-white to-amber-50/60 text-[#b45309] shadow-[0_2px_0_rgba(180,83,9,0.08),inset_0_1px_0_rgba(255,255,255,0.95)] hover:border-amber-400 hover:to-amber-100/75 dark:border-white/15 dark:border-b-black/50 dark:bg-gradient-to-b dark:from-white/15 dark:to-white/5 dark:text-[#fcd34d] dark:hover:from-white/22'
                          }`}
                        >
                          {voiceSide === 'to' ? (
                            <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                          ) : (
                            <Mic className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={!toInput.trim()}
                          onClick={() => handleCopyAmount('to', toInput)}
                          title={copiedSide === 'to' ? 'কপি হয়েছে' : 'ফলাফল কপি করুন'}
                          aria-label={copiedSide === 'to' ? 'ফলাফল কপি হয়েছে' : 'হিসাবকৃত ফলাফল কপি করুন'}
                          className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-all duration-150 ${
                            !toInput.trim()
                              ? 'cursor-not-allowed border-transparent text-[#52635a]/30 dark:text-[#94a89d]/25'
                              : copiedSide === 'to'
                                ? 'cursor-pointer border-emerald-400 bg-emerald-500/15 text-[#059669] shadow-2xs dark:border-emerald-400/50 dark:bg-emerald-400/20 dark:text-[#34d399]'
                                : 'cursor-pointer border-amber-200/85 border-b-amber-300/80 bg-gradient-to-b from-white to-amber-50/60 text-[#b45309] shadow-[0_2px_0_rgba(180,83,9,0.08),inset_0_1px_0_rgba(255,255,255,0.95)] hover:border-amber-400 hover:to-amber-100/75 active:translate-y-[1px] active:scale-95 dark:border-white/15 dark:border-b-black/50 dark:bg-gradient-to-b dark:from-white/15 dark:to-white/5 dark:text-[#fcd34d] dark:hover:from-white/22'
                          }`}
                        >
                          {copiedSide === 'to' ? (
                            <Check className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Copy className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>

                    {openInlineCalc === 'to' && (
                      <InlineBoxCalculator
                        currency={toCurrency}
                        tone="amber"
                        initialAmount={toInput}
                        onApply={(val) => handleToInputChange(String(val))}
                        onClose={() => setOpenInlineCalc(null)}
                      />
                    )}
                  </div>
                </div>

                {/* High-Contrast Prominent Sell Rate Result Box (Visible automatically in Buy mode) */}
                {rateMode === 'buy' && (
                  <div
                    role="region"
                    aria-label="বিক্রি রেটের ফলাফল"
                    className="mt-3.5 overflow-hidden rounded-2xl border-2 border-amber-400/85 bg-gradient-to-br from-[#fffbeb] via-[#fef9e7] to-[#fef3c7]/90 px-4 py-3.5 shadow-[0_8px_22px_rgba(217,119,6,0.12)] dark:border-amber-400/50 dark:from-[#261707]/95 dark:via-[#211406]/95 dark:to-[#1a1005]/95 dark:shadow-[0_10px_24px_rgba(0,0,0,0.35)]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-amber-300/60 pb-2 dark:border-amber-400/20">
                      <div className="flex items-center gap-1.5 text-xs font-extrabold tracking-tight text-[#92400e] sm:text-sm dark:text-[#fcd34d]">
                        <ArrowUpRight className="h-4 w-4 shrink-0 text-[#d97706] dark:text-[#fbbf24]" aria-hidden="true" />
                        <span>বিক্রি রেটের ফলাফল</span>
                      </div>
                      <div className="text-xs font-semibold text-[#78350f] tabular-nums dark:text-[#fde68a]">
                        {sellPreviewUnitRateText}
                      </div>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#78350f] tabular-nums dark:text-[#fde68a]/85">
                          {sellSourceAmountDisplay} {sellSourceCurrency.code} ({sellSourceCurrency.shortBn}) বিক্রি করলে
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-2xl font-extrabold tracking-tight text-[#111c16] tabular-nums sm:text-3xl dark:text-[#fef08a]">
                          <span className="break-all">
                            {sellPreviewDisplay} {sellPreviewCurrency.symbol}
                          </span>
                          <span className="text-sm font-bold text-[#92400e] sm:text-base dark:text-[#fcd34d]">
                            {sellPreviewCurrency.code} ({sellPreviewCurrency.shortBn})
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!sellPreviewCopyText}
                        onClick={() => handleCopyAmount('sellPreview', sellPreviewCopyText)}
                        title={
                          copiedSide === 'sellPreview' ? 'কপি হয়েছে' : 'বিক্রি রেটের ফলাফল কপি করুন'
                        }
                        aria-label={
                          copiedSide === 'sellPreview'
                            ? 'বিক্রি রেটের ফলাফল কপি হয়েছে'
                            : 'বিক্রি রেটের ফলাফল কপি করুন'
                        }
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-all ${
                          !sellPreviewCopyText
                            ? 'cursor-not-allowed border-amber-200/60 bg-white/40 text-[#92400e]/35 dark:border-white/10 dark:bg-white/5 dark:text-[#fde68a]/30'
                            : copiedSide === 'sellPreview'
                              ? 'cursor-pointer border-emerald-500 bg-emerald-500/15 text-[#059669] dark:border-emerald-400/60 dark:bg-emerald-400/20 dark:text-[#34d399]'
                              : 'cursor-pointer border-amber-400/80 bg-white text-[#92400e] shadow-xs hover:border-amber-500 hover:bg-amber-50 active:scale-95 dark:border-amber-400/40 dark:bg-black/30 dark:text-[#fde68a] dark:hover:bg-black/45'
                        }`}
                      >
                        {copiedSide === 'sellPreview' ? (
                          <Check className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Copy className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {/* Active Conversion Rate Footer Strip + Unit Format Toggle + Web Share */}
                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-emerald-500/25 bg-white/80 px-4 py-2.5 text-xs font-semibold leading-relaxed text-[#0f172a] shadow-2xs ring-1 ring-white/85 backdrop-blur-md sm:text-[13px] dark:border-white/12 dark:bg-black/30 dark:text-[#f1f5f9] dark:ring-0 tabular-nums">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-['Noto_Sans_Bengali',sans-serif]">
                    <span>
                      চলমান (
                      <span
                        className={
                          rateMode === 'buy'
                            ? 'font-bold text-[#047857] dark:text-[#34d399]'
                            : 'font-bold text-[#b45309] dark:text-[#fbbf24]'
                        }
                      >
                        {rateMode === 'buy' ? 'কেনা' : 'বিক্রি'}
                      </span>
                      ): {unitScaleLabelBn} {fromCode} ={' '}
                      {bnNum(activeMult * unitScale, unitScaleDecimals)} {toCurrency.shortBn}
                    </span>
                    <span className="text-[#94a3b8] dark:text-[#64748b]" aria-hidden="true">
                      ·
                    </span>
                    <span>
                      {unitScaleLabelBn} {toCode} ={' '}
                      {bnNum((1 / activeMult) * unitScale, unitScaleDecimals)} {fromCurrency.shortBn}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={handleToggleUnitScale}
                      aria-pressed={unitScale === 100}
                      title="১ একক ও ১০০ এককের রেট পরিবর্তন করুন"
                      aria-label={
                        unitScale === 1
                          ? '১০০ এককের রেট ফরম্যাটে পরিবর্তন করুন'
                          : '১ এককের রেট ফরম্যাটে পরিবর্তন করুন'
                      }
                      className={`inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-bold whitespace-nowrap transition-all active:scale-95 ${
                        unitScale === 100
                          ? 'border-sky-400/85 bg-sky-500/15 text-[#0369a1] dark:border-sky-400/50 dark:bg-sky-400/20 dark:text-[#7dd3fc]'
                          : 'border-slate-300/85 bg-white text-[#334155] shadow-2xs hover:border-slate-400 hover:bg-slate-50 dark:border-white/20 dark:bg-white/10 dark:text-[#e2e8f0] dark:hover:bg-white/18'
                      }`}
                    >
                      <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{unitScale === 1 ? '১০০ এককে দেখুন' : '১ এককে দেখুন'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleShareConversion}
                      aria-label="রূপান্তরের ফলাফল শেয়ার করুন"
                      title="ফলাফল শেয়ার করুন"
                      className={`inline-flex min-h-[34px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-bold whitespace-nowrap transition-all active:scale-95 ${
                        shareState === 'shared' || copiedSide === 'share'
                          ? 'border-emerald-400 bg-emerald-500/15 text-[#059669] dark:border-emerald-400/50 dark:bg-emerald-400/20 dark:text-[#34d399]'
                          : 'border-emerald-300/85 bg-white text-[#047857] shadow-2xs hover:border-emerald-400 hover:bg-emerald-50 dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:text-[#6ee7b7] dark:hover:bg-emerald-500/25'
                      }`}
                    >
                      {shareState === 'shared' || copiedSide === 'share' ? (
                        <>
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{shareState === 'shared' ? 'শেয়ার হয়েছে' : 'কপি হয়েছে'}</span>
                        </>
                      ) : (
                        <>
                          <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>শেয়ার</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Frosted Glass Rate Board: বিডি, রুপি, ডলার */}
            <section
              id="section-rate"
              aria-labelledby="rate-h"
              className="relative scroll-mt-20 overflow-hidden rounded-3xl border border-emerald-900/12 bg-gradient-to-br from-[#ffffff] via-[#f4fbf8] to-[#eaf2fb] shadow-[0_18px_46px_rgba(6,78,59,0.10),0_4px_14px_rgba(15,23,42,0.04),inset_0_1.5px_0_rgba(255,255,255,0.98)] backdrop-blur-2xl sm:scroll-mt-24 dark:border-white/15 dark:from-[#0d171c] dark:via-[#0e1a20] dark:to-[#0b1418] dark:shadow-[0_16px_40px_rgba(0,0,0,0.48)]"
            >
              {/* Refined Header Bar for আজকের কেনা ও বিক্রি রেট */}
              <div className="relative flex flex-wrap items-center justify-between gap-2 overflow-hidden border-b border-emerald-950/10 bg-gradient-to-r from-[#064e3b] via-[#0f766e] to-[#0c4a6e] px-4 py-3 text-white dark:border-white/10 dark:from-[#071f1a] dark:via-[#0b2c2a] dark:to-[#0c2334]">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_15%_40%,rgba(45,212,191,0.22),transparent_55%),radial-gradient(ellipse_at_88%_50%,rgba(56,189,248,0.18),transparent_52%)]"
                />
                <div className="relative z-10 flex min-w-0 items-center gap-2.5">
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/25 bg-white/15 text-[#99f6e4] shadow-2xs"
                    aria-hidden="true"
                  >
                    <SlidersHorizontal className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <h2 id="rate-h" className="truncate text-sm font-extrabold tracking-tight sm:text-base">
                      আজকের কেনা ও বিক্রি রেট
                    </h2>
                    <p className="truncate text-[11px] font-medium text-teal-100/85">
                      সহজে রেট পরিবর্তন ও সেভ করুন · মুদ্রায় চাপলে কনভার্টার খুলবে
                    </p>
                  </div>
                </div>

                <div className="relative z-10 flex shrink-0 items-center gap-2">
                  {!isOnline ? (
                    <span
                      role="status"
                      title="ইন্টারনেট সংযোগ নেই — মার্কেট রেট আপডেট হচ্ছে না"
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-300/60 bg-amber-400/25 px-2 py-0.5 text-[10px] font-bold text-[#fde68a]"
                    >
                      <WifiOff className="h-2.5 w-2.5" aria-hidden="true" />
                      <span>অফলাইন</span>
                    </span>
                  ) : (
                    isLiveMarketActive && (
                      <span
                        title={`লাইভ মার্কেট সিঙ্ক: ${formatSyncTimeBn(marketSyncSettings.lastSyncedAt!)}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-300/55 bg-emerald-400/20 px-2 py-0.5 text-[10px] font-bold tracking-wide text-[#a7f3d0] tabular-nums"
                      >
                        <Radio className="h-2.5 w-2.5" aria-hidden="true" />
                        <span>Live</span>
                      </span>
                    )
                  )}
                  <span className="text-[11px] font-semibold text-sky-100/95 tabular-nums">
                    {updatedLabel}
                  </span>
                </div>
              </div>

              <div className="relative px-3 py-3 sm:px-4 sm:py-3.5">
                {/* Light-mode pearl-mesh ambient depth & micro-grid layer */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_10%_12%,rgba(20,184,166,0.08),transparent_48%),radial-gradient(ellipse_at_90%_28%,rgba(249,115,22,0.06),transparent_46%),radial-gradient(ellipse_at_50%_95%,rgba(14,165,233,0.07),transparent_50%)] dark:opacity-0"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgba(15,118,110,0.08)_1px,transparent_1px)] [background-size:16px_16px] [mask-image:linear-gradient(to_bottom,black_10%,transparent_75%)] dark:opacity-0"
                />

                <div className="relative z-10">
                {(() => {
                  const formatSpreadLabel = (buyStr: string, sellStr: string): string | null => {
                    const b = parseNum(buyStr);
                    const s = parseNum(sellStr);
                    if (!Number.isFinite(b) || !Number.isFinite(s) || b <= 0 || s <= 0) return null;
                    const diff = s - b;
                    const sign = diff > 0.0001 ? '+' : '';
                    return `ব্যবধান ${sign}${bnNum(diff, 2)}`;
                  };

                  const bdSpread = formatSpreadLabel(bdInrBuyInput, bdInrSellInput);
                  const usdInrSpread = formatSpreadLabel(usdInrBuyInput, usdInrSellInput);
                  const usdBdtSpread = formatSpreadLabel(usdBdtBuyInput, usdBdtSellInput);

                  return (
                    <>
                      <div className="mb-2 hidden grid-cols-[1.22fr_1fr_1fr] items-center gap-2 border-b border-slate-200/75 px-2.5 pb-1.5 text-[11px] font-bold text-[#475569] min-[350px]:grid dark:border-white/10 dark:text-[#cbd5e1]">
                        <div>মুদ্রা ও ব্যবধান</div>
                        <div className="flex items-center justify-center gap-1 text-[#0f766e] dark:text-[#5eead4]">
                          <ArrowDownLeft className="h-3 w-3" aria-hidden="true" />
                          <span>কেনা রেট</span>
                        </div>
                        <div className="flex items-center justify-center gap-1 text-[#c2410c] dark:text-[#fdba74]">
                          <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                          <span>বিক্রি রেট</span>
                        </div>
                      </div>

                      <div className="space-y-2">
                        {/* Row 1: বিডি (BDT ⇄ INR) */}
                        <div
                          className={`grid grid-cols-1 gap-2 rounded-2xl border px-3 py-2.5 transition-all min-[350px]:grid-cols-[1.22fr_1fr_1fr] min-[350px]:items-center min-[350px]:px-2.5 min-[350px]:py-2 ${
                            pairIsBdInr
                              ? 'border-teal-400/80 bg-gradient-to-r from-[#e6fbf6] via-[#f0fdfa] to-[#ffffff] shadow-[0_6px_18px_rgba(13,148,136,0.09),inset_0_1px_0_rgba(255,255,255,0.95)] dark:border-teal-400/45 dark:from-[#0f2c28] dark:via-[#0d2420] dark:to-[#0d1c1b] dark:shadow-none'
                              : 'border-slate-200/90 bg-gradient-to-r from-white via-[#fafcfd] to-[#f4f8fc] shadow-[0_4px_12px_rgba(15,23,42,0.04),inset_0_1px_0_rgba(255,255,255,1)] hover:border-teal-300/80 hover:shadow-[0_6px_16px_rgba(13,148,136,0.07)] dark:border-white/12 dark:from-[#132026]/85 dark:via-[#121e24]/85 dark:to-[#101b20]/85 dark:shadow-none dark:hover:border-teal-400/35'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleQuickSelectBoardPair('BDT', 'INR')}
                            title="কনভার্টারে বিডি ⇄ রুপি নির্বাচন করুন"
                            className="group flex min-w-0 cursor-pointer items-center justify-between gap-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0d9488] min-[350px]:justify-start"
                          >
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-teal-300/70 bg-gradient-to-br from-teal-500/15 to-emerald-500/20 text-sm font-extrabold text-[#0f766e] transition-transform group-hover:scale-105 dark:border-teal-400/30 dark:bg-teal-500/20 dark:text-[#5eead4]">
                              ৳
                            </span>
                            <div className="min-w-0 flex-1 leading-tight">
                              <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#0f172a] sm:text-[13px] dark:text-[#f8fafc]">
                                <span className="truncate">বিডি (BDT)</span>
                                {pairIsBdInr && (
                                  <span className="text-[10px] font-bold text-[#0f766e] dark:text-[#5eead4]">
                                    · চালু
                                  </span>
                                )}
                              </div>
                              <div className="truncate text-[10px] font-medium text-[#475569] tabular-nums dark:text-[#cbd5e1]">
                                ১০০ বিডি = রুপি{bdSpread ? ` · ${bdSpread}` : ''}
                              </div>
                            </div>
                          </button>

                          <div className="flex items-center justify-between gap-2 min-[350px]:block">
                            <span className="shrink-0 text-[11px] font-bold text-[#0f766e] min-[350px]:hidden dark:text-[#5eead4]">
                              কেনা
                            </span>
                            <input
                              type="text"
                              inputMode="decimal"
                              autoComplete="off"
                              aria-label="বিডি কেনা রেট (১০০ বিডিতে কত রুপি)"
                              value={bdInrBuyInput}
                              onChange={(e) => {
                                setBdInrBuyInput(e.target.value);
                                setStatus(null);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveAllRates();
                              }}
                              className="min-h-[38px] w-full max-w-[175px] rounded-xl border border-teal-500/40 bg-teal-50/55 px-2.5 py-1.5 text-center text-sm font-extrabold text-[#0f172a] shadow-[inset_0_1px_3px_rgba(15,23,42,0.05)] outline-none transition-all focus:border-[#0d9488] focus:bg-white focus:ring-2 focus:ring-[#0d9488]/20 min-[350px]:max-w-none min-[350px]:px-1.5 min-[350px]:text-xs sm:text-sm dark:border-teal-400/35 dark:bg-[#091c1a] dark:text-[#f8fafc] dark:focus:border-[#2dd4bf] dark:focus:bg-[#071614] dark:focus:ring-teal-400/25 tabular-nums"
                            />
                          </div>

                          <div className="flex items-center justify-between gap-2 min-[350px]:block">
                            <span className="shrink-0 text-[11px] font-bold text-[#c2410c] min-[350px]:hidden dark:text-[#fdba74]">
                              বিক্রি
                            </span>
                            <input
                              type="text"
                              inputMode="decimal"
                              autoComplete="off"
                              aria-label="বিডি বিক্রি রেট (১০০ বিডিতে কত রুপি)"
                              value={bdInrSellInput}
                              onChange={(e) => {
                                setBdInrSellInput(e.target.value);
                                setStatus(null);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveAllRates();
                              }}
                              className="min-h-[38px] w-full max-w-[175px] rounded-xl border border-orange-500/40 bg-orange-50/55 px-2.5 py-1.5 text-center text-sm font-extrabold text-[#0f172a] shadow-[inset_0_1px_3px_rgba(15,23,42,0.05)] outline-none transition-all focus:border-[#ea580c] focus:bg-white focus:ring-2 focus:ring-[#ea580c]/20 min-[350px]:max-w-none min-[350px]:px-1.5 min-[350px]:text-xs sm:text-sm dark:border-orange-400/35 dark:bg-[#1f1208] dark:text-[#f8fafc] dark:focus:border-[#fb923c] dark:focus:bg-[#190e06] dark:focus:ring-orange-400/25 tabular-nums"
                            />
                          </div>
                        </div>

                        {/* Row 2: রুপি (USD ⇄ INR) */}
                        <div
                          className={`grid grid-cols-1 gap-2 rounded-2xl border px-3 py-2.5 transition-all min-[350px]:grid-cols-[1.22fr_1fr_1fr] min-[350px]:items-center min-[350px]:px-2.5 min-[350px]:py-2 ${
                            pairIsUsdInr
                              ? 'border-teal-400/80 bg-gradient-to-r from-[#e6fbf6] via-[#f0fdfa] to-[#ffffff] shadow-[0_6px_18px_rgba(13,148,136,0.09),inset_0_1px_0_rgba(255,255,255,0.95)] dark:border-teal-400/45 dark:from-[#0f2c28] dark:via-[#0d2420] dark:to-[#0d1c1b] dark:shadow-none'
                              : 'border-slate-200/90 bg-gradient-to-r from-white via-[#fafcfd] to-[#f4f8fc] shadow-[0_4px_12px_rgba(15,23,42,0.04),inset_0_1px_0_rgba(255,255,255,1)] hover:border-teal-300/80 hover:shadow-[0_6px_16px_rgba(13,148,136,0.07)] dark:border-white/12 dark:from-[#132026]/85 dark:via-[#121e24]/85 dark:to-[#101b20]/85 dark:shadow-none dark:hover:border-teal-400/35'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleQuickSelectBoardPair('USD', 'INR')}
                            title="কনভার্টারে ডলার ⇄ রুপি নির্বাচন করুন"
                            className="group flex min-w-0 cursor-pointer items-center justify-between gap-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0d9488] min-[350px]:justify-start"
                          >
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-300/70 bg-gradient-to-br from-amber-500/15 to-orange-500/20 text-sm font-extrabold text-[#c2410c] transition-transform group-hover:scale-105 dark:border-orange-400/30 dark:bg-orange-500/20 dark:text-[#fdba74]">
                              ₹
                            </span>
                            <div className="min-w-0 flex-1 leading-tight">
                              <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#0f172a] sm:text-[13px] dark:text-[#f8fafc]">
                                <span className="truncate">রুপি (INR)</span>
                                {pairIsUsdInr && (
                                  <span className="text-[10px] font-bold text-[#0f766e] dark:text-[#5eead4]">
                                    · চালু
                                  </span>
                                )}
                              </div>
                              <div className="truncate text-[10px] font-medium text-[#475569] tabular-nums dark:text-[#cbd5e1]">
                                ১ ডলার = রুপি{usdInrSpread ? ` · ${usdInrSpread}` : ''}
                              </div>
                            </div>
                          </button>

                          <div className="flex items-center justify-between gap-2 min-[350px]:block">
                            <span className="shrink-0 text-[11px] font-bold text-[#0f766e] min-[350px]:hidden dark:text-[#5eead4]">
                              কেনা
                            </span>
                            <input
                              type="text"
                              inputMode="decimal"
                              autoComplete="off"
                              aria-label="রুপি কেনা রেট (১ ডলারে কত রুপি)"
                              value={usdInrBuyInput}
                              onChange={(e) => {
                                setUsdInrBuyInput(e.target.value);
                                setStatus(null);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveAllRates();
                              }}
                              className="min-h-[38px] w-full max-w-[175px] rounded-xl border border-teal-500/40 bg-teal-50/55 px-2.5 py-1.5 text-center text-sm font-extrabold text-[#0f172a] shadow-[inset_0_1px_3px_rgba(15,23,42,0.05)] outline-none transition-all focus:border-[#0d9488] focus:bg-white focus:ring-2 focus:ring-[#0d9488]/20 min-[350px]:max-w-none min-[350px]:px-1.5 min-[350px]:text-xs sm:text-sm dark:border-teal-400/35 dark:bg-[#091c1a] dark:text-[#f8fafc] dark:focus:border-[#2dd4bf] dark:focus:bg-[#071614] dark:focus:ring-teal-400/25 tabular-nums"
                            />
                          </div>

                          <div className="flex items-center justify-between gap-2 min-[350px]:block">
                            <span className="shrink-0 text-[11px] font-bold text-[#c2410c] min-[350px]:hidden dark:text-[#fdba74]">
                              বিক্রি
                            </span>
                            <input
                              type="text"
                              inputMode="decimal"
                              autoComplete="off"
                              aria-label="রুপি বিক্রি রেট (১ ডলারে কত রুপি)"
                              value={usdInrSellInput}
                              onChange={(e) => {
                                setUsdInrSellInput(e.target.value);
                                setStatus(null);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveAllRates();
                              }}
                              className="min-h-[38px] w-full max-w-[175px] rounded-xl border border-orange-500/40 bg-orange-50/55 px-2.5 py-1.5 text-center text-sm font-extrabold text-[#0f172a] shadow-[inset_0_1px_3px_rgba(15,23,42,0.05)] outline-none transition-all focus:border-[#ea580c] focus:bg-white focus:ring-2 focus:ring-[#ea580c]/20 min-[350px]:max-w-none min-[350px]:px-1.5 min-[350px]:text-xs sm:text-sm dark:border-orange-400/35 dark:bg-[#1f1208] dark:text-[#f8fafc] dark:focus:border-[#fb923c] dark:focus:bg-[#190e06] dark:focus:ring-orange-400/25 tabular-nums"
                            />
                          </div>
                        </div>

                        {/* Row 3: ডলার (USD ⇄ BDT) */}
                        <div
                          className={`grid grid-cols-1 gap-2 rounded-2xl border px-3 py-2.5 transition-all min-[350px]:grid-cols-[1.22fr_1fr_1fr] min-[350px]:items-center min-[350px]:px-2.5 min-[350px]:py-2 ${
                            pairIsUsdBdt
                              ? 'border-teal-400/80 bg-gradient-to-r from-[#e6fbf6] via-[#f0fdfa] to-[#ffffff] shadow-[0_6px_18px_rgba(13,148,136,0.09),inset_0_1px_0_rgba(255,255,255,0.95)] dark:border-teal-400/45 dark:from-[#0f2c28] dark:via-[#0d2420] dark:to-[#0d1c1b] dark:shadow-none'
                              : 'border-slate-200/90 bg-gradient-to-r from-white via-[#fafcfd] to-[#f4f8fc] shadow-[0_4px_12px_rgba(15,23,42,0.04),inset_0_1px_0_rgba(255,255,255,1)] hover:border-teal-300/80 hover:shadow-[0_6px_16px_rgba(13,148,136,0.07)] dark:border-white/12 dark:from-[#132026]/85 dark:via-[#121e24]/85 dark:to-[#101b20]/85 dark:shadow-none dark:hover:border-teal-400/35'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleQuickSelectBoardPair('USD', 'BDT')}
                            title="কনভার্টারে ডলার ⇄ বিডি নির্বাচন করুন"
                            className="group flex min-w-0 cursor-pointer items-center justify-between gap-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0d9488] min-[350px]:justify-start"
                          >
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-sky-300/70 bg-gradient-to-br from-sky-500/15 to-cyan-500/20 text-sm font-extrabold text-[#0369a1] transition-transform group-hover:scale-105 dark:border-sky-400/30 dark:bg-sky-500/20 dark:text-[#7dd3fc]">
                              $
                            </span>
                            <div className="min-w-0 flex-1 leading-tight">
                              <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#0f172a] sm:text-[13px] dark:text-[#f8fafc]">
                                <span className="truncate">ডলার (USD)</span>
                                {pairIsUsdBdt && (
                                  <span className="text-[10px] font-bold text-[#0f766e] dark:text-[#5eead4]">
                                    · চালু
                                  </span>
                                )}
                              </div>
                              <div className="truncate text-[10px] font-medium text-[#475569] tabular-nums dark:text-[#cbd5e1]">
                                ১ ডলার = বিডি{usdBdtSpread ? ` · ${usdBdtSpread}` : ''}
                              </div>
                            </div>
                          </button>

                          <div className="flex items-center justify-between gap-2 min-[350px]:block">
                            <span className="shrink-0 text-[11px] font-bold text-[#0f766e] min-[350px]:hidden dark:text-[#5eead4]">
                              কেনা
                            </span>
                            <input
                              type="text"
                              inputMode="decimal"
                              autoComplete="off"
                              aria-label="ডলার কেনা রেট (১ ডলারে কত বিডি)"
                              value={usdBdtBuyInput}
                              onChange={(e) => {
                                setUsdBdtBuyInput(e.target.value);
                                setStatus(null);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveAllRates();
                              }}
                              className="min-h-[38px] w-full max-w-[175px] rounded-xl border border-teal-500/40 bg-teal-50/55 px-2.5 py-1.5 text-center text-sm font-extrabold text-[#0f172a] shadow-[inset_0_1px_3px_rgba(15,23,42,0.05)] outline-none transition-all focus:border-[#0d9488] focus:bg-white focus:ring-2 focus:ring-[#0d9488]/20 min-[350px]:max-w-none min-[350px]:px-1.5 min-[350px]:text-xs sm:text-sm dark:border-teal-400/35 dark:bg-[#091c1a] dark:text-[#f8fafc] dark:focus:border-[#2dd4bf] dark:focus:bg-[#071614] dark:focus:ring-teal-400/25 tabular-nums"
                            />
                          </div>

                          <div className="flex items-center justify-between gap-2 min-[350px]:block">
                            <span className="shrink-0 text-[11px] font-bold text-[#c2410c] min-[350px]:hidden dark:text-[#fdba74]">
                              বিক্রি
                            </span>
                            <input
                              type="text"
                              inputMode="decimal"
                              autoComplete="off"
                              aria-label="ডলার বিক্রি রেট (১ ডলারে কত বিডি)"
                              value={usdBdtSellInput}
                              onChange={(e) => {
                                setUsdBdtSellInput(e.target.value);
                                setStatus(null);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveAllRates();
                              }}
                              className="min-h-[38px] w-full max-w-[175px] rounded-xl border border-orange-500/40 bg-orange-50/55 px-2.5 py-1.5 text-center text-sm font-extrabold text-[#0f172a] shadow-[inset_0_1px_3px_rgba(15,23,42,0.05)] outline-none transition-all focus:border-[#ea580c] focus:bg-white focus:ring-2 focus:ring-[#ea580c]/20 min-[350px]:max-w-none min-[350px]:px-1.5 min-[350px]:text-xs sm:text-sm dark:border-orange-400/35 dark:bg-[#1f1208] dark:text-[#f8fafc] dark:focus:border-[#fb923c] dark:focus:bg-[#190e06] dark:focus:ring-orange-400/25 tabular-nums"
                            />
                          </div>
                        </div>

                        {/* Extra selected currencies if active */}
                        {activeExtraCodes.map((code) => {
                          const meta = getCurrencyMeta(code);
                          const extraSpread = formatSpreadLabel(extraDrafts[code].buy, extraDrafts[code].sell);
                          return (
                            <div
                              key={code}
                              className="grid grid-cols-1 gap-2 rounded-2xl border border-teal-400/75 bg-gradient-to-r from-[#e6fbf6] via-[#f0fdfa] to-[#ffffff] px-3 py-2.5 shadow-[0_6px_18px_rgba(13,148,136,0.09),inset_0_1px_0_rgba(255,255,255,0.95)] min-[350px]:grid-cols-[1.22fr_1fr_1fr] min-[350px]:items-center min-[350px]:px-2.5 min-[350px]:py-2 dark:border-teal-400/40 dark:from-[#0f2c28] dark:via-[#0d2420] dark:to-[#0d1c1b] dark:shadow-none"
                            >
                              <button
                                type="button"
                                onClick={() => handleQuickSelectBoardPair(code, 'BDT')}
                                title={`কনভার্টারে ${meta.shortBn} ⇄ বিডি নির্বাচন করুন`}
                                className="group flex min-w-0 cursor-pointer items-center justify-between gap-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0d9488] min-[350px]:justify-start"
                              >
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-emerald-300/70 bg-gradient-to-br from-emerald-500/15 to-teal-500/20 text-xs font-extrabold text-[#047857] transition-transform group-hover:scale-105 dark:border-emerald-400/30 dark:bg-emerald-500/20 dark:text-[#6ee7b7]">
                                  {meta.symbol}
                                </span>
                                <div className="min-w-0 flex-1 leading-tight">
                                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#0f172a] sm:text-[13px] dark:text-[#f8fafc]">
                                    <span className="truncate">
                                      {meta.shortBn} ({meta.code})
                                    </span>
                                    <span className="text-[10px] font-bold text-[#0f766e] dark:text-[#5eead4]">
                                      · চালু
                                    </span>
                                  </div>
                                  <div className="truncate text-[10px] font-medium text-[#475569] tabular-nums dark:text-[#cbd5e1]">
                                    ১ {meta.code} = বিডি{extraSpread ? ` · ${extraSpread}` : ''}
                                  </div>
                                </div>
                              </button>

                              <div className="flex items-center justify-between gap-2 min-[350px]:block">
                                <span className="shrink-0 text-[11px] font-bold text-[#0f766e] min-[350px]:hidden dark:text-[#5eead4]">
                                  কেনা
                                </span>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  autoComplete="off"
                                  aria-label={`${meta.nameBn} কেনা রেট`}
                                  value={extraDrafts[code].buy}
                                  onChange={(e) => {
                                    setExtraDrafts((prev) => ({
                                      ...prev,
                                      [code]: { ...prev[code], buy: e.target.value },
                                    }));
                                    setStatus(null);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleSaveAllRates();
                                  }}
                                  className="min-h-[38px] w-full max-w-[175px] rounded-xl border border-teal-500/40 bg-teal-50/55 px-2.5 py-1.5 text-center text-sm font-extrabold text-[#0f172a] shadow-[inset_0_1px_3px_rgba(15,23,42,0.05)] outline-none transition-all focus:border-[#0d9488] focus:bg-white focus:ring-2 focus:ring-[#0d9488]/20 min-[350px]:max-w-none min-[350px]:px-1.5 min-[350px]:text-xs sm:text-sm dark:border-teal-400/35 dark:bg-[#091c1a] dark:text-[#f8fafc] dark:focus:border-[#2dd4bf] dark:focus:bg-[#071614] dark:focus:ring-teal-400/25 tabular-nums"
                                />
                              </div>

                              <div className="flex items-center justify-between gap-2 min-[350px]:block">
                                <span className="shrink-0 text-[11px] font-bold text-[#c2410c] min-[350px]:hidden dark:text-[#fdba74]">
                                  বিক্রি
                                </span>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  autoComplete="off"
                                  aria-label={`${meta.nameBn} বিক্রি রেট`}
                                  value={extraDrafts[code].sell}
                                  onChange={(e) => {
                                    setExtraDrafts((prev) => ({
                                      ...prev,
                                      [code]: { ...prev[code], sell: e.target.value },
                                    }));
                                    setStatus(null);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleSaveAllRates();
                                  }}
                                  className="min-h-[38px] w-full max-w-[175px] rounded-xl border border-orange-500/40 bg-orange-50/55 px-2.5 py-1.5 text-center text-sm font-extrabold text-[#0f172a] shadow-[inset_0_1px_3px_rgba(15,23,42,0.05)] outline-none transition-all focus:border-[#ea580c] focus:bg-white focus:ring-2 focus:ring-[#ea580c]/20 min-[350px]:max-w-none min-[350px]:px-1.5 min-[350px]:text-xs sm:text-sm dark:border-orange-400/35 dark:bg-[#1f1208] dark:text-[#f8fafc] dark:focus:border-[#fb923c] dark:focus:bg-[#190e06] dark:focus:ring-orange-400/25 tabular-nums"
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  );
                })()}

                <div className="mt-3">
                  <button
                    type="button"
                    onClick={handleSaveAllRates}
                    className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-teal-300/80 border-b-[#0e7490] bg-gradient-to-b from-[#14b8a6] via-[#0d9488] to-[#0284c7] px-4 py-2 text-xs font-extrabold tracking-tight text-white shadow-[0_3px_0_#0e7490,0_8px_20px_rgba(13,148,136,0.28),inset_0_1.5px_0_rgba(255,255,255,0.4)] transition-all duration-150 hover:-translate-y-[1px] hover:brightness-105 active:translate-y-[2px] active:shadow-[0_1px_0_#0e7490] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0d9488] sm:text-sm dark:border-teal-200/70 dark:border-b-[#0f766e] dark:from-[#5eead4] dark:via-[#2dd4bf] dark:to-[#38bdf8] dark:text-[#04242b] dark:shadow-[0_3px_0_#0f766e,0_8px_20px_rgba(45,212,191,0.25),inset_0_1.5px_0_rgba(255,255,255,0.55)]"
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>রেট সেভ করুন</span>
                  </button>
                </div>

                {status && (
                  <div
                    role="status"
                    className={`mt-2 rounded-xl px-3 py-1.5 text-xs font-semibold ${
                      status.isError
                        ? 'bg-rose-50/90 text-[#dc2626] dark:bg-rose-500/15 dark:text-[#f87171]'
                        : 'bg-emerald-50/90 text-[#059669] dark:bg-emerald-500/15 dark:text-[#34d399]'
                    }`}
                  >
                    {status.text}
                  </div>
                )}

                <RateHistoryReport
                  rateHistory={rateHistory}
                  isOpen={rateHistoryOpen}
                  onToggleOpen={() => setRateHistoryOpen((prev) => !prev)}
                  onApplyEntry={handleApplyRateHistory}
                />

                <DailyRateReminder
                  rates={rates}
                  onReminderTriggered={(payload) => setInAppReminder(payload)}
                />

                <MarketSyncSettings
                  settings={marketSyncSettings}
                  isSyncing={isMarketSyncing}
                  isOnline={isOnline}
                  onToggleEnabled={handleToggleMarketSync}
                  onSyncNow={() => void performMarketSync(true)}
                />
                </div>
              </div>
            </section>

            {/* Profit Summary Card */}
            <section
              aria-label="কেনা-বেচায় লাভের হিসাব"
              className="overflow-hidden rounded-3xl border border-emerald-950/10 bg-white/75 shadow-[0_12px_36px_rgba(6,78,59,0.07)] backdrop-blur-xl dark:border-white/12 dark:bg-[#101c17]/75 dark:shadow-[0_14px_38px_rgba(0,0,0,0.4)]"
            >
              <div className="flex items-center justify-between gap-2 border-b border-slate-200/75 bg-gradient-to-r from-[#064e3b] via-[#047857] to-[#0f3d4c] px-4 py-2.5 text-white dark:border-white/10 dark:from-[#0b231a] dark:via-[#102e22] dark:to-[#0d2736]">
                <div className="flex items-center gap-2">
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/15 text-[#a7f3d0]"
                    aria-hidden="true"
                  >
                    <TrendingUp className="h-3.5 w-3.5" />
                  </span>
                  <span className="text-xs font-bold tracking-tight sm:text-sm">
                    কেনা-বেচায় লাভের হিসাব
                  </span>
                </div>

                <span className="text-[11px] font-semibold text-emerald-100 tabular-nums">
                  {profitInfo.quantityLabel}-এর জন্য
                </span>
              </div>

              {/* Side-by-Side 3-Column Frosted Metric Tiles */}
              <div className="grid grid-cols-3 gap-2 p-2.5 sm:gap-2.5 sm:p-3.5 tabular-nums">
                <div className="min-w-0 rounded-xl border border-emerald-200/75 bg-white/75 px-2.5 py-2 shadow-2xs dark:border-emerald-400/20 dark:bg-white/5">
                  <div className="text-[11px] font-semibold text-[#047857] sm:text-xs dark:text-[#6ee7b7]">
                    কেনা মূল্য
                  </div>
                  <div className="mt-0.5 text-sm font-extrabold break-words text-[#111c16] sm:text-base dark:text-[#ecf3ef]">
                    {fmt(profitInfo.buyTotal)} {profitInfo.quoteSymbol}
                  </div>
                </div>

                <div className="min-w-0 rounded-xl border border-amber-200/75 bg-white/75 px-2.5 py-2 shadow-2xs dark:border-amber-400/20 dark:bg-white/5">
                  <div className="text-[11px] font-semibold text-[#b45309] sm:text-xs dark:text-[#fcd34d]">
                    বিক্রি মূল্য
                  </div>
                  <div className="mt-0.5 text-sm font-extrabold break-words text-[#111c16] sm:text-base dark:text-[#ecf3ef]">
                    {fmt(profitInfo.sellTotal)} {profitInfo.quoteSymbol}
                  </div>
                </div>

                <div
                  className={`min-w-0 rounded-xl border px-2.5 py-2 shadow-2xs ${
                    profitInfo.profit >= 0
                      ? 'border-emerald-300/80 bg-emerald-50/80 dark:border-emerald-400/30 dark:bg-emerald-500/12'
                      : 'border-rose-300/80 bg-rose-50/80 dark:border-rose-400/30 dark:bg-rose-500/12'
                  }`}
                >
                  <div
                    className={`text-[11px] font-semibold sm:text-xs ${
                      profitInfo.profit >= 0
                        ? 'text-[#047857] dark:text-[#6ee7b7]'
                        : 'text-[#be123c] dark:text-[#fda4af]'
                    }`}
                  >
                    {profitInfo.profit >= 0 ? 'মোট লাভ' : 'মোট ক্ষতি'}
                  </div>
                  <div
                    className={`mt-0.5 text-sm font-extrabold break-words sm:text-base ${
                      profitInfo.profit >= 0
                        ? 'text-[#059669] dark:text-[#34d399]'
                        : 'text-[#dc2626] dark:text-[#f87171]'
                    }`}
                  >
                    <span>
                      {profitInfo.profit >= 0 ? '+' : ''}
                      {fmt(profitInfo.profit)} {profitInfo.quoteSymbol}
                    </span>{' '}
                    <span className="block text-[11px] font-bold sm:inline sm:text-xs">
                      ({profitInfo.profit >= 0 ? '+' : ''}
                      {fmt(profitInfo.profitPct)}%)
                    </span>
                  </div>
                </div>
              </div>
            </section>
          </div>

          {/* Secondary Column: Calculator + Company Profile */}
          <div className="space-y-6 lg:col-span-5">
            <Calculator
              fromCurrency={fromCurrency}
              toCurrency={toCurrency}
              onSendToFrom={(val) => handleFromInputChange(String(val))}
              onSendToTo={(val) => handleToInputChange(String(val))}
            />

            <CompanyProfile />
          </div>
        </div>

        {/* Developer Details & App Version Footer */}
        <DeveloperInfo />
      </main>

      {/* Mobile App Frosted Bottom Navigation Bar (Thumb Zone) */}
      <nav
        aria-label="মোবাইল নেভিগেশন"
        className="fixed right-3 bottom-3 left-3 z-40 mx-auto max-w-md rounded-2xl border border-white/75 bg-white/75 p-1.5 shadow-[0_10px_35px_rgba(6,78,59,0.16)] backdrop-blur-xl lg:hidden dark:border-white/15 dark:bg-[#0d1914]/85 dark:shadow-[0_12px_35px_rgba(0,0,0,0.45)]"
      >
        <div className="grid grid-cols-4 gap-1">
          <button
            type="button"
            onClick={() => scrollToSection('conv', 'section-conv')}
            className={`flex min-h-[44px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
              activeMobileTab === 'conv'
                ? 'bg-[#059669] text-white shadow-xs dark:bg-[#34d399] dark:text-[#052014]'
                : 'text-[#475569] hover:bg-white/60 dark:text-[#94a89d] dark:hover:bg-white/10'
            }`}
          >
            <ArrowUpDown className="h-4 w-4" aria-hidden="true" />
            <span>হিসাব</span>
          </button>

          <button
            type="button"
            onClick={() => scrollToSection('rate', 'section-rate')}
            className={`flex min-h-[44px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
              activeMobileTab === 'rate'
                ? 'bg-[#059669] text-white shadow-xs dark:bg-[#34d399] dark:text-[#052014]'
                : 'text-[#475569] hover:bg-white/60 dark:text-[#94a89d] dark:hover:bg-white/10'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            <span>রেট</span>
          </button>

          <button
            type="button"
            onClick={() => scrollToSection('calc', 'section-calc')}
            className={`flex min-h-[44px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
              activeMobileTab === 'calc'
                ? 'bg-[#059669] text-white shadow-xs dark:bg-[#34d399] dark:text-[#052014]'
                : 'text-[#475569] hover:bg-white/60 dark:text-[#94a89d] dark:hover:bg-white/10'
            }`}
          >
            <CalcIcon className="h-4 w-4" aria-hidden="true" />
            <span>ক্যালকুলেটর</span>
          </button>

          <button
            type="button"
            onClick={() => scrollToSection('company', 'section-company')}
            className={`flex min-h-[44px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
              activeMobileTab === 'company'
                ? 'bg-[#059669] text-white shadow-xs dark:bg-[#34d399] dark:text-[#052014]'
                : 'text-[#475569] hover:bg-white/60 dark:text-[#94a89d] dark:hover:bg-white/10'
            }`}
          >
            <Building2 className="h-4 w-4" aria-hidden="true" />
            <span>পরিচিতি</span>
          </button>
        </div>
      </nav>

      {/* Floating Quick Rate Widget (BDT/INR) */}
      <QuickRateWidget
        buyRate={rates.bdInr.buy}
        sellRate={rates.bdInr.sell}
        activeMode={rateMode}
        isBdInrActive={pairIsBdInr}
        onSelectMode={handleQuickSelectBdInr}
        onOpenRates={() => scrollToSection('rate', 'section-rate')}
      />

      {/* Voice Input Tips Popup Modal */}
      {voiceTipsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setVoiceTipsOpen(false)}
        >
          <div
            id="voice-tips-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="voice-tips-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-2xl border border-emerald-500/30 bg-white text-[#111c16] shadow-[0_24px_60px_rgba(6,78,59,0.28)] dark:border-white/15 dark:bg-[#0e1a14] dark:text-[#ecf3ef] dark:shadow-[0_24px_60px_rgba(0,0,0,0.65)]"
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 bg-gradient-to-r from-[#043d2e] via-[#065f46] to-[#0a3c4a] px-5 py-3.5 text-white dark:border-white/10">
              <div className="flex items-center gap-2">
                <Mic className="h-4 w-4 text-[#6ee7b7]" aria-hidden="true" />
                <h2 id="voice-tips-title" className="text-sm font-extrabold tracking-tight sm:text-base">
                  ভয়েস ইনপুট নির্দেশিকা
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setVoiceTipsOpen(false)}
                aria-label="নির্দেশিকা বন্ধ করুন"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-white/80 transition-colors hover:bg-white/15 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="max-h-[75vh] space-y-4 overflow-y-auto p-5 text-sm leading-relaxed">
              <div>
                <h3 className="text-xs font-extrabold text-[#047857] sm:text-sm dark:text-[#34d399]">
                  ১. কীভাবে ব্যবহার করবেন
                </h3>
                <p className="mt-1 text-xs text-[#334155] sm:text-[13px] dark:text-[#cbd5e1]">
                  যেকোনো মুদ্রার বক্সের ভেতরে থাকা মাইক্রোফোন আইকনে ট্যাপ করে <span className="font-bold">“শুনছি”</span> বার্তা এলে স্পষ্টভাবে পরিমাণ বলুন। প্রথমবার ব্রাউজারে মাইক্রোফোনের অনুমতি (Allow) দিতে হতে পারে।
                </p>
              </div>

              <div className="border-t border-slate-200/80 pt-3.5 dark:border-white/10">
                <h3 className="text-xs font-extrabold text-[#047857] sm:text-sm dark:text-[#34d399]">
                  ২. দশমিক সংখ্যা (যেমন ১.৫ বা ৫.৫) কি বলা যাবে?
                </h3>
                <p className="mt-1 text-xs font-semibold text-[#0f172a] sm:text-[13px] dark:text-[#f1f5f9]">
                  হ্যাঁ, পূর্ণ সংখ্যার পাশাপাশি দশমিক ও ভগ্নাংশও সহজে বলা যাবে:
                </p>
                <ul className="mt-1.5 space-y-1.5 text-xs text-[#334155] sm:text-[13px] dark:text-[#cbd5e1]">
                  <li>
                    <span className="font-bold text-[#0f172a] dark:text-white">১.৫ বা ৫.৫ বলতে:</span>{' '}
                    “এক দশমিক পাঁচ”, “পাঁচ দশমিক পাঁচ”, “১ পয়েন্ট ৫” অথবা ইংরেজিতে “one point five”, “five point five”
                  </li>
                  <li>
                    <span className="font-bold text-[#0f172a] dark:text-white">কথায় ভগ্নাংশ:</span>{' '}
                    “দেড়” (১.৫), “আড়াই” (২.৫), “সাড়ে পাঁচ” (৫.৫)
                  </li>
                </ul>
              </div>

              <div className="border-t border-slate-200/80 pt-3.5 dark:border-white/10">
                <h3 className="text-xs font-extrabold text-[#047857] sm:text-sm dark:text-[#34d399]">
                  ৩. আরও উদাহরণ (পূর্ণ সংখ্যা ও বড় অঙ্ক)
                </h3>
                <ul className="mt-1.5 space-y-1.5 text-xs text-[#334155] sm:text-[13px] dark:text-[#cbd5e1]">
                  <li>
                    <span className="font-bold text-[#0f172a] dark:text-white">সরাসরি সংখ্যা:</span>{' '}
                    “৫০০”, “১২৫০”, “10.50”
                  </li>
                  <li>
                    <span className="font-bold text-[#0f172a] dark:text-white">বাংলা কথায়:</span>{' '}
                    “একশো”, “পাঁচশো”, “দেড়শো”, “আড়াইশো”, “এক হাজার”, “দুই হাজার পাঁচশো”, “এক লাখ”
                  </li>
                  <li>
                    <span className="font-bold text-[#0f172a] dark:text-white">মুদ্রার নামসহ:</span>{' '}
                    “পাঁচশো টাকা”, “৫.৫ ডলার”, “two hundred fifty”
                  </li>
                </ul>
              </div>

              <div className="border-t border-slate-200/80 pt-3.5 dark:border-white/10">
                <h3 className="text-xs font-extrabold text-[#047857] sm:text-sm dark:text-[#34d399]">
                  ৪. নির্ভুল ভয়েস ইনপুটের টিপস
                </h3>
                <ul className="mt-1.5 space-y-1 text-xs text-[#334155] sm:text-[13px] dark:text-[#cbd5e1]">
                  <li>• মাইক্রোফোন চালু হলে কোলাহল এড়িয়ে একটু থেমে স্পষ্টভাবে বলুন।</li>
                  <li>• ইংরেজি সংখ্যা বা পয়েন্ট বলার জন্য উপরের <span className="font-bold">বাংলা / EN</span> বাটনে ট্যাপ করে EN বেছে নিলে আরও নিখুঁতভাবে শনাক্ত হয়।</li>
                  <li>• সেরা পারফরম্যান্সের জন্য Google Chrome বা Microsoft Edge ব্যবহার করুন।</li>
                </ul>
              </div>
            </div>

            <div className="flex justify-end border-t border-slate-200/80 bg-slate-50/70 px-5 py-3 dark:border-white/10 dark:bg-black/25">
              <button
                type="button"
                onClick={() => setVoiceTipsOpen(false)}
                className="min-h-[40px] cursor-pointer rounded-xl bg-[#059669] px-5 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#047857] active:scale-95 sm:text-sm dark:bg-[#34d399] dark:text-[#042116] dark:hover:bg-[#10b981]"
              >
                বুঝেছি
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
