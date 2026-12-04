import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkArabicTextTypography,
  containsArabic,
  estimateNarrationDurationSec,
  formatEducationalEquation,
  formatMixedRtlText,
} from './arabicTextTools';

test('containsArabic and formatMixedRtlText isolate embedded English and formulas properly', () => {
  assert.equal(containsArabic('مرحبا بكم'), true);
  assert.equal(containsArabic('Hello World'), false);

  const mixed = formatMixedRtlText('نتيجة المعادلة H2O + CO2 = 100% مهمة');
  assert.ok(mixed.includes('\u2066'));
  assert.ok(mixed.includes('\u2069'));
});

test('formatEducationalEquation formats powers, subscripts, and math symbols', () => {
  assert.equal(formatEducationalEquation('x^2 + H_2O >= 10 != 0 * 2 -> y^3'), 'x² + H₂O ≥ 10 ≠ 0 × 2 → y³');
});

test('estimateNarrationDurationSec and checkArabicTextTypography behave deterministically', () => {
  assert.equal(estimateNarrationDurationSec(''), 0);
  assert.ok(estimateNarrationDurationSec('أهلا بكم في درس الفيزياء الممتع اليوم') >= 3);

  const warnings = checkArabicTextTypography('أهلا, كيف حالك?  تمام');
  assert.equal(warnings.length, 3);
});
