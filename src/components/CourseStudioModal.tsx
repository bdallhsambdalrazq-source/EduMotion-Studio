import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Download,
  GraduationCap,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AppLanguage,
  CourseCurriculum,
  EducationStageTemplate,
  Project,
} from '../types/studio';
import {
  addLessonToUnit,
  addUnitToCurriculum,
  createCurriculumFromStageTemplate,
  deleteLessonFromUnit,
  exportCurriculumToHtmlPackage,
  generateCurriculumToc,
  reorderLessonInUnit,
} from '../utils/courseStudio';

interface CourseStudioModalProps {
  isOpen: boolean;
  language: AppLanguage;
  project: Project | null;
  onClose: () => void;
  onSaveProject: (project: Project) => Promise<void>;
}

const STAGE_OPTIONS: Array<{ id: EducationStageTemplate; ar: string; en: string }> = [
  { id: 'primary', ar: 'الابتدائية', en: 'Primary' },
  { id: 'preparatory', ar: 'الإعدادية / المتوسطة', en: 'Preparatory' },
  { id: 'high_school', ar: 'الثانوية', en: 'High School' },
  { id: 'university', ar: 'الجامعية', en: 'University' },
  { id: 'vocational', ar: 'التدريب المهني', en: 'Vocational' },
];

export function CourseStudioModal({
  isOpen,
  language,
  project,
  onClose,
  onSaveProject,
}: CourseStudioModalProps) {
  const isAr = language === 'ar';
  const [selectedStage, setSelectedStage] = useState<EducationStageTemplate>('high_school');
  const [saving, setSaving] = useState(false);

  if (!isOpen || !project) return null;

  const curriculum: CourseCurriculum | undefined = project.coursePlan;

  const saveCurriculum = async (next: CourseCurriculum) => {
    setSaving(true);
    try {
      await onSaveProject({
        ...project,
        coursePlan: next,
        updatedAt: new Date().toISOString(),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleExportHtml = () => {
    if (!curriculum) return;
    const html = exportCurriculumToHtmlPackage(curriculum, project, language);
    const blob = new Blob([html], { type: 'text/html; charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${curriculum.title.replace(/[^\w\u0600-\u06FF-]+/g, '_')}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      <div className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <GraduationCap className="h-5 w-5 text-blue-700 dark:text-blue-400" />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {isAr ? 'استوديو بناء المناهج والمقررات التعليمية' : 'Educational Course & Curriculum Studio'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isAr
                  ? 'نظّم الوحدات والدروس والأهداف والأنشطة والغلاف والفهرس التلقائي ثم صدّر المقرر كاملًا.'
                  : 'Organize units, lessons, objectives, activities, cover, and auto-TOC — then export the full course.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {curriculum && (
              <button
                type="button"
                onClick={handleExportHtml}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                {isAr ? 'تصدير المقرر (HTML5 للطباعة والويب)' : 'Export Full Course (HTML5)'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={isAr ? 'إغلاق' : 'Close'}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {!curriculum ? (
            <div className="mx-auto max-w-2xl rounded-2xl border border-dashed border-slate-300 p-8 text-center dark:border-slate-700">
              <BookOpen className="mx-auto h-10 w-10 text-blue-600" />
              <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-slate-100">
                {isAr ? 'اختر قالب المرحلة التعليمية لبدء المقرر' : 'Choose an Education Stage Template'}
              </h3>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {STAGE_OPTIONS.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setSelectedStage(st.id)}
                    className={`rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer ${
                      selectedStage === st.id
                        ? 'border-blue-600 bg-blue-50 text-blue-800 dark:bg-blue-950/50 dark:text-blue-200'
                        : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {isAr ? st.ar : st.en}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => saveCurriculum(createCurriculumFromStageTemplate(selectedStage, language, project.title))}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-800 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                {isAr ? 'إنشاء هيكل المقرر الآن' : 'Create Course Structure'}
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Cover & Metadata */}
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3 dark:border-slate-800 dark:bg-slate-950/50">
                <label className="text-xs font-semibold">
                  {isAr ? 'عنوان المقرر' : 'Course Title'}
                  <input
                    type="text"
                    value={curriculum.title}
                    onChange={(e) => saveCurriculum({ ...curriculum, title: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </label>
                <label className="text-xs font-semibold">
                  {isAr ? 'المادة / التخصص' : 'Subject'}
                  <input
                    type="text"
                    value={curriculum.subject}
                    onChange={(e) => saveCurriculum({ ...curriculum, subject: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                  />
                </label>
                <label className="flex items-center gap-2 self-end pb-1.5 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={curriculum.includeAutoToc}
                    onChange={(e) => saveCurriculum({ ...curriculum, includeAutoToc: e.target.checked })}
                  />
                  {isAr ? 'تضمين فهرس تلقائي للمقرر' : 'Include Auto Table of Contents'}
                </label>
              </div>

              {/* Units & Lessons */}
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {isAr ? `الوحدات التعليمية (${curriculum.units.length})` : `Units (${curriculum.units.length})`}
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    saveCurriculum(
                      addUnitToCurriculum(
                        curriculum,
                        isAr ? `الوحدة ${curriculum.units.length + 1}` : `Unit ${curriculum.units.length + 1}`
                      )
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {isAr ? 'إضافة وحدة' : 'Add Unit'}
                </button>
              </div>

              {curriculum.units.map((unit, uIdx) => (
                <div key={unit.id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
                    <input
                      type="text"
                      value={unit.title}
                      onChange={(e) => {
                        const units = curriculum.units.map((u) =>
                          u.id === unit.id ? { ...u, title: e.target.value } : u
                        );
                        saveCurriculum({ ...curriculum, units });
                      }}
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-bold dark:border-slate-700 dark:bg-slate-800"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        saveCurriculum(
                          addLessonToUnit(
                            curriculum,
                            unit.id,
                            isAr ? `الدرس ${unit.lessons.length + 1}` : `Lesson ${unit.lessons.length + 1}`
                          )
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-blue-300 bg-blue-50 px-2.5 py-1.5 text-xs font-bold text-blue-800 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-200 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {isAr ? 'إضافة درس' : 'Add Lesson'}
                    </button>
                  </div>

                  <div className="mt-3 space-y-3">
                    {unit.lessons.map((lesson, lIdx) => (
                      <div
                        key={lesson.id}
                        className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/40"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-blue-700 dark:text-blue-400 tabular-nums">
                            {uIdx + 1}.{lIdx + 1}
                          </span>
                          <input
                            type="text"
                            value={lesson.title}
                            onChange={(e) => {
                              const units = curriculum.units.map((u) =>
                                u.id !== unit.id
                                  ? u
                                  : {
                                      ...u,
                                      lessons: u.lessons.map((l) =>
                                        l.id === lesson.id ? { ...l, title: e.target.value } : l
                                      ),
                                    }
                              );
                              saveCurriculum({ ...curriculum, units });
                            }}
                            className="flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-bold dark:border-slate-700 dark:bg-slate-800"
                          />
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={lIdx === 0}
                              onClick={() => saveCurriculum(reorderLessonInUnit(curriculum, unit.id, lIdx, lIdx - 1))}
                              className="rounded border border-slate-300 p-1 disabled:opacity-40 dark:border-slate-700 cursor-pointer"
                              aria-label={isAr ? 'تحريك لأعلى' : 'Move up'}
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={lIdx === unit.lessons.length - 1}
                              onClick={() => saveCurriculum(reorderLessonInUnit(curriculum, unit.id, lIdx, lIdx + 1))}
                              className="rounded border border-slate-300 p-1 disabled:opacity-40 dark:border-slate-700 cursor-pointer"
                              aria-label={isAr ? 'تحريك لأسفل' : 'Move down'}
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => saveCurriculum(deleteLessonFromUnit(curriculum, unit.id, lesson.id))}
                              className="rounded border border-red-200 p-1 text-red-600 hover:bg-red-50 dark:border-red-900 cursor-pointer"
                              aria-label={isAr ? 'حذف الدرس' : 'Delete lesson'}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <textarea
                            rows={2}
                            value={lesson.objectives.join('\n')}
                            onChange={(e) => {
                              const units = curriculum.units.map((u) =>
                                u.id !== unit.id
                                  ? u
                                  : {
                                      ...u,
                                      lessons: u.lessons.map((l) =>
                                        l.id === lesson.id
                                          ? { ...l, objectives: e.target.value.split('\n') }
                                          : l
                                      ),
                                    }
                              );
                              saveCurriculum({ ...curriculum, units });
                            }}
                            placeholder={isAr ? 'الأهداف التعليمية (سطر لكل هدف)' : 'Learning objectives (one per line)'}
                            className="rounded border border-slate-300 bg-white p-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                          />
                          <textarea
                            rows={2}
                            value={lesson.activityPrompt}
                            onChange={(e) => {
                              const units = curriculum.units.map((u) =>
                                u.id !== unit.id
                                  ? u
                                  : {
                                      ...u,
                                      lessons: u.lessons.map((l) =>
                                        l.id === lesson.id ? { ...l, activityPrompt: e.target.value } : l
                                      ),
                                    }
                              );
                              saveCurriculum({ ...curriculum, units });
                            }}
                            placeholder={isAr ? 'نشاط أو تمرين ما بعد الدرس' : 'Post-lesson activity or exercise'}
                            className="rounded border border-slate-300 bg-white p-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}

              {/* Auto TOC Preview */}
              {curriculum.includeAutoToc && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-slate-950/50">
                  <div className="font-bold text-slate-800 dark:text-slate-200">
                    {isAr ? 'معاينة الفهرس التلقائي للمقرر' : 'Auto Table of Contents Preview'}
                  </div>
                  <ul className="mt-2 space-y-1 text-slate-600 dark:text-slate-400">
                    {generateCurriculumToc(curriculum).map((u) => (
                      <li key={u.unitIndex}>
                        <strong>{u.unitTitle}</strong> — {u.lessons.map((l) => `${l.numberLabel} ${l.title}`).join(' · ')}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
