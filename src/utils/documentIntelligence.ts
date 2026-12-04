import type {
  AppLanguage,
  ChapterSummary,
  FlashcardItem,
  GlossaryTerm,
  QuizItem,
  WorkbookDocument,
} from '../types/studio';
import { generateId } from './studioLogic';

const STOPWORDS = new Set([
  'في', 'من', 'على', 'إلى', 'عن', 'مع', 'هذا', 'هذه', 'ذلك', 'تلك', 'التي', 'الذي',
  'أن', 'إن', 'كان', 'كانت', 'هو', 'هي', 'هم', 'ما', 'لا', 'لم', 'لن', 'أو', 'ثم',
  'كل', 'بعض', 'عند', 'بين', 'قد', 'كما', 'حيث', 'لكن', 'بل', 'أي', 'أنه', 'بأن',
  'the', 'is', 'are', 'was', 'were', 'in', 'on', 'at', 'to', 'of', 'for', 'and',
  'or', 'an', 'a', 'that', 'this', 'with', 'as', 'by', 'from', 'it', 'be', 'can',
]);

function normalizeTokens(text: string): string[] {
  return text
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9\u0621-\u064A]+/)
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w));
}

function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!؟\n])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 12);
}

/**
 * Extractive TF-IDF-style sentence scorer for Arabic & English educational content.
 */
export function summarizeTextExtractive(text: string, maxSentences = 3): { summary: string; keyPoints: string[] } {
  const sentences = splitSentences(text);
  if (sentences.length === 0) return { summary: '', keyPoints: [] };
  if (sentences.length <= maxSentences) {
    return { summary: sentences.join(' '), keyPoints: sentences };
  }

  const tf = new Map<string, number>();
  for (const s of sentences) {
    for (const tok of normalizeTokens(s)) {
      tf.set(tok, (tf.get(tok) ?? 0) + 1);
    }
  }

  const signalRe = /(?:تعريف|خلاصة|نتيجة|قاعدة|قانون|أهمية|بسبب|لذلك|definition|summary|therefore|because|formula|result|rule|important)/i;

  const scored = sentences.map((sentence, idx) => {
    const tokens = normalizeTokens(sentence);
    const termScore = tokens.reduce((sum, t) => sum + (tf.get(t) ?? 0), 0) / Math.max(1, tokens.length);
    const posBonus = idx === 0 ? 0.6 : idx === sentences.length - 1 ? 0.35 : 0;
    const signalBonus = signalRe.test(sentence) ? 1.1 : 0;
    return { idx, sentence, score: termScore + posBonus + signalBonus };
  });

  const top = [...scored]
    .sort((a, b) => b.score - a.score)
    .slice(0, maxSentences)
    .sort((a, b) => a.idx - b.idx);

  return {
    summary: top.map((t) => t.sentence).join(' '),
    keyPoints: top.map((t) => t.sentence),
  };
}

export function extractTermsAndDefinitions(doc: WorkbookDocument): GlossaryTerm[] {
  const terms: GlossaryTerm[] = [];
  const seen = new Set<string>();
  const patterns = [
    /^(?:تعريف|مصطلح|المفهوم)\s*[:：\-]?\s*([^:：\n]{2,60})\s*[:：\-]\s*(.+)$/i,
    /^يُ?عرّ?ف\s+([^\s]{2,40}(?:\s+[^\s]{2,25}){0,3})\s+(?:بأنه|على أنه)\s+(.+)$/i,
    /^(?:Definition|Term)\s*[:\-]?\s*([^:\n]{2,60})\s*[:\-]\s*(.+)$/i,
    /^([A-Za-z][A-Za-z0-9\s]{2,40})\s+is defined as\s+(.+)$/i,
    /^([أ-يA-Za-z0-9\s]{3,40})\s*[:：]\s*(.{12,260})$/,
  ];

  for (const page of doc.pages) {
    const text = (page.editedText || page.ocr?.extractedText || page.originalText || '').trim();
    if (!text) continue;
    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) continue;
      for (const re of patterns) {
        const m = line.match(re);
        if (m) {
          const term = m[1].trim();
          const definition = m[2].trim();
          const key = term.toLowerCase();
          if (term.length >= 2 && definition.length >= 6 && !seen.has(key)) {
            seen.add(key);
            terms.push({ term, definition, pageNumber: page.pageNumber });
          }
          break;
        }
      }
    }
  }
  return terms;
}

export function extractWorkbookEquationsAndTables(doc: WorkbookDocument): {
  equations: Array<{ pageNumber: number; equation: string }>;
  tablesCount: number;
} {
  const equations: Array<{ pageNumber: number; equation: string }> = [];
  let tablesCount = 0;
  const eqRe = /(?:[A-Za-z]\s*=\s*[^,\n]{2,40}|[∑∫√πΔ±×÷²³])/g;

  for (const page of doc.pages) {
    for (const eq of page.ocr?.equations ?? []) {
      equations.push({ pageNumber: page.pageNumber, equation: eq });
    }
    tablesCount += (page.ocr?.tables.length ?? 0) + page.annotations.filter((a) => a.kind === 'table').length;
    for (const ann of page.annotations) {
      if (ann.kind === 'equation' && (ann.latex || ann.text)) {
        equations.push({ pageNumber: page.pageNumber, equation: ann.latex || ann.text || '' });
      }
    }
    const text = (page.editedText || page.originalText || '').trim();
    const matches = text.match(eqRe);
    if (matches) {
      for (const m of matches.slice(0, 4)) {
        if (!equations.some((e) => e.equation === m)) {
          equations.push({ pageNumber: page.pageNumber, equation: m.trim() });
        }
      }
    }
  }
  return { equations, tablesCount };
}

export function generateWorkbookSummaries(doc: WorkbookDocument): ChapterSummary[] {
  return doc.pages.map((page) => {
    const raw = (page.editedText || page.ocr?.extractedText || page.originalText || '').trim();
    const { summary, keyPoints } = summarizeTextExtractive(raw, 3);
    return {
      pageNumber: page.pageNumber,
      title: page.title || `Page ${page.pageNumber}`,
      summary,
      keyPoints,
    };
  });
}

export function generateFlashcardsFromWorkbook(doc: WorkbookDocument): FlashcardItem[] {
  const cards: FlashcardItem[] = [];
  const terms = extractTermsAndDefinitions(doc);
  for (const t of terms) {
    cards.push({
      id: generateId('fc'),
      front: t.term,
      back: t.definition,
      pageNumber: t.pageNumber,
      mastered: false,
    });
  }
  if (cards.length < 3) {
    const summaries = generateWorkbookSummaries(doc);
    for (const s of summaries) {
      if (s.summary && !cards.some((c) => c.pageNumber === s.pageNumber)) {
        cards.push({
          id: generateId('fc'),
          front: s.title,
          back: s.summary,
          pageNumber: s.pageNumber,
          mastered: false,
        });
      }
    }
  }
  return cards;
}

export function generateQuestionsFromWorkbookPages(
  doc: WorkbookDocument,
  pageIds: string[],
  language: AppLanguage = 'ar'
): QuizItem[] {
  const isAr = language === 'ar';
  const targetPages = pageIds.length
    ? doc.pages.filter((p) => pageIds.includes(p.id))
    : doc.pages;
  const subDoc: WorkbookDocument = { ...doc, pages: targetPages };
  const terms = extractTermsAndDefinitions(subDoc);
  const questions: QuizItem[] = [];

  for (let i = 0; i < terms.length; i += 1) {
    const t = terms[i];
    const distractors = terms
      .filter((_, idx) => idx !== i)
      .slice(0, 3)
      .map((d) => d.definition);
    while (distractors.length < 3) {
      distractors.push(
        isAr
          ? `وصف لا ينطبق على "${t.term}"`
          : `Statement not applicable to "${t.term}"`
      );
    }
    questions.push({
      id: generateId('q'),
      type: 'mcq',
      question: isAr ? `ما التعريف الصحيح لمفهوم "${t.term}"؟` : `What is the correct definition of "${t.term}"?`,
      options: [t.definition, ...distractors],
      correctAnswer: t.definition,
      explanation: isAr ? `ورد في الصفحة ${t.pageNumber}` : `Referenced on page ${t.pageNumber}`,
      difficulty: 'medium',
      lessonTag: doc.title,
      points: 1,
    });
  }

  for (const p of targetPages.slice(0, 5)) {
    const raw = (p.editedText || p.ocr?.extractedText || p.originalText || '').trim();
    if (!raw) continue;
    const { keyPoints } = summarizeTextExtractive(raw, 2);
    if (keyPoints.length > 0 && questions.length < 8) {
      questions.push({
        id: generateId('q'),
        type: 'true_false',
        question: isAr
          ? `صح أم خطأ: ${keyPoints[0]}`
          : `True or False: ${keyPoints[0]}`,
        options: isAr ? ['صح', 'خطأ'] : ['True', 'False'],
        correctAnswer: keyPoints[0],
        explanation: isAr ? `مأخوذ من الصفحة ${p.pageNumber}` : `From page ${p.pageNumber}`,
        difficulty: 'easy',
        lessonTag: p.title || doc.title,
        points: 1,
      });
    }
  }
  return questions;
}

export function buildStructuredLessonFromWorkbook(
  doc: WorkbookDocument,
  language: AppLanguage = 'ar'
): {
  title: string;
  summaries: ChapterSummary[];
  terms: GlossaryTerm[];
  flashcards: FlashcardItem[];
  equations: Array<{ pageNumber: number; equation: string }>;
  tablesCount: number;
  needsHumanReviewPages: number[];
} {
  const summaries = generateWorkbookSummaries(doc);
  const terms = extractTermsAndDefinitions(doc);
  const flashcards = generateFlashcardsFromWorkbook(doc);
  const { equations, tablesCount } = extractWorkbookEquationsAndTables(doc);
  const needsHumanReviewPages = doc.pages
    .filter((p) => p.ocr && !p.ocr.reviewedByUser && (p.ocr.confidenceLevel === 'low' || p.ocr.uncertainSpans.length > 0))
    .map((p) => p.pageNumber);

  return {
    title: doc.title || (language === 'ar' ? 'شرح منظم من المذكرة' : 'Structured Workbook Lesson'),
    summaries,
    terms,
    flashcards,
    equations,
    tablesCount,
    needsHumanReviewPages,
  };
}
