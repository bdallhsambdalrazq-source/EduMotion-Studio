import type {
  AccessibilityPreferences,
  AppLanguage,
  Project,
  ProjectSnapshot,
  QuizAttemptRecord,
} from '../types/studio';

export const DEFAULT_ACCESSIBILITY_PREFS: AccessibilityPreferences = {
  fontScale: 100,
  highContrast: false,
  reduceMotion: false,
  screenReaderHints: true,
};

export function applyAccessibilityPreferencesToDocument(prefs: AccessibilityPreferences): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.fontSize = `${prefs.fontScale}%`;
  root.dataset.highContrast = prefs.highContrast ? 'true' : 'false';
  root.dataset.reduceMotion = prefs.reduceMotion ? 'true' : 'false';
}

export function buildCompletionCertificateHtml(opts: {
  studentName: string;
  courseTitle: string;
  scorePercent: number;
  dateIso?: string;
  language?: AppLanguage;
}): string {
  const isAr = (opts.language ?? 'ar') === 'ar';
  const dateStr = new Date(opts.dateIso || Date.now()).toLocaleDateString(isAr ? 'ar-EG' : 'en-US');
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<!DOCTYPE html>
<html lang="${isAr ? 'ar' : 'en'}" dir="${isAr ? 'rtl' : 'ltr'}">
<head><meta charset="utf-8" /><title>${isAr ? 'شهادة إتمام' : 'Completion Certificate'}</title>
<style>
  body{font-family:Georgia,Cairo,serif;background:#f8fafc;display:flex;justify-content:center;padding:40px}
  .cert{width:820px;background:#fff;border:12px double #1e3a8a;padding:48px;text-align:center;border-radius:12px}
  h1{color:#1e3a8a;margin-bottom:8px}
  .name{font-size:2rem;font-weight:700;color:#0f172a;margin:20px 0;border-bottom:2px solid #cbd5e1;display:inline-block;padding:4px 28px}
  .meta{color:#475569;margin-top:24px}
</style></head>
<body>
  <div class="cert">
    <div>EduMotion Studio</div>
    <h1>${isAr ? 'شهادة إتمام واجتياز' : 'Certificate of Completion'}</h1>
    <p>${isAr ? 'تُمنح هذه الشهادة تقديرًا لإتمام متطلبات:' : 'Awarded in recognition of completing:'}</p>
    <div class="name">${esc(opts.studentName)}</div>
    <h2>${esc(opts.courseTitle)}</h2>
    <p>${isAr ? 'بنسبة نجاح:' : 'Score achieved:'} <strong>${Math.round(opts.scorePercent)}%</strong></p>
    <div class="meta">${isAr ? 'تاريخ الإصدار:' : 'Issued on:'} ${esc(dateStr)}</div>
  </div>
</body></html>`;
}

export function exportQuizAttemptsCsv(attempts: QuizAttemptRecord[]): string {
  const header = ['ID', 'Student', 'Score', 'MaxScore', 'Percent', 'Passed', 'DurationSec', 'CompletedAt'];
  const rows = attempts.map((a) => [
    a.id,
    `"${(a.studentName || '').replace(/"/g, '""')}"`,
    String(a.score),
    String(a.maxScore),
    String(a.percent),
    a.passed ? 'true' : 'false',
    String(a.durationSec),
    a.completedAt,
  ]);
  return [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

export function buildXapiStatement(opts: {
  actorName: string;
  actorEmail?: string;
  verbId: 'completed' | 'passed' | 'failed' | 'attempted';
  objectId: string;
  objectName: string;
  scoreScaled?: number;
  success?: boolean;
}) {
  return {
    actor: {
      objectType: 'Agent',
      name: opts.actorName,
      ...(opts.actorEmail ? { mbox: `mailto:${opts.actorEmail}` } : {}),
    },
    verb: {
      id: `http://adlnet.gov/expapi/verbs/${opts.verbId}`,
      display: { 'en-US': opts.verbId },
    },
    object: {
      objectType: 'Activity',
      id: opts.objectId,
      definition: { name: { 'en-US': opts.objectName } },
    },
    result: {
      ...(typeof opts.scoreScaled === 'number' ? { score: { scaled: opts.scoreScaled } } : {}),
      ...(typeof opts.success === 'boolean' ? { success: opts.success } : {}),
      completion: opts.verbId === 'completed' || opts.verbId === 'passed',
    },
    timestamp: new Date().toISOString(),
  };
}

export interface ProjectSnapshotDiff {
  sceneCountBefore: number;
  sceneCountAfter: number;
  addedSceneTitles: string[];
  removedSceneTitles: string[];
  quizCountDelta: number;
  workbookCountDelta: number;
  totalDurationDeltaSec: number;
}

export function diffProjectSnapshots(older: ProjectSnapshot, newer: ProjectSnapshot): ProjectSnapshotDiff {
  const oldProj: Project = older.project;
  const newProj: Project = newer.project;
  const oldIds = new Set(oldProj.scenes.map((s) => s.id));
  const newIds = new Set(newProj.scenes.map((s) => s.id));
  const oldDur = oldProj.scenes.reduce((sum, s) => sum + (s.durationSec || 0), 0);
  const newDur = newProj.scenes.reduce((sum, s) => sum + (s.durationSec || 0), 0);

  return {
    sceneCountBefore: oldProj.scenes.length,
    sceneCountAfter: newProj.scenes.length,
    addedSceneTitles: newProj.scenes.filter((s) => !oldIds.has(s.id)).map((s) => s.title),
    removedSceneTitles: oldProj.scenes.filter((s) => !newIds.has(s.id)).map((s) => s.title),
    quizCountDelta: (newProj.quizzes?.length ?? 0) - (oldProj.quizzes?.length ?? 0),
    workbookCountDelta: (newProj.workbooks?.length ?? 0) - (oldProj.workbooks?.length ?? 0),
    totalDurationDeltaSec: Math.round((newDur - oldDur) * 10) / 10,
  };
}
