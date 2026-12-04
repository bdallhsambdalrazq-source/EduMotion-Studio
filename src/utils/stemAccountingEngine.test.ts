import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTrialBalance,
  computeFinancialRatios,
  convertStemUnit,
  evaluateMathExpression,
  sampleFunctionCurve,
  solveAlgebraEquation,
} from './stemAccountingEngine';

test('evaluates mathematical expressions safely including trig and implicit multiplication', () => {
  assert.equal(evaluateMathExpression('2x + 3', 5), 13);
  assert.equal(evaluateMathExpression('x^2 - 4', 3), 5);
  assert.equal(Math.round(evaluateMathExpression('sqrt(16) + abs(-5)', 0)), 9);
  assert.equal(Number.isNaN(evaluateMathExpression('1 / 0', 0)), true);
  assert.throws(() => evaluateMathExpression('sqrt(16', 0));
});

test('samples function curve f(x) cleanly across domain', () => {
  const pts = sampleFunctionCurve('x^2', -2, 2, 5);
  assert.equal(pts.length, 5);
  assert.equal(pts[0].x, -2);
  assert.equal(pts[0].y, 4);
  assert.equal(pts[2].x, 0);
  assert.equal(pts[2].y, 0);
});

test('solves linear and quadratic equations step by step offline', () => {
  const linear = solveAlgebraEquation('2x + 6 = 14');
  assert.equal(linear.valid, true);
  assert.ok(linear.solutions.some((s) => s.includes('4')));
  assert.ok(linear.stepsAr.length >= 2);

  const quad = solveAlgebraEquation('x^2 - 5x + 6 = 0');
  assert.equal(quad.valid, true);
  assert.equal(quad.solutions.length, 2);
});

test('converts STEM units accurately across length, mass, temperature, and electricity', () => {
  assert.equal(convertStemUnit('length', 2.5, 'km', 'm').result, 2500);
  assert.equal(convertStemUnit('temperature', 100, 'C', 'F').result, 212);
  assert.equal(convertStemUnit('electricity', 500, 'mV', 'V').result, 0.5);
});

test('builds general ledger and detects unbalanced journal entries', () => {
  const balanced = buildTrialBalance([
    {
      id: 'j1',
      date: '2026-01-01',
      description: 'رأس المال',
      lines: [
        { account: 'الصندوق', debit: 10000, credit: 0 },
        { account: 'رأس المال', debit: 0, credit: 10000 },
      ],
    },
  ]);
  assert.equal(balanced.balanced, true);
  assert.equal(balanced.totalDebits, 10000);
  assert.equal(balanced.totalCredits, 10000);

  const unbalanced = buildTrialBalance([
    {
      id: 'j2',
      date: '2026-01-02',
      description: 'قيد ناقص',
      lines: [
        { account: 'المبيعات', debit: 500, credit: 0 },
        { account: 'العملاء', debit: 0, credit: 300 },
      ],
    },
  ]);
  assert.equal(unbalanced.balanced, false);
  assert.ok(unbalanced.warnings.length > 0);
});

test('computes financial ratios and rejects zero denominators cleanly', () => {
  const ratios = computeFinancialRatios({
    currentAssets: 200,
    currentLiabilities: 100,
    inventory: 50,
    totalLiabilities: 120,
    equity: 300,
    revenue: 500,
    netIncome: 75,
  });
  const curr = ratios.find((r) => r.id === 'current_ratio');
  assert.equal(curr?.value, 2);

  const zeroDen = computeFinancialRatios({
    currentAssets: 200,
    currentLiabilities: 0,
  });
  assert.equal(zeroDen[0].value, null);
  assert.ok(zeroDen[0].errorOrMissing?.includes('صفر'));
});
