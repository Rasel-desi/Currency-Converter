export type CurrencyCode =
  | 'USD'
  | 'INR'
  | 'BDT'
  | 'SAR'
  | 'AED'
  | 'MYR'
  | 'SGD'
  | 'EUR'
  | 'GBP';

export interface CurrencyMeta {
  code: CurrencyCode;
  nameBn: string;
  shortBn: string;
  symbol: string;
  defaultBuyBdtPer1: number;
  defaultSellBdtPer1: number;
}

export interface BuySellPair {
  buy: number;
  sell: number;
  updatedAt: string | null;
}

export interface RatesState {
  // 3 preset boxes for Today's Rate:
  // 1. বিডি (BDT ⇄ INR): 100 BDT = X INR
  bdInr: BuySellPair;
  // 2. রুপি (USD ⇄ INR): 1 USD = X INR
  usdInr: BuySellPair;
  // 3. ডলার (USD ⇄ BDT): 1 USD = X BDT
  usdBdt: BuySellPair;
  // Additional currencies (1 Foreign = X BDT)
  extraBdtRates: Record<Exclude<CurrencyCode, 'BDT' | 'INR' | 'USD'>, BuySellPair>;
}

export const CURRENCIES: CurrencyMeta[] = [
  {
    code: 'USD',
    nameBn: 'মার্কিন ডলার',
    shortBn: 'ডলার',
    symbol: '$',
    defaultBuyBdtPer1: 120,
    defaultSellBdtPer1: 122,
  },
  {
    code: 'INR',
    nameBn: 'ভারতীয় রুপি',
    shortBn: 'রুপি',
    symbol: '₹',
    defaultBuyBdtPer1: 100 / 79,
    defaultSellBdtPer1: 100 / 78,
  },
  {
    code: 'BDT',
    nameBn: 'বাংলাদেশী টাকা',
    shortBn: 'বিডি',
    symbol: '৳',
    defaultBuyBdtPer1: 1,
    defaultSellBdtPer1: 1,
  },
  {
    code: 'SAR',
    nameBn: 'সৌদি রিয়াল',
    shortBn: 'রিয়াল',
    symbol: '﷼',
    defaultBuyBdtPer1: 31.8,
    defaultSellBdtPer1: 32.5,
  },
  {
    code: 'AED',
    nameBn: 'দুবাই দিরহাম',
    shortBn: 'দিরহাম',
    symbol: 'د.إ',
    defaultBuyBdtPer1: 32.5,
    defaultSellBdtPer1: 33.2,
  },
  {
    code: 'MYR',
    nameBn: 'মালয়েশিয়ান রিঙ্গিত',
    shortBn: 'রিঙ্গিত',
    symbol: 'RM',
    defaultBuyBdtPer1: 26.8,
    defaultSellBdtPer1: 27.6,
  },
  {
    code: 'SGD',
    nameBn: 'সিঙ্গাপুর ডলার',
    shortBn: 'সিঙ্গাপুর ডলার',
    symbol: 'S$',
    defaultBuyBdtPer1: 89,
    defaultSellBdtPer1: 91,
  },
  {
    code: 'EUR',
    nameBn: 'ইউরো',
    shortBn: 'ইউরো',
    symbol: '€',
    defaultBuyBdtPer1: 129,
    defaultSellBdtPer1: 132,
  },
  {
    code: 'GBP',
    nameBn: 'ব্রিটিশ পাউন্ড',
    shortBn: 'পাউন্ড',
    symbol: '£',
    defaultBuyBdtPer1: 152,
    defaultSellBdtPer1: 156,
  },
];

export const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
const RATES_STORAGE_KEY = 'currency_converter_rates_v4';

export function getCurrencyMeta(code: CurrencyCode): CurrencyMeta {
  return CURRENCIES.find((c) => c.code === code) ?? CURRENCIES[0];
}

export function toEnDigits(s: string): string {
  return String(s)
    .replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)))
    .replace(/[,\u066B\u060C]/g, '')
    .replace(/\s+/g, '');
}

export function parseNum(s: string): number {
  const n = parseFloat(toEnDigits(s));
  return Number.isFinite(n) ? n : NaN;
}

export function fmt(n: number, max = 2): string {
  return n.toLocaleString('en-US', { maximumFractionDigits: max });
}

export function bnNum(n: number, max = 2): string {
  return fmt(n, max).replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]);
}

export function createDefaultRatesState(): RatesState {
  return {
    bdInr: { buy: 79, sell: 78, updatedAt: null },
    usdInr: { buy: 85, sell: 86, updatedAt: null },
    usdBdt: { buy: 120, sell: 122, updatedAt: null },
    extraBdtRates: {
      SAR: { buy: 31.8, sell: 32.5, updatedAt: null },
      AED: { buy: 32.5, sell: 33.2, updatedAt: null },
      MYR: { buy: 26.8, sell: 27.6, updatedAt: null },
      SGD: { buy: 89, sell: 91, updatedAt: null },
      EUR: { buy: 129, sell: 132, updatedAt: null },
      GBP: { buy: 152, sell: 156, updatedAt: null },
    },
  };
}

function isValidPair(p: unknown): p is BuySellPair {
  return (
    typeof p === 'object' &&
    p !== null &&
    typeof (p as BuySellPair).buy === 'number' &&
    (p as BuySellPair).buy > 0 &&
    typeof (p as BuySellPair).sell === 'number' &&
    (p as BuySellPair).sell > 0
  );
}

export function loadRatesState(): RatesState {
  const defaults = createDefaultRatesState();
  try {
    const raw = localStorage.getItem(RATES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        if (isValidPair(parsed.bdInr)) defaults.bdInr = parsed.bdInr;
        if (isValidPair(parsed.usdInr)) defaults.usdInr = parsed.usdInr;
        if (isValidPair(parsed.usdBdt)) defaults.usdBdt = parsed.usdBdt;
        if (parsed.extraBdtRates && typeof parsed.extraBdtRates === 'object') {
          (['SAR', 'AED', 'MYR', 'SGD', 'EUR', 'GBP'] as const).forEach((code) => {
            if (isValidPair(parsed.extraBdtRates[code])) {
              defaults.extraBdtRates[code] = parsed.extraBdtRates[code];
            }
          });
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  return defaults;
}

export function saveRatesState(state: RatesState): void {
  try {
    localStorage.setItem(RATES_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export type ExtraCode = Exclude<CurrencyCode, 'BDT' | 'INR' | 'USD'>;

export const EXTRA_CODES: ExtraCode[] = ['SAR', 'AED', 'MYR', 'SGD', 'EUR', 'GBP'];

export interface RatePairSnapshot {
  buy: number;
  sell: number;
}

export interface RateHistoryEntry {
  id: string;
  timestamp: number;
  bdInr: RatePairSnapshot;
  usdInr: RatePairSnapshot;
  usdBdt: RatePairSnapshot;
  extraRates?: Partial<Record<ExtraCode, RatePairSnapshot>>;
}

const RATE_HISTORY_STORAGE_KEY = 'currency_converter_rate_history_v1';
export const MAX_RATE_HISTORY_ITEMS = 400;

function isValidRateSnapshot(val: unknown): val is RatePairSnapshot {
  return (
    typeof val === 'object' &&
    val !== null &&
    typeof (val as RatePairSnapshot).buy === 'number' &&
    Number.isFinite((val as RatePairSnapshot).buy) &&
    (val as RatePairSnapshot).buy > 0 &&
    typeof (val as RatePairSnapshot).sell === 'number' &&
    Number.isFinite((val as RatePairSnapshot).sell) &&
    (val as RatePairSnapshot).sell > 0
  );
}

export function saveRateHistory(items: RateHistoryEntry[]): void {
  try {
    const sorted = [...items].sort((a, b) => b.timestamp - a.timestamp);
    localStorage.setItem(
      RATE_HISTORY_STORAGE_KEY,
      JSON.stringify(sorted.slice(0, MAX_RATE_HISTORY_ITEMS))
    );
  } catch {
    // ignore storage errors
  }
}

export function loadRateHistory(initialRates: RatesState): RateHistoryEntry[] {
  try {
    const raw = localStorage.getItem(RATE_HISTORY_STORAGE_KEY);
    if (raw === null) {
      const latestIso =
        initialRates.bdInr.updatedAt ||
        initialRates.usdInr.updatedAt ||
        initialRates.usdBdt.updatedAt;
      const seedTs = latestIso ? Date.parse(latestIso) : Date.now();
      const seed: RateHistoryEntry = {
        id: `seed-${Number.isFinite(seedTs) ? seedTs : Date.now()}`,
        timestamp: Number.isFinite(seedTs) ? seedTs : Date.now(),
        bdInr: { buy: initialRates.bdInr.buy, sell: initialRates.bdInr.sell },
        usdInr: { buy: initialRates.usdInr.buy, sell: initialRates.usdInr.sell },
        usdBdt: { buy: initialRates.usdBdt.buy, sell: initialRates.usdBdt.sell },
      };
      saveRateHistory([seed]);
      return [seed];
    }

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: RateHistoryEntry[] = [];
    for (const item of parsed) {
      if (
        typeof item !== 'object' ||
        item === null ||
        typeof item.id !== 'string' ||
        typeof item.timestamp !== 'number' ||
        !Number.isFinite(item.timestamp) ||
        !isValidRateSnapshot(item.bdInr) ||
        !isValidRateSnapshot(item.usdInr) ||
        !isValidRateSnapshot(item.usdBdt)
      ) {
        continue;
      }
      let cleanExtra: Partial<Record<ExtraCode, RatePairSnapshot>> | undefined;
      if (item.extraRates && typeof item.extraRates === 'object') {
        const extraAcc: Partial<Record<ExtraCode, RatePairSnapshot>> = {};
        let hasExtra = false;
        for (const code of EXTRA_CODES) {
          const snap = (item.extraRates as Record<string, unknown>)[code];
          if (isValidRateSnapshot(snap)) {
            extraAcc[code] = { buy: snap.buy, sell: snap.sell };
            hasExtra = true;
          }
        }
        if (hasExtra) cleanExtra = extraAcc;
      }
      valid.push({
        id: item.id,
        timestamp: item.timestamp,
        bdInr: { buy: item.bdInr.buy, sell: item.bdInr.sell },
        usdInr: { buy: item.usdInr.buy, sell: item.usdInr.sell },
        usdBdt: { buy: item.usdBdt.buy, sell: item.usdBdt.sell },
        ...(cleanExtra ? { extraRates: cleanExtra } : {}),
      });
    }
    valid.sort((a, b) => b.timestamp - a.timestamp);
    return valid.slice(0, MAX_RATE_HISTORY_ITEMS);
  } catch {
    return [];
  }
}

export function isSameRateSnapshot(a: RateHistoryEntry, b: RateHistoryEntry): boolean {
  if (
    a.bdInr.buy !== b.bdInr.buy ||
    a.bdInr.sell !== b.bdInr.sell ||
    a.usdInr.buy !== b.usdInr.buy ||
    a.usdInr.sell !== b.usdInr.sell ||
    a.usdBdt.buy !== b.usdBdt.buy ||
    a.usdBdt.sell !== b.usdBdt.sell
  ) {
    return false;
  }
  const aExtra = a.extraRates ?? {};
  const bExtra = b.extraRates ?? {};
  for (const code of EXTRA_CODES) {
    const sa = aExtra[code];
    const sb = bExtra[code];
    if (Boolean(sa) !== Boolean(sb)) return false;
    if (sa && sb && (sa.buy !== sb.buy || sa.sell !== sb.sell)) return false;
  }
  return true;
}

export function isSameCalendarDay(ts1: number, ts2: number): boolean {
  return new Date(ts1).toDateString() === new Date(ts2).toDateString();
}

export function toLocalDateKey(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getBdtPer1Unit(
  code: CurrencyCode,
  rates: RatesState,
  mode: 'buy' | 'sell'
): number {
  if (code === 'BDT') return 1;
  if (code === 'INR') return 100 / rates.bdInr[mode];
  if (code === 'USD') return rates.usdBdt[mode];
  return rates.extraBdtRates[code][mode];
}

export function getExchangeMultiplier(
  from: CurrencyCode,
  to: CurrencyCode,
  rates: RatesState,
  mode: 'buy' | 'sell'
): number {
  if (from === to) return 1;

  // Direct preset pair rates for BD, Rupee, Dollar
  if (from === 'BDT' && to === 'INR') return rates.bdInr[mode] / 100;
  if (from === 'INR' && to === 'BDT') return 100 / rates.bdInr[mode];

  if (from === 'USD' && to === 'INR') return rates.usdInr[mode];
  if (from === 'INR' && to === 'USD') return 1 / rates.usdInr[mode];

  if (from === 'USD' && to === 'BDT') return rates.usdBdt[mode];
  if (from === 'BDT' && to === 'USD') return 1 / rates.usdBdt[mode];

  // Cross rate via BDT
  const fromInBdt = getBdtPer1Unit(from, rates, mode);
  const toInBdt = getBdtPer1Unit(to, rates, mode);
  return fromInBdt / toInBdt;
}

export interface ProfitSummary {
  quantityLabel: string;
  quoteSymbol: string;
  quoteCode: CurrencyCode;
  buyTotal: number;
  sellTotal: number;
  profit: number;
  profitPct: number;
}

export function computePairProfit(
  from: CurrencyCode,
  to: CurrencyCode,
  fromAmount: number,
  toAmount: number,
  rates: RatesState
): ProfitSummary {
  const pairSet = new Set([from, to]);

  // Direct USD ⇄ INR settles in INR
  if (pairSet.has('USD') && pairSet.has('INR')) {
    const usdQty = from === 'USD' ? fromAmount : toAmount;
    const buyTotal = usdQty * rates.usdInr.buy;
    const sellTotal = usdQty * rates.usdInr.sell;
    const profit = sellTotal - buyTotal;
    return {
      quantityLabel: `${fmt(usdQty)} USD`,
      quoteSymbol: '₹',
      quoteCode: 'INR',
      buyTotal,
      sellTotal,
      profit,
      profitPct: buyTotal > 0 ? (profit / buyTotal) * 100 : 0,
    };
  }

  // Direct BDT ⇄ INR settles in BDT
  if (pairSet.has('BDT') && pairSet.has('INR')) {
    const inrQty = from === 'INR' ? fromAmount : toAmount;
    const buyTotal = inrQty * (100 / rates.bdInr.buy);
    const sellTotal = inrQty * (100 / rates.bdInr.sell);
    const profit = sellTotal - buyTotal;
    return {
      quantityLabel: `${fmt(inrQty)} INR`,
      quoteSymbol: '৳',
      quoteCode: 'BDT',
      buyTotal,
      sellTotal,
      profit,
      profitPct: buyTotal > 0 ? (profit / buyTotal) * 100 : 0,
    };
  }

  // Direct USD ⇄ BDT or any pair involving BDT settles in BDT
  if (from === 'BDT' || to === 'BDT') {
    const foreignCode = from === 'BDT' ? to : from;
    const foreignQty = from === 'BDT' ? toAmount : fromAmount;
    const buyTotal = foreignQty * getBdtPer1Unit(foreignCode, rates, 'buy');
    const sellTotal = foreignQty * getBdtPer1Unit(foreignCode, rates, 'sell');
    const profit = sellTotal - buyTotal;
    return {
      quantityLabel: `${fmt(foreignQty)} ${foreignCode}`,
      quoteSymbol: '৳',
      quoteCode: 'BDT',
      buyTotal,
      sellTotal,
      profit,
      profitPct: buyTotal > 0 ? (profit / buyTotal) * 100 : 0,
    };
  }

  // Any other foreign-to-foreign pair settles in To currency or BDT equivalent
  const buyTotal = fromAmount * getBdtPer1Unit(from, rates, 'buy');
  const sellTotal = fromAmount * getBdtPer1Unit(from, rates, 'sell');
  const profit = sellTotal - buyTotal;
  return {
    quantityLabel: `${fmt(fromAmount)} ${from}`,
    quoteSymbol: '৳',
    quoteCode: 'BDT',
    buyTotal,
    sellTotal,
    profit,
    profitPct: buyTotal > 0 ? (profit / buyTotal) * 100 : 0,
  };
}
