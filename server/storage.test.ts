import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  assertSafeIdentifier,
  collectDiagnostics,
  createProjectSnapshot,
  createStoragePaths,
  deleteCustomCharacter,
  deleteCustomTemplate,
  deleteSceneAudioFile,
  deleteReusableLibraryAsset,
  duplicateProjectInStore,
  ensureInitializedAndReadStrict,
  listProjectSnapshots,
  readCustomCharacters,
  readCustomTemplates,
  readProjectsStrict,
  readReusableLibraryAssets,
  resolveReusableLibraryAssetPath,
  readStudioSettings,
  removeProjectDataFolder,
  resetCleanStorage,
  resolveConfinedPath,
  restoreFromBackup,
  restoreProjectSnapshot,
  saveCustomCharacter,
  saveCustomTemplate,
  saveProjectMediaFile,
  saveReusableLibraryAsset,
  saveSceneAudioFile,
  StorageCorruptionError,
  writeProjectsAtomic,
  writeStudioSettings,
} from './storage';
import { STUDIO_VERSION } from '../src/utils/studioLogic';
import { BUILT_IN_CHARACTER_TEMPLATES } from '../src/utils/characterLibrary';
import { BUILT_IN_PROJECT_TEMPLATES } from '../src/utils/studioTemplates';

function makeTempPaths() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'edumotion-storage-test-'));
  return {
    dir,
    paths: createStoragePaths(dir),
  };
}

test('initializes starter store atomically with backup', () => {
  const { dir, paths } = makeTempPaths();
  try {
    const store = ensureInitializedAndReadStrict(paths);
    assert.equal(store.projects.length, 2);
    assert.equal(fs.existsSync(paths.projectsFile), true);
    assert.equal(fs.existsSync(paths.backupFile), true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('atomic write rotates previous valid data into .bak backup', () => {
  const { dir, paths } = makeTempPaths();
  try {
    const initial = ensureInitializedAndReadStrict(paths);
    const updated = {
      ...initial,
      projects: [
        ...initial.projects,
        {
          id: 'proj_new',
          title: 'مشروع اختباري',
          description: 'وصف',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
          scenes: [],
        },
      ],
    };
    writeProjectsAtomic(paths, updated);

    const readBack = readProjectsStrict(paths);
    assert.equal(readBack.projects.length, 3);

    const backupParsed = JSON.parse(fs.readFileSync(paths.backupFile, 'utf8'));
    assert.equal(backupParsed.projects.length, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('NEVER masks corrupted projects.json as an empty list and supports backup restore', () => {
  const { dir, paths } = makeTempPaths();
  try {
    const initial = ensureInitializedAndReadStrict(paths);
    assert.equal(initial.projects.length, 2);

    // Corrupt projects.json manually
    fs.writeFileSync(paths.projectsFile, '{ "projects": [ broken json !!!', 'utf8');

    assert.throws(
      () => readProjectsStrict(paths),
      (err: unknown) => {
        assert.ok(err instanceof StorageCorruptionError);
        assert.equal(err.details.errorCode, 'DATA_CORRUPTED');
        assert.equal(err.details.hasValidBackup, true);
        assert.equal(err.details.backupProjectCount, 2);
        return true;
      }
    );

    // Restoring from backup recovers projects and archives corrupt file
    const restored = restoreFromBackup(paths);
    assert.equal(restored.projects.length, 2);
    const files = fs.readdirSync(dir);
    assert.ok(files.some((f) => f.startsWith('projects.json.corrupt.')));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('detects schema corruption even when JSON syntax is valid', () => {
  const { dir, paths } = makeTempPaths();
  try {
    ensureInitializedAndReadStrict(paths);
    fs.writeFileSync(paths.projectsFile, '{"schemaVersion":1,"projects":"not-an-array"}', 'utf8');

    assert.throws(() => readProjectsStrict(paths), StorageCorruptionError);

    const clean = resetCleanStorage(paths);
    assert.equal(clean.projects.length, 0);
    assert.equal(readProjectsStrict(paths).projects.length, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('saves and deletes scene audio inside project data directory with path confinement', () => {
  const { dir, paths } = makeTempPaths();
  try {
    const store = ensureInitializedAndReadStrict(paths);
    const project = store.projects[0];
    const scene = project.scenes[0];

    const audioBytes = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x01, 0x02]);
    const saved = saveSceneAudioFile(
      paths,
      project.id,
      scene.id,
      'audio/webm;codecs=opus',
      4.5,
      audioBytes
    );

    assert.equal(saved.audio.fileName, `${scene.id}.webm`);
    assert.equal(saved.audio.sizeBytes, audioBytes.length);

    const expectedFile = path.join(paths.projectsDataDir, project.id, 'recordings', `${scene.id}.webm`);
    assert.equal(fs.existsSync(expectedFile), true);

    const afterDelete = deleteSceneAudioFile(paths, project.id, scene.id);
    assert.equal(afterDelete.scenes[0].audio, null);
    assert.equal(fs.existsSync(expectedFile), false);

    removeProjectDataFolder(paths, project.id);
    assert.equal(fs.existsSync(path.join(paths.projectsDataDir, project.id)), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('duplicates project along with media assets and recordings folder', () => {
  const { dir, paths } = makeTempPaths();
  try {
    const store = ensureInitializedAndReadStrict(paths);
    const source = store.projects[0];
    const savedMedia = saveProjectMediaFile(
      paths,
      source.id,
      'image',
      'diagram.png',
      'image/png',
      Buffer.from([0x89, 0x50, 0x4e, 0x47])
    );
    assert.equal(savedMedia.project.mediaAssets?.length, 1);

    const dup = duplicateProjectInStore(paths, source.id);
    assert.notEqual(dup.project.id, source.id);
    assert.ok(dup.project.title.includes('(نسخة)'));
    assert.equal(dup.projects.length, 3);

    const clonedMediaFile = path.join(
      paths.projectsDataDir,
      dup.project.id,
      'media',
      savedMedia.asset.fileName
    );
    assert.equal(fs.existsSync(clonedMediaFile), true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('rejects path traversal and unsafe identifiers', () => {
  assert.throws(() => assertSafeIdentifier('../etc/passwd', 'projectId'));
  assert.throws(() => resolveConfinedPath('/tmp/base', '../../secret'));
});

test('persists and deletes custom characters and templates atomically', () => {
  const { dir, paths } = makeTempPaths();
  try {
    ensureInitializedAndReadStrict(paths);
    const charTpl = {
      ...BUILT_IN_CHARACTER_TEMPLATES[0],
      id: 'char_custom_test',
      nameAr: 'معلم خاص',
      isBuiltIn: false,
    };
    const charsAfterSave = saveCustomCharacter(paths, charTpl);
    assert.equal(charsAfterSave.length, 1);
    assert.equal(readCustomCharacters(paths)[0].id, 'char_custom_test');

    const charsAfterDel = deleteCustomCharacter(paths, 'char_custom_test');
    assert.equal(charsAfterDel.length, 0);

    const projTpl = {
      ...BUILT_IN_PROJECT_TEMPLATES[0],
      id: 'tpl_custom_test',
      nameAr: 'قالب تجريبي',
      isBuiltIn: false,
    };
    const tplsAfterSave = saveCustomTemplate(paths, projTpl);
    assert.equal(tplsAfterSave.length, 1);
    assert.equal(readCustomTemplates(paths)[0].id, 'tpl_custom_test');

    const tplsAfterDel = deleteCustomTemplate(paths, 'tpl_custom_test');
    assert.equal(tplsAfterDel.length, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('reads defaults and merges studio settings updates', () => {
  const { dir, paths } = makeTempPaths();
  try {
    const initial = readStudioSettings(paths);
    assert.equal(initial.editorMode, 'pro');
    assert.equal(initial.defaultAspectRatio, '16:9');

    const updated = writeStudioSettings(paths, {
      editorMode: 'beginner',
      defaultAspectRatio: '9:16',
      defaultFps: 30,
    });
    assert.equal(updated.editorMode, 'beginner');
    assert.equal(updated.defaultAspectRatio, '9:16');
    assert.equal(updated.defaultFps, 30);

    const persisted = readStudioSettings(paths);
    assert.equal(persisted.editorMode, 'beginner');
    assert.equal(persisted.defaultFps, 30);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('creates and restores project snapshots and collects diagnostics', () => {
  const { dir, paths } = makeTempPaths();
  try {
    const store = ensureInitializedAndReadStrict(paths);
    const project = store.projects[0];
    const originalTitle = project.title;

    const snaps = createProjectSnapshot(paths, project.id, 'قبل التعديل');
    assert.equal(snaps.length, 1);
    assert.equal(listProjectSnapshots(paths, project.id).length, 1);

    // Mutate project title on disk
    const mutated = {
      ...store,
      projects: store.projects.map((p) =>
        p.id === project.id ? { ...p, title: 'عنوان معدّل مؤقتًا' } : p
      ),
    };
    writeProjectsAtomic(paths, mutated);
    assert.equal(readProjectsStrict(paths).projects[0].title, 'عنوان معدّل مؤقتًا');

    // Restore snapshot
    const restored = restoreProjectSnapshot(paths, project.id, snaps[0].id);
    assert.equal(restored.title, originalTitle);
    assert.equal(readProjectsStrict(paths).projects[0].title, originalTitle);

    const diag = collectDiagnostics(paths, true);
    assert.equal(diag.ffmpegAvailable, true);
    assert.equal(diag.missingMediaCount, 0);
    assert.equal(diag.studioVersion, STUDIO_VERSION);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});



test('stores reusable media assets globally and safely reuses/deletes them', () => {
  const { dir, paths } = makeTempPaths();
  try {
    const bytes = Buffer.from('test-image-bytes');
    const saved = saveReusableLibraryAsset(paths, 'image', 'lesson-cover.png', 'image/png', bytes);
    assert.equal(saved.assets.length, 1);
    assert.equal(readReusableLibraryAssets(paths)[0].id, saved.asset.id);
    const diagnostics = collectDiagnostics(paths, true);
    assert.equal(diagnostics.reusableAssetCount, 1);
    assert.equal(diagnostics.reusableAssetBytes, bytes.length);
    assert.equal(diagnostics.missingReusableAssetCount, 0);
    const filePath = resolveReusableLibraryAssetPath(paths, saved.asset.id);
    assert.equal(fs.readFileSync(filePath).toString(), bytes.toString());
    fs.rmSync(filePath, { force: true });
    const missingDiagnostics = collectDiagnostics(paths, true);
    assert.equal(missingDiagnostics.missingReusableAssetCount, 1);
    const remaining = deleteReusableLibraryAsset(paths, saved.asset.id);
    assert.equal(remaining.length, 0);
    assert.equal(fs.existsSync(filePath), false);
    assert.throws(() => resolveReusableLibraryAssetPath(paths, saved.asset.id), /not found/);
    fs.writeFileSync(paths.reusableAssetsFile, '{invalid-json', 'utf8');
    assert.equal(collectDiagnostics(paths, true).reusableAssetsLibraryCorrupted, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('rejects unsafe or mismatched reusable asset uploads', () => {
  const { dir, paths } = makeTempPaths();
  try {
    const sanitized = saveReusableLibraryAsset(paths, 'image', '../escape.png', 'image/png', Buffer.from('x'));
    const safePath = resolveReusableLibraryAssetPath(paths, sanitized.asset.id);
    assert.ok(safePath.startsWith(paths.reusableAssetsDir + path.sep));
    deleteReusableLibraryAsset(paths, sanitized.asset.id);
    assert.throws(() => saveReusableLibraryAsset(paths, 'audio', 'not-audio.png', 'image/png', Buffer.from('x')), /Invalid reusable asset MIME/);
    assert.throws(() => saveReusableLibraryAsset(paths, 'video', 'large.mp4', 'video/mp4', Buffer.alloc(25 * 1024 * 1024 + 1)), /Invalid reusable asset size/);
    assert.deepEqual(readReusableLibraryAssets(paths), []);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('saveReusableLibraryAsset deduplicates identical buffers by SHA-256 and collectDiagnostics returns structured issues', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'edumotion-dedup-'));
  try {
    const paths = createStoragePaths(dir);
    ensureInitializedAndReadStrict(paths);
    const pngBytes = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
    const first = saveReusableLibraryAsset(paths, 'image', 'diagram1.png', 'image/png', pngBytes, { tags: ['stem'] });
    const second = saveReusableLibraryAsset(paths, 'image', 'diagram2.png', 'image/png', pngBytes);
    assert.equal(first.deduplicated, false);
    assert.equal(second.deduplicated, true);
    assert.equal(first.asset.id, second.asset.id);
    assert.equal(second.assets.length, 1);

    const diag = collectDiagnostics(paths, false);
    assert.ok(Array.isArray(diag.issues));
    assert.ok(diag.issues.some((i) => i.id === 'diag_ffmpeg_missing'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
