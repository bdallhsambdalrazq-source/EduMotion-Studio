import { useEffect, useMemo, useState } from 'react';
import {
  BookmarkPlus,
  CheckCircle2,
  Database,
  Download,
  FileCode2,
  HelpCircle,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AppLanguage,
  Project,
  QuizAttemptRecord,
  QuizDifficulty,
  QuizItem,
  QuizQuestionType,
} from '../types/studio';
import { generateAiQuiz } from '../services/api';
import { generateId, makeSafeExportFilename } from '../utils/studioLogic';
import {
  createDefaultQuizItem,
  filterQuestionBank,
  gradeQuizResponses,
  QUIZ_TYPE_LABELS,
} from '../utils/quizEngine';
import {
  buildCompletionCertificateHtml,
  buildXapiStatement,
  exportQuizAttemptsCsv,
} from '../utils/accessibility';
import { generateInteractiveLessonHtml } from '../utils/multiFormatExporter';

interface QuizBuilderModalProps {
  isOpen: boolean;
  project: Project;
  language: AppLanguage;
  onClose: () => void;
  onUpdateQuizzes: (quizzes: QuizItem[]) => void;
  onUpdateQuestionBank?: (bank: QuizItem[]) => void;
  onUpdateAttempts?: (attempts: QuizAttemptRecord[]) => void;
  onInsertQuizScene: (quiz: QuizItem) => void;
}

const QUESTION_TYPES: QuizQuestionType[] = [
  'mcq',
  'multi_select',
  'true_false',
  'short_answer',
  'essay',
  'fill_blank',
  'matching',
  'ordering',
  'drag_words',
  'hotspot',
  'math',
];

function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

export function QuizBuilderModal({
  isOpen,
  project,
  language,
  onClose,
  onUpdateQuizzes,
  onUpdateQuestionBank,
  onUpdateAttempts,
  onInsertQuizScene,
}: QuizBuilderModalProps) {
  const isAr = language === 'ar';
  const [activeSubTab, setActiveSubTab] = useState<'lesson' | 'bank' | 'results'>('lesson');
  const [studentName, setStudentName] = useState('');
  const [studentAnswers, setStudentAnswers] = useState<Record<string, unknown>>({});
  const [attempts, setAttempts] = useState<QuizAttemptRecord[]>(() => project.quizAttempts ?? []);
  const [selectedNewType, setSelectedNewType] = useState<QuizQuestionType>('mcq');
  const [aiCount, setAiCount] = useState(3);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    setAttempts(project.quizAttempts ?? []);
  }, [project.quizAttempts]);

  const [bankSearch, setBankSearch] = useState('');
  const [bankDifficulty, setBankDifficulty] = useState<QuizDifficulty | 'all'>('all');
  const [bankType, setBankType] = useState<QuizQuestionType | 'all'>('all');

  const quizzes = project.quizzes ?? [];
  const questionBank = project.questionBank ?? [];

  const filteredBank = useMemo(
    () =>
      filterQuestionBank(questionBank, {
        query: bankSearch,
        difficulty: bankDifficulty,
        type: bankType,
      }),
    [questionBank, bankSearch, bankDifficulty, bankType]
  );

  if (!isOpen) return null;

  const handleAddType = (type: QuizQuestionType) => {
    const newItem = createDefaultQuizItem(type, language);
    onUpdateQuizzes([...quizzes, newItem]);
    setStatusMsg(null);
  };

  const handleUpdateItem = (id: string, patch: Partial<QuizItem>) => {
    onUpdateQuizzes(quizzes.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  };

  const handleSaveToBank = (item: QuizItem) => {
    if (!onUpdateQuestionBank) return;
    const exists = questionBank.some((b) => b.question.trim() === item.question.trim() && b.type === item.type);
    const entry: QuizItem = { ...item, id: generateId('bankq') };
    onUpdateQuestionBank(exists ? questionBank : [entry, ...questionBank]);
    setStatusMsg(
      isAr
        ? 'تم حفظ السؤال في بنك الأسئلة لإعادة استخدامه لاحقًا.'
        : 'Question saved to Question Bank for reuse.'
    );
  };

  const handleReuseFromBank = (bankItem: QuizItem) => {
    const cloned: QuizItem = {
      ...bankItem,
      id: generateId('quiz'),
    };
    onUpdateQuizzes([...quizzes, cloned]);
    setActiveSubTab('lesson');
    setStatusMsg(
      isAr ? 'تم استيراد السؤال من بنك الأسئلة إلى الدرس.' : 'Imported question from bank.'
    );
  };

  const handleGenerateAi = async () => {
    setAiError(null);
    setStatusMsg(null);
    setAiBusy(true);
    try {
      const lessonText = project.scenes
        .map((s, idx) => `${idx + 1}. ${s.title}: ${s.narrationText}`)
        .join('\n')
        .slice(0, 5000);
      const res = await generateAiQuiz({
        topic: project.title,
        lessonText: lessonText || project.description || project.title,
        questionCount: aiCount,
        language,
      });
      if (Array.isArray(res.items) && res.items.length > 0) {
        const sanitized = res.items.map((item) => ({
          ...item,
          id: item.id || generateId('quiz'),
        }));
        onUpdateQuizzes([...quizzes, ...sanitized]);
        setStatusMsg(
          isAr
            ? `تمت إضافة ${sanitized.length} أسئلة تفاعلية بالذكاء الاصطناعي.`
            : `Added ${sanitized.length} AI-generated quiz items.`
        );
      }
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : isAr
          ? 'تعذّر توليد الأسئلة بالذكاء الاصطناعي.'
          : 'Failed to generate quiz items.'
      );
    } finally {
      setAiBusy(false);
    }
  };

  const handleExportHtml = () => {
    const html = generateInteractiveLessonHtml(project, language);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = makeSafeExportFilename(`${project.title}-quiz`, 'html');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    const blob = new Blob(
      [JSON.stringify({ projectTitle: project.title, quizzes, questionBank }, null, 2)],
      { type: 'application/json;charset=utf-8' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = makeSafeExportFilename(`${project.title}-quiz`, 'json');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quiz-builder-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <HelpCircle className="h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <div>
              <h2
                id="quiz-builder-title"
                className="text-lg font-bold text-slate-900 dark:text-slate-100"
              >
                {isAr
                  ? 'صانع الاختبارات المتقدم وبنك الأسئلة (11 نوعًا)'
                  : 'Assessment Studio & Question Bank (11 Types)'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isAr
                  ? 'أنشئ أسئلة اختيار، صح/خطأ، توصيل، ترتيب، فراغات، سحب كلمات، رياضيات ومقال يدويًا، أو احفظها في بنك الأسئلة.'
                  : 'Author MCQ, Multi-Select, Matching, Ordering, Drag Words, Hotspot, Math & Essay items manually or via Question Bank.'}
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

        {/* Sub-Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-6 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveSubTab('lesson')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                activeSubTab === 'lesson'
                  ? 'bg-slate-900 text-white dark:bg-blue-600'
                  : 'border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              <span>{isAr ? `أسئلة الدرس (${quizzes.length})` : `Lesson Questions (${quizzes.length})`}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('bank')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                activeSubTab === 'bank'
                  ? 'bg-slate-900 text-white dark:bg-blue-600'
                  : 'border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              <Database className="h-3.5 w-3.5" />
              <span>{isAr ? `بنك الأسئلة (${questionBank.length})` : `Question Bank (${questionBank.length})`}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('results')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                activeSubTab === 'results'
                  ? 'bg-slate-900 text-white dark:bg-blue-600'
                  : 'border border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>{isAr ? `النتائج والشهادات (${attempts.length})` : `Results & Certificates (${attempts.length})`}</span>
            </button>
          </div>

          {activeSubTab === 'lesson' && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedNewType}
                onChange={(e) => setSelectedNewType(e.target.value as QuizQuestionType)}
                aria-label={isAr ? 'نوع السؤال' : 'Question Type'}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
              >
                {QUESTION_TYPES.map((qt) => (
                  <option key={qt} value={qt}>
                    {isAr ? QUIZ_TYPE_LABELS[qt].ar : QUIZ_TYPE_LABELS[qt].en}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => handleAddType(selectedNewType)}
                data-testid="add-quiz-type-btn"
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{isAr ? 'إضافة سؤال يدوي' : 'Add Question'}</span>
              </button>

              <div className="h-4 w-px bg-slate-300 dark:bg-slate-700" />

              <select
                value={aiCount}
                onChange={(e) => setAiCount(Number(e.target.value))}
                aria-label={isAr ? 'عدد الأسئلة' : 'Question count'}
                className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <option value={2}>2 {isAr ? 'أسئلة' : 'Qs'}</option>
                <option value={3}>3 {isAr ? 'أسئلة' : 'Qs'}</option>
                <option value={5}>5 {isAr ? 'أسئلة' : 'Qs'}</option>
              </select>
              <button
                type="button"
                onClick={handleGenerateAi}
                disabled={aiBusy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
              >
                {aiBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                <span>{isAr ? 'اقتراح أسئلة (AI)' : 'AI Suggest'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          {aiError && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
              {aiError}
            </p>
          )}
          {statusMsg && (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
              {statusMsg}
            </p>
          )}

          {activeSubTab === 'results' ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/40">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {isAr ? 'تشغيل الاختبار وتصحيحه تلقائيًا (يعمل دون إنترنت)' : 'Offline Quiz Runner & Auto-Grader'}
                  </div>
                  <input
                    type="text"
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder={isAr ? 'اسم الطالب...' : 'Student name...'}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                {quizzes.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-500">
                    {isAr ? 'أضف أسئلة في تبويب الدرس أولًا لتجربة الاختبار.' : 'Add questions in the lesson tab first.'}
                  </p>
                ) : (
                  <div className="mt-3 space-y-3">
                    {quizzes.map((q, idx) => (
                      <div key={q.id} className="rounded-lg border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900">
                        <div className="font-bold">{idx + 1}. {q.question}</div>
                        {q.options && q.options.length > 0 ? (
                          <div className="mt-2 flex flex-wrap gap-2">
                            {q.options.map((opt, oIdx) => (
                              <label key={oIdx} className="inline-flex items-center gap-1.5 rounded border border-slate-200 px-2.5 py-1 cursor-pointer dark:border-slate-700">
                                <input
                                  type={q.type === 'multi_select' ? 'checkbox' : 'radio'}
                                  name={`ans_${q.id}`}
                                  checked={
                                    q.type === 'multi_select'
                                      ? stringArray(studentAnswers[q.id]).includes(opt)
                                      : studentAnswers[q.id] === oIdx
                                  }
                                  onChange={() => {
                                    if (q.type === 'multi_select') {
                                      const selected = stringArray(studentAnswers[q.id]);
                                      setStudentAnswers({
                                        ...studentAnswers,
                                        [q.id]: selected.includes(opt)
                                          ? selected.filter((item) => item !== opt)
                                          : [...selected, opt],
                                      });
                                    } else {
                                      setStudentAnswers({ ...studentAnswers, [q.id]: oIdx });
                                    }
                                  }}
                                />
                                <span>{opt}</span>
                              </label>
                            ))}
                          </div>
                        ) : (
                          <input
                            type="text"
                            value={String(studentAnswers[q.id] ?? '')}
                            onChange={(e) => setStudentAnswers({ ...studentAnswers, [q.id]: e.target.value })}
                            placeholder={isAr ? 'اكتب الإجابة...' : 'Type answer...'}
                            className="mt-2 w-full rounded border border-slate-300 bg-white px-2.5 py-1 dark:border-slate-700 dark:bg-slate-800"
                          />
                        )}
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        const submissions = quizzes.map((quiz) => {
                          const answer = studentAnswers[quiz.id];
                          return {
                            quizId: quiz.id,
                            answerText: typeof answer === 'number' && quiz.options
                              ? quiz.options[answer]
                              : typeof answer === 'string' ? answer : undefined,
                            selectedOptions: Array.isArray(answer) &&
                              answer.every((value): value is string => typeof value === 'string')
                              ? answer
                              : undefined,
                          };
                        });
                        const graded = gradeQuizResponses(quizzes, submissions);
                        const strengths: string[] = [];
                        const weaknesses: string[] = [];
                        for (const item of graded.items) {
                          const q = quizzes.find((x) => x.id === item.quizId);
                          const tag = q?.lessonTag || q?.difficulty || 'General';
                          if (item.correct) {
                            if (!strengths.includes(tag)) strengths.push(tag);
                          } else if (!weaknesses.includes(tag)) {
                            weaknesses.push(tag);
                          }
                        }
                        const rec: QuizAttemptRecord = {
                          id: generateId('att'),
                          studentName: studentName.trim() || (isAr ? 'طالب' : 'Student'),
                          startedAt: new Date().toISOString(),
                          completedAt: new Date().toISOString(),
                          durationSec: 60,
                          score: graded.totalEarned,
                          maxScore: graded.totalMax,
                          percent: graded.percentageAuto,
                          passed: graded.percentageAuto >= 60,
                          strengths,
                          weaknesses,
                        };
                        const nextAttempts = [rec, ...attempts];
                        setAttempts(nextAttempts);
                        onUpdateAttempts?.(nextAttempts);
                        setStatusMsg(
                          isAr
                            ? `تم التصحيح: ${rec.score} / ${rec.maxScore} (${rec.percent}%)`
                            : `Graded: ${rec.score} / ${rec.maxScore} (${rec.percent}%)`
                        );
                      }}
                      className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800 cursor-pointer"
                    >
                      {isAr ? 'تصحيح وتسجيل النتيجة' : 'Grade & Record Attempt'}
                    </button>
                  </div>
                )}
              </div>

              {attempts.length > 0 && (
                <div className="space-y-2 rounded-xl border border-slate-200 p-4 text-xs dark:border-slate-700">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold">{isAr ? 'سجل نتائج الطلاب' : 'Student Results Log'}</span>
                    <button
                      type="button"
                      onClick={() => {
                        const csv = exportQuizAttemptsCsv(attempts);
                        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = makeSafeExportFilename(`${project.title}-quiz-results`, 'csv');
                        a.click();
                        URL.revokeObjectURL(url);
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 cursor-pointer"
                    >
                      {isAr ? 'تصدير النتائج (CSV / Excel)' : 'Export CSV / Excel'}
                    </button>
                  </div>
                  {attempts.map((att) => (
                    <div key={att.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-900">
                      <div>
                        <strong>{att.studentName}</strong> — <span className="tabular-nums">{att.score}/{att.maxScore} ({att.percent}%)</span>{' '}
                        <span className={att.passed ? 'text-emerald-700 font-bold' : 'text-red-600 font-bold'}>
                          {att.passed ? (isAr ? 'ناجح' : 'Passed') : (isAr ? 'يحتاج مراجعة' : 'Needs Review')}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const certHtml = buildCompletionCertificateHtml({
                              studentName: att.studentName,
                              courseTitle: project.title,
                              scorePercent: att.percent,
                              dateIso: att.completedAt,
                              language,
                            });
                            const blob = new Blob([certHtml], { type: 'text/html;charset=utf-8' });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `certificate-${att.id}.html`;
                            a.click();
                            URL.revokeObjectURL(url);
                          }}
                          className="rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                        >
                          {isAr ? 'شهادة إتمام' : 'Certificate'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const stmt = buildXapiStatement({
                              actorName: att.studentName,
                              verbId: att.passed ? 'passed' : 'failed',
                              objectId: `urn:edumotion:project:${project.id}`,
                              objectName: project.title,
                              scoreScaled: Math.round((att.percent / 100) * 100) / 100,
                              success: att.passed,
                            });
                            const blob = new Blob([JSON.stringify(stmt, null, 2)], { type: 'application/json' });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `xapi-${att.id}.json`;
                            a.click();
                            URL.revokeObjectURL(url);
                          }}
                          className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold dark:border-slate-700 dark:bg-slate-800 cursor-pointer"
                        >
                          xAPI JSON
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : activeSubTab === 'bank' ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 start-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={bankSearch}
                    onChange={(e) => setBankSearch(e.target.value)}
                    placeholder={isAr ? 'بحث في بنك الأسئلة والوسوم...' : 'Search bank & tags...'}
                    className="w-full rounded-lg border border-slate-300 bg-white py-1.5 ps-8 pe-3 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <select
                  value={bankDifficulty}
                  onChange={(e) => setBankDifficulty(e.target.value as QuizDifficulty | 'all')}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="all">{isAr ? 'كل مستويات الصعوبة' : 'All Difficulties'}</option>
                  <option value="easy">{isAr ? 'سهل' : 'Easy'}</option>
                  <option value="medium">{isAr ? 'متوسط' : 'Medium'}</option>
                  <option value="hard">{isAr ? 'صعب' : 'Hard'}</option>
                </select>
                <select
                  value={bankType}
                  onChange={(e) => setBankType(e.target.value as QuizQuestionType | 'all')}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="all">{isAr ? 'كل الأنواع' : 'All Types'}</option>
                  {QUESTION_TYPES.map((qt) => (
                    <option key={qt} value={qt}>
                      {isAr ? QUIZ_TYPE_LABELS[qt].ar : QUIZ_TYPE_LABELS[qt].en}
                    </option>
                  ))}
                </select>
              </div>

              {filteredBank.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 p-10 text-center text-xs text-slate-500 dark:border-slate-700">
                  {isAr
                    ? 'بنك الأسئلة فارغ أو لا توجد نتائج مطابقة. احفظ أي سؤال من تبويب «أسئلة الدرس» ليظهر هنا لإعادة الاستخدام.'
                    : 'Question Bank is empty or no matches found. Save questions from Lesson Questions to reuse them here.'}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredBank.map((bk) => (
                    <div
                      key={bk.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-700 dark:bg-slate-800/60"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
                            {isAr ? QUIZ_TYPE_LABELS[bk.type].ar : QUIZ_TYPE_LABELS[bk.type].en}
                          </span>
                          {bk.difficulty && (
                            <span className="rounded bg-slate-200 px-2 py-0.5 text-[10px] font-semibold dark:bg-slate-700">
                              {bk.difficulty}
                            </span>
                          )}
                          {bk.lessonTag && (
                            <span className="text-[11px] text-slate-500">#{bk.lessonTag}</span>
                          )}
                        </div>
                        <p className="font-bold text-slate-900 dark:text-slate-100">{bk.question}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleReuseFromBank(bk)}
                          className="rounded-lg bg-emerald-700 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-800 cursor-pointer"
                        >
                          {isAr ? '+ إدراج في الدرس' : '+ Reuse in Lesson'}
                        </button>
                        {onUpdateQuestionBank && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateQuestionBank(questionBank.filter((x) => x.id !== bk.id))
                            }
                            className="rounded p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : quizzes.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
              {isAr
                ? 'لا توجد أسئلة تفاعلية بعد. اختر نوع السؤال أعلاه وأضف سؤالًا يدويًا أو استورد من بنك الأسئلة.'
                : 'No interactive quiz items yet. Select a question type above to author manually or import from Question Bank.'}
            </div>
          ) : (
            quizzes.map((item, idx) => (
              <div
                key={item.id}
                className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/60"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                      {isAr ? `السؤال ${idx + 1}` : `Question ${idx + 1}`}
                    </span>
                    <span className="rounded bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800 dark:bg-blue-950 dark:text-blue-200">
                      {isAr ? QUIZ_TYPE_LABELS[item.type]?.ar : QUIZ_TYPE_LABELS[item.type]?.en}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {onUpdateQuestionBank && (
                      <button
                        type="button"
                        onClick={() => handleSaveToBank(item)}
                        className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50 dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-300 cursor-pointer"
                      >
                        <BookmarkPlus className="h-3 w-3" />
                        <span>{isAr ? 'حفظ لبنك الأسئلة' : 'Save to Bank'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onInsertQuizScene(item);
                        setStatusMsg(
                          isAr
                            ? `تم إدراج مشهد تفاعلي للسؤال ${idx + 1} داخل الجدول الزمني.`
                            : `Inserted Question ${idx + 1} as an animated scene in the timeline.`
                        );
                      }}
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      <span>{isAr ? 'إدراج كمشهد' : 'Insert Quiz Scene'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateQuizzes(quizzes.filter((q) => q.id !== item.id))}
                      aria-label={isAr ? 'حذف السؤال' : 'Delete question'}
                      className="rounded p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Question text + Metadata row */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                  <div className="sm:col-span-6">
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      {isAr ? 'نص السؤال' : 'Question Text'}
                    </label>
                    <input
                      type="text"
                      value={item.question}
                      onChange={(e) => handleUpdateItem(item.id, { question: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      {isAr ? 'الصعوبة' : 'Difficulty'}
                    </label>
                    <select
                      value={item.difficulty ?? 'medium'}
                      onChange={(e) =>
                        handleUpdateItem(item.id, { difficulty: e.target.value as QuizDifficulty })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value="easy">{isAr ? 'سهل' : 'Easy'}</option>
                      <option value="medium">{isAr ? 'متوسط' : 'Medium'}</option>
                      <option value="hard">{isAr ? 'صعب' : 'Hard'}</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      {isAr ? 'الدرجات' : 'Points'}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={item.points ?? 1}
                      onChange={(e) =>
                        handleUpdateItem(item.id, { points: Math.max(1, Number(e.target.value)) })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono-tabular text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      {isAr ? 'الوسم / المحاولات' : 'Tag'}
                    </label>
                    <input
                      type="text"
                      value={item.lessonTag ?? ''}
                      placeholder={isAr ? 'وسم' : 'Tag'}
                      onChange={(e) => handleUpdateItem(item.id, { lessonTag: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                </div>

                {/* Type-specific fields */}
                {(item.type === 'mcq' ||
                  item.type === 'multi_select' ||
                  item.type === 'true_false' ||
                  item.type === 'drag_words') && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      {isAr ? 'الخيارات / الكلمات المتاحة' : 'Options / Word Bank'}
                    </label>
                    <div className="mt-1 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {(item.options ?? []).map((opt, optIdx) => (
                        <input
                          key={optIdx}
                          type="text"
                          value={opt}
                          onChange={(e) => {
                            const nextOpts = [...(item.options ?? [])];
                            nextOpts[optIdx] = e.target.value;
                            handleUpdateItem(item.id, { options: nextOpts });
                          }}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                        />
                      ))}
                    </div>
                  </div>
                )}

                {item.type === 'multi_select' && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      {isAr ? 'الإجابات الصحيحة (مفصولة بفاصلة)' : 'Correct Answers (comma separated)'}
                    </label>
                    <input
                      type="text"
                      value={(item.correctAnswers ?? []).join(', ')}
                      onChange={(e) =>
                        handleUpdateItem(item.id, {
                          correctAnswers: e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-xs dark:border-emerald-800 dark:bg-slate-900"
                    />
                  </div>
                )}

                {item.type === 'matching' && (
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      {isAr ? 'أزواج التوصيل (يسار ↔ يمين)' : 'Matching Pairs (Left ↔ Right)'}
                    </label>
                    {(item.matchingPairs ?? []).map((pair, pIdx) => (
                      <div key={pIdx} className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={pair.left}
                          onChange={(e) => {
                            const next = [...(item.matchingPairs ?? [])];
                            next[pIdx] = { ...pair, left: e.target.value };
                            handleUpdateItem(item.id, { matchingPairs: next });
                          }}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                        />
                        <input
                          type="text"
                          value={pair.right}
                          onChange={(e) => {
                            const next = [...(item.matchingPairs ?? [])];
                            next[pIdx] = { ...pair, right: e.target.value };
                            handleUpdateItem(item.id, { matchingPairs: next });
                          }}
                          className="rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-xs dark:border-emerald-800 dark:bg-slate-900"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {item.type === 'ordering' && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      {isAr ? 'الترتيب الصحيح (عنصر في كل سطر)' : 'Correct Order (one item per line)'}
                    </label>
                    <textarea
                      rows={3}
                      value={(item.orderedItems ?? []).join('\n')}
                      onChange={(e) =>
                        handleUpdateItem(item.id, {
                          orderedItems: e.target.value
                            .split('\n')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                )}

                {item.type === 'hotspot' && item.hotspotTarget && (
                  <div className="grid grid-cols-3 gap-2">
                    <label className="text-[11px] font-bold">
                      X%
                      <input
                        type="number"
                        min={5}
                        max={95}
                        value={item.hotspotTarget.x}
                        onChange={(e) =>
                          handleUpdateItem(item.id, {
                            hotspotTarget: { ...item.hotspotTarget!, x: Number(e.target.value) },
                          })
                        }
                        className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono-tabular text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </label>
                    <label className="text-[11px] font-bold">
                      Y%
                      <input
                        type="number"
                        min={5}
                        max={95}
                        value={item.hotspotTarget.y}
                        onChange={(e) =>
                          handleUpdateItem(item.id, {
                            hotspotTarget: { ...item.hotspotTarget!, y: Number(e.target.value) },
                          })
                        }
                        className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono-tabular text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </label>
                    <label className="text-[11px] font-bold">
                      {isAr ? 'نصف القطر %' : 'Radius %'}
                      <input
                        type="number"
                        min={4}
                        max={40}
                        value={item.hotspotTarget.radiusPct}
                        onChange={(e) =>
                          handleUpdateItem(item.id, {
                            hotspotTarget: {
                              ...item.hotspotTarget!,
                              radiusPct: Number(e.target.value),
                            },
                          })
                        }
                        className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono-tabular text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </label>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      {item.type === 'essay'
                        ? isAr
                          ? 'معيار التصحيح اليدوي (Rubric)'
                          : 'Manual Grading Rubric'
                        : isAr
                        ? 'الإجابة الصحيحة'
                        : 'Correct Answer'}
                    </label>
                    <input
                      type="text"
                      value={item.type === 'essay' ? item.manualRubric ?? '' : item.correctAnswer}
                      onChange={(e) =>
                        item.type === 'essay'
                          ? handleUpdateItem(item.id, { manualRubric: e.target.value })
                          : handleUpdateItem(item.id, { correctAnswer: e.target.value })
                      }
                      className="mt-1 w-full rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-xs dark:border-emerald-800 dark:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      {isAr ? 'التفسير عند الإجابة' : 'Explanation'}
                    </label>
                    <input
                      type="text"
                      value={item.explanation}
                      onChange={(e) => handleUpdateItem(item.id, { explanation: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                </div>

                {/* Step-by-step Solution & Wrong Feedback */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      {isAr ? 'خطوات الحل التدريجية (خطوة في كل سطر)' : 'Step-by-Step Solution (1 per line)'}
                    </label>
                    <textarea
                      rows={2}
                      value={(item.stepByStepSolution ?? []).join('\n')}
                      onChange={(e) =>
                        handleUpdateItem(item.id, {
                          stepByStepSolution: e.target.value
                            .split('\n')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      {isAr ? 'ملاحظة عند الخطأ / عدد المحاولات' : 'Wrong Feedback / Attempts'}
                    </label>
                    <div className="mt-1 flex gap-2">
                      <input
                        type="text"
                        value={item.wrongExplanation ?? ''}
                        placeholder={isAr ? 'توجيه للطالب عند الخطأ...' : 'Hint when wrong...'}
                        onChange={(e) =>
                          handleUpdateItem(item.id, { wrongExplanation: e.target.value })
                        }
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={item.attemptsAllowed ?? 2}
                        title={isAr ? 'عدد المحاولات' : 'Attempts Allowed'}
                        onChange={(e) =>
                          handleUpdateItem(item.id, {
                            attemptsAllowed: Math.max(1, Number(e.target.value)),
                          })
                        }
                        className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 font-mono-tabular text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-6 py-4 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportHtml}
              disabled={quizzes.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
            >
              <FileCode2 className="h-4 w-4" />
              <span>{isAr ? 'تصدير اختبار تفاعلي (HTML)' : 'Export Interactive Quiz (HTML)'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              disabled={quizzes.length === 0 && questionBank.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>JSON</span>
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
          >
            {isAr ? 'إغلاق' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
}
