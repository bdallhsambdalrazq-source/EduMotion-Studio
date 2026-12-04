import type {
  AppLanguage,
  CourseCurriculum,
  CourseLesson,
  CourseUnit,
  EducationStageTemplate,
  Project,
} from '../types/studio';
import { generateId } from './studioLogic';

export function createCurriculumFromStageTemplate(
  stage: EducationStageTemplate,
  language: AppLanguage = 'ar',
  customTitle?: string
): CourseCurriculum {
  const isAr = language === 'ar';
  const stageMeta: Record<
    EducationStageTemplate,
    { titleAr: string; titleEn: string; subAr: string; subEn: string; color: string; unitAr: string; unitEn: string }
  > = {
    primary: {
      titleAr: 'مقرر المرحلة الابتدائية التفاعلي',
      titleEn: 'Primary Stage Interactive Course',
      subAr: 'أنشطة بصرية مبسطة وقصص تعليمية',
      subEn: 'Visual Activities & Guided Stories',
      color: '#0EA5E9',
      unitAr: 'الوحدة الأولى: استكشاف المفاهيم الأساسية',
      unitEn: 'Unit 1: Exploring Core Concepts',
    },
    preparatory: {
      titleAr: 'مقرر المرحلة الإعدادية / المتوسطة',
      titleEn: 'Preparatory / Middle School Course',
      subAr: 'بناء المهارات التحليلية والتجارب العلمية',
      subEn: 'Analytical Skills & Science Labs',
      color: '#2563EB',
      unitAr: 'الوحدة الأولى: المفاهيم والتطبيقات',
      unitEn: 'Unit 1: Concepts & Applications',
    },
    high_school: {
      titleAr: 'مقرر المرحلة الثانوية المتقدم',
      titleEn: 'High School Advanced Curriculum',
      subAr: 'إعداد شامل للمفاهيم والاختبارات المعيارية',
      subEn: 'Comprehensive Exam & Concept Mastery',
      color: '#7C3AED',
      unitAr: 'الوحدة الأولى: النظريات والمسائل التطبيقية',
      unitEn: 'Unit 1: Theories & Problem Solving',
    },
    university: {
      titleAr: 'مقرر التعليم الجامعي والأكاديمي',
      titleEn: 'University & Academic Course',
      subAr: 'محاضرات معمقة ومراجع وأبحاث تطبيقية',
      subEn: 'In-depth Lectures, References & Research',
      color: '#0F172A',
      unitAr: 'الوحدة الأولى: الإطار النظري والمنهجي',
      unitEn: 'Unit 1: Theoretical & Methodological Framework',
    },
    vocational: {
      titleAr: 'برنامج التدريب المهني والتقني',
      titleEn: 'Vocational & Technical Training Program',
      subAr: 'تطبيقات عملية ومهارات سوق العمل',
      subEn: 'Hands-on Practice & Workplace Competencies',
      color: '#059669',
      unitAr: 'الوحدة الأولى: المهارات العملية الأساسية',
      unitEn: 'Unit 1: Core Practical Competencies',
    },
  };

  const meta = stageMeta[stage];
  const lesson1: CourseLesson = {
    id: generateId('les'),
    order: 0,
    title: isAr ? 'الدرس الأول: مدخل ومفاهيم أساسية' : 'Lesson 1: Introduction & Core Concepts',
    objectives: [
      isAr ? 'يتعرّف المتعلم على المفهوم الأساسي للوحدة' : 'Identify the core concept of the unit',
      isAr ? 'يطبّق المعرفة في تمرين عملي قصير' : 'Apply knowledge in a short practice activity',
    ],
    textContent: isAr
      ? 'ملخص تمهيدي للدرس مع أمثلة توضيحية وربط بالمشاهد المرئية.'
      : 'Introductory lesson summary with illustrative examples and visual scenes.',
    linkedSceneIds: [],
    activityPrompt: isAr ? 'نشاط تطبيقي: لخّص الفكرة الرئيسة في ثلاث نقاط.' : 'Activity: Summarize the main idea in three bullet points.',
    estimatedMinutes: 15,
  };

  return {
    id: generateId('cur'),
    title: customTitle?.trim() || (isAr ? meta.titleAr : meta.titleEn),
    subtitle: isAr ? meta.subAr : meta.subEn,
    stage,
    subject: isAr ? 'عام' : 'General',
    author: 'EduMotion Studio',
    coverAccentColor: meta.color,
    includeAutoToc: true,
    units: [
      {
        id: generateId('unit'),
        order: 0,
        title: isAr ? meta.unitAr : meta.unitEn,
        summary: isAr ? 'وحدة تأسيسية مع تقييم قبلي وبعدي.' : 'Foundational unit with pre and post assessment.',
        lessons: [lesson1],
      },
    ],
    updatedAt: new Date().toISOString(),
  };
}

export function addUnitToCurriculum(curriculum: CourseCurriculum, title: string): CourseCurriculum {
  const unit: CourseUnit = {
    id: generateId('unit'),
    order: curriculum.units.length,
    title: title.trim() || `Unit ${curriculum.units.length + 1}`,
    summary: '',
    lessons: [],
  };
  return {
    ...curriculum,
    units: [...curriculum.units, unit],
    updatedAt: new Date().toISOString(),
  };
}

export function addLessonToUnit(
  curriculum: CourseCurriculum,
  unitId: string,
  title: string,
  objectives: string[] = []
): CourseCurriculum {
  return {
    ...curriculum,
    updatedAt: new Date().toISOString(),
    units: curriculum.units.map((u) => {
      if (u.id !== unitId) return u;
      const lesson: CourseLesson = {
        id: generateId('les'),
        order: u.lessons.length,
        title: title.trim() || `Lesson ${u.lessons.length + 1}`,
        objectives: objectives.length ? objectives : [''],
        textContent: '',
        linkedSceneIds: [],
        activityPrompt: '',
        estimatedMinutes: 15,
      };
      return { ...u, lessons: [...u.lessons, lesson] };
    }),
  };
}

export function reorderLessonInUnit(
  curriculum: CourseCurriculum,
  unitId: string,
  fromIndex: number,
  toIndex: number
): CourseCurriculum {
  return {
    ...curriculum,
    updatedAt: new Date().toISOString(),
    units: curriculum.units.map((u) => {
      if (u.id !== unitId) return u;
      if (fromIndex < 0 || toIndex < 0 || fromIndex >= u.lessons.length || toIndex >= u.lessons.length) {
        return u;
      }
      const next = [...u.lessons];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return { ...u, lessons: next.map((l, idx) => ({ ...l, order: idx })) };
    }),
  };
}

export function deleteLessonFromUnit(
  curriculum: CourseCurriculum,
  unitId: string,
  lessonId: string
): CourseCurriculum {
  return {
    ...curriculum,
    updatedAt: new Date().toISOString(),
    units: curriculum.units.map((u) => {
      if (u.id !== unitId) return u;
      const next = u.lessons.filter((l) => l.id !== lessonId).map((l, idx) => ({ ...l, order: idx }));
      return { ...u, lessons: next };
    }),
  };
}

export function generateCurriculumToc(curriculum: CourseCurriculum): Array<{
  unitIndex: number;
  unitTitle: string;
  lessons: Array<{ numberLabel: string; title: string; estimatedMinutes: number }>;
}> {
  return curriculum.units.map((u, uIdx) => ({
    unitIndex: uIdx + 1,
    unitTitle: u.title,
    lessons: u.lessons.map((l, lIdx) => ({
      numberLabel: `${uIdx + 1}.${lIdx + 1}`,
      title: l.title,
      estimatedMinutes: l.estimatedMinutes,
    })),
  }));
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function exportCurriculumToHtmlPackage(
  curriculum: CourseCurriculum,
  project: Project,
  language: AppLanguage = 'ar'
): string {
  const isAr = language === 'ar';
  const dir = isAr ? 'rtl' : 'ltr';
  const toc = generateCurriculumToc(curriculum);
  const totalMinutes = curriculum.units.reduce(
    (sum, u) => sum + u.lessons.reduce((s2, l) => s2 + (l.estimatedMinutes || 0), 0),
    0
  );

  const tocHtml = curriculum.includeAutoToc
    ? `<section class="card"><h2>${isAr ? 'فهرس المقرر التلقائي' : 'Course Table of Contents'}</h2><ol>${toc
        .map(
          (u) =>
            `<li><strong>${escapeHtml(u.unitTitle)}</strong><ul>${u.lessons
              .map(
                (l) =>
                  `<li>${escapeHtml(l.numberLabel)} — ${escapeHtml(l.title)} (${l.estimatedMinutes} ${isAr ? 'دقيقة' : 'min'})</li>`
              )
              .join('')}</ul></li>`
        )
        .join('')}</ol></section>`
    : '';

  const unitsHtml = curriculum.units
    .map(
      (u, uIdx) => `<section class="card">
        <h2>${isAr ? `الوحدة ${uIdx + 1}:` : `Unit ${uIdx + 1}:`} ${escapeHtml(u.title)}</h2>
        ${u.summary ? `<p class="muted">${escapeHtml(u.summary)}</p>` : ''}
        ${u.lessons
          .map(
            (l, lIdx) => `<article class="lesson">
              <h3>${uIdx + 1}.${lIdx + 1} ${escapeHtml(l.title)}</h3>
              <p class="meta">${isAr ? 'المدة التقديرية:' : 'Duration:'} ${l.estimatedMinutes} ${isAr ? 'دقيقة' : 'min'} | ${isAr ? 'المشاهد المرتبطة:' : 'Linked scenes:'} ${l.linkedSceneIds.length}</p>
              ${
                l.objectives.filter(Boolean).length
                  ? `<h4>${isAr ? 'الأهداف التعليمية' : 'Learning Objectives'}</h4><ul>${l.objectives
                      .filter(Boolean)
                      .map((o) => `<li>${escapeHtml(o)}</li>`)
                      .join('')}</ul>`
                  : ''
              }
              ${l.textContent ? `<p>${escapeHtml(l.textContent).replace(/\n/g, '<br/>')}</p>` : ''}
              ${
                l.activityPrompt
                  ? `<div class="activity"><strong>${isAr ? 'نشاط الدرس:' : 'Lesson Activity:'}</strong> ${escapeHtml(l.activityPrompt)}</div>`
                  : ''
              }
            </article>`
          )
          .join('')}
      </section>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="${language}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(curriculum.title)}</title>
  <style>
    body{font-family:system-ui,-apple-system,Segoe UI,Cairo,sans-serif;background:#f8fafc;color:#0f172a;margin:0;padding:24px;line-height:1.7}
    .wrap{max-width:960px;margin:0 auto}
    .cover{background:${escapeHtml(curriculum.coverAccentColor || '#2563eb')};color:#fff;padding:40px;border-radius:16px;margin-bottom:24px}
    .card{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:24px;margin-bottom:20px}
    .lesson{border-top:1px solid #e2e8f0;padding-top:16px;margin-top:16px}
    .muted,.meta{color:#475569;font-size:0.9rem}
    .activity{background:#eff6ff;border-inline-start:4px solid #2563eb;padding:12px;border-radius:8px;margin-top:10px}
    @media print{body{background:#fff;padding:0}.card{break-inside:avoid}}
  </style>
</head>
<body>
  <div class="wrap">
    <header class="cover">
      <div style="opacity:.85;font-size:.9rem">${escapeHtml(project.title)} · ${escapeHtml(curriculum.subject)}</div>
      <h1 style="margin:8px 0">${escapeHtml(curriculum.title)}</h1>
      <p style="margin:0;opacity:.95">${escapeHtml(curriculum.subtitle)}</p>
      <p style="margin-top:14px;font-size:.9rem">${escapeHtml(curriculum.author)} · ${totalMinutes} ${isAr ? 'دقيقة' : 'min'}</p>
    </header>
    ${tocHtml}
    ${unitsHtml}
  </div>
</body>
</html>`;
}
