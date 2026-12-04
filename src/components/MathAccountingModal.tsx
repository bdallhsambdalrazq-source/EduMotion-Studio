import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Calculator,
  CheckCircle2,
  FlaskConical,
  PenTool,
  Plus,
  Scale,
  Sigma,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AnimatedChartConfig,
  AppLanguage,
  ChalkboardConfig,
  ScienceSimulationConfig,
} from '../types/studio';
import {
  buildTrialBalance,
  computeFinancialRatios,
  convertStemUnit,
  evaluateMathExpression,
  sampleFunctionCurve,
  solveAlgebraEquation,
  type FinancialRatiosInput,
  type JournalEntryRecord,
  type UnitCategory,
} from '../utils/stemAccountingEngine';
import {
  createDefaultChalkboard,
  createDefaultChart,
  createDefaultSimulation,
  generateId,
} from '../utils/studioLogic';

interface MathAccountingModalProps {
  isOpen: boolean;
  language: AppLanguage;
  sceneDurationSec: number;
  onClose: () => void;
  onInsertChalkboard: (board: ChalkboardConfig) => void;
  onInsertChart: (chart: AnimatedChartConfig) => void;
  onInsertSimulation: (sim: ScienceSimulationConfig) => void;
}

type LabTab = 'calculator' | 'solver' | 'units' | 'accounting';

const UNIT_OPTIONS: Record<UnitCategory, string[]> = {
  length: ['mm', 'cm', 'm', 'km'],
  mass: ['mg', 'g', 'kg', 'ton'],
  temperature: ['C', 'F', 'K'],
  electricity: ['mV', 'V', 'kV'],
};

export function MathAccountingModal({
  isOpen,
  language,
  sceneDurationSec,
  onClose,
  onInsertChalkboard,
  onInsertChart,
  onInsertSimulation,
}: MathAccountingModalProps) {
  const isAr = language === 'ar';
  const [tab, setTab] = useState<LabTab>('calculator');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Calculator & Plotter state
  const [expr, setExpr] = useState('2 * x^2 - 3 * x + 1');
  const [xTest, setXTest] = useState(2);
  const [xMin, setXMin] = useState(-4);
  const [xMax, setXMax] = useState(4);

  // Equation Solver state
  const [eqInput, setEqInput] = useState('x^2 - 5x + 6 = 0');

  // Unit Converter state
  const [unitCat, setUnitCat] = useState<UnitCategory>('length');
  const [unitVal, setUnitVal] = useState(2.5);
  const [unitFrom, setUnitFrom] = useState('km');
  const [unitTo, setUnitTo] = useState('m');

  // Accounting Journal & Ratios state
  const [entries, setEntries] = useState<JournalEntryRecord[]>([
    {
      id: generateId('je'),
      date: '2026-01-01',
      description: isAr ? 'تأسيس رأس المال نقدًا' : 'Initial Cash Capital',
      lines: [
        { account: isAr ? 'الصندوق / النقدية' : 'Cash', debit: 50000, credit: 0 },
        { account: isAr ? 'رأس المال' : 'Owner Capital', debit: 0, credit: 50000 },
      ],
    },
    {
      id: generateId('je'),
      date: '2026-01-05',
      description: isAr ? 'شراء معدات مكتبية' : 'Office Equipment Purchase',
      lines: [
        { account: isAr ? 'المعدات' : 'Equipment', debit: 12000, credit: 0 },
        { account: isAr ? 'الصندوق / النقدية' : 'Cash', debit: 0, credit: 12000 },
      ],
    },
  ]);

  const [ratiosInput, setRatiosInput] = useState<FinancialRatiosInput>({
    currentAssets: 80000,
    currentLiabilities: 40000,
    inventory: 20000,
    totalAssets: 150000,
    totalLiabilities: 60000,
    equity: 90000,
    revenue: 120000,
    netIncome: 24000,
  });

  const calcEval = useMemo(() => {
    try {
      const res = evaluateMathExpression(expr, xTest);
      return { valid: Number.isFinite(res), result: res, error: null };
    } catch (err) {
      return { valid: false, result: NaN, error: err instanceof Error ? err.message : 'Invalid' };
    }
  }, [expr, xTest]);

  const curvePoints = useMemo(() => {
    try {
      return sampleFunctionCurve(expr, xMin, xMax, 25);
    } catch {
      return [];
    }
  }, [expr, xMin, xMax]);

  const solverResult = useMemo(() => solveAlgebraEquation(eqInput), [eqInput]);

  const unitResult = useMemo(() => {
    try {
      return { valid: true, ...convertStemUnit(unitCat, unitVal, unitFrom, unitTo) };
    } catch (err) {
      return {
        valid: false,
        result: NaN,
        formulaText: err instanceof Error ? err.message : 'Invalid unit',
      };
    }
  }, [unitCat, unitVal, unitFrom, unitTo]);

  const trialBalance = useMemo(() => buildTrialBalance(entries), [entries]);
  const ratioCards = useMemo(() => computeFinancialRatios(ratiosInput), [ratiosInput]);

  if (!isOpen) return null;

  const insertPlotAsChart = () => {
    const validPts = curvePoints.filter((p) => p.y !== null);
    if (validPts.length === 0) return;
    const base = createDefaultChart(sceneDurationSec);
    const chart: AnimatedChartConfig = {
      ...base,
      title: `f(x) = ${expr}`,
      chartType: 'line',
      categories: validPts.map((p) => String(p.x)),
      series: [
        {
          id: generateId('ser'),
          name: 'y = f(x)',
          color: '#38BDF8',
          values: validPts.map((p) => p.y ?? 0),
        },
      ],
      unit: '',
    };
    onInsertChart(chart);
    setStatusMsg(isAr ? 'تم إدراج منحنى الدالة على المشهد.' : 'Function plot inserted onto scene.');
  };

  const insertSolverOnBoard = () => {
    if (!solverResult.valid) return;
    const brd = createDefaultChalkboard(sceneDurationSec);
    const lines = isAr ? solverResult.stepsAr : solverResult.stepsEn;
    brd.title = `${isAr ? 'حل المعادلة' : 'Equation'}: ${solverResult.equation}`;
    brd.equations = [
      { id: generateId('eq'), text: solverResult.equation, color: '#FEF08A', fontSize: 28, revealSec: 0.2 },
      ...lines.map((line, idx) => ({
        id: generateId('eq'),
        text: line,
        color: '#FFFFFF',
        fontSize: 20,
        revealSec: 0.8 + idx * 1.1,
      })),
      {
        id: generateId('eq'),
        text: solverResult.solutions.join(' , '),
        color: '#6EE7B7',
        fontSize: 26,
        revealSec: 0.8 + lines.length * 1.1,
      },
    ];
    onInsertChalkboard(brd);
    setStatusMsg(isAr ? 'تم إدراج خطوات الحل على سبورة المشهد.' : 'Solution steps inserted onto chalkboard.');
  };

  const insertTrialBalanceChart = () => {
    if (trialBalance.accounts.length === 0) return;
    const base = createDefaultChart(sceneDurationSec);
    onInsertChart({
      ...base,
      title: isAr ? 'ميزان المراجعة (مدين / دائن)' : 'Trial Balance (Debit / Credit)',
      chartType: 'comparison_table',
      categories: trialBalance.accounts.map((a) => a.account),
      series: [
        {
          id: generateId('ser'),
          name: isAr ? 'مدين' : 'Debit',
          color: '#10B981',
          values: trialBalance.accounts.map((a) => a.totalDebit),
        },
        {
          id: generateId('ser'),
          name: isAr ? 'دائن' : 'Credit',
          color: '#F59E0B',
          values: trialBalance.accounts.map((a) => a.totalCredit),
        },
      ],
    });
    setStatusMsg(isAr ? 'تم إدراج جدول ميزان المراجعة في المشهد.' : 'Trial balance table inserted.');
  };

  const insertAccountingBalanceScale = () => {
    const sim = createDefaultSimulation(sceneDurationSec);
    onInsertSimulation({
      ...sim,
      simType: 'accounting_balance',
      title: isAr ? 'ميزان المعادلة المحاسبية' : 'Accounting Balance Equation',
      paramALabel: isAr ? 'الأصول' : 'Assets',
      paramAValue: ratiosInput.totalAssets ?? trialBalance.totalDebits,
      paramBLabel: isAr ? 'الالتزامات + الملكية' : 'Liabilities + Equity',
      paramBValue:
        (ratiosInput.totalLiabilities ?? 0) + (ratiosInput.equity ?? 0) || trialBalance.totalCredits,
      showFormulas: true,
    });
    setStatusMsg(isAr ? 'تم إدراج بطاقة ميزان المحاسبة على المشهد.' : 'Accounting balance card inserted.');
  };

  // Compute SVG polyline for function plotter
  const svgPoints = (() => {
    const valid = curvePoints.filter((p): p is { x: number; y: number } => p.y !== null);
    if (valid.length < 2) return '';
    const ys = valid.map((p) => p.y);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const spanY = maxY - minY || 1;
    const minX = Math.min(...valid.map((p) => p.x));
    const maxX = Math.max(...valid.map((p) => p.x));
    const spanX = maxX - minX || 1;
    return valid
      .map((p) => {
        const sx = 20 + ((p.x - minX) / spanX) * 320;
        const sy = 150 - ((p.y - minY) / spanY) * 120;
        return `${sx.toFixed(1)},${sy.toFixed(1)}`;
      })
      .join(' ');
  })();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="math-accounting-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <Sigma className="h-5 w-5 text-blue-700 dark:text-blue-400" />
            <div>
              <h2
                id="math-accounting-title"
                className="text-lg font-bold text-slate-900 dark:text-slate-100"
              >
                {isAr
                  ? 'مختبر الرياضيات والعلوم والمحاسبة التعليمية (Offline)'
                  : 'Mathematics, STEM Units & Accounting Studio (Offline)'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isAr
                  ? 'يعمل محليًا 100% دون إنترنت: آلة حاسبة، رسم دوال، حل معادلات بالخطوات، وقيود وميزان مراجعة.'
                  : '100% offline engine: scientific calculator, plotter, step solver, unit converter, and accounting ledger.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق' : 'Close'}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-2 gap-1.5 border-b border-slate-100 bg-slate-50 px-6 py-2.5 sm:grid-cols-4 dark:border-slate-800 dark:bg-slate-950/60">
          {(
            [
              { id: 'calculator', icon: Calculator, ar: 'الحاسبة ورسم الدوال', en: 'Calculator & Plotter' },
              { id: 'solver', icon: PenTool, ar: 'حل المعادلات بالخطوات', en: 'Equation Solver' },
              { id: 'units', icon: FlaskConical, ar: 'تحويل الوحدات العلمية', en: 'Unit Converter' },
              { id: 'accounting', icon: Scale, ar: 'المحاسبة والمؤشرات', en: 'Accounting & Ratios' },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold cursor-pointer ${
                  tab === t.id
                    ? 'bg-blue-700 text-white'
                    : 'bg-white text-slate-700 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{isAr ? t.ar : t.en}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          {statusMsg && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
              <CheckCircle2 className="h-4 w-4" />
              <span>{statusMsg}</span>
            </div>
          )}

          {tab === 'calculator' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="space-y-3">
                <label
                  htmlFor="math-expr-input"
                  className="block text-xs font-bold text-slate-800 dark:text-slate-200"
                >
                  {isAr ? 'التعبير الرياضي أو الدالة f(x)' : 'Math Expression / Function f(x)'}
                </label>
                <input
                  id="math-expr-input"
                  dir="ltr"
                  type="text"
                  value={expr}
                  onChange={(e) => setExpr(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-800"
                />

                <div className="flex flex-wrap gap-1.5">
                  {['sin(x)', 'cos(x)', 'sqrt(x^2 + 9)', '2x + 5', 'x^2 - 4'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      dir="ltr"
                      onClick={() => setExpr(preset)}
                      className="rounded border border-slate-300 bg-slate-50 px-2.5 py-1 font-mono text-[11px] font-semibold hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold">x =</label>
                    <input
                      type="number"
                      step={0.5}
                      value={xTest}
                      onChange={(e) => setXTest(Number(e.target.value))}
                      className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono-tabular text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold">xMin</label>
                    <input
                      type="number"
                      value={xMin}
                      onChange={(e) => setXMin(Number(e.target.value))}
                      className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono-tabular text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold">xMax</label>
                    <input
                      type="number"
                      value={xMax}
                      onChange={(e) => setXMax(Number(e.target.value))}
                      className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono-tabular text-xs dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/60">
                  <div className="text-[11px] font-semibold text-slate-500">
                    {isAr ? `النتيجة عند x = ${xTest}:` : `Evaluated at x = ${xTest}:`}
                  </div>
                  {calcEval.valid ? (
                    <div
                      dir="ltr"
                      data-testid="math-calc-result"
                      className="mt-1 font-mono-tabular text-2xl font-extrabold text-blue-700 dark:text-blue-300"
                    >
                      {Math.round(calcEval.result * 100000) / 100000}
                    </div>
                  ) : (
                    <div className="mt-1 text-xs font-bold text-red-600">
                      {calcEval.error || 'Undefined'}
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-3">
                <div className="rounded-xl border border-slate-200 bg-slate-950 p-3">
                  <div className="mb-2 flex items-center justify-between text-xs font-bold text-sky-300">
                    <span dir="ltr">y = {expr}</span>
                    <span>
                      [{xMin}, {xMax}]
                    </span>
                  </div>
                  <svg viewBox="0 0 360 170" className="h-44 w-full">
                    <line x1="20" y1="85" x2="340" y2="85" stroke="#334155" strokeDasharray="4 4" />
                    <line x1="180" y1="15" x2="180" y2="155" stroke="#334155" strokeDasharray="4 4" />
                    {svgPoints && (
                      <polyline
                        fill="none"
                        stroke="#38BDF8"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={svgPoints}
                      />
                    )}
                  </svg>
                </div>

                <button
                  type="button"
                  onClick={insertPlotAsChart}
                  disabled={curvePoints.length === 0}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                >
                  <BarChart3 className="h-4 w-4" />
                  <span>{isAr ? 'إدراج منحنى الدالة في المشهد' : 'Insert Function Plot into Scene'}</span>
                </button>
              </div>
            </div>
          )}

          {tab === 'solver' && (
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="solver-eq-input"
                  className="block text-xs font-bold text-slate-800 dark:text-slate-200"
                >
                  {isAr
                    ? 'اكتب معادلة خطية أو تربيعية (مثال: 2x + 4 = 10 أو x^2 - 5x + 6 = 0)'
                    : 'Enter Linear or Quadratic Equation'}
                </label>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  <input
                    id="solver-eq-input"
                    dir="ltr"
                    type="text"
                    value={eqInput}
                    onChange={(e) => setEqInput(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                  <button
                    type="button"
                    onClick={insertSolverOnBoard}
                    disabled={!solverResult.valid}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                  >
                    <PenTool className="h-4 w-4" />
                    <span>{isAr ? 'إدراج الخطوات على السبورة' : 'Insert Steps on Chalkboard'}</span>
                  </button>
                </div>
              </div>

              {!solverResult.valid ? (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-bold text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                  {solverResult.errorMessage}
                </div>
              ) : (
                <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 dark:border-emerald-900 dark:bg-emerald-950/20">
                  {(isAr ? solverResult.stepsAr : solverResult.stepsEn).map((st, idx) => (
                    <div key={idx} className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                      {st}
                    </div>
                  ))}
                  <div
                    data-testid="equation-solutions"
                    className="mt-2 border-t border-emerald-200 pt-2 font-mono text-sm font-extrabold text-emerald-800 dark:border-emerald-800 dark:text-emerald-300"
                  >
                    {solverResult.solutions.join('   ·   ')}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'units' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div>
                  <label className="block text-xs font-bold">{isAr ? 'الكمية الفيزيائية' : 'Category'}</label>
                  <select
                    value={unitCat}
                    onChange={(e) => {
                      const cat = e.target.value as UnitCategory;
                      setUnitCat(cat);
                      setUnitFrom(UNIT_OPTIONS[cat][0]);
                      setUnitTo(UNIT_OPTIONS[cat][1] ?? UNIT_OPTIONS[cat][0]);
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="length">{isAr ? 'الطول والمسافة' : 'Length'}</option>
                    <option value="mass">{isAr ? 'الكتلة' : 'Mass'}</option>
                    <option value="temperature">{isAr ? 'درجة الحرارة' : 'Temperature'}</option>
                    <option value="electricity">{isAr ? 'الجهد الكهربائي' : 'Voltage'}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold">{isAr ? 'القيمة' : 'Value'}</label>
                  <input
                    type="number"
                    step={0.1}
                    value={unitVal}
                    onChange={(e) => setUnitVal(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-tabular text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold">{isAr ? 'من' : 'From'}</label>
                  <select
                    value={unitFrom}
                    onChange={(e) => setUnitFrom(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    {UNIT_OPTIONS[unitCat].map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold">{isAr ? 'إلى' : 'To'}</label>
                  <select
                    value={unitTo}
                    onChange={(e) => setUnitTo(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                  >
                    {UNIT_OPTIONS[unitCat].map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/60">
                <div dir="ltr" className="font-mono text-lg font-extrabold text-blue-700 dark:text-blue-300">
                  {unitResult.formulaText}
                </div>
                <button
                  type="button"
                  disabled={!unitResult.valid}
                  onClick={() => {
                    const brd = createDefaultChalkboard(sceneDurationSec);
                    brd.title = isAr ? 'تحويل الوحدات العلمية' : 'Unit Conversion';
                    brd.equations = [
                      {
                        id: generateId('eq'),
                        text: unitResult.formulaText,
                        color: '#FEF08A',
                        fontSize: 30,
                        revealSec: 0.3,
                      },
                    ];
                    onInsertChalkboard(brd);
                    setStatusMsg(isAr ? 'تم إدراج التحويل على السبورة.' : 'Conversion inserted.');
                  }}
                  className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800 cursor-pointer"
                >
                  {isAr ? 'إدراج على السبورة' : 'Insert to Board'}
                </button>
              </div>
            </div>
          )}

          {tab === 'accounting' && (
            <div className="space-y-5">
              {/* Journal Entries */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                    {isAr ? 'دفتر القيود المحاسبية (القيد المزدوج)' : 'Double-Entry Accounting Journal'}
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      setEntries([
                        ...entries,
                        {
                          id: generateId('je'),
                          date: '2026-01-10',
                          description: isAr ? 'قيد يومية جديد' : 'New Entry',
                          lines: [
                            { account: isAr ? 'المصروفات' : 'Expense', debit: 1000, credit: 0 },
                            { account: isAr ? 'الصندوق / النقدية' : 'Cash', debit: 0, credit: 1000 },
                          ],
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700 hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{isAr ? 'إضافة قيد' : 'Add Entry'}</span>
                  </button>
                </div>

                {entries.map((entry, eIdx) => (
                  <div
                    key={entry.id}
                    className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={entry.description}
                        onChange={(e) => {
                          const next = [...entries];
                          next[eIdx] = { ...entry, description: e.target.value };
                          setEntries(next);
                        }}
                        className="flex-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold dark:border-slate-600 dark:bg-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() => setEntries(entries.filter((x) => x.id !== entry.id))}
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    {entry.lines.map((ln, lIdx) => (
                      <div key={lIdx} className="grid grid-cols-[1.5fr_90px_90px] gap-2 text-xs">
                        <input
                          type="text"
                          value={ln.account}
                          onChange={(e) => {
                            const next = [...entries];
                            next[eIdx].lines[lIdx] = { ...ln, account: e.target.value };
                            setEntries([...next]);
                          }}
                          placeholder={isAr ? 'اسم الحساب' : 'Account'}
                          className="rounded border border-slate-300 bg-white px-2 py-1 dark:border-slate-600 dark:bg-slate-900"
                        />
                        <input
                          type="number"
                          min={0}
                          value={ln.debit}
                          onChange={(e) => {
                            const next = [...entries];
                            next[eIdx].lines[lIdx] = { ...ln, debit: Number(e.target.value) };
                            setEntries([...next]);
                          }}
                          title={isAr ? 'مدين' : 'Debit'}
                          className="rounded border border-slate-300 bg-white px-2 py-1 font-mono-tabular dark:border-slate-600 dark:bg-slate-900"
                        />
                        <input
                          type="number"
                          min={0}
                          value={ln.credit}
                          onChange={(e) => {
                            const next = [...entries];
                            next[eIdx].lines[lIdx] = { ...ln, credit: Number(e.target.value) };
                            setEntries([...next]);
                          }}
                          title={isAr ? 'دائن' : 'Credit'}
                          className="rounded border border-slate-300 bg-white px-2 py-1 font-mono-tabular dark:border-slate-600 dark:bg-slate-900"
                        />
                      </div>
                    ))}
                  </div>
                ))}
              </div>

              {/* Trial Balance Summary & Actions */}
              <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-extrabold">
                      {isAr ? 'ميزان المراجعة (Trial Balance):' : 'Trial Balance:'}{' '}
                    </span>
                    <span
                      className={`text-xs font-bold ${
                        trialBalance.balanced ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {trialBalance.balanced
                        ? isAr
                          ? 'متوازن ✓'
                          : 'Balanced ✓'
                        : isAr
                        ? `غير متوازن (الفرق ${trialBalance.difference})`
                        : `Unbalanced (Diff ${trialBalance.difference})`}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={insertTrialBalanceChart}
                      className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800 cursor-pointer"
                    >
                      {isAr ? 'إدراج ميزان المراجعة في المشهد' : 'Insert Trial Balance Table'}
                    </button>
                    <button
                      type="button"
                      onClick={insertAccountingBalanceScale}
                      className="rounded-lg bg-purple-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-purple-800 cursor-pointer"
                    >
                      {isAr ? 'إدراج ميزان المحاسبة البصري' : 'Insert Balance Scale'}
                    </button>
                  </div>
                </div>

                {trialBalance.warnings.length > 0 && (
                  <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                    {trialBalance.warnings.map((w, i) => (
                      <div key={i} className="flex items-center gap-1">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span>{w}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-700">
                        <th className="py-1.5 text-start">{isAr ? 'الحساب' : 'Account'}</th>
                        <th className="py-1.5 text-end">{isAr ? 'مدين' : 'Debit'}</th>
                        <th className="py-1.5 text-end">{isAr ? 'دائن' : 'Credit'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {trialBalance.accounts.map((acc) => (
                        <tr key={acc.account} className="border-b border-slate-100 dark:border-slate-800">
                          <td className="py-1.5 font-semibold">{acc.account}</td>
                          <td className="py-1.5 text-end font-mono-tabular">{acc.totalDebit}</td>
                          <td className="py-1.5 text-end font-mono-tabular">{acc.totalCredit}</td>
                        </tr>
                      ))}
                      <tr className="font-extrabold">
                        <td className="pt-2">{isAr ? 'الإجمالي' : 'Totals'}</td>
                        <td className="pt-2 text-end font-mono-tabular text-emerald-700">
                          {trialBalance.totalDebits}
                        </td>
                        <td className="pt-2 text-end font-mono-tabular text-amber-700">
                          {trialBalance.totalCredits}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Financial Ratios Inputs + Strict Outputs */}
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/60">
                <h3 className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                  {isAr ? 'المؤشرات والنسب المالية (تحقق صارم من البيانات)' : 'Financial Ratios Analyzer'}
                </h3>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 text-[11px]">
                  {(
                    [
                      ['currentAssets', isAr ? 'الأصول المتداولة' : 'Current Assets'],
                      ['currentLiabilities', isAr ? 'الالتزامات المتداولة' : 'Current Liab.'],
                      ['inventory', isAr ? 'المخزون' : 'Inventory'],
                      ['equity', isAr ? 'حقوق الملكية' : 'Equity'],
                      ['totalLiabilities', isAr ? 'إجمالي الالتزامات' : 'Total Liab.'],
                      ['revenue', isAr ? 'الإيرادات' : 'Revenue'],
                      ['netIncome', isAr ? 'صافي الربح' : 'Net Income'],
                      ['totalAssets', isAr ? 'إجمالي الأصول' : 'Total Assets'],
                    ] as Array<[keyof FinancialRatiosInput, string]>
                  ).map(([field, label]) => (
                    <div key={field}>
                      <label className="block font-bold text-slate-600 dark:text-slate-300">
                        {label}
                      </label>
                      <input
                        type="number"
                        value={ratiosInput[field] ?? ''}
                        onChange={(e) =>
                          setRatiosInput({
                            ...ratiosInput,
                            [field]: e.target.value === '' ? undefined : Number(e.target.value),
                          })
                        }
                        className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono-tabular dark:border-slate-600 dark:bg-slate-900"
                      />
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {ratioCards.map((rc) => (
                    <div
                      key={rc.id}
                      className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      <div className="font-bold text-slate-700 dark:text-slate-200">
                        {isAr ? rc.labelAr : rc.labelEn}
                      </div>
                      <div className="text-[10px] text-slate-400">{rc.formula}</div>
                      {rc.errorOrMissing ? (
                        <div className="mt-1 text-[11px] font-semibold text-red-600">
                          {rc.errorOrMissing}
                        </div>
                      ) : (
                        <div className="mt-1 font-mono-tabular text-base font-extrabold text-blue-700 dark:text-blue-300">
                          {rc.formatted}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
