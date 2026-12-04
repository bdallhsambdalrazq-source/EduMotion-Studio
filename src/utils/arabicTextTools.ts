export function containsArabic(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(text);
}

/**
 * Wraps embedded Latin phrases, numbers, or math formulas inside Arabic text
 * using Unicode Directional Isolates (U+2066 LRI ... U+2069 PDI) so mixed-direction
 * sentences render cleanly on Canvas2D and HTML without scrambled punctuation.
 */
export function formatMixedRtlText(text: string): string {
  if (!text) return '';
  if (!containsArabic(text)) return text;

  // Wrap sequences starting with Latin letters or digits (plus internal operators like = + - / ^ %)
  return text.replace(
    /([A-Za-z0-9][A-Za-z0-9_.\-+/*^=()²³₀-₉% ]*[A-Za-z0-9²³₀-₉%)]|[A-Za-z0-9])/g,
    (match) => `\u2066${match.trim()}\u2069`
  );
}

/**
 * Formats common plain math shorthand (x^2 -> x², H_2O -> H₂O, >= -> ≥, <= -> ≤, != -> ≠)
 * cleanly for chalkboard / equation display.
 */
export function formatEducationalEquation(raw: string): string {
  return raw
    .replace(/\^2\b/g, '²')
    .replace(/\^3\b/g, '³')
    .replace(/_2/g, '₂')
    .replace(/_3/g, '₃')
    .replace(/_4/g, '₄')
    .replace(/>=/g, '≥')
    .replace(/<=/g, '≤')
    .replace(/!=/g, '≠')
    .replace(/\*/g, '×')
    .replace(/->/g, '→');
}

/**
 * Estimates natural Arabic/English spoken reading duration in seconds (~2.1 words/sec).
 */
export function estimateNarrationDurationSec(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  if (words === 0) return 0;
  return Math.max(2, Math.ceil(words / 2.1) + 1);
}

/**
 * Lightweight deterministic linguistic check for common Arabic punctuation & spacing issues.
 */
export function checkArabicTextTypography(text: string): string[] {
  const notes: string[] = [];
  if (!text.trim()) return notes;

  if (containsArabic(text) && text.includes(',')) {
    notes.push('يُفضّل استخدام الفاصلة العربية «،» بدل الفاصلة اللاتينية «,» في النصوص العربية.');
  }
  if (containsArabic(text) && text.includes('?')) {
    notes.push('يُفضّل استخدام علامة الاستفهام العربية «؟» في النصوص العربية.');
  }
  if (/\s{2,}/.test(text)) {
    notes.push('يوجد فراغات مكررة بين الكلمات.');
  }
  return notes;
}
