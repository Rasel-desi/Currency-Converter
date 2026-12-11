import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Calculator as CalcIcon, Delete } from 'lucide-react';
import type { CurrencyMeta } from '../currencies';
import CalculatorHistoryLog, {
  CALC_HISTORY_EVENT,
  CalcHistoryEntry,
  MAX_CALC_HISTORY_ITEMS,
  loadCalcHistory,
  saveCalcHistory,
} from './CalculatorHistoryLog';

interface CalculatorProps {
  fromCurrency: CurrencyMeta;
  toCurrency: CurrencyMeta;
  onSendToFrom: (value: number) => void;
  onSendToTo: (value: number) => void;
}

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';

export function toBnDigits(str: string): string {
  return str.replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]);
}

export function evaluateExpression(expr: string): number | null {
  const cleaned = expr
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/\s+/g, '');

  if (!cleaned) return null;

  const normalized = cleaned.replace(/[+\-*/]+$/, '');
  if (!normalized) return null;

  const tokens: string[] = [];
  let i = 0;
  while (i < normalized.length) {
    const ch = normalized[i];
    if (
      (ch >= '0' && ch <= '9') ||
      ch === '.' ||
      (ch === '-' && (tokens.length === 0 || ['+', '-', '*', '/'].includes(tokens[tokens.length - 1])))
    ) {
      let numStr = ch;
      i++;
      while (i < normalized.length && ((normalized[i] >= '0' && normalized[i] <= '9') || normalized[i] === '.')) {
        numStr += normalized[i];
        i++;
      }
      if (
        i < normalized.length &&
        (normalized[i] === 'e' || normalized[i] === 'E') &&
        numStr !== '-' &&
        numStr !== '.' &&
        numStr !== '-.'
      ) {
        let expPart = normalized[i];
        let j = i + 1;
        if (j < normalized.length && (normalized[j] === '+' || normalized[j] === '-')) {
          expPart += normalized[j];
          j++;
        }
        let expDigits = '';
        while (j < normalized.length && normalized[j] >= '0' && normalized[j] <= '9') {
          expDigits += normalized[j];
          j++;
        }
        if (expDigits.length > 0) {
          numStr += expPart + expDigits;
          i = j;
        }
      }
      if (i < normalized.length && normalized[i] === '%') {
        const val = parseFloat(numStr);
        if (!Number.isFinite(val)) return null;
        tokens.push(String(val / 100));
        i++;
      } else {
        if (numStr === '-' || numStr === '.' || numStr === '-.') return null;
        tokens.push(numStr);
      }
    } else if (['+', '-', '*', '/'].includes(ch)) {
      tokens.push(ch);
      i++;
    } else {
      return null;
    }
  }

  if (tokens.length === 0) return null;

  const pass1: (number | string)[] = [];
  let idx = 0;
  while (idx < tokens.length) {
    const t = tokens[idx];
    if (t === '*' || t === '/') {
      const prev = pass1.pop();
      const nextRaw = tokens[idx + 1];
      if (typeof prev !== 'number' || nextRaw === undefined) return null;
      const next = parseFloat(nextRaw);
      if (!Number.isFinite(next)) return null;
      if (t === '/' && next === 0) return NaN;
      pass1.push(t === '*' ? prev * next : prev / next);
      idx += 2;
    } else {
      const n = parseFloat(t);
      if (['+', '-'].includes(t)) {
        pass1.push(t);
      } else if (Number.isFinite(n)) {
        pass1.push(n);
      } else {
        return null;
      }
      idx++;
    }
  }

  if (typeof pass1[0] !== 'number') return null;
  let result = pass1[0];
  for (let j = 1; j < pass1.length; j += 2) {
    const op = pass1[j];
    const rhs = pass1[j + 1];
    if (typeof rhs !== 'number') return null;
    if (op === '+') result += rhs;
    else if (op === '-') result -= rhs;
    else return null;
  }

  return Math.round(result * 1e10) / 1e10;
}

export function formatCalcNumber(num: number): string {
  if (!Number.isFinite(num)) return 'ত্রুটি';
  return num.toLocaleString('en-US', { maximumFractionDigits: 6 });
}

function toPlainNumberString(num: number): string {
  return Math.abs(num) < 1e15
    ? num.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 10 })
    : String(num);
}

export default function Calculator({
  fromCurrency,
  toCurrency,
  onSendToFrom,
  onSendToTo,
}: CalculatorProps) {
  const [expression, setExpression] = useState<string>('0');
  const [justEvaluated, setJustEvaluated] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [history, setHistory] = useState<CalcHistoryEntry[]>(loadCalcHistory);
  const [memory, setMemory] = useState<number>(0);
  const [lastAnswer, setLastAnswer] = useState<number>(0);
  const [checkIndex, setCheckIndex] = useState<number | null>(null);
  const [calcNotice, setCalcNotice] = useState<string | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const syncHistory = () => setHistory(loadCalcHistory());
    window.addEventListener(CALC_HISTORY_EVENT, syncHistory);
    return () => {
      window.removeEventListener(CALC_HISTORY_EVENT, syncHistory);
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const operators = ['+', '-', '×', '÷'];

  const showCalcNotice = (msg: string) => {
    setCalcNotice(msg);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setCalcNotice(null);
      noticeTimerRef.current = null;
    }, 2400);
  };

  const appendDigit = (digit: string) => {
    setErrorMsg(null);
    setCheckIndex(null);
    if (justEvaluated) {
      setExpression(digit === '.' ? '0.' : digit === '00' ? '0' : digit);
      setJustEvaluated(false);
      return;
    }

    if (expression === '0') {
      if (digit === '0' || digit === '00') return;
      if (digit === '.') {
        setExpression('0.');
        return;
      }
      setExpression(digit);
      return;
    }

    if (digit === '.') {
      const parts = expression.split(/[+\-×÷]/);
      const currentSegment = parts[parts.length - 1];
      if (currentSegment.includes('.')) return;
      if (currentSegment === '' || currentSegment.endsWith('%')) {
        setExpression(expression + (currentSegment.endsWith('%') ? '×0.' : '0.'));
        return;
      }
    }

    const lastChar = expression[expression.length - 1];
    if (lastChar === '%') {
      setExpression(expression + '×' + (digit === '00' ? '0' : digit));
      return;
    }

    setExpression(expression + digit);
  };

  const appendOperator = (op: string) => {
    setErrorMsg(null);
    setJustEvaluated(false);
    setCheckIndex(null);

    const lastChar = expression[expression.length - 1];
    if (operators.includes(lastChar)) {
      setExpression(expression.slice(0, -1) + op);
      return;
    }
    if (lastChar === '.') {
      setExpression(expression + '0' + op);
      return;
    }
    setExpression(expression + op);
  };

  const appendPercent = () => {
    setErrorMsg(null);
    setJustEvaluated(false);
    setCheckIndex(null);
    const lastChar = expression[expression.length - 1];
    if (operators.includes(lastChar) || lastChar === '%' || lastChar === '.') return;
    setExpression(expression + '%');
  };

  const handleClear = () => {
    setExpression('0');
    setJustEvaluated(false);
    setErrorMsg(null);
    setCheckIndex(null);
    setCalcNotice(null);
  };

  const handleBackspace = () => {
    setErrorMsg(null);
    setCheckIndex(null);
    if (justEvaluated) {
      setExpression('0');
      setJustEvaluated(false);
      return;
    }
    if (expression.length <= 1) {
      setExpression('0');
      return;
    }
    setExpression(expression.slice(0, -1));
  };

  const insertValueIntoExpression = (val: number) => {
    const valStr = toPlainNumberString(val);
    setErrorMsg(null);
    setCheckIndex(null);

    if (justEvaluated || expression === '0') {
      setExpression(valStr);
      setJustEvaluated(false);
      return;
    }

    const lastChar = expression[expression.length - 1];
    if (operators.includes(lastChar)) {
      if (val < 0 && (lastChar === '+' || lastChar === '-')) {
        const absStr = toPlainNumberString(Math.abs(val));
        setExpression(expression.slice(0, -1) + (lastChar === '+' ? '-' : '+') + absStr);
      } else {
        setExpression(expression + valStr);
      }
      return;
    }
    if (lastChar === '%') {
      setExpression(expression + '×' + valStr);
      return;
    }
    setExpression(valStr);
  };

  const handleMemoryAdd = () => {
    const val = evaluateExpression(expression);
    if (val === null || !Number.isFinite(val)) {
      setErrorMsg('সঠিক সংখ্যা না থাকায় M+ করা যায়নি');
      return;
    }
    setErrorMsg(null);
    setCheckIndex(null);
    const nextMem = Math.round((memory + val) * 1e10) / 1e10;
    setMemory(nextMem);
    setJustEvaluated(true);
    showCalcNotice(`M+ যোগ হয়েছে (M = ${formatCalcNumber(nextMem)})`);
  };

  const handleMemorySubtract = () => {
    const val = evaluateExpression(expression);
    if (val === null || !Number.isFinite(val)) {
      setErrorMsg('সঠিক সংখ্যা না থাকায় M- করা যায়নি');
      return;
    }
    setErrorMsg(null);
    setCheckIndex(null);
    const nextMem = Math.round((memory - val) * 1e10) / 1e10;
    setMemory(nextMem);
    setJustEvaluated(true);
    showCalcNotice(`M- বিয়োগ হয়েছে (M = ${formatCalcNumber(nextMem)})`);
  };

  const handleMemoryRecall = () => {
    insertValueIntoExpression(memory);
    showCalcNotice(`MR মেমোরি (${formatCalcNumber(memory)}) বসানো হয়েছে`);
  };

  const handleClearMemory = () => {
    setMemory(0);
    showCalcNotice('মেমোরি (M) পরিষ্কার হয়েছে');
  };

  const handleInsertAns = () => {
    insertValueIntoExpression(lastAnswer);
    showCalcNotice(`ANS (${formatCalcNumber(lastAnswer)}) বসানো হয়েছে`);
  };

  const handleCheckStep = () => {
    setErrorMsg(null);
    if (history.length === 0) {
      showCalcNotice('চেক করার মতো পূর্বের কোনো হিসাব নেই');
      return;
    }
    const nextIdx = checkIndex === null ? 0 : (checkIndex + 1) % history.length;
    const entry = history[nextIdx];
    setCheckIndex(nextIdx);
    setExpression(entry.expression);
    setJustEvaluated(false);
    showCalcNotice(
      `CHECK ${toBnDigits(String(nextIdx + 1))}/${toBnDigits(String(history.length))} (= ${entry.result})`
    );
  };

  const handleEquals = () => {
    const val = evaluateExpression(expression);
    if (val === null) return;
    if (!Number.isFinite(val)) {
      setErrorMsg('শূন্য দিয়ে ভাগ করা যায় না');
      return;
    }
    setErrorMsg(null);
    setCheckIndex(null);
    setLastAnswer(val);
    const formatted = toPlainNumberString(val);

    const hasCalculation = /[+\-×÷%]/.test(expression.slice(1)) || expression !== formatted;
    if (hasCalculation) {
      const displayResult = formatCalcNumber(val);
      const entry: CalcHistoryEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        expression,
        result: displayResult,
        numericResult: val,
        timestamp: Date.now(),
      };
      setHistory((prev) => {
        if (
          prev.length > 0 &&
          prev[0].expression === entry.expression &&
          prev[0].result === entry.result
        ) {
          return prev;
        }
        const next = [entry, ...prev].slice(0, MAX_CALC_HISTORY_ITEMS);
        saveCalcHistory(next);
        return next;
      });
    }

    setExpression(formatted);
    setJustEvaluated(true);
  };

  const handleSelectHistoryEntry = (entry: CalcHistoryEntry) => {
    const formatted = toPlainNumberString(entry.numericResult);
    setErrorMsg(null);
    setCheckIndex(null);
    setLastAnswer(entry.numericResult);
    setExpression(formatted);
    setJustEvaluated(true);
  };

  const handleClearHistory = () => {
    setHistory([]);
    setCheckIndex(null);
    saveCalcHistory([]);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Enter' && e.target instanceof HTMLButtonElement) {
      return;
    }
    if (e.key >= '0' && e.key <= '9') {
      e.preventDefault();
      appendDigit(e.key);
    } else if (e.key === '.') {
      e.preventDefault();
      appendDigit('.');
    } else if (e.key === '+') {
      e.preventDefault();
      appendOperator('+');
    } else if (e.key === '-') {
      e.preventDefault();
      appendOperator('-');
    } else if (e.key === '*') {
      e.preventDefault();
      appendOperator('×');
    } else if (e.key === '/') {
      e.preventDefault();
      appendOperator('÷');
    } else if (e.key === '%') {
      e.preventDefault();
      appendPercent();
    } else if (e.key === 'Enter' || e.key === '=') {
      e.preventDefault();
      handleEquals();
    } else if (e.key === 'Backspace') {
      e.preventDefault();
      handleBackspace();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      handleClear();
    }
  };

  const hasOperator = /[+\-×÷%]/.test(expression.slice(1));
  const livePreview = hasOperator ? evaluateExpression(expression) : null;
  const currentNumericValue = evaluateExpression(expression);
  const canSend =
    currentNumericValue !== null &&
    Number.isFinite(currentNumericValue) &&
    currentNumericValue >= 0;

  const lastChar = expression[expression.length - 1];
  const activeOp = operators.includes(lastChar) ? lastChar : null;

  const btnBase =
    'h-11 sm:h-12 rounded-2xl font-bold text-[21px] sm:text-[22px] leading-none tracking-tight transition-all duration-150 select-none cursor-pointer flex items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#059669] active:translate-y-[2.5px] active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:translate-y-0';
  const memBtnBase =
    'h-10 sm:h-11 rounded-xl font-extrabold text-sm sm:text-[15px] leading-none tracking-wide transition-all duration-150 select-none cursor-pointer flex items-center justify-center border backdrop-blur-md hover:-translate-y-[1px] active:translate-y-[2px] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0284c7] motion-reduce:transition-none motion-reduce:active:translate-y-0';
  const memBtn = `${memBtnBase} border-sky-200/95 border-b-sky-300/90 bg-gradient-to-b from-sky-50/95 via-sky-50/85 to-sky-100/90 text-[#0369a1] shadow-[0_2.5px_0_rgba(2,132,199,0.14),0_4px_10px_rgba(2,132,199,0.06),inset_0_1.5px_0_rgba(255,255,255,0.95)] hover:border-sky-300 hover:to-sky-200/75 dark:border-sky-400/35 dark:border-b-black/80 dark:from-[#0f293a] dark:via-[#0b202e] dark:to-[#081722] dark:text-[#7dd3fc] dark:shadow-[0_2.5px_0_rgba(0,0,0,0.65),inset_0_1px_0_rgba(56,189,248,0.2)] dark:hover:from-[#15364c] dark:hover:via-[#102b3d]`;
  const checkBtn =
    checkIndex !== null
      ? `${memBtnBase} border-indigo-400 border-b-[#4338ca] bg-gradient-to-b from-indigo-500 via-indigo-600 to-[#4338ca] text-white ring-2 ring-indigo-400/45 shadow-[0_2.5px_0_#3730a3] dark:border-indigo-300 dark:from-[#818cf8] dark:via-[#6366f1] dark:to-[#4f46e5] dark:text-[#040d21]`
      : `${memBtnBase} border-indigo-200/95 border-b-indigo-300/90 bg-gradient-to-b from-indigo-50/95 via-indigo-50/85 to-indigo-100/90 text-[#4338ca] shadow-[0_2.5px_0_rgba(67,56,202,0.13),0_4px_10px_rgba(67,56,202,0.06),inset_0_1.5px_0_rgba(255,255,255,0.95)] hover:border-indigo-300 hover:to-indigo-200/75 dark:border-indigo-400/35 dark:border-b-black/80 dark:from-[#1f1e42] dark:via-[#181736] dark:to-[#121129] dark:text-[#c7d2fe] dark:shadow-[0_2.5px_0_rgba(0,0,0,0.65),inset_0_1px_0_rgba(129,140,248,0.2)] dark:hover:from-[#292857]`;
  const ansBtn = `${memBtnBase} border-teal-200/95 border-b-teal-300/90 bg-gradient-to-b from-teal-50/95 via-teal-50/85 to-teal-100/90 text-[#0f766e] shadow-[0_2.5px_0_rgba(13,148,136,0.13),0_4px_10px_rgba(13,148,136,0.06),inset_0_1.5px_0_rgba(255,255,255,0.95)] hover:border-teal-300 hover:to-teal-200/75 dark:border-teal-400/35 dark:border-b-black/80 dark:from-[#0f2f2c] dark:via-[#0b2422] dark:to-[#081b19] dark:text-[#5eead4] dark:shadow-[0_2.5px_0_rgba(0,0,0,0.65),inset_0_1px_0_rgba(45,212,191,0.2)] dark:hover:from-[#143d39]`;
  const backFnBtn = `${memBtnBase} border-slate-300/90 border-b-slate-400/80 bg-gradient-to-b from-white via-slate-50/95 to-slate-100/90 text-[#334155] shadow-[0_2.5px_0_rgba(15,23,42,0.10),0_4px_10px_rgba(15,23,42,0.05),inset_0_1.5px_0_rgba(255,255,255,1)] hover:border-rose-300 hover:text-[#be123c] dark:border-white/20 dark:border-b-black/80 dark:from-[#24322c] dark:via-[#1b2722] dark:to-[#131d19] dark:text-[#f1f5f9] dark:shadow-[0_2.5px_0_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.16)] dark:hover:text-[#fda4af]`;
  const numBtn = `${btnBase} border border-white/95 border-b-slate-300/80 bg-gradient-to-b from-white via-white/95 to-slate-100/85 text-[#0f172a] shadow-[0_3px_0_rgba(15,23,42,0.09),0_6px_14px_rgba(15,23,42,0.05),inset_0_1.5px_0_rgba(255,255,255,1)] backdrop-blur-md hover:-translate-y-[1px] hover:border-emerald-200 hover:from-white hover:via-emerald-50/30 hover:to-emerald-50/55 hover:shadow-[0_4px_0_rgba(5,150,105,0.12),0_8px_18px_rgba(5,150,105,0.08),inset_0_1.5px_0_rgba(255,255,255,1)] active:shadow-[0_1px_0_rgba(15,23,42,0.09),inset_0_1px_2px_rgba(15,23,42,0.1)] dark:border-white/20 dark:border-b-black/80 dark:from-[#263830] dark:via-[#1d2c25] dark:to-[#15221c] dark:text-[#f8fafc] dark:shadow-[0_3px_0_rgba(0,0,0,0.65),0_6px_12px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.18)] dark:hover:border-emerald-400/35 dark:hover:from-[#2f453b] dark:hover:via-[#24372f] dark:hover:to-[#1a2a23] dark:active:shadow-[0_1px_0_rgba(0,0,0,0.65),inset_0_1px_2px_rgba(0,0,0,0.45)]`;
  const opBtnBase = `${btnBase} border backdrop-blur-md hover:-translate-y-[1px]`;
  const getOpBtn = (op?: string) =>
    op && activeOp === op
      ? `${opBtnBase} border-[#d97706] border-b-[#b45309] bg-gradient-to-b from-amber-100 via-amber-100 to-amber-200/95 text-[#78350f] ring-2 ring-amber-400/50 shadow-[0_2px_0_rgba(180,83,9,0.28),0_6px_14px_rgba(217,119,6,0.2),inset_0_1.5px_0_rgba(255,255,255,0.9)] dark:border-[#fbbf24] dark:border-b-[#92400e] dark:from-[#d97706] dark:via-[#b45309] dark:to-[#92400e] dark:text-[#fffbeb] dark:ring-amber-400/45 dark:shadow-[0_2px_0_rgba(0,0,0,0.65)]`
      : `${opBtnBase} border-amber-200/95 border-b-amber-300/90 bg-gradient-to-b from-amber-50/95 via-amber-50/85 to-amber-100/90 text-[#b45309] shadow-[0_3px_0_rgba(180,83,9,0.14),0_5px_12px_rgba(217,119,6,0.08),inset_0_1.5px_0_rgba(255,255,255,0.9)] hover:from-amber-50 hover:via-amber-100/75 hover:to-amber-200/75 hover:border-amber-300 active:shadow-[0_1px_0_rgba(180,83,9,0.14),inset_0_1px_2px_rgba(180,83,9,0.12)] dark:border-amber-400/35 dark:border-b-black/80 dark:from-[#3d2911] dark:via-[#31200d] dark:to-[#261809] dark:text-[#fde68a] dark:shadow-[0_3px_0_rgba(0,0,0,0.65),inset_0_1px_0_rgba(251,191,36,0.22)] dark:hover:from-[#4d3415] dark:hover:via-[#3d2911] dark:hover:to-[#2e1e0c] dark:active:shadow-[0_1px_0_rgba(0,0,0,0.65)]`;
  const acBtn = `${btnBase} border border-rose-200/95 border-b-rose-300/90 bg-gradient-to-b from-rose-50/95 via-rose-50/90 to-rose-100/90 text-[#be123c] shadow-[0_3px_0_rgba(190,18,60,0.12),0_5px_12px_rgba(225,29,72,0.07),inset_0_1.5px_0_rgba(255,255,255,0.9)] backdrop-blur-md hover:-translate-y-[1px] hover:from-rose-50 hover:via-rose-100/80 hover:to-rose-200/75 active:shadow-[0_1px_0_rgba(190,18,60,0.12)] dark:border-rose-400/35 dark:border-b-black/80 dark:from-[#451722] dark:via-[#37121b] dark:to-[#2a0d14] dark:text-[#fecdd3] dark:shadow-[0_3px_0_rgba(0,0,0,0.65),inset_0_1px_0_rgba(251,113,133,0.2)] dark:hover:from-[#571d2b] dark:hover:via-[#451722] dark:hover:to-[#351019] dark:active:shadow-[0_1px_0_rgba(0,0,0,0.65)]`;
  const fnBtn = `${btnBase} border border-emerald-200/95 border-b-emerald-300/90 bg-gradient-to-b from-emerald-50/95 via-emerald-50/90 to-emerald-100/90 text-[#047857] shadow-[0_3px_0_rgba(5,150,105,0.13),0_5px_12px_rgba(5,150,105,0.07),inset_0_1.5px_0_rgba(255,255,255,0.9)] backdrop-blur-md hover:-translate-y-[1px] hover:from-emerald-50 hover:via-emerald-100/80 hover:to-emerald-200/75 active:shadow-[0_1px_0_rgba(5,150,105,0.13)] dark:border-emerald-400/35 dark:border-b-black/80 dark:from-[#133e2e] dark:via-[#0e3023] dark:to-[#0a231a] dark:text-[#a7f3d0] dark:shadow-[0_3px_0_rgba(0,0,0,0.65),inset_0_1px_0_rgba(52,211,153,0.22)] dark:hover:from-[#184d39] dark:hover:via-[#123d2d] dark:hover:to-[#0d2d21] dark:active:shadow-[0_1px_0_rgba(0,0,0,0.65)]`;

  return (
    <section
      id="section-calc"
      aria-labelledby="calc-h"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className="scroll-mt-20 rounded-3xl border border-white/65 bg-white/75 p-4 shadow-[0_14px_40px_rgba(6,78,59,0.08)] backdrop-blur-2xl outline-none focus-visible:ring-2 focus-visible:ring-[#059669]/40 sm:scroll-mt-24 sm:p-5 dark:border-white/15 dark:bg-[#0c1713]/95 dark:shadow-[0_18px_46px_rgba(0,0,0,0.55)]"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="flex h-7 w-7 items-center justify-center rounded-xl border border-emerald-500/20 bg-emerald-500/12 text-[#059669] shadow-2xs dark:border-emerald-400/30 dark:bg-emerald-400/20 dark:text-[#6ee7b7]"
            aria-hidden="true"
          >
            <CalcIcon className="h-4 w-4" />
          </span>
          <h2 id="calc-h" className="text-lg font-bold text-[#0f172a] sm:text-xl dark:text-[#f8fafc]">
            ক্যালকুলেটর
          </h2>
        </div>
        <span className="text-xs font-medium text-[#52635a] sm:text-sm dark:text-[#cbd5e1]">
          ক্লিক বা কীবোর্ডে হিসাব
        </span>
      </div>

      {/* Frosted Glass Display */}
      <div className="mb-2.5 rounded-2xl border border-emerald-950/10 bg-gradient-to-b from-slate-100/85 via-slate-50/80 to-white/75 px-3.5 py-2.5 text-right shadow-[inset_0_2px_6px_rgba(15,23,42,0.06)] backdrop-blur-md dark:border-emerald-400/20 dark:from-[#060e0b] dark:via-[#08130f] dark:to-[#0b1813] dark:shadow-[inset_0_2px_10px_rgba(0,0,0,0.65)]">
        {/* Top Memory / Check / Ans Indicator Strip */}
        <div className="mb-1 flex min-h-[1.35rem] flex-wrap items-center justify-between gap-1.5 text-xs font-bold tabular-nums">
          <div className="flex flex-wrap items-center gap-1.5">
            {memory !== 0 && (
              <button
                type="button"
                onClick={handleClearMemory}
                title="মেমোরি মুছুন (MC)"
                aria-label="মেমোরি মুছুন"
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-sky-300/80 bg-sky-100/85 px-1.5 py-0.5 text-[11px] font-extrabold text-[#0369a1] transition-colors hover:bg-rose-100 hover:text-[#be123c] dark:border-sky-400/35 dark:bg-sky-500/20 dark:text-[#7dd3fc] dark:hover:bg-rose-500/20 dark:hover:text-[#fda4af]"
              >
                <span>M: {formatCalcNumber(memory)}</span>
                <span aria-hidden="true">×</span>
              </button>
            )}
            {checkIndex !== null && (
              <span className="inline-flex items-center rounded-md border border-indigo-300/80 bg-indigo-100/85 px-1.5 py-0.5 text-[11px] font-extrabold text-[#4338ca] dark:border-indigo-400/35 dark:bg-indigo-500/20 dark:text-[#c7d2fe]">
                CHECK {toBnDigits(String(checkIndex + 1))}/{toBnDigits(String(history.length))}
              </span>
            )}
            {calcNotice && (
              <span className="text-[11px] font-semibold text-[#047857] dark:text-[#6ee7b7]">
                {calcNotice}
              </span>
            )}
          </div>
          <span className="ml-auto text-[11px] font-semibold text-[#64748b] dark:text-[#94a89d]">
            Ans: {formatCalcNumber(lastAnswer)}
          </span>
        </div>

        <div className="app-scroll min-h-[2.25rem] overflow-x-auto whitespace-nowrap text-[1.85rem] leading-tight font-extrabold tracking-tight text-[#0f172a] sm:text-[2.15rem] dark:text-[#f8fafc] tabular-nums">
          {expression}
        </div>
        <div className="mt-1 flex min-h-[1.3rem] items-center justify-between gap-2 text-sm font-medium text-[#52635a] dark:text-[#cbd5e1] tabular-nums">
          <span className="truncate text-xs text-[#475569] sm:text-sm dark:text-[#cbd5e1]">
            বাংলা: {toBnDigits(expression)}
          </span>
          <span className="shrink-0">
            {errorMsg ? (
              <span className="text-xs font-semibold text-[#dc2626] sm:text-sm dark:text-[#fca5a5]">{errorMsg}</span>
            ) : livePreview !== null && !Number.isNaN(livePreview) ? (
              <span className="text-sm font-bold text-[#059669] sm:text-base dark:text-[#6ee7b7]">
                = {formatCalcNumber(livePreview)}
              </span>
            ) : (
              <span className="text-xs text-[#64748b] sm:text-sm dark:text-[#94a3b8]">প্রস্তুত</span>
            )}
          </span>
        </div>
      </div>

      {/* Compact Recessed Tactile Keypad */}
      <div className="rounded-2xl border border-emerald-950/8 bg-slate-100/60 p-2 shadow-[inset_0_1px_4px_rgba(15,23,42,0.04)] backdrop-blur-sm dark:border-white/10 dark:bg-[#08100d]">
        {/* Memory & Utility Row: M+, M-, MR, CHECK, ANS, BACK */}
        <div className="mb-2 grid grid-cols-3 gap-1.5 border-b border-emerald-950/8 pb-2 tabular-nums sm:gap-2 dark:border-white/10">
          <button
            type="button"
            onClick={handleMemoryAdd}
            title="বর্তমান মান মেমোরিতে যোগ করুন"
            aria-label="মেমোরি প্লাস (M+)"
            className={memBtn}
          >
            M+
          </button>
          <button
            type="button"
            onClick={handleMemorySubtract}
            title="বর্তমান মান মেমোরি থেকে বিয়োগ করুন"
            aria-label="মেমোরি মাইনাস (M-)"
            className={memBtn}
          >
            M-
          </button>
          <button
            type="button"
            onClick={handleMemoryRecall}
            title="মেমোরিতে থাকা মান বসান"
            aria-label="মেমোরি রিকল (MR)"
            className={memBtn}
          >
            MR
          </button>
          <button
            type="button"
            onClick={handleCheckStep}
            title="পূর্বের হিসাবগুলো ধাপে ধাপে চেক করুন"
            aria-label="হিসাব চেক করুন (CHECK)"
            aria-pressed={checkIndex !== null}
            className={checkBtn}
          >
            CHECK
          </button>
          <button
            type="button"
            onClick={handleInsertAns}
            title="শেষ উত্তর (ANS) বসান"
            aria-label="শেষ উত্তর (ANS)"
            className={ansBtn}
          >
            ANS
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            title="এক ঘর পেছনে মুছুন"
            aria-label="এক ঘর মুছুন (BACK)"
            className={backFnBtn}
          >
            BACK
          </button>
        </div>

        <div className="grid grid-cols-4 gap-1.5 sm:gap-2 tabular-nums">
          <button
            type="button"
            onClick={handleClear}
            className={`${acBtn} text-base sm:text-[17px] tracking-wide`}
            aria-label="সব মুছুন"
          >
            AC
          </button>
          <button type="button" onClick={handleBackspace} className={fnBtn} aria-label="এক ঘর মুছুন">
            <Delete className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={appendPercent}
            className={getOpBtn()}
            aria-label="শতাংশ"
          >
            %
          </button>
          <button
            type="button"
            onClick={() => appendOperator('÷')}
            className={getOpBtn('÷')}
            aria-label="ভাগ"
          >
            ÷
          </button>

          <button type="button" onClick={() => appendDigit('7')} className={numBtn}>
            7
          </button>
          <button type="button" onClick={() => appendDigit('8')} className={numBtn}>
            8
          </button>
          <button type="button" onClick={() => appendDigit('9')} className={numBtn}>
            9
          </button>
          <button
            type="button"
            onClick={() => appendOperator('×')}
            className={getOpBtn('×')}
            aria-label="গুণ"
          >
            ×
          </button>

          <button type="button" onClick={() => appendDigit('4')} className={numBtn}>
            4
          </button>
          <button type="button" onClick={() => appendDigit('5')} className={numBtn}>
            5
          </button>
          <button type="button" onClick={() => appendDigit('6')} className={numBtn}>
            6
          </button>
          <button
            type="button"
            onClick={() => appendOperator('-')}
            className={getOpBtn('-')}
            aria-label="বিয়োগ"
          >
            −
          </button>

          <button type="button" onClick={() => appendDigit('1')} className={numBtn}>
            1
          </button>
          <button type="button" onClick={() => appendDigit('2')} className={numBtn}>
            2
          </button>
          <button type="button" onClick={() => appendDigit('3')} className={numBtn}>
            3
          </button>
          <button
            type="button"
            onClick={() => appendOperator('+')}
            className={getOpBtn('+')}
            aria-label="যোগ"
          >
            +
          </button>

          <button type="button" onClick={() => appendDigit('00')} className={`${numBtn} text-[19px] sm:text-[20px]`}>
            00
          </button>
          <button type="button" onClick={() => appendDigit('0')} className={numBtn}>
            0
          </button>
          <button type="button" onClick={() => appendDigit('.')} className={numBtn}>
            .
          </button>
          <button
            type="button"
            onClick={handleEquals}
            aria-label="সমান"
            className={`${btnBase} border border-emerald-300/80 border-b-[#047857] bg-gradient-to-b from-[#34d399] via-[#10b981] to-[#059669] text-2xl sm:text-[26px] text-white shadow-[0_3px_0_#047857,0_8px_18px_rgba(5,150,105,0.32),inset_0_1.5px_0_rgba(255,255,255,0.45)] hover:-translate-y-[1px] hover:from-[#4ade80] hover:via-[#10b981] hover:to-[#047857] hover:shadow-[0_4px_0_#047857,0_10px_22px_rgba(5,150,105,0.38),inset_0_1.5px_0_rgba(255,255,255,0.5)] active:shadow-[0_1px_0_#047857] dark:border-emerald-200/70 dark:border-b-[#065f46] dark:from-[#6ee7b7] dark:via-[#34d399] dark:to-[#10b981] dark:text-[#031d12] dark:shadow-[0_3px_0_#065f46,0_8px_18px_rgba(52,211,153,0.28),inset_0_1.5px_0_rgba(255,255,255,0.55)] dark:hover:from-[#a7f3d0] dark:hover:via-[#6ee7b7] dark:hover:to-[#34d399] dark:active:shadow-[0_1px_0_#065f46]`}
          >
            =
          </button>
        </div>
      </div>

      {/* Send result to converter */}
      <div className="mt-3 grid grid-cols-2 gap-1.5 sm:gap-2">
        <button
          type="button"
          disabled={!canSend}
          onClick={() => canSend && onSendToFrom(currentNumericValue)}
          className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-2xl border border-emerald-300/80 border-b-emerald-400/85 bg-gradient-to-b from-white/95 to-emerald-50/90 px-3 py-1.5 text-[13px] font-bold text-[#047857] shadow-[0_3px_0_rgba(5,150,105,0.12),0_5px_12px_rgba(5,150,105,0.07),inset_0_1.5px_0_rgba(255,255,255,0.95)] backdrop-blur-md transition-all duration-150 hover:-translate-y-[1px] hover:border-emerald-400 hover:to-emerald-100/90 active:translate-y-[2px] active:shadow-none disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0 disabled:active:translate-y-0 sm:text-sm dark:border-emerald-400/35 dark:border-b-black/75 dark:from-[#143a2b] dark:via-[#103023] dark:to-[#0c241a] dark:text-[#a7f3d0] dark:shadow-[0_3px_0_rgba(0,0,0,0.55),inset_0_1px_0_rgba(52,211,153,0.2)] dark:hover:from-[#184634] dark:hover:to-[#103023]"
        >
          <span className="truncate">{fromCurrency.shortBn}-এ বসান ({fromCurrency.code})</span>
          <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </button>
        <button
          type="button"
          disabled={!canSend}
          onClick={() => canSend && onSendToTo(currentNumericValue)}
          className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-2xl border border-amber-300/80 border-b-amber-400/85 bg-gradient-to-b from-white/95 to-amber-50/90 px-3 py-1.5 text-[13px] font-bold text-[#b45309] shadow-[0_3px_0_rgba(180,83,9,0.12),0_5px_12px_rgba(217,119,6,0.07),inset_0_1.5px_0_rgba(255,255,255,0.95)] backdrop-blur-md transition-all duration-150 hover:-translate-y-[1px] hover:border-amber-400 hover:to-amber-100/90 active:translate-y-[2px] active:shadow-none disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0 disabled:active:translate-y-0 sm:text-sm dark:border-amber-400/35 dark:border-b-black/75 dark:from-[#3d2911] dark:via-[#31200d] dark:to-[#241709] dark:text-[#fde68a] dark:shadow-[0_3px_0_rgba(0,0,0,0.55),inset_0_1px_0_rgba(251,191,36,0.2)] dark:hover:from-[#4b3315] dark:hover:to-[#31200d]"
        >
          <span className="truncate">{toCurrency.shortBn}-এ বসান ({toCurrency.code})</span>
          <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </button>
      </div>

      <CalculatorHistoryLog
        history={history}
        onSelectEntry={handleSelectHistoryEntry}
        onClearHistory={handleClearHistory}
      />
    </section>
  );
}
