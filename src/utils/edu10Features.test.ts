import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addLessonToUnit,
  addUnitToCurriculum,
  createCurriculumFromStageTemplate,
  exportCurriculumToHtmlPackage,
  generateCurriculumToc,
  reorderLessonInUnit,
} from './courseStudio';
import {
  buildStructuredLessonFromWorkbook,
  extractTermsAndDefinitions,
  generateFlashcardsFromWorkbook,
  generateQuestionsFromWorkbookPages,
} from './documentIntelligence';
import { createDefaultInteractiveActivity, evaluateDragDropMatches } from './interactiveStudio';
import {
  buildCompletionCertificateHtml,
  buildXapiStatement,
  diffProjectSnapshots,
  exportQuizAttemptsCsv,
} from './accessibility';
import { createWorkbookFromTemplate } from './workbookStudio';
import { createDefaultProject } from './studioLogic';

test('Course Studio creates stage templates, reorders lessons, builds TOC, and exports HTML5', () => {
  let cur = createCurriculumFromStageTemplate('high_school', 'ar', 'الفيزياء الحديثة');
  cur = addUnitToCurriculum(cur, 'الوحدة الثانية');
  const u1 = cur.units[0].id;
  cur = addLessonToUnit(cur, u1, 'الدرس الثاني: الكم', ['فهم الفوتون']);
  assert.equal(cur.units[0].lessons.length, 2);

  cur = reorderLessonInUnit(cur, u1, 1, 0);
  assert.equal(cur.units[0].lessons[0].title, 'الدرس الثاني: الكم');

  const toc = generateCurriculumToc(cur);
  assert.equal(toc.length, 2);

  const proj = createDefaultProject({ title: 'الفيزياء الحديثة', description: 'مقرر' });
  const html = exportCurriculumToHtmlPackage(cur, proj, 'ar');
  assert.ok(html.includes('dir="rtl"'));
  assert.ok(html.includes('الدرس الثاني: الكم'));
});

test('Document Intelligence extracts terms, flashcards, and quiz questions from workbook', () => {
  const wb = createWorkbookFromTemplate('lesson_notes', 'ar');
  wb.pages[0].editedText = 'تعريف الطاقة: القدرة على بذل شغل.\nمصطلح الشغل: حاصل ضرب القوة في الإزاحة.';
  const terms = extractTermsAndDefinitions(wb);
  assert.ok(terms.length >= 2);

  const cards = generateFlashcardsFromWorkbook(wb);
  assert.ok(cards.length >= 2);

  const qs = generateQuestionsFromWorkbookPages(wb, [wb.pages[0].id], 'ar');
  assert.ok(qs.length >= 2);
  assert.ok(qs.every((question) => question.correctAnswer && question.lessonTag));

  const intel = buildStructuredLessonFromWorkbook(wb, 'ar');
  assert.equal(intel.terms.length, terms.length);
});

test('Interactive Studio evaluates drag-drop matches accurately', () => {
  const act = createDefaultInteractiveActivity('drag_drop', 'en');
  const pairs = act.dragPairs!;
  const res = evaluateDragDropMatches(pairs, {
    [pairs[0].id]: pairs[0].right,
    [pairs[1].id]: 'wrong',
  });
  assert.equal(res.correct, 1);
  assert.equal(res.total, 2);
  assert.equal(res.percent, 50);
});

test('Accessibility, Certificates, CSV, xAPI, and Snapshot Diffing work end-to-end', () => {
  const certHtml = buildCompletionCertificateHtml({
    studentName: 'أحمد علي',
    courseTitle: 'أساسيات البرمجة',
    scorePercent: 95,
    language: 'ar',
  });
  assert.ok(certHtml.includes('أحمد علي'));
  assert.ok(certHtml.includes('95%'));

  const csv = exportQuizAttemptsCsv([
    {
      id: 'att1',
      studentName: 'Sara',
      startedAt: '2026-01-01T00:00:00Z',
      completedAt: '2026-01-01T00:05:00Z',
      durationSec: 300,
      score: 9,
      maxScore: 10,
      percent: 90,
      passed: true,
      strengths: ['Algebra'],
      weaknesses: [],
    },
  ]);
  assert.ok(csv.includes('"Sara",9,10,90,true'));

  const stmt = buildXapiStatement({
    actorName: 'Sara',
    verbId: 'passed',
    objectId: 'urn:edumotion:quiz:1',
    objectName: 'Quiz 1',
    scoreScaled: 0.9,
    success: true,
  });
  assert.equal(stmt.verb.id, 'http://adlnet.gov/expapi/verbs/passed');

  const p1 = createDefaultProject({ title: 'P1', description: 'D1' });
  const p2 = { ...p1, scenes: [...p1.scenes, { ...p1.scenes[0], id: 'sc_new', title: 'New Scene' }] };
  const diff = diffProjectSnapshots(
    { id: 's1', projectId: p1.id, createdAt: '2026-01-01', label: 'v1', project: p1 },
    { id: 's2', projectId: p1.id, createdAt: '2026-01-02', label: 'v2', project: p2 }
  );
  assert.equal(diff.sceneCountBefore, p1.scenes.length);
  assert.equal(diff.sceneCountAfter, p2.scenes.length);
  assert.deepEqual(diff.addedSceneTitles, ['New Scene']);
});
