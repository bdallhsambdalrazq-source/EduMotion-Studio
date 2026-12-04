import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STUDIO_VERSION,
  buildProjectExportPayload,
  createDefaultScene,
  filterProjects,
  formatDurationClock,
  getContrastTextStyle,
  getProjectTotalDuration,
  makeSafeExportFilename,
  reorderScenes,
  sanitizeDuration,
  sanitizeHexColor,
} from './studioLogic';
import type { Project } from '../types/studio';

test('getContrastTextStyle selects light text on dark backgrounds and dark text on light backgrounds', () => {
  const dark = getContrastTextStyle('#0F172A');
  assert.equal(dark.isDarkBackground, true);
  assert.equal(dark.primaryText, '#F8FAFC');

  const light = getContrastTextStyle('#F8FAFC');
  assert.equal(light.isDarkBackground, false);
  assert.equal(light.primaryText, '#0F172A');
});

test('sanitizeDuration clamps values between 1 and 300 seconds', () => {
  assert.equal(sanitizeDuration(0), 1);
  assert.equal(sanitizeDuration(-12), 1);
  assert.equal(sanitizeDuration(450), 300);
  assert.equal(sanitizeDuration(12.6), 13);
  assert.equal(sanitizeDuration(Number.NaN), 5);
});

test('sanitizeHexColor normalizes valid hex and falls back safely', () => {
  assert.equal(sanitizeHexColor(' #1e3a8a '), '#1E3A8A');
  assert.equal(sanitizeHexColor('invalid'), '#0F172A');
});

test('formatDurationClock formats mm:ss accurately', () => {
  assert.equal(formatDurationClock(0), '00:00');
  assert.equal(formatDurationClock(9), '00:09');
  assert.equal(formatDurationClock(75), '01:15');
});

test('reorderScenes moves scenes without mutating original array', () => {
  const s1 = { ...createDefaultScene(0), id: 's1', title: 'أول' };
  const s2 = { ...createDefaultScene(1), id: 's2', title: 'ثان' };
  const s3 = { ...createDefaultScene(2), id: 's3', title: 'ثالث' };
  const original = [s1, s2, s3];

  const reordered = reorderScenes(original, 0, 2);
  assert.deepEqual(
    reordered.map((s) => s.id),
    ['s2', 's3', 's1']
  );
  assert.deepEqual(
    original.map((s) => s.id),
    ['s1', 's2', 's3']
  );
  assert.equal(reorderScenes(original, -1, 1), original);
});

test('filterProjects matches title, description, or scene text in Arabic', () => {
  const projects: Project[] = [
    {
      id: 'p1',
      title: 'دورة الماء في الطبيعة',
      description: 'درس علوم للصف الرابع',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      scenes: [{ ...createDefaultScene(0), narrationText: 'التبخر من المحيطات' }],
    },
    {
      id: 'p2',
      title: 'مقدمة في الكسور',
      description: 'رياضيات',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      scenes: [],
    },
  ];

  assert.equal(filterProjects(projects, '').length, 2);
  assert.deepEqual(
    filterProjects(projects, 'التبخر').map((p) => p.id),
    ['p1']
  );
  assert.deepEqual(
    filterProjects(projects, 'الكسور').map((p) => p.id),
    ['p2']
  );
});

test('getProjectTotalDuration and buildProjectExportPayload compute expected output', () => {
  const project: Project = {
    id: 'p_exp',
    title: 'درس الفيزياء: الحركة!',
    description: 'وصف',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    scenes: [
      { ...createDefaultScene(0), durationSec: 7 },
      { ...createDefaultScene(1), durationSec: 13 },
    ],
  };

  assert.equal(getProjectTotalDuration(project), 20);
  const payload = buildProjectExportPayload(project, '2026-02-01T12:00:00.000Z');
  assert.equal(payload.studioVersion, STUDIO_VERSION);
  assert.equal(payload.project.id, 'p_exp');
  assert.equal(makeSafeExportFilename(project.title), 'درس-الفيزياء-الحركة-edumotion.json');
});
