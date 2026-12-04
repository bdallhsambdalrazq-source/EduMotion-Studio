import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  createStoragePaths,
  deleteChannelLogoFile,
  ensureInitializedAndReadStrict,
  readProjectsStrict,
  resolveChannelLogoPath,
  saveChannelLogoFile,
  writeProjectsAtomic,
} from '../../server/storage';
import { createDefaultScene, generateId } from './studioLogic';
import type { Project } from '../types/studio';

test('new projects default to zero automatic channel logo and logo files manage cleanly', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'edumotion-logo-test-'));
  try {
    const paths = createStoragePaths(dir);
    const store = ensureInitializedAndReadStrict(paths);
    const now = new Date().toISOString();
    const blankProject: Project = {
      id: generateId('proj'),
      title: 'درس بدون لوجو تلقائي',
      description: 'تحقق من عدم إضافة أي شعار تلقائيًا',
      createdAt: now,
      updatedAt: now,
      channelLogo: null,
      scenes: [createDefaultScene(0)],
    };
    writeProjectsAtomic(paths, { ...store, projects: [blankProject, ...store.projects] });
    const reloaded = readProjectsStrict(paths).projects.find((p) => p.id === blankProject.id);
    assert.equal(reloaded?.channelLogo ?? null, null);

    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const saved = saveChannelLogoFile(paths, 'brand.png', 'image/png', pngHeader);
    assert.ok(saved.fileName.startsWith('logo_'));
    const fullPath = resolveChannelLogoPath(paths, saved.fileName);
    assert.equal(fs.existsSync(fullPath), true);

    const deleted = deleteChannelLogoFile(paths, saved.fileName);
    assert.equal(deleted, true);
    assert.equal(fs.existsSync(fullPath), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
