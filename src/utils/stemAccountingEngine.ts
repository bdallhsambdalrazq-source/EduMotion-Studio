/**
 * Pure deterministic engine for Mathematics, Physics/Chemistry Units, and Financial Accounting.
 * Works 100% offline with strict validation (never guesses when required data is missing).
 */

export interface EquationSolveResult {
  equation: string;
  valid: boolean;
  errorMessage?: string;
  stepsAr: string[];
  stepsEn: string[];
  solutions: string[];
}

export interface CurvePoint {
  x: number;
  y: number | null;
}

export interface JournalLineInput {
  account: string;
  debit: number;
  credit: number;
}

export interface JournalEntryRecord {
  id: string;
  date: string;
  description: string;
  lines: JournalLineInput[];
}

export interface LedgerAccountSummary {
  account: string;
  totalDebit: number;
  totalCredit: number;
  netDebit: number;
  netCredit: number;
}

export interface TrialBalanceReport {
  balanced: boolean;
  totalDebits: number;
  totalCredits: number;
  difference: number;
  accounts: LedgerAccountSummary[];
  warnings: string[];
}

export interface FinancialRatiosInput {
  currentAssets?: number;
  currentLiabilities?: number;
  inventory?: number;
  totalAssets?: number;
  totalLiabilities?: number;
  equity?: number;
  revenue?: number;
  netIncome?: number;
}

export interface FinancialRatioItem {
  id: string;
  labelAr: string;
  labelEn: string;
  formula: string;
  value: number | null;
  formatted: string;
  errorOrMissing?: string;
}

/**
 * Safely tokenizes & evaluates mathematical expressions (no eval/Function!).
 * Supports +, -, *, /, ^, parentheses, x variable, pi, e, sin, cos, tan, sqrt, abs, log, ln.
 */
export function evaluateMathExpression(expr: string, xValue = 0): number {
  const cleaned = expr
    .trim()
    .toLowerCase()
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/π/g, 'pi');

  if (!cleaned) {
    throw new Error('المعادلة فارغة.');
  }

  type Token =
    | { type: 'num'; val: number }
    | { type: 'id'; val: string }
    | { type: 'op'; val: string }
    | { type: 'paren'; val: '(' | ')' };

  const tokens: Token[] = [];
  let i = 0;
  while (i < cleaned.length) {
    const ch = cleaned[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      while (i < cleaned.length && /[0-9.]/.test(cleaned[i])) {
        numStr += cleaned[i];
        i += 1;
      }
      const val = Number(numStr);
      if (!Number.isFinite(val)) throw new Error(`رقم غير صالح: ${numStr}`);
      tokens.push({ type: 'num', val });
      continue;
    }
    if (/[a-z]/.test(ch)) {
      let id = '';
      while (i < cleaned.length && /[a-z0-9_]/.test(cleaned[i])) {
        id += cleaned[i];
        i += 1;
      }
      // Implicit multiplication e.g. 2x handled at token post-pass
      tokens.push({ type: 'id', val: id });
      continue;
    }
    if (ch === '(' || ch === ')') {
      tokens.push({ type: 'paren', val: ch });
      i += 1;
      continue;
    }
    if ('+-*/^'.includes(ch)) {
      tokens.push({ type: 'op', val: ch });
      i += 1;
      continue;
    }
    throw new Error(`رمز غير مدعوم في التعبير الرياضي: ${ch}`);
  }

  // Insert implicit multiplication (e.g., 2 x -> 2 * x, 2 (x+1) -> 2 * (x+1), ) ( -> ) * ()
  const expanded: Token[] = [];
  const fnNames = new Set(['sin', 'cos', 'tan', 'sqrt', 'abs', 'log', 'ln']);
  for (let idx = 0; idx < tokens.length; idx += 1) {
    const prev = expanded[expanded.length - 1];
    const curr = tokens[idx];
    if (prev) {
      const prevIsVal =
        prev.type === 'num' ||
        (prev.type === 'id' && !fnNames.has(prev.val)) ||
        (prev.type === 'paren' && prev.val === ')');
      const currIsVal =
        curr.type === 'num' ||
        curr.type === 'id' ||
        (curr.type === 'paren' && curr.val === '(');
      if (prevIsVal && currIsVal) {
        expanded.push({ type: 'op', val: '*' });
      }
    }
    expanded.push(curr);
  }

  let cursor = 0;

  const parseExpression = (): number => {
    let val = parseTerm();
    while (cursor < expanded.length) {
      const tok = expanded[cursor];
      if (tok.type === 'op' && (tok.val === '+' || tok.val === '-')) {
        cursor += 1;
        const rhs = parseTerm();
        val = tok.val === '+' ? val + rhs : val - rhs;
      } else {
        break;
      }
    }
    return val;
  };

  const parseTerm = (): number => {
    let val = parsePower();
    while (cursor < expanded.length) {
      const tok = expanded[cursor];
      if (tok.type === 'op' && (tok.val === '*' || tok.val === '/')) {
        cursor += 1;
        const rhs = parsePower();
        if (tok.val === '/') {
          if (rhs === 0) return Number.NaN;
          val /= rhs;
        } else {
          val *= rhs;
        }
      } else {
        break;
      }
    }
    return val;
  };

  const parsePower = (): number => {
    const base = parseUnary();
    if (cursor < expanded.length) {
      const tok = expanded[cursor];
      if (tok.type === 'op' && tok.val === '^') {
        cursor += 1;
        const exp = parsePower();
        return Math.pow(base, exp);
      }
    }
    return base;
  };

  const parseUnary = (): number => {
    const tok = expanded[cursor];
    if (tok && tok.type === 'op' && (tok.val === '+' || tok.val === '-')) {
      cursor += 1;
      const val = parseUnary();
      return tok.val === '-' ? -val : val;
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    const tok = expanded[cursor];
    if (!tok) throw new Error('تعبير رياضي غير مكتمل.');

    if (tok.type === 'num') {
      cursor += 1;
      return tok.val;
    }
    if (tok.type === 'paren' && tok.val === '(') {
      cursor += 1;
      const val = parseExpression();
      const close = expanded[cursor];
      if (!close || close.type !== 'paren' || close.val !== ')') {
        throw new Error('قوس غير مغلق في المعادلة.');
      }
      cursor += 1;
      return val;
    }
    if (tok.type === 'id') {
      cursor += 1;
      if (tok.val === 'x') return xValue;
      if (tok.val === 'pi') return Math.PI;
      if (tok.val === 'e') return Math.E;
      if (fnNames.has(tok.val)) {
        const open = expanded[cursor];
        if (!open || open.type !== 'paren' || open.val !== '(') {
          throw new Error(`الدالة ${tok.val} تتطلب أقواسًا مثل ${tok.val}(x)`);
        }
        cursor += 1;
        const arg = parseExpression();
        const close = expanded[cursor];
        if (!close || close.type !== 'paren' || close.val !== ')') {
          throw new Error(`قوس غير مغلق بعد ${tok.val}`);
        }
        cursor += 1;
        switch (tok.val) {
          case 'sin':
            return Math.sin(arg);
          case 'cos':
            return Math.cos(arg);
          case 'tan':
            return Math.tan(arg);
          case 'sqrt':
            return arg < 0 ? Number.NaN : Math.sqrt(arg);
          case 'abs':
            return Math.abs(arg);
          case 'log':
            return arg <= 0 ? Number.NaN : Math.log10(arg);
          case 'ln':
            return arg <= 0 ? Number.NaN : Math.log(arg);
        }
      }
      throw new Error(`متغير أو دالة غير معروفة: ${tok.val}`);
    }
    throw new Error('صيغة رياضية غير صالحة.');
  };

  const result = parseExpression();
  if (cursor < expanded.length) {
    throw new Error('رموز زائدة غير متوقعة في نهاية التعبير.');
  }
  return result;
}

export function sampleFunctionCurve(
  expr: string,
  xMin: number,
  xMax: number,
  samples = 61
): CurvePoint[] {
  const safeSamples = Math.max(5, Math.min(201, Math.round(samples)));
  const min = Math.min(xMin, xMax);
  const max = Math.max(xMin, xMax);
  const span = max - min || 1;
  const pts: CurvePoint[] = [];
  for (let i = 0; i < safeSamples; i += 1) {
    const x = min + (i / (safeSamples - 1)) * span;
    const raw = evaluateMathExpression(expr, x);
    pts.push({
      x: Math.round(x * 1000) / 1000,
      y: Number.isFinite(raw) ? Math.round(raw * 10000) / 10000 : null,
    });
  }
  return pts;
}

/**
 * Solves linear (ax + b = c) or quadratic (ax^2 + bx + c = 0) equations step-by-step.
 */
export function solveAlgebraEquation(rawEquation: string): EquationSolveResult {
  const eq = rawEquation.trim().replace(/\s+/g, '');
  if (!eq || !eq.includes('=')) {
    return {
      equation: rawEquation,
      valid: false,
      errorMessage: 'يرجى إدخال معادلة تحتوي على علامة (=) مثل 2x+4=10 أو x^2-5x+6=0',
      stepsAr: [],
      stepsEn: [],
      solutions: [],
    };
  }
  const parts = eq.split('=');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return {
      equation: rawEquation,
      valid: false,
      errorMessage: 'صيغة المعادلة غير مكتملة حول علامة (=).',
      stepsAr: [],
      stepsEn: [],
      solutions: [],
    };
  }

  // Numerical degree-2 coefficient extraction: f(x) = LHS(x) - RHS(x) = a*x^2 + b*x + c
  try {
    const f = (x: number) => evaluateMathExpression(`(${parts[0]})-(${parts[1]})`, x);
    const f0 = f(0);
    const f1 = f(1);
    const fn1 = f(-1);
    const f2 = f(2);

    if (![f0, f1, fn1, f2].every(Number.isFinite)) {
      throw new Error('تعذّر تقييم المعادلة.');
    }

    const c = f0;
    const a = (f1 + fn1 - 2 * f0) / 2;
    const b = (f1 - fn1) / 2;
    const checkF2 = a * 4 + b * 2 + c;
    if (Math.abs(checkF2 - f2) > 1e-4) {
      return {
        equation: rawEquation,
        valid: false,
        errorMessage: 'المحلل التفصيلي يدعم المعادلات الخطية والتربيعية ذات المجهول x.',
        stepsAr: [],
        stepsEn: [],
        solutions: [],
      };
    }

    if (Math.abs(a) < 1e-7) {
      if (Math.abs(b) < 1e-7) {
        const identity = Math.abs(c) < 1e-7;
        return {
          equation: rawEquation,
          valid: true,
          stepsAr: [
            identity
              ? 'الطرفان متطابقان لجميع قيم x (عدد لا نهائي من الحلول).'
              : 'المعادلة متناقضة (لا يوجد حل حقيقي).',
          ],
          stepsEn: [identity ? 'Infinite solutions (identity).' : 'No solution (contradiction).'],
          solutions: identity ? ['All real numbers'] : ['No solution'],
        };
      }
      const x = Math.round((-c / b) * 10000) / 10000;
      return {
        equation: rawEquation,
        valid: true,
        stepsAr: [
          `1. ننقل الحدود لتصبح بالصورة القياسية: ${b}x + (${c}) = 0`,
          `2. نعزل المتغير: ${b}x = ${-c}`,
          `3. نقسم الطرفين على ${b}: x = ${-c} ÷ ${b} = ${x}`,
        ],
        stepsEn: [
          `1. Standard linear form: ${b}x + (${c}) = 0`,
          `2. Isolate term: ${b}x = ${-c}`,
          `3. Divide both sides by ${b}: x = ${x}`,
        ],
        solutions: [`x = ${x}`],
      };
    }

    const disc = b * b - 4 * a * c;
    const stepsAr = [
      `1. الصيغة القياسية للمعادلة التربيعية: ${a}x² + (${b})x + (${c}) = 0`,
      `2. حساب المميز Δ = b² - 4ac = (${b})² - 4(${a})(${c}) = ${Math.round(disc * 1000) / 1000}`,
    ];
    const stepsEn = [
      `1. Standard quadratic form: ${a}x^2 + (${b})x + (${c}) = 0`,
      `2. Discriminant Δ = b^2 - 4ac = ${Math.round(disc * 1000) / 1000}`,
    ];

    if (disc < -1e-7) {
      stepsAr.push('3. بما أن المميز Δ < 0، لا توجد جذور حقيقية.');
      stepsEn.push('3. Since Δ < 0, there are no real roots.');
      return {
        equation: rawEquation,
        valid: true,
        stepsAr,
        stepsEn,
        solutions: ['لا يوجد حل حقيقي (Δ < 0)'],
      };
    }

    if (Math.abs(disc) <= 1e-7) {
      const x = Math.round((-b / (2 * a)) * 10000) / 10000;
      stepsAr.push(`3. المميز Δ = 0 إذن يوجد جذر مكرر: x = -b / 2a = ${x}`);
      stepsEn.push(`3. Repeated root: x = -b / 2a = ${x}`);
      return {
        equation: rawEquation,
        valid: true,
        stepsAr,
        stepsEn,
        solutions: [`x = ${x}`],
      };
    }

    const sqrtD = Math.sqrt(disc);
    const x1 = Math.round(((-b + sqrtD) / (2 * a)) * 10000) / 10000;
    const x2 = Math.round(((-b - sqrtD) / (2 * a)) * 10000) / 10000;
    stepsAr.push(`3. الجذر التربيعي للمميز √Δ = ${Math.round(sqrtD * 1000) / 1000}`);
    stepsAr.push(`4. باستخدام القانون العام x = (-b ± √Δ) / 2a ← الحلول: x₁ = ${x1} ، x₂ = ${x2}`);
    stepsEn.push(`3. √Δ = ${Math.round(sqrtD * 1000) / 1000}`);
    stepsEn.push(`4. Quadratic formula x = (-b ± √Δ) / 2a => x1 = ${x1}, x2 = ${x2}`);

    return {
      equation: rawEquation,
      valid: true,
      stepsAr,
      stepsEn,
      solutions: [`x₁ = ${x1}`, `x₂ = ${x2}`],
    };
  } catch (err) {
    return {
      equation: rawEquation,
      valid: false,
      errorMessage: err instanceof Error ? err.message : 'صيغة معادلة غير صالحة.',
      stepsAr: [],
      stepsEn: [],
      solutions: [],
    };
  }
}

export type UnitCategory = 'length' | 'mass' | 'temperature' | 'electricity';

export function convertStemUnit(
  category: UnitCategory,
  value: number,
  fromUnit: string,
  toUnit: string
): { result: number; formulaText: string } {
  if (!Number.isFinite(value)) {
    throw new Error('القيمة العددية غير صالحة للتحويل.');
  }

  if (category === 'temperature') {
    let celsius = value;
    if (fromUnit === 'F') celsius = ((value - 32) * 5) / 9;
    else if (fromUnit === 'K') celsius = value - 273.15;

    let out = celsius;
    if (toUnit === 'F') out = (celsius * 9) / 5 + 32;
    else if (toUnit === 'K') out = celsius + 273.15;

    return {
      result: Math.round(out * 1000) / 1000,
      formulaText: `${value}°${fromUnit} = ${Math.round(out * 1000) / 1000}°${toUnit}`,
    };
  }

  const factors: Record<Exclude<UnitCategory, 'temperature'>, Record<string, number>> = {
    length: { mm: 0.001, cm: 0.01, m: 1, km: 1000 },
    mass: { mg: 0.001, g: 1, kg: 1000, ton: 1_000_000 },
    electricity: { mV: 0.001, V: 1, kV: 1000 },
  };
  const table = factors[category];
  const fFrom = table[fromUnit];
  const fTo = table[toUnit];
  if (!fFrom || !fTo) {
    throw new Error('وحدة قياس غير مدعومة.');
  }
  const out = (value * fFrom) / fTo;
  const rounded = Math.round(out * 100000) / 100000;
  return {
    result: rounded,
    formulaText: `${value} ${fromUnit} = ${rounded} ${toUnit}`,
  };
}

/**
 * Validates & builds General Ledger + Trial Balance from accounting Journal Entries.
 */
export function buildTrialBalance(entries: JournalEntryRecord[]): TrialBalanceReport {
  const warnings: string[] = [];
  const ledgerMap = new Map<string, { debit: number; credit: number }>();

  let totalDebits = 0;
  let totalCredits = 0;

  entries.forEach((entry, idx) => {
    let entryDebit = 0;
    let entryCredit = 0;

    entry.lines.forEach((line) => {
      const acc = line.account.trim();
      const d = Number(line.debit) || 0;
      const c = Number(line.credit) || 0;
      if (!acc) {
        warnings.push(`القيد رقم ${idx + 1}: يوجد سطر بدون اسم حساب.`);
        return;
      }
      if (d < 0 || c < 0) {
        warnings.push(`القيد رقم ${idx + 1} (${acc}): لا يُسمح بقيم سالبة في المدين أو الدائن.`);
        return;
      }
      entryDebit += d;
      entryCredit += c;
      totalDebits += d;
      totalCredits += c;

      const cur = ledgerMap.get(acc) ?? { debit: 0, credit: 0 };
      cur.debit += d;
      cur.credit += c;
      ledgerMap.set(acc, cur);
    });

    if (Math.abs(entryDebit - entryCredit) > 0.01) {
      warnings.push(
        `القيد رقم ${idx + 1} (${entry.description || entry.date}): غير متوازن — مجموع المدين (${entryDebit}) لا يساوي مجموع الدائن (${entryCredit}).`
      );
    }
  });

  const accounts: LedgerAccountSummary[] = Array.from(ledgerMap.entries()).map(
    ([account, totals]) => {
      const diff = totals.debit - totals.credit;
      return {
        account,
        totalDebit: Math.round(totals.debit * 100) / 100,
        totalCredit: Math.round(totals.credit * 100) / 100,
        netDebit: diff > 0 ? Math.round(diff * 100) / 100 : 0,
        netCredit: diff < 0 ? Math.round(Math.abs(diff) * 100) / 100 : 0,
      };
    }
  );

  const difference = Math.round(Math.abs(totalDebits - totalCredits) * 100) / 100;
  return {
    balanced: difference < 0.01 && warnings.length === 0 && accounts.length > 0,
    totalDebits: Math.round(totalDebits * 100) / 100,
    totalCredits: Math.round(totalCredits * 100) / 100,
    difference,
    accounts,
    warnings,
  };
}

/**
 * Computes transparent financial ratios and refuses computation on missing/zero denominators.
 */
export function computeFinancialRatios(input: FinancialRatiosInput): FinancialRatioItem[] {
  const safeDiv = (
    num: number | undefined,
    den: number | undefined,
    missingMsg: string
  ): { val: number | null; err?: string } => {
    if (num === undefined || den === undefined || !Number.isFinite(num) || !Number.isFinite(den)) {
      return { val: null, err: missingMsg };
    }
    if (den === 0) {
      return { val: null, err: 'المقام يساوي صفرًا — لا يمكن القسمة على صفر.' };
    }
    return { val: num / den };
  };

  const curr = safeDiv(
    input.currentAssets,
    input.currentLiabilities,
    'مطلوب: الأصول المتداولة والالتزامات المتداولة'
  );
  const quickNum =
    input.currentAssets !== undefined && input.inventory !== undefined
      ? input.currentAssets - input.inventory
      : undefined;
  const quick = safeDiv(
    quickNum,
    input.currentLiabilities,
    'مطلوب: الأصول المتداولة، المخزون، والالتزامات المتداولة'
  );
  const margin = safeDiv(input.netIncome, input.revenue, 'مطلوب: صافي الربح والإيرادات');
  const roe = safeDiv(input.netIncome, input.equity, 'مطلوب: صافي الربح وحقوق الملكية');
  const debtToEquity = safeDiv(
    input.totalLiabilities,
    input.equity,
    'مطلوب: إجمالي الالتزامات وحقوق الملكية'
  );

  return [
    {
      id: 'current_ratio',
      labelAr: 'نسبة التداول (السيولة الجارية)',
      labelEn: 'Current Ratio',
      formula: 'الأصول المتداولة ÷ الالتزامات المتداولة',
      value: curr.val !== null ? Math.round(curr.val * 100) / 100 : null,
      formatted: curr.val !== null ? `${(Math.round(curr.val * 100) / 100).toFixed(2)}x` : '—',
      errorOrMissing: curr.err,
    },
    {
      id: 'quick_ratio',
      labelAr: 'نسبة السيولة السريعة',
      labelEn: 'Quick Ratio',
      formula: '(الأصول المتداولة − المخزون) ÷ الالتزامات المتداولة',
      value: quick.val !== null ? Math.round(quick.val * 100) / 100 : null,
      formatted: quick.val !== null ? `${(Math.round(quick.val * 100) / 100).toFixed(2)}x` : '—',
      errorOrMissing: quick.err,
    },
    {
      id: 'net_margin',
      labelAr: 'هامش صافي الربح',
      labelEn: 'Net Profit Margin',
      formula: '(صافي الربح ÷ المبيعات/الإيرادات) × 100',
      value: margin.val !== null ? Math.round(margin.val * 10000) / 100 : null,
      formatted:
        margin.val !== null ? `${(Math.round(margin.val * 10000) / 100).toFixed(1)}%` : '—',
      errorOrMissing: margin.err,
    },
    {
      id: 'roe',
      labelAr: 'العائد على حقوق الملكية (ROE)',
      labelEn: 'Return on Equity (ROE)',
      formula: '(صافي الربح ÷ حقوق الملكية) × 100',
      value: roe.val !== null ? Math.round(roe.val * 10000) / 100 : null,
      formatted: roe.val !== null ? `${(Math.round(roe.val * 10000) / 100).toFixed(1)}%` : '—',
      errorOrMissing: roe.err,
    },
    {
      id: 'debt_to_equity',
      labelAr: 'نسبة الديون إلى حقوق الملكية',
      labelEn: 'Debt-to-Equity',
      formula: 'إجمالي الالتزامات ÷ حقوق الملكية',
      value: debtToEquity.val !== null ? Math.round(debtToEquity.val * 100) / 100 : null,
      formatted:
        debtToEquity.val !== null
          ? `${(Math.round(debtToEquity.val * 100) / 100).toFixed(2)}x`
          : '—',
      errorOrMissing: debtToEquity.err,
    },
  ];
}
