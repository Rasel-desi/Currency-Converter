import React, { useEffect, useRef, useState } from 'react';
import { Calculator as CalcIcon, Check, Delete, X } from 'lucide-react';
import { CurrencyMeta, parseNum } from '../currencies';
import { evaluateExpression, formatCalcNumber, toBnDigits } from './Calculator';
import { MAX_CALC_HISTORY_ITEMS, loadCalcHistory, saveCalcHistory } from './CalculatorHistoryLog';

interface InlineBoxCalculatorProps {
  currency: CurrencyMeta;
  tone: 'emerald' | 'amber';
  initialAmount: string;
  onApply: (value: number) => void;
  onClose: () => void;
}

export default function InlineBoxCalculator({
  currency,
  tone,
  initialAmount,
  onApply,
  onClose,
}: InlineBoxCalculatorProps) {
  const [expression, setExpression] = useState<string>(() => {
    const parsed = parseNum(initialAmount);
    if (!Number.isNaN(parsed) && parsed > 0) {
      return Math.abs(parsed) < 1e15
        ? parsed.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 10 })
        : String(parsed);
    }
    return '0';
  });
  const [justEvaluated, setJustEvaluated] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    containerRef.current?.focus({ preventScroll: true });
  }, []);

  const operators = ['+', '-', '×', '÷'];

  const appendDigit = (digit: string) => {
    setErrorMsg(null);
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
    const lastChar = expression[expression.length - 1];
    if (operators.includes(lastChar) || lastChar === '%' || lastChar === '.') return;
    setExpression(expression + '%');
  };

  const handleClear = () => {
    setExpression('0');
    setJustEvaluated(false);
    setErrorMsg(null);
  };

  const handleBackspace = () => {
    setErrorMsg(null);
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

  const recordHistoryIfCalculated = (expr: string, val: number, formatted: string) => {
    const hasCalculation = /[+\-×÷%]/.test(expr.slice(1)) || expr !== formatted;
    if (!hasCalculation) return;
    const prev = loadCalcHistory();
    const displayResult = formatCalcNumber(val);
    if (prev.length > 0 && prev[0].expression === expr && prev[0].result === displayResult) {
      return;
    }
    const next = [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        expression: expr,
        result: displayResult,
        numericResult: val,
        timestamp: Date.now(),
      },
      ...prev,
    ].slice(0, MAX_CALC_HISTORY_ITEMS);
    saveCalcHistory(next);
  };

  const handleEquals = (): number | null => {
    const val = evaluateExpression(expression);
    if (val === null) return null;
    if (!Number.isFinite(val)) {
      setErrorMsg('শূন্য দিয়ে ভাগ করা যায় না');
      return null;
    }
    setErrorMsg(null);
    const formatted =
      Math.abs(val) < 1e15
        ? val.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 10 })
        : String(val);

    recordHistoryIfCalculated(expression, val, formatted);
    setExpression(formatted);
    setJustEvaluated(true);
    return val;
  };

  const handleApplyResult = () => {
    const val = handleEquals();
    if (val === null || !Number.isFinite(val) || val < 0) {
      if (val !== null && val < 0) {
        setErrorMsg('ঋণাত্মক মান বসানো যাবে না');
      }
      return;
    }
    onApply(val);
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      return;
    }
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
    }
  };

  const hasOperator = /[+\-×÷%]/.test(expression.slice(1));
  const livePreview = hasOperator ? evaluateExpression(expression) : null;
  const currentNumericValue = evaluateExpression(expression);
  const canApply =
    currentNumericValue !== null &&
    Number.isFinite(currentNumericValue) &&
    currentNumericValue >= 0;

  const isEmerald = tone === 'emerald';
  const lastChar = expression[expression.length - 1];
  const activeOp = operators.includes(lastChar) ? lastChar : null;

  const btnBase =
    'min-h-[42px] rounded-xl font-bold text-[19px] leading-none tracking-tight transition-all duration-150 active:translate-y-[2px] active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:translate-y-0 cursor-pointer flex items-center justify-center select-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#059669]';
  const numBtn = `${btnBase} border border-white/95 border-b-slate-300/80 bg-gradient-to-b from-white via-white/95 to-slate-100/85 text-[#0f172a] shadow-[0_2.5px_0_rgba(15,23,42,0.08),0_4px_10px_rgba(15,23,42,0.04),inset_0_1px_0_rgba(255,255,255,1)] backdrop-blur-md hover:-translate-y-[0.5px] hover:border-emerald-200 hover:via-emerald-50/30 hover:to-emerald-50/40 active:shadow-[0_1px_0_rgba(15,23,42,0.08)] dark:border-white/20 dark:border-b-black/80 dark:from-[#263830] dark:via-[#1d2c25] dark:to-[#15221c] dark:text-[#f8fafc] dark:shadow-[0_2.5px_0_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.18)] dark:hover:from-[#2f453b] dark:hover:via-[#24372f] dark:hover:to-[#1a2a23]`;
  const opBtnBase = `${btnBase} border backdrop-blur-md hover:-translate-y-[0.5px]`;
  const getOpBtn = (op?: string) =>
    op && activeOp === op
      ? `${opBtnBase} border-[#d97706] border-b-[#b45309] bg-gradient-to-b from-amber-100 via-amber-100 to-amber-200/95 text-[#78350f] ring-2 ring-amber-400/50 shadow-[0_2px_0_rgba(180,83,9,0.25),inset_0_1px_0_rgba(255,255,255,0.9)] dark:border-[#fbbf24] dark:border-b-[#92400e] dark:from-[#d97706] dark:via-[#b45309] dark:to-[#92400e] dark:text-[#fffbeb] dark:ring-amber-400/40`
      : `${opBtnBase} border-amber-200/95 border-b-amber-300/90 bg-gradient-to-b from-amber-50/95 to-amber-100/90 text-[#b45309] shadow-[0_2.5px_0_rgba(180,83,9,0.13),inset_0_1px_0_rgba(255,255,255,0.9)] hover:to-amber-200/75 dark:border-amber-400/35 dark:border-b-black/80 dark:from-[#3d2911] dark:via-[#31200d] dark:to-[#261809] dark:text-[#fde68a] dark:shadow-[0_2.5px_0_rgba(0,0,0,0.65),inset_0_1px_0_rgba(251,191,36,0.22)] dark:hover:from-[#4d3415] dark:hover:via-[#3d2911]`;
  const acBtn = `${btnBase} border border-rose-200/95 border-b-rose-300/90 bg-gradient-to-b from-rose-50/95 to-rose-100/90 text-[#be123c] shadow-[0_2.5px_0_rgba(190,18,60,0.12),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-md hover:-translate-y-[0.5px] hover:to-rose-200/75 dark:border-rose-400/35 dark:border-b-black/80 dark:from-[#451722] dark:via-[#37121b] dark:to-[#2a0d14] dark:text-[#fecdd3] dark:shadow-[0_2.5px_0_rgba(0,0,0,0.65)]`;
  const fnBtn = `${btnBase} border border-emerald-200/95 border-b-emerald-300/90 bg-gradient-to-b from-emerald-50/95 to-emerald-100/90 text-[#047857] shadow-[0_2.5px_0_rgba(5,150,105,0.12),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-md hover:-translate-y-[0.5px] hover:to-emerald-200/75 dark:border-emerald-400/35 dark:border-b-black/80 dark:from-[#133e2e] dark:via-[#0e3023] dark:to-[#0a231a] dark:text-[#a7f3d0] dark:shadow-[0_2.5px_0_rgba(0,0,0,0.65)]`;

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      role="region"
      aria-label={`${currency.shortBn} ঘরের তাৎক্ষণিক ক্যালকুলেটর`}
      className={`mt-3 rounded-2xl border p-3 shadow-[0_12px_28px_rgba(6,78,59,0.08)] outline-none backdrop-blur-2xl ${
        isEmerald
          ? 'border-emerald-300/80 bg-emerald-50/75 dark:border-emerald-400/35 dark:bg-[#0c1a15]/95'
          : 'border-amber-300/80 bg-amber-50/75 dark:border-amber-400/35 dark:bg-[#1e150a]/95'
      }`}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div
          className={`flex items-center gap-1.5 text-sm font-bold ${
            isEmerald
              ? 'text-[#047857] dark:text-[#a7f3d0]'
              : 'text-[#b45309] dark:text-[#fde68a]'
          }`}
        >
          <CalcIcon className="h-4 w-4" aria-hidden="true" />
          <span>ক্যালকুলেটর ({currency.shortBn})</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="ক্যালকুলেটর বন্ধ করুন"
          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-white/90 border-b-slate-300/80 bg-gradient-to-b from-white to-slate-100/90 text-[#475569] shadow-[0_2px_0_rgba(15,23,42,0.07)] transition-all hover:text-[#be123c] active:translate-y-[1px] dark:border-white/20 dark:border-b-black/75 dark:from-[#24332c] dark:to-[#18241f] dark:text-[#f1f5f9] dark:hover:text-[#fecdd3]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Compact Display */}
      <div className="mb-2.5 rounded-xl border border-emerald-950/10 bg-gradient-to-b from-slate-100/85 to-white/90 px-3 py-2 text-right shadow-[inset_0_2px_6px_rgba(15,23,42,0.06)] dark:border-white/15 dark:from-[#060d0a] dark:to-[#0a1410] dark:shadow-[inset_0_2px_8px_rgba(0,0,0,0.6)]">
        <div className="app-scroll min-h-[1.85rem] overflow-x-auto whitespace-nowrap text-2xl leading-tight font-extrabold tracking-tight text-[#0f172a] tabular-nums dark:text-[#f8fafc]">
          {expression}
        </div>
        <div className="mt-0.5 min-h-[1.2rem] text-sm font-medium text-[#475569] tabular-nums dark:text-[#cbd5e1]">
          {errorMsg ? (
            <span className="text-[#dc2626] dark:text-[#fca5a5]">{errorMsg}</span>
          ) : livePreview !== null && !Number.isNaN(livePreview) ? (
            <span className="font-semibold text-[#059669] dark:text-[#6ee7b7]">
              = {formatCalcNumber(livePreview)}
            </span>
          ) : (
            <span>বাংলা: {toBnDigits(expression)}</span>
          )}
        </div>
      </div>

      {/* Compact Recessed Tactile Keypad */}
      <div className="rounded-xl border border-emerald-950/8 bg-white/45 p-1.5 backdrop-blur-sm dark:border-white/10 dark:bg-[#070e0b]">
        <div className="grid grid-cols-4 gap-1.5 tabular-nums">
          <button type="button" onClick={handleClear} className={`${acBtn} text-base`} aria-label="সব মুছুন">
            AC
          </button>
          <button type="button" onClick={handleBackspace} className={fnBtn} aria-label="এক ঘর মুছুন">
            <Delete className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
          <button type="button" onClick={appendPercent} className={getOpBtn()} aria-label="শতাংশ">
            %
          </button>
          <button type="button" onClick={() => appendOperator('÷')} className={getOpBtn('÷')} aria-label="ভাগ">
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
          <button type="button" onClick={() => appendOperator('×')} className={getOpBtn('×')} aria-label="গুণ">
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
          <button type="button" onClick={() => appendOperator('-')} className={getOpBtn('-')} aria-label="বিয়োগ">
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
          <button type="button" onClick={() => appendOperator('+')} className={getOpBtn('+')} aria-label="যোগ">
            +
          </button>

          <button type="button" onClick={() => appendDigit('00')} className={`${numBtn} text-[17px]`}>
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
            onClick={() => {
              handleEquals();
            }}
            aria-label="সমান"
            className={`${btnBase} border border-emerald-300/80 border-b-[#047857] bg-gradient-to-b from-[#34d399] via-[#10b981] to-[#059669] text-2xl text-white shadow-[0_2.5px_0_#047857,0_6px_14px_rgba(5,150,105,0.28),inset_0_1px_0_rgba(255,255,255,0.45)] hover:-translate-y-[0.5px] hover:from-[#4ade80] hover:via-[#10b981] hover:to-[#047857] active:shadow-[0_1px_0_#047857] dark:border-emerald-200/70 dark:border-b-[#065f46] dark:from-[#6ee7b7] dark:via-[#34d399] dark:to-[#10b981] dark:text-[#031d12] dark:shadow-[0_2.5px_0_#065f46,inset_0_1px_0_rgba(255,255,255,0.5)]`}
          >
            =
          </button>
        </div>
      </div>

      <button
        type="button"
        disabled={!canApply}
        onClick={handleApplyResult}
        className={`mt-2.5 flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm font-bold shadow-[0_3px_0_rgba(0,0,0,0.18),0_6px_14px_rgba(5,150,105,0.2),inset_0_1px_0_rgba(255,255,255,0.35)] transition-all duration-150 hover:-translate-y-[0.5px] active:translate-y-[2px] active:shadow-none disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:translate-y-0 disabled:active:translate-y-0 ${
          isEmerald
            ? 'border-emerald-300/80 border-b-[#047857] bg-gradient-to-b from-[#10b981] to-[#059669] text-white hover:from-[#34d399] hover:to-[#047857] dark:border-emerald-200/70 dark:border-b-[#065f46] dark:from-[#6ee7b7] dark:via-[#34d399] dark:to-[#10b981] dark:text-[#031d12]'
            : 'border-amber-300/80 border-b-[#92400e] bg-gradient-to-b from-[#f59e0b] to-[#d97706] text-white hover:from-[#fbbf24] hover:to-[#b45309] dark:border-amber-200/70 dark:border-b-[#78350f] dark:from-[#fde68a] dark:via-[#fbbf24] dark:to-[#f59e0b] dark:text-[#2b1703]'
        }`}
      >
        <Check className="h-4 w-4" aria-hidden="true" />
        <span>হিসাবকৃত ফলাফল {currency.shortBn} ঘরে বসান</span>
      </button>
    </div>
  );
}
