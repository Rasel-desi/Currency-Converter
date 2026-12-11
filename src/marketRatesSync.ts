import {
  BN_DIGITS,
  EXTRA_CODES,
  ExtraCode,
  RatesState,
} from './currencies';

export const MARKET_SYNC_STORAGE_KEY = 'currency_converter_market_sync_v1';
export const MARKET_SYNC_INTERVAL_MS = 60 * 60 * 1000; // 60 minutes

export interface MarketSyncSettingsState {
  enabled: boolean;
  lastSyncedAt: number | null;
  lastError: string | null;
}

export function loadMarketSyncSettings(): MarketSyncSettingsState {
  const defaults: MarketSyncSettingsState = {
    enabled: true,
    lastSyncedAt: null,
    lastError: null,
  };
  try {
    const raw = localStorage.getItem(MARKET_SYNC_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return defaults;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      lastSyncedAt:
        typeof parsed.lastSyncedAt === 'number' && Number.isFinite(parsed.lastSyncedAt)
          ? parsed.lastSyncedAt
          : null,
      lastError: typeof parsed.lastError === 'string' ? parsed.lastError : null,
    };
  } catch {
    return defaults;
  }
}

export function saveMarketSyncSettings(state: MarketSyncSettingsState): void {
  try {
    localStorage.setItem(MARKET_SYNC_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

function roundTo(val: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

function applySpreadAroundMid(
  marketMid: number,
  currentBuy: number,
  currentSell: number,
  decimals: number
): { buy: number; sell: number } {
  const curMid = (currentBuy + currentSell) / 2;
  if (
    Number.isFinite(curMid) &&
    curMid > 0 &&
    Number.isFinite(currentBuy) &&
    currentBuy > 0 &&
    Number.isFinite(currentSell) &&
    currentSell > 0
  ) {
    const buy = roundTo(marketMid * (currentBuy / curMid), decimals);
    const sell = roundTo(marketMid * (currentSell / curMid), decimals);
    return {
      buy: buy > 0 ? buy : roundTo(marketMid, decimals),
      sell: sell > 0 ? sell : roundTo(marketMid, decimals),
    };
  }
  const rounded = roundTo(marketMid, decimals);
  return { buy: rounded, sell: rounded };
}

interface ExchangeApiPayload {
  rates?: Record<string, unknown>;
}

const MARKET_ENDPOINTS = [
  'https://open.er-api.com/v6/latest/USD',
  'https://api.exchangerate-api.com/v4/latest/USD',
];

async function fetchUsdRatesMap(signal?: AbortSignal): Promise<Record<string, number>> {
  let lastErr: Error | null = null;

  for (const url of MARKET_ENDPOINTS) {
    try {
      const response = await fetch(url, {
        method: 'GET',
        cache: 'no-store',
        signal,
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = (await response.json()) as ExchangeApiPayload;
      const rawRates = data?.rates;
      if (!rawRates || typeof rawRates !== 'object') {
        throw new Error('Invalid rates payload');
      }

      const cleanRates: Record<string, number> = {};
      for (const [code, val] of Object.entries(rawRates)) {
        if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
          cleanRates[code] = val;
        }
      }

      if (!cleanRates.BDT || !cleanRates.INR) {
        throw new Error('Missing BDT or INR market rate');
      }

      return cleanRates;
    } catch (err) {
      if (signal?.aborted) {
        throw err;
      }
      lastErr = err instanceof Error ? err : new Error('Network error');
    }
  }

  throw lastErr ?? new Error('Unable to fetch market rates');
}

export async function fetchLiveMarketRates(
  currentRates: RatesState,
  signal?: AbortSignal
): Promise<{ rates: RatesState; syncedAt: number }> {
  const usdRates = await fetchUsdRatesMap(signal);
  const syncedAt = Date.now();
  const updatedIso = new Date(syncedAt).toISOString();

  const usdBdtMid = usdRates.BDT;
  const usdInrMid = usdRates.INR;
  const bdInrMid = (usdInrMid / usdBdtMid) * 100;

  const bdInrPair = applySpreadAroundMid(
    bdInrMid,
    currentRates.bdInr.buy,
    currentRates.bdInr.sell,
    2
  );
  const usdInrPair = applySpreadAroundMid(
    usdInrMid,
    currentRates.usdInr.buy,
    currentRates.usdInr.sell,
    2
  );
  const usdBdtPair = applySpreadAroundMid(
    usdBdtMid,
    currentRates.usdBdt.buy,
    currentRates.usdBdt.sell,
    2
  );

  const nextExtra = { ...currentRates.extraBdtRates };
  for (const code of EXTRA_CODES) {
    const perUsd = usdRates[code];
    if (typeof perUsd === 'number' && Number.isFinite(perUsd) && perUsd > 0) {
      const foreignInBdtMid = usdBdtMid / perUsd;
      const prevPair = currentRates.extraBdtRates[code as ExtraCode];
      const adjusted = applySpreadAroundMid(
        foreignInBdtMid,
        prevPair.buy,
        prevPair.sell,
        2
      );
      nextExtra[code as ExtraCode] = {
        buy: adjusted.buy,
        sell: adjusted.sell,
        updatedAt: updatedIso,
      };
    }
  }

  return {
    syncedAt,
    rates: {
      bdInr: { ...bdInrPair, updatedAt: updatedIso },
      usdInr: { ...usdInrPair, updatedAt: updatedIso },
      usdBdt: { ...usdBdtPair, updatedAt: updatedIso },
      extraBdtRates: nextExtra,
    },
  };
}

export function formatSyncTimeBn(ts: number): string {
  const raw = new Date(ts).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return raw.replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]);
}
