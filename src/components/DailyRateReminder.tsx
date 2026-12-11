import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, BellOff, BellRing, Check, ChevronDown, Clock } from 'lucide-react';
import { BN_DIGITS, RatesState, bnNum, toLocalDateKey } from '../currencies';

const REMINDER_STORAGE_KEY = 'currency_converter_daily_reminder_v1';

export interface ReminderSettings {
  enabled: boolean;
  time: string; // 24h "HH:MM"
  lastNotifiedDateKey: string | null;
}

export interface TriggeredReminderPayload {
  title: string;
  body: string;
  triggeredAt: string;
  isTest: boolean;
}

interface DailyRateReminderProps {
  rates: RatesState;
  onReminderTriggered?: (payload: TriggeredReminderPayload) => void;
}

type BrowserNotifPermission = NotificationPermission | 'unsupported';

function isValidTimeString(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return false;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  return hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59;
}

function loadReminderSettings(): ReminderSettings {
  const defaults: ReminderSettings = {
    enabled: false,
    time: '09:00',
    lastNotifiedDateKey: null,
  };
  try {
    const raw = localStorage.getItem(REMINDER_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return defaults;
    return {
      enabled: Boolean(parsed.enabled),
      time: isValidTimeString(parsed.time) ? parsed.time : defaults.time,
      lastNotifiedDateKey:
        typeof parsed.lastNotifiedDateKey === 'string' ? parsed.lastNotifiedDateKey : null,
    };
  } catch {
    return defaults;
  }
}

function saveReminderSettings(settings: ReminderSettings): void {
  try {
    localStorage.setItem(REMINDER_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

function toBnDigitsStr(str: string): string {
  return str.replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]);
}

function formatTimeBn(time24: string): string {
  const [hhRaw, mmRaw] = time24.split(':').map(Number);
  if (!Number.isFinite(hhRaw) || !Number.isFinite(mmRaw)) return toBnDigitsStr(time24);
  const period =
    hhRaw < 5
      ? 'রাত'
      : hhRaw < 12
        ? 'সকাল'
        : hhRaw < 15
          ? 'দুপুর'
          : hhRaw < 18
            ? 'বিকাল'
            : hhRaw < 20
              ? 'সন্ধ্যা'
              : 'রাত';
  const hour12 = hhRaw % 12 === 0 ? 12 : hhRaw % 12;
  const minStr = String(mmRaw).padStart(2, '0');
  return `${period} ${toBnDigitsStr(String(hour12))}:${toBnDigitsStr(minStr)}`;
}

function getPermissionState(): BrowserNotifPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

function parseTimeMinutes(timeStr: string): { hh: number; mm: number; totalMinutes: number } {
  const [hhStr, mmStr] = timeStr.split(':');
  const hh = Number(hhStr);
  const mm = Number(mmStr);
  const safeH = Number.isFinite(hh) && hh >= 0 && hh <= 23 ? hh : 9;
  const safeM = Number.isFinite(mm) && mm >= 0 && mm <= 59 ? mm : 0;
  return { hh: safeH, mm: safeM, totalMinutes: safeH * 60 + safeM };
}

export default function DailyRateReminder({
  rates,
  onReminderTriggered,
}: DailyRateReminderProps) {
  const [settings, setSettings] = useState<ReminderSettings>(() => loadReminderSettings());
  const [isOpen, setIsOpen] = useState<boolean>(() => loadReminderSettings().enabled);
  const [permission, setPermission] = useState<BrowserNotifPermission>(() =>
    getPermissionState()
  );
  const [feedback, setFeedback] = useState<{ text: string; isError?: boolean } | null>(null);

  const swRegistrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const ratesRef = useRef<RatesState>(rates);
  ratesRef.current = rates;
  const onReminderTriggeredRef = useRef(onReminderTriggered);
  onReminderTriggeredRef.current = onReminderTriggered;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // Keep localStorage synced
  useEffect(() => {
    saveReminderSettings(settings);
  }, [settings]);

  // Register lightweight service worker (optional; fails gracefully if blocked)
  const ensureServiceWorker = useCallback(async (): Promise<ServiceWorkerRegistration | null> => {
    if (swRegistrationRef.current) return swRegistrationRef.current;
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
    try {
      const reg = await navigator.serviceWorker.register('/sw.js');
      swRegistrationRef.current = reg;
      return reg;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    if (settings.enabled) {
      void ensureServiceWorker();
    }
  }, [settings.enabled, ensureServiceWorker]);

  // Sync browser notification permission when returning to tab
  useEffect(() => {
    const syncPermission = () => setPermission(getPermissionState());
    window.addEventListener('focus', syncPermission);
    document.addEventListener('visibilitychange', syncPermission);
    return () => {
      window.removeEventListener('focus', syncPermission);
      document.removeEventListener('visibilitychange', syncPermission);
    };
  }, []);

  const buildNotificationPayload = useCallback((isTest: boolean): TriggeredReminderPayload => {
    const r = ratesRef.current;
    const title = isTest
      ? 'টেস্ট রিমাইন্ডার · আজকের এক্সচেঞ্জ রেট'
      : 'আজকের এক্সচেঞ্জ রেট যাচাই করুন';
    const body = `বিডি: ${bnNum(r.bdInr.buy)}/${bnNum(r.bdInr.sell)} · রুপি: ${bnNum(
      r.usdInr.buy
    )}/${bnNum(r.usdInr.sell)} · ডলার: ${bnNum(r.usdBdt.buy)}/${bnNum(
      r.usdBdt.sell
    )} — সর্বশেষ রেট দেখে নিন।`;
    return {
      title,
      body,
      triggeredAt: toBnDigitsStr(
        new Date().toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        })
      ),
      isTest,
    };
  }, []);

  const dispatchNotification = useCallback(
    async (isTest: boolean): Promise<'browser' | 'in-app'> => {
      const payload = buildNotificationPayload(isTest);
      onReminderTriggeredRef.current?.(payload);

      const currentPerm = getPermissionState();
      setPermission(currentPerm);

      if (currentPerm !== 'granted') {
        return 'in-app';
      }

      try {
        const reg = await ensureServiceWorker();
        if (reg && typeof reg.showNotification === 'function') {
          await reg.showNotification(payload.title, {
            body: payload.body,
            tag: isTest ? 'daily-rate-reminder-test' : 'daily-rate-reminder',
            renotify: true,
            data: { url: '/' },
          } as NotificationOptions);
          return 'browser';
        }
      } catch {
        // Fallback to standard Notification constructor
      }

      try {
        const notif = new Notification(payload.title, {
          body: payload.body,
          tag: isTest ? 'daily-rate-reminder-test' : 'daily-rate-reminder',
        });
        notif.onclick = () => {
          window.focus();
          notif.close();
        };
        return 'browser';
      } catch {
        return 'in-app';
      }
    },
    [buildNotificationPayload, ensureServiceWorker]
  );

  const checkAndTriggerDueReminder = useCallback(async () => {
    const cur = settingsRef.current;
    if (!cur.enabled) return;

    const now = new Date();
    const todayKey = toLocalDateKey(now.getTime());
    if (cur.lastNotifiedDateKey === todayKey) return;

    const { totalMinutes } = parseTimeMinutes(cur.time);
    const nowMinutes = now.getHours() * 60 + now.getMinutes();

    if (nowMinutes >= totalMinutes) {
      setSettings((prev) => {
        if (!prev.enabled || prev.lastNotifiedDateKey === todayKey) return prev;
        return { ...prev, lastNotifiedDateKey: todayKey };
      });
      await dispatchNotification(false);
    }
  }, [dispatchNotification]);

  // Exact timer + periodic polling + wake catch-up
  useEffect(() => {
    if (!settings.enabled) return;

    const scheduleExactTimeout = () => {
      const now = new Date();
      const todayKey = toLocalDateKey(now.getTime());
      const { hh, mm } = parseTimeMinutes(settings.time);
      const target = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
        hh,
        mm,
        0,
        0
      );

      // If target has already passed today AND we already notified today, schedule tomorrow
      if (target.getTime() <= now.getTime() && settings.lastNotifiedDateKey === todayKey) {
        target.setDate(target.getDate() + 1);
      }

      const delay = Math.max(250, target.getTime() - now.getTime());
      return window.setTimeout(() => {
        void checkAndTriggerDueReminder();
      }, Math.min(delay, 2_147_483_647));
    };

    const timeoutId = scheduleExactTimeout();
    const intervalId = window.setInterval(() => {
      void checkAndTriggerDueReminder();
    }, 20_000);

    const onWake = () => {
      if (document.visibilityState === 'visible') {
        void checkAndTriggerDueReminder();
      }
    };
    window.addEventListener('focus', onWake);
    document.addEventListener('visibilitychange', onWake);

    return () => {
      window.clearTimeout(timeoutId);
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onWake);
      document.removeEventListener('visibilitychange', onWake);
    };
  }, [settings.enabled, settings.time, settings.lastNotifiedDateKey, checkAndTriggerDueReminder]);

  const requestBrowserPermission = async (): Promise<BrowserNotifPermission> => {
    const current = getPermissionState();
    if (current === 'unsupported') {
      setPermission('unsupported');
      return 'unsupported';
    }
    if (current === 'granted' || current === 'denied') {
      setPermission(current);
      return current;
    }
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      return result;
    } catch {
      const fallback = getPermissionState();
      setPermission(fallback);
      return fallback;
    }
  };

  const handleToggleEnabled = async () => {
    setFeedback(null);
    if (settings.enabled) {
      setSettings((prev) => ({ ...prev, enabled: false }));
      setFeedback({ text: 'দৈনিক রেট রিমাইন্ডার বন্ধ করা হয়েছে।' });
      return;
    }

    const nextPerm = await requestBrowserPermission();
    void ensureServiceWorker();

    const now = new Date();
    const todayKey = toLocalDateKey(now.getTime());
    const { totalMinutes } = parseTimeMinutes(settings.time);
    const nowMinutes = now.getHours() * 60 + now.getMinutes();

    // If the chosen time already passed right before enabling, start clean for tomorrow unless user shifts time forward
    const nextLastKey = nowMinutes > totalMinutes ? todayKey : null;

    setSettings((prev) => ({
      ...prev,
      enabled: true,
      lastNotifiedDateKey:
        prev.lastNotifiedDateKey === todayKey ? prev.lastNotifiedDateKey : nextLastKey,
    }));
    setIsOpen(true);

    if (nextPerm === 'granted') {
      setFeedback({
        text: `চালু হয়েছে! প্রতিদিন ${formatTimeBn(settings.time)} মিনিটে নোটিফিকেশন পাবেন।`,
      });
    } else if (nextPerm === 'denied') {
      setFeedback({
        text: `চালু হয়েছে (অ্যাপ-ভেতরের অ্যালার্ট)। ব্রাউজার নোটিফিকেশন ব্লক করা আছে — চাইলে ব্রাউজার সেটিংস থেকে Allow করুন।`,
      });
    } else {
      setFeedback({
        text: `চালু হয়েছে! নির্ধারিত সময়ে (${formatTimeBn(settings.time)}) অ্যাপে রিমাইন্ডার দেখানো হবে।`,
      });
    }
  };

  const handleTimeChange = (newTime: string) => {
    if (!isValidTimeString(newTime)) return;
    setFeedback(null);

    const now = new Date();
    const todayKey = toLocalDateKey(now.getTime());
    const { totalMinutes } = parseTimeMinutes(newTime);
    const nowMinutes = now.getHours() * 60 + now.getMinutes();

    setSettings((prev) => ({
      ...prev,
      time: newTime,
      // If user moves scheduled time into the future today, allow it to fire today
      lastNotifiedDateKey: nowMinutes < totalMinutes ? null : prev.lastNotifiedDateKey === todayKey ? todayKey : null,
    }));

    if (settings.enabled) {
      setFeedback({
        text: `সময় আপডেট হয়েছে: প্রতিদিন ${formatTimeBn(newTime)}।`,
      });
    }
  };

  const handleTestNotification = async () => {
    setFeedback(null);
    let currentPerm = getPermissionState();
    if (currentPerm === 'default') {
      currentPerm = await requestBrowserPermission();
    }
    const mode = await dispatchNotification(true);
    if (mode === 'browser') {
      setFeedback({ text: 'টেস্ট পুশ নোটিফিকেশন পাঠানো হয়েছে!' });
    } else if (currentPerm === 'denied') {
      setFeedback({
        text: 'ব্রাউজার নোটিফিকেশন ব্লক করা থাকায় অ্যাপের ভেতরে টেস্ট রিমাইন্ডার দেখানো হয়েছে।',
      });
    } else {
      setFeedback({
        text: 'এই ব্রাউজারে পুশ নোটিফিকেশন সমর্থিত নয়, তাই অ্যাপের ভেতরে টেস্ট রিমাইন্ডার দেখানো হয়েছে।',
      });
    }
  };

  // Compute next reminder day label ("আজ" or "আগামীকাল")
  const nextScheduleLabel = (() => {
    if (!settings.enabled) return 'বন্ধ আছে';
    const now = new Date();
    const todayKey = toLocalDateKey(now.getTime());
    const { totalMinutes } = parseTimeMinutes(settings.time);
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const isTomorrow =
      settings.lastNotifiedDateKey === todayKey || nowMinutes >= totalMinutes;
    return `${isTomorrow ? 'আগামীকাল' : 'আজ'} ${formatTimeBn(settings.time)}`;
  })();

  return (
    <div className="mt-2.5 border-t border-slate-200/75 pt-2.5 dark:border-white/10">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-controls="daily-rate-reminder-panel"
        className="flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-200/85 bg-white/80 px-3 py-2 text-left transition-colors hover:bg-white dark:border-white/12 dark:bg-white/5 dark:hover:bg-white/10"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
              settings.enabled
                ? 'bg-emerald-500/15 text-[#047857] dark:bg-emerald-400/20 dark:text-[#34d399]'
                : 'bg-slate-200/80 text-[#475569] dark:bg-white/10 dark:text-[#94a89d]'
            }`}
            aria-hidden="true"
          >
            {settings.enabled ? (
              <BellRing className="h-3.5 w-3.5" />
            ) : (
              <Bell className="h-3.5 w-3.5" />
            )}
          </span>
          <div className="min-w-0">
            <div className="truncate text-xs font-bold text-[#0f172a] dark:text-[#f1f5f9]">
              দৈনিক রেট রিমাইন্ডার
            </div>
            <div className="truncate text-[11px] font-medium text-[#475569] tabular-nums dark:text-[#94a89d]">
              {settings.enabled
                ? `চালু · পরবর্তী: ${nextScheduleLabel}`
                : 'প্রতিদিন নির্দিষ্ট সময়ে রেট দেখার রিমাইন্ডার সেট করুন'}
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
          id="daily-rate-reminder-panel"
          className="mt-2 rounded-2xl border border-slate-200/85 bg-white/90 p-3.5 shadow-2xs dark:border-white/12 dark:bg-black/30"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-xs font-extrabold text-[#0f172a] dark:text-[#f1f5f9]">
                প্রতিদিনের পুশ নোটিফিকেশন
              </div>
              <p className="mt-0.5 text-[11px] leading-relaxed text-[#475569] dark:text-[#94a89d]">
                আপনার পছন্দের সময়ে সর্বশেষ এক্সচেঞ্জ রেট যাচাই করার কথা মনে করিয়ে দেবে।
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={settings.enabled}
              aria-label="দৈনিক রেট রিমাইন্ডার চালু বা বন্ধ করুন"
              onClick={handleToggleEnabled}
              className={`inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold transition-all active:scale-95 ${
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
                  <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>চালু করুন</span>
                </>
              )}
            </button>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-2.5 border-t border-slate-200/80 pt-3 sm:grid-cols-[1fr_auto] sm:items-end dark:border-white/10">
            <div>
              <label
                htmlFor="daily-reminder-time-input"
                className="flex items-center gap-1.5 text-[11px] font-bold text-[#334155] dark:text-[#cbd5e1]"
              >
                <Clock className="h-3.5 w-3.5 text-[#059669] dark:text-[#34d399]" aria-hidden="true" />
                <span>রিমাইন্ডারের সময় ({formatTimeBn(settings.time)})</span>
              </label>
              <input
                id="daily-reminder-time-input"
                type="time"
                value={settings.time}
                onChange={(e) => handleTimeChange(e.target.value)}
                className="mt-1.5 min-h-[40px] w-full rounded-xl border border-slate-300/90 bg-white px-3 py-1.5 text-sm font-bold text-[#0f172a] outline-none transition-colors focus:border-[#059669] tabular-nums dark:border-white/15 dark:bg-black/35 dark:text-[#f1f5f9] dark:focus:border-[#34d399]"
              />
            </div>

            <button
              type="button"
              onClick={handleTestNotification}
              className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-sky-300/90 bg-sky-50/85 px-3.5 py-1.5 text-xs font-bold text-[#0369a1] transition-colors hover:bg-sky-100 active:scale-95 dark:border-sky-400/35 dark:bg-sky-500/15 dark:text-[#7dd3fc] dark:hover:bg-sky-500/25"
            >
              <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
              <span>টেস্ট নোটিফিকেশন</span>
            </button>
          </div>

          {/* Browser Permission Status Line */}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium text-[#475569] dark:text-[#94a89d]">
            <span>
              নোটিফিকেশন অনুমতি:{' '}
              <strong
                className={
                  permission === 'granted'
                    ? 'text-[#059669] dark:text-[#34d399]'
                    : permission === 'denied'
                      ? 'text-[#dc2626] dark:text-[#f87171]'
                      : 'text-[#b45309] dark:text-[#fbbf24]'
                }
              >
                {permission === 'granted'
                  ? 'অনুমোদিত'
                  : permission === 'denied'
                    ? 'ব্লক করা (ইন-অ্যাপ অ্যালার্ট চালু)'
                    : permission === 'unsupported'
                      ? 'ব্রাউজারে অসমর্থিত (ইন-অ্যাপ অ্যালার্ট চালু)'
                      : 'অপেক্ষমান'}
              </strong>
            </span>

            {permission === 'default' && (
              <button
                type="button"
                onClick={requestBrowserPermission}
                className="cursor-pointer font-bold text-[#047857] underline underline-offset-2 hover:text-[#059669] dark:text-[#34d399]"
              >
                অনুমতি দিন
              </button>
            )}
          </div>

          {feedback && (
            <div
              role="status"
              className={`mt-2 text-xs font-semibold ${
                feedback.isError
                  ? 'text-[#dc2626] dark:text-[#f87171]'
                  : 'text-[#059669] dark:text-[#34d399]'
              }`}
            >
              {feedback.text}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
