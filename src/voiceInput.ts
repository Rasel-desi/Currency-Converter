import { BN_DIGITS } from './currencies';

export type VoiceLang = 'bn-BD' | 'en-US';

export interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

export interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

export interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

export interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

export interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

export interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

export function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionConstructor() !== null;
}

const BN_WORD_NUMBERS: Record<string, number> = {
  শূন্য: 0,
  এক: 1,
  একে: 1,
  দুই: 2,
  দু: 2,
  তিন: 3,
  চার: 4,
  পাঁচ: 5,
  পাচ: 5,
  ছয়: 6,
  ছয়: 6,
  সাত: 7,
  আট: 8,
  নয়: 9,
  নয়: 9,
  দশ: 10,
  এগারো: 11,
  এগার: 11,
  বারো: 12,
  বার: 12,
  তেরো: 13,
  তের: 13,
  চৌদ্দ: 14,
  পনেরো: 15,
  পনের: 15,
  ষোলো: 16,
  ষোল: 16,
  সতেরো: 17,
  সতের: 17,
  আঠারো: 18,
  আঠার: 18,
  উনিশ: 19,
  বিশ: 20,
  কুড়ি: 20,
  একুশ: 21,
  বাইশ: 22,
  তেইশ: 23,
  চব্বিশ: 24,
  পঁচিশ: 25,
  পচিশ: 25,
  ছাব্বিশ: 26,
  সাতাশ: 27,
  আটাশ: 28,
  ঊনত্রিশ: 29,
  উনত্রিশ: 29,
  ত্রিশ: 30,
  একত্রিশ: 31,
  বত্রিশ: 32,
  তেত্রিশ: 33,
  চৌত্রিশ: 34,
  পঁয়ত্রিশ: 35,
  পয়ত্রিশ: 35,
  ছত্রিশ: 36,
  সাঁইত্রিশ: 37,
  আটত্রিশ: 38,
  ঊনচল্লিশ: 39,
  চল্লিশ: 40,
  একচল্লিশ: 41,
  বিয়াল্লিশ: 42,
  তেতাল্লিশ: 43,
  চুয়াল্লিশ: 44,
  পঁয়তাল্লিশ: 45,
  ছেচল্লিশ: 46,
  সাতচল্লিশ: 47,
  আটচল্লিশ: 48,
  ঊনপঞ্চাশ: 49,
  পঞ্চাশ: 50,
  একান্ন: 51,
  বায়ান্ন: 52,
  তিপ্পান্ন: 53,
  চুয়ান্ন: 54,
  পঞ্চান্ন: 55,
  ছাপ্পান্ন: 56,
  সাতান্ন: 57,
  আটান্ন: 58,
  ঊনষাট: 59,
  ষাট: 60,
  একষট্টি: 61,
  বাষট্টি: 62,
  তেষট্টি: 63,
  চৌষট্টি: 64,
  পঁয়ষট্টি: 65,
  ছেষট্টি: 66,
  সাতষট্টি: 67,
  আটষট্টি: 68,
  ঊনসত্তর: 69,
  সত্তর: 70,
  একাত্তর: 71,
  বাহাত্তর: 72,
  তিয়াত্তর: 73,
  চুয়াত্তর: 74,
  পঁচাত্তর: 75,
  ছিয়াত্তর: 76,
  সাতাত্তর: 77,
  আটাত্তর: 78,
  ঊনআশি: 79,
  আশি: 80,
  একাশি: 81,
  বিরাশি: 82,
  তিরাশি: 83,
  চুরাশি: 84,
  পঁচাশি: 85,
  ছিয়াশি: 86,
  সাতাশি: 87,
  আটাশি: 88,
  ঊননব্বই: 89,
  নব্বই: 90,
  একানব্বই: 91,
  বিরানব্বই: 92,
  তিরানব্বই: 93,
  চুরানব্বই: 94,
  পঁচানব্বই: 95,
  ছিয়ানব্বই: 96,
  সাতানব্বই: 97,
  আটানব্বই: 98,
  নিরানব্বই: 99,
  একশ: 100,
  একশো: 100,
  দুইশ: 200,
  দুইশো: 200,
  দুশো: 200,
  তিনশ: 300,
  তিনশো: 300,
  চারশ: 400,
  চারশো: 400,
  পাঁচশ: 500,
  পাঁচশো: 500,
  পাচশ: 500,
  পাচশো: 500,
  ছয়শ: 600,
  ছয়শো: 600,
  সাতশ: 700,
  সাতশো: 700,
  আটশ: 800,
  আটশো: 800,
  নয়শ: 900,
  নয়শো: 900,
  দেড়শ: 150,
  দেড়শো: 150,
  দেড়শ: 150,
  দেড়শো: 150,
  আড়াইশ: 250,
  আড়াইশো: 250,
  আড়াইশ: 250,
  আড়াইশো: 250,
  আধা: 0.5,
  অর্ধেক: 0.5,
  দেড়: 1.5,
  দেড়: 1.5,
  আড়াই: 2.5,
  আড়াই: 2.5,
};

const EN_SMALL_WORDS: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};

const SCALE_WORDS: Record<string, number> = {
  শত: 100,
  শো: 100,
  শ: 100,
  hundred: 100,
  হাজার: 1000,
  thousand: 1000,
  লক্ষ: 100000,
  লাখ: 100000,
  lakh: 100000,
  lac: 100000,
  কোটি: 10000000,
  crore: 10000000,
  million: 1000000,
};

const DECIMAL_WORDS = new Set(['.', 'দশমিক', 'পয়েন্ট', 'পয়েন্ট', 'point', 'dot']);
const HALF_PREFIXES = new Set(['সাড়ে', 'সাড়ে']);

function normalizeBnDigitsToEn(input: string): string {
  return input.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
}

function parseSpokenWordSequence(tokens: string[]): number | null {
  let total = 0;
  let current = 0;
  let pendingHalf = false;
  let matchedAny = false;

  for (const raw of tokens) {
    const token = raw.toLowerCase();
    if (!token || token === 'and' || token === 'এবং') continue;

    if (HALF_PREFIXES.has(token)) {
      pendingHalf = true;
      continue;
    }

    if (/^\d+(\.\d+)?$/.test(token)) {
      current += parseFloat(token);
      if (pendingHalf) {
        current += 0.5;
        pendingHalf = false;
      }
      matchedAny = true;
      continue;
    }

    if (token in BN_WORD_NUMBERS) {
      current += BN_WORD_NUMBERS[token];
      if (pendingHalf) {
        current += 0.5;
        pendingHalf = false;
      }
      matchedAny = true;
      continue;
    }

    if (token in EN_SMALL_WORDS) {
      current += EN_SMALL_WORDS[token];
      if (pendingHalf) {
        current += 0.5;
        pendingHalf = false;
      }
      matchedAny = true;
      continue;
    }

    if (token in SCALE_WORDS) {
      const scale = SCALE_WORDS[token];
      matchedAny = true;
      if (scale === 100) {
        current = (current === 0 ? 1 : current) * 100;
      } else {
        total += (current === 0 ? 1 : current) * scale;
        current = 0;
      }
    }
  }

  if (!matchedAny) return null;
  const result = total + current;
  return Number.isFinite(result) && result >= 0 ? result : null;
}

export function parseSpokenAmount(rawTranscript: string): string | null {
  const cleaned = normalizeBnDigitsToEn(rawTranscript)
    .replace(/,/g, '')
    .replace(/(\d)\s*\.\s*(\d)/g, '$1.$2')
    .replace(/৳|₹|\$|€|£/g, ' ')
    .trim();

  if (!cleaned) return null;

  // Check for spoken decimal markers like "পাঁচশো দশমিক পাঁচ" or "50 point 5"
  const tokens = cleaned
    .replace(/[।!?]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  const decimalIdx = tokens.findIndex((t) => DECIMAL_WORDS.has(t.toLowerCase()));
  if (decimalIdx !== -1) {
    const intTokens = tokens.slice(0, decimalIdx);
    const fracTokens = tokens.slice(decimalIdx + 1);
    const intPart = intTokens.length > 0 ? parseSpokenWordSequence(intTokens) : 0;
    const fracNumeric = fracTokens
      .map((t) => {
        if (/^\d+$/.test(t)) return t;
        const lower = t.toLowerCase();
        if (lower in BN_WORD_NUMBERS) return String(BN_WORD_NUMBERS[lower]);
        if (lower in EN_SMALL_WORDS) return String(EN_SMALL_WORDS[lower]);
        return '';
      })
      .join('');

    if (intPart !== null && fracNumeric.length > 0) {
      const combined = `${intPart}.${fracNumeric}`;
      const num = parseFloat(combined);
      if (Number.isFinite(num) && num >= 0) {
        return String(num);
      }
    }
  }

  // First check direct numeric match when transcript has explicit numbers (e.g. "500 টাকা", "1250.50")
  const numericMatches = cleaned.match(/\d+(?:\.\d+)?/g);
  if (numericMatches && numericMatches.length === 1 && tokens.every((t) => !SCALE_WORDS[t.toLowerCase()])) {
    const val = parseFloat(numericMatches[0]);
    if (Number.isFinite(val) && val >= 0) {
      return numericMatches[0];
    }
  }

  // Otherwise parse mixed number + scale words (e.g. "5 হাজার", "দুইশো পঞ্চাশ", "five hundred")
  const wordVal = parseSpokenWordSequence(tokens);
  if (wordVal !== null) {
    return String(wordVal);
  }

  // Final fallback: take first numeric token if any exists
  if (numericMatches && numericMatches.length > 0) {
    const val = parseFloat(numericMatches[0]);
    if (Number.isFinite(val) && val >= 0) {
      return numericMatches[0];
    }
  }

  return null;
}

export function mapSpeechErrorMessage(errorCode: string): string {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'মাইক্রোফোনের অনুমতি পাওয়া যায়নি। ব্রাউজার সেটিংস থেকে মাইক্রোফোন চালু করুন।';
    case 'no-speech':
      return 'কোনো কথা শোনা যায়নি। আবার মাইক্রোফোন চেপে স্পষ্টভাবে পরিমাণ বলুন।';
    case 'audio-capture':
      return 'মাইক্রোফোন পাওয়া যায়নি। আপনার ডিভাইসের মাইক্রোফোন সংযোগ পরীক্ষা করুন।';
    case 'network':
      return 'নেটওয়ার্ক সমস্যার কারণে ভয়েস শনাক্ত করা যায়নি। ইন্টারনেট সংযোগ দেখুন।';
    case 'aborted':
      return '';
    default:
      return 'ভয়েস ইনপুট নেওয়া যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।';
  }
}
