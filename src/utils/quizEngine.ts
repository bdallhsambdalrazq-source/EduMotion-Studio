import type { AppLanguage, QuizDifficulty, QuizItem, QuizQuestionType } from '../types/studio';
import { generateId } from './studioLogic';

export interface QuizSubmissionAnswer {
  quizId: string;
  answerText?: string;
  selectedOptions?: string[];
  orderedItems?: string[];
  matchingMap?: Record<string, string>;
  hotspotClick?: { x: number; y: number };
}

export interface GradedQuizItemResult {
  quizId: string;
  autoGraded: boolean;
  requiresManualReview: boolean;
  correct: boolean;
  earnedPoints: number;
  maxPoints: number;
  feedback: string;
}

export interface GradedQuizSummary {
  totalEarned: number;
  totalAutoMax: number;
  totalMax: number;
  pendingManualCount: number;
  percentageAuto: number;
  items: GradedQuizItemResult[];
}

export const QUIZ_TYPE_LABELS: Record<QuizQuestionType, { ar: string; en: string }> = {
  mcq: { ar: 'اختيار من متعدد', en: 'Multiple Choice' },
  multi_select: { ar: 'اختيارات متعددة', en: 'Multi-Select' },
  true_false: { ar: 'صح / خطأ', en: 'True / False' },
  short_answer: { ar: 'إجابة قصيرة', en: 'Short Answer' },
  essay: { ar: 'مقالي (تصحيح يدوي)', en: 'Essay (Manual Grade)' },
  fill_blank: { ar: 'إكمال الفراغ', en: 'Fill in the Blank' },
  matching: { ar: 'توصيل ومطابقة', en: 'Matching Pairs' },
  ordering: { ar: 'ترتيب الخطوات', en: 'Ordering Steps' },
  drag_words: { ar: 'سحب الكلمات', en: 'Drag Words' },
  hotspot: { ar: 'تحديد نقطة على الرسم', en: 'Image Hotspot' },
  math: { ar: 'مسألة رياضية رقمية', en: 'Numeric Math' },
};

export function createDefaultQuizItem(type: QuizQuestionType, language: AppLanguage): QuizItem {
  const isAr = language === 'ar';
  const base: QuizItem = {
    id: generateId('quiz'),
    type,
    question: isAr ? 'اكتب نص السؤال هنا...' : 'Write your question here...',
    correctAnswer: '',
    explanation: isAr
      ? 'تفسير موجز يظهر للطالب بعد الإجابة الصحيحة.'
      : 'Explanation shown after answering correctly.',
    wrongExplanation: isAr
      ? 'راجع الفكرة الرئيسية في الدرس ثم حاول مرة أخرى.'
      : 'Review the core concept and try again.',
    timeLimitSec: 15,
    points: 1,
    attemptsAllowed: 2,
    difficulty: 'medium',
    stepByStepSolution: [],
  };

  switch (type) {
    case 'mcq':
      return {
        ...base,
        question: isAr ? 'اختر الإجابة الصحيحة مما يلي:' : 'Choose the correct option:',
        options: isAr
          ? ['الخيار الأول', 'الخيار الثاني', 'الخيار الثالث', 'الخيار الرابع']
          : ['Option A', 'Option B', 'Option C', 'Option D'],
        correctAnswer: isAr ? 'الخيار الأول' : 'Option A',
      };
    case 'multi_select':
      return {
        ...base,
        question: isAr ? 'اختر جميع الإجابات الصحيحة:' : 'Select all correct answers:',
        options: isAr
          ? ['الإجابة الأولى', 'الإجابة الثانية', 'خيار غير صحيح']
          : ['Correct 1', 'Correct 2', 'Distractor'],
        correctAnswer: isAr ? 'الإجابة الأولى، الإجابة الثانية' : 'Correct 1, Correct 2',
        correctAnswers: isAr ? ['الإجابة الأولى', 'الإجابة الثانية'] : ['Correct 1', 'Correct 2'],
      };
    case 'true_false':
      return {
        ...base,
        question: isAr ? 'عبارة علمية للمراجعة (صح أم خطأ)؟' : 'Statement (True or False)?',
        options: isAr ? ['صح', 'خطأ'] : ['True', 'False'],
        correctAnswer: isAr ? 'صح' : 'True',
      };
    case 'fill_blank':
      return {
        ...base,
        question: isAr ? 'أكمل الفراغ: عاصمة مصر هي ____' : 'Fill in the blank: Water boils at ____ °C',
        correctAnswer: isAr ? 'القاهرة' : '100',
        correctAnswers: isAr ? ['القاهرة'] : ['100'],
      };
    case 'drag_words':
      return {
        ...base,
        question: isAr ? 'اسحب الكلمة المناسبة لإكمال الجملة:' : 'Drag the right word:',
        options: isAr ? ['الطاقة', 'الكتلة', 'الزمن'] : ['Energy', 'Mass', 'Time'],
        correctAnswer: isAr ? 'الطاقة' : 'Energy',
      };
    case 'matching':
      return {
        ...base,
        question: isAr ? 'طابق كل مصطلح بتعريفه:' : 'Match each term to its definition:',
        matchingPairs: isAr
          ? [
              { left: 'المقاومة الكهربائية', right: 'الأوم (Ω)' },
              { left: 'شدة التيار', right: 'الأمبير (A)' },
            ]
          : [
              { left: 'Resistance', right: 'Ohm (Ω)' },
              { left: 'Current', right: 'Ampere (A)' },
            ],
        correctAnswer: 'matching',
      };
    case 'ordering':
      return {
        ...base,
        question: isAr ? 'رتّب الخطوات التالية بالترتيب الصحيح:' : 'Arrange steps in correct order:',
        orderedItems: isAr
          ? ['قراءة المعطيات', 'تطبيق القانون', 'التحقق من الناتج']
          : ['Identify Givens', 'Apply Formula', 'Verify Result'],
        correctAnswer: 'ordering',
      };
    case 'hotspot':
      return {
        ...base,
        question: isAr ? 'حدّد الموضع الصحيح على اللوحة:' : 'Click the target region on the diagram:',
        hotspotTarget: { x: 50, y: 50, radiusPct: 12, label: isAr ? 'نقطة الهدف' : 'Target' },
        correctAnswer: '50,50',
      };
    case 'math':
      return {
        ...base,
        question: isAr ? 'احسب قيمة: 3 × (4 + 2) =' : 'Compute: 3 * (4 + 2) =',
        correctAnswer: '18',
        mathTolerance: 0.01,
        stepByStepSolution: isAr
          ? ['نحسب ما داخل الأقواس أولًا: 4 + 2 = 6', 'نضرب الناتج في 3: 3 × 6 = 18']
          : ['Evaluate parentheses first: 4 + 2 = 6', 'Multiply by 3: 3 * 6 = 18'],
      };
    case 'essay':
      return {
        ...base,
        question: isAr ? 'اشرح بأسلوبك مع ذكر مثال تطبيقي:' : 'Explain in your own words with an example:',
        correctAnswer: isAr ? 'إجابة مقالية مفتوحة' : 'Open essay response',
        manualRubric: isAr
          ? 'توضيح الفكرة الرئيسية (درجة) + مثال صحيح (درجة)'
          : 'Core concept (1pt) + Valid example (1pt)',
        points: 2,
      };
    default:
      return {
        ...base,
        question: isAr ? 'اكتب الإجابة المختصرة:' : 'Short answer question:',
        correctAnswer: isAr ? 'الإجابة النموذجية' : 'Expected answer',
      };
  }
}

function normalizeAnswerStr(s: string | undefined): string {
  return (s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function gradeQuizResponses(
  quizzes: QuizItem[],
  submissions: QuizSubmissionAnswer[]
): GradedQuizSummary {
  const subMap = new Map(submissions.map((s) => [s.quizId, s]));
  let totalEarned = 0;
  let totalAutoMax = 0;
  let totalMax = 0;
  let pendingManualCount = 0;

  const items: GradedQuizItemResult[] = quizzes.map((q) => {
    const pts = Math.max(1, q.points ?? 1);
    totalMax += pts;
    const sub = subMap.get(q.id);

    if (q.type === 'essay') {
      pendingManualCount += 1;
      return {
        quizId: q.id,
        autoGraded: false,
        requiresManualReview: true,
        correct: false,
        earnedPoints: 0,
        maxPoints: pts,
        feedback: q.manualRubric
          ? `بانتظار التصحيح اليدوي (${q.manualRubric})`
          : 'بانتظار مراجعة المعلم للتصحيح اليدوي.',
      };
    }

    totalAutoMax += pts;
    let isCorrect = false;

    if (sub) {
      if (q.type === 'multi_select') {
        const expected = new Set((q.correctAnswers ?? [q.correctAnswer]).map(normalizeAnswerStr).filter(Boolean));
        const actual = new Set((sub.selectedOptions ?? []).map(normalizeAnswerStr).filter(Boolean));
        isCorrect =
          expected.size > 0 &&
          expected.size === actual.size &&
          Array.from(expected).every((val) => actual.has(val));
      } else if (q.type === 'math') {
        const expNum = Number(q.correctAnswer);
        const actNum = Number(sub.answerText);
        const tol = Math.max(0, q.mathTolerance ?? 0.01);
        isCorrect = Number.isFinite(expNum) && Number.isFinite(actNum) && Math.abs(expNum - actNum) <= tol;
      } else if (q.type === 'matching') {
        const pairs = q.matchingPairs ?? [];
        const map = sub.matchingMap ?? {};
        isCorrect =
          pairs.length > 0 &&
          pairs.every((p) => normalizeAnswerStr(map[p.left]) === normalizeAnswerStr(p.right));
      } else if (q.type === 'ordering') {
        const exp = q.orderedItems ?? [];
        const act = sub.orderedItems ?? [];
        isCorrect =
          exp.length > 0 &&
          exp.length === act.length &&
          exp.every((v, idx) => normalizeAnswerStr(v) === normalizeAnswerStr(act[idx]));
      } else if (q.type === 'hotspot') {
        const tgt = q.hotspotTarget;
        const clk = sub.hotspotClick;
        if (tgt && clk) {
          const dist = Math.hypot(clk.x - tgt.x, clk.y - tgt.y);
          isCorrect = dist <= (tgt.radiusPct || 10);
        }
      } else {
        const accepted = [q.correctAnswer, ...(q.correctAnswers ?? [])]
          .map(normalizeAnswerStr)
          .filter(Boolean);
        isCorrect = accepted.includes(normalizeAnswerStr(sub.answerText));
      }
    }

    if (isCorrect) totalEarned += pts;
    return {
      quizId: q.id,
      autoGraded: true,
      requiresManualReview: false,
      correct: isCorrect,
      earnedPoints: isCorrect ? pts : 0,
      maxPoints: pts,
      feedback: isCorrect
        ? q.explanation || 'إجابة صحيحة!'
        : q.wrongExplanation || q.explanation || `الإجابة الصحيحة: ${q.correctAnswer}`,
    };
  });

  return {
    totalEarned,
    totalAutoMax,
    totalMax,
    pendingManualCount,
    percentageAuto: totalAutoMax > 0 ? Math.round((totalEarned / totalAutoMax) * 100) : 0,
    items,
  };
}

export function filterQuestionBank(
  bank: QuizItem[],
  opts: { query?: string; difficulty?: QuizDifficulty | 'all'; type?: QuizQuestionType | 'all' }
): QuizItem[] {
  const q = (opts.query ?? '').trim().toLowerCase();
  return bank.filter((item) => {
    if (opts.difficulty && opts.difficulty !== 'all' && item.difficulty !== opts.difficulty) {
      return false;
    }
    if (opts.type && opts.type !== 'all' && item.type !== opts.type) {
      return false;
    }
    if (q) {
      const hay = `${item.question} ${item.lessonTag ?? ''} ${item.explanation}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}
