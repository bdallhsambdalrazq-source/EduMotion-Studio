import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeProjectQuality, applyQualityAutoFix } from './qualityChecker';
import { createDefaultElement, createDefaultScene } from './studioLogic';
import type { Project } from '../types/studio';

test('analyzeProjectQuality detects duration mismatch, out-of-bounds element, missing subtitles, and low contrast', () => {
  const longNarration =
    'هذا نص شرح طويل جدًا يحتوي على الكثير من الكلمات التعليمية المهمة التي تحتاج وقتًا أطول لقراءتها بوضوح تام في الفيديو التعليمي دون استعجال.';
  const scene = {
    ...createDefaultScene(0),
    title: 'مشهد الاختبار',
    narrationText: longNarration,
    durationSec: 2,
    backgroundColor: '#0F172A',
    elements: [
      {
        ...createDefaultElement('text', 2, { text: 'عنوان صغير' }),
        x: 99,
        y: 98,
        fontSize: 10,
        color: '#111827', // dark text on dark bg!
        backgroundColor: 'transparent',
      },
    ],
    subtitles: [],
  };

  const project: Project = {
    id: 'p_qa',
    title: 'مشروع فحص الجودة',
    description: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    scenes: [scene],
  };

  const issues = analyzeProjectQuality(project);
  const categories = new Set(issues.map((i) => i.category));
  assert.ok(categories.has('timing'));
  assert.ok(categories.has('bounds'));
  assert.ok(categories.has('contrast'));
  assert.ok(categories.has('subtitles'));

  // Verify 1-click Auto-Fix resolves timing, bounds, contrast, and subtitles
  let fixed = project;
  for (let pass = 0; pass < 6; pass += 1) {
    const nextFix = analyzeProjectQuality(fixed).find((i) => Boolean(i.autoFixType));
    if (!nextFix) break;
    fixed = applyQualityAutoFix(fixed, nextFix);
  }

  assert.ok(fixed.scenes[0].durationSec > 2);
  assert.ok((fixed.scenes[0].subtitles?.length ?? 0) > 0);
  assert.ok(fixed.scenes[0].elements![0].x <= 92);
  assert.ok(fixed.scenes[0].elements![0].fontSize >= 18);
});
