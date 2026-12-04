import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addBlankWorkbookPage,
  deleteWorkbookPage,
  duplicateWorkbookPage,
  addWorkbookAnnotation,
  createWorkbookFromImport,
  reorderWorkbookPages,
  rotateWorkbookPage,
  searchWorkbookPages,
  undoLastWorkbookAnnotation,
  updateWorkbookPageText,
} from './workbookStudio';

test('preserves immutable original snapshot while supporting edit, rotate, reorder, annotate, and search', () => {
  const wb = createWorkbookFromImport({
    imported: {
      fileName: 'physics_notes.pdf',
      fileType: 'pdf',
      extractedText: 'قانون أوم\n\nالجهد يساوي التيار في المقاومة',
      sections: [
        { title: 'صفحة 1', text: 'قانون أوم الأساسي V = I * R' },
        { title: 'صفحة 2', text: 'حساب المقاومة المكافئة على التوالي' },
      ],
    },
  });

  assert.equal(wb.pages.length, 2);
  assert.equal(wb.originalImmutableSnapshot.length, 2);
  const p1Id = wb.pages[0].id;

  const rotated = rotateWorkbookPage(wb, p1Id, 90);
  assert.equal(rotated.pages[0].rotationDeg, 90);

  const edited = updateWorkbookPageText(rotated, p1Id, 'نص معدل للطالب');
  assert.equal(edited.pages[0].editedText, 'نص معدل للطالب');
  assert.equal(edited.originalImmutableSnapshot[0].text, 'قانون أوم الأساسي V = I * R');

  const annotated = addWorkbookAnnotation(edited, p1Id, {
    kind: 'highlight',
    color: '#FACC15',
    x: 0.1,
    y: 0.2,
    width: 0.3,
    height: 0.08,
    text: 'ملاحظة مهمة',
  });
  assert.equal(annotated.pages[0].annotations.length, 1);

  const undone = undoLastWorkbookAnnotation(annotated, p1Id);
  assert.equal(undone.pages[0].annotations.length, 0);

  const reordered = reorderWorkbookPages(undone, 0, 1);
  assert.equal(reordered.pages[0].title, 'صفحة 2');

  const hits = searchWorkbookPages(reordered, 'التوالي');
  assert.equal(hits.length, 1);
  assert.equal(hits[0].pageNumber, 2);
});


import { detectLessonUnits } from './workbookStudio';
import type { WorkbookPageData } from '../types/studio';

function pg(n: number, text: string): WorkbookPageData {
  return { id: `p${n}`, pageNumber: n, order: n, rotationDeg: 0, originalText: text, editedText: text, annotations: [] };
}

test('detectLessonUnits: يقسّم حسب الوحدات والدروس العربية والإنجليزية', () => {
  const units = detectLessonUnits([
    pg(1, 'غلاف المذكرة'),
    pg(2, 'الوحدة الأولى: الجبر\nمقدمة'),
    pg(3, 'الدرس الأول: المعادلات\nشرح'),
    pg(4, 'تمارين'),
    pg(5, 'الدرس الثاني: المتباينات'),
    pg(6, 'Lesson 3 Functions\ntext'),
  ]);
  assert.deepEqual(units.map((u) => [u.kind, u.pageIds.join(',')]), [
    ['unit', 'p1'],
    ['unit', 'p2'],
    ['lesson', 'p3,p4'],
    ['lesson', 'p5'],
    ['lesson', 'p6'],
  ]);
  assert.equal(units[2].unitTitle, 'الوحدة الأولى: الجبر');
  assert.equal(units[0].title, 'مقدمة / Introduction');
});

test('detectLessonUnits: بلا عناوين لا يخترع تقسيمًا', () => {
  assert.deepEqual(detectLessonUnits([pg(1, 'نص عادي'), pg(2, 'نص آخر')]), []);
});


test('adds a clean editable page without mutating the original imported page snapshot', () => {
  const doc = createWorkbookFromImport({
    imported: { fileName: 'lesson.pdf', fileType: 'pdf', extractedText: 'Original', sections: [{ title: 'Page 1', text: 'Original' }] },
  });
  const next = addBlankWorkbookPage(doc, 'Practice');
  assert.equal(next.pages.length, 2);
  assert.equal(next.pages[1].title, 'Practice');
  assert.equal(next.pages[1].editedText, '');
  assert.equal(next.originalImmutableSnapshot[0].text, 'Original');
  assert.equal(next.originalImmutableSnapshot[1].text, '');
});


test('duplicates and deletes workbook pages without changing the original source snapshot', () => {
  const doc = createWorkbookFromImport({
    imported: { fileName: 'lesson.pdf', fileType: 'pdf', extractedText: 'A', sections: [{ title: 'A', text: 'Original A' }, { title: 'B', text: 'Original B' }] },
  });
  const duplicated = duplicateWorkbookPage(doc, doc.pages[0].id);
  assert.equal(duplicated.pages.length, 3);
  assert.equal(duplicated.pages[1].editedText, 'Original A');
  assert.notEqual(duplicated.pages[1].id, doc.pages[0].id);
  assert.equal(duplicated.originalImmutableSnapshot[0].text, 'Original A');
  const deleted = deleteWorkbookPage(duplicated, doc.pages[0].id);
  assert.equal(deleted.pages.length, 2);
  assert.equal(deleted.originalImmutableSnapshot.length, 3);
  const empty = deleteWorkbookPage({ ...doc, pages: [doc.pages[0]] }, doc.pages[0].id);
  assert.equal(empty.pages.length, 1);
  assert.equal(empty.pages[0].editedText, '');
});


test('stores editable table and image annotations as non-destructive page layers', () => {
  const doc = createWorkbookFromImport({
    imported: { fileName: 'notes.pdf', fileType: 'pdf', extractedText: 'Source text', sections: [{ title: 'Page 1', text: 'Source text' }] },
  });
  const pageId = doc.pages[0].id;
  const withTable = addWorkbookAnnotation(doc, pageId, {
    kind: 'table', color: '#2563EB', x: 0.1, y: 0.2, width: 0.8, height: 0.25,
    text: 'البند | القيمة\nالنقدية | 5000',
  });
  const withImage = addWorkbookAnnotation(withTable, pageId, {
    kind: 'image', color: '#2563EB', x: 0.1, y: 0.5, width: 0.3, height: 0.2,
    imageDataUrl: 'data:image/png;base64,AA==',
  });
  assert.equal(withImage.pages[0].annotations.length, 2);
  assert.equal(withImage.pages[0].annotations[0].kind, 'table');
  assert.equal(withImage.pages[0].annotations[1].kind, 'image');
  assert.equal(withImage.pages[0].originalText, 'Source text');
  assert.ok(searchWorkbookPages(withImage, '5000').length === 1);
});

import { createWorkbookFromTemplate, hasArabicTashkeel, normalizeArabicTashkeel } from './workbookStudio';

test('createWorkbookFromTemplate builds cover, TOC, and Arabic Tashkeel helpers work', () => {
  const wb = createWorkbookFromTemplate('stem_workbook', 'ar');
  assert.equal(wb.includeToc, true);
  assert.equal(wb.coverConfig?.enabled, true);
  assert.ok(wb.pages.length >= 1);
  assert.equal(wb.pages[0].contentOrigin, 'rebuilt');

  const withTashkeel = 'الْعِلْمُ نُورٌ';
  assert.equal(hasArabicTashkeel(withTashkeel), true);
  assert.equal(normalizeArabicTashkeel(withTashkeel, 'strip'), 'العلم نور');
});
