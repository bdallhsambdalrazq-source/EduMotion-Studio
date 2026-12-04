import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import JSZip from 'jszip';
import { STUDIO_VERSION } from '../src/utils/studioLogic';
import { buildSourceArchiveZipBuffer, collectProjectArchiveEntries } from './sourceArchive';

test('collectProjectArchiveEntries includes core app files and excludes node_modules, build outputs, and secrets', () => {
  const rootDir = path.resolve(process.cwd());
  const entries = collectProjectArchiveEntries(rootDir);
  const paths = new Set(entries.map((e) => e.relativePath));

  assert.ok(paths.has('package.json'), 'package.json must be included');
  assert.ok(paths.has('server.ts'), 'server.ts must be included');
  assert.ok(paths.has('electron/main.ts'), 'electron/main.ts must be included');
  assert.ok(paths.has('electron-builder.yml'), 'electron-builder.yml must be included');
  assert.ok(paths.has('src/App.tsx'), 'src/App.tsx must be included');
  assert.ok(paths.has('تشغيل-EduMotion.bat'), 'Windows launcher batch must be included');
  assert.ok(paths.has('بناء-مثبت-ويندوز-Setup.bat'), 'Windows Setup.exe builder batch must be included');
  assert.ok(paths.has('FEATURE_AUDIT_AND_ARCHITECTURE.md'), 'Audit documentation must be included');
  assert.ok(paths.has('.env.example'), '.env.example template must be included');
  assert.ok(![...paths].some((rel) => rel.startsWith('data/')), 'local project data must not be included');
  assert.ok(![...paths].some((rel) => rel.startsWith('build-logs/')), 'local build logs must not be included');

  for (const rel of paths) {
    assert.ok(!rel.startsWith('node_modules/'), `node_modules leaked: ${rel}`);
    assert.ok(!rel.startsWith('dist/'), `dist leaked: ${rel}`);
    assert.ok(!rel.startsWith('dist-electron/'), `dist-electron leaked: ${rel}`);
    assert.ok(!rel.startsWith('release/'), `release leaked: ${rel}`);
    assert.ok(!rel.startsWith('.playwright-cli/'), `.playwright-cli leaked: ${rel}`);
    assert.ok(!rel.startsWith('.aistudio/'), `.aistudio leaked: ${rel}`);
    assert.notEqual(rel, '.env', '.env secrets must never be included');
  }
});

test('buildSourceArchiveZipBuffer produces valid readable ZIP archive', async () => {
  const rootDir = path.resolve(process.cwd());
  const result = await buildSourceArchiveZipBuffer(rootDir);
  assert.ok(result.fileCount >= 50, `Expected full codebase >= 50 files, got ${result.fileCount}`);
  assert.equal(result.buffer[0], 0x50); // 'P'
  assert.equal(result.buffer[1], 0x4b); // 'K'

  const loaded = await JSZip.loadAsync(result.buffer);
  assert.ok(loaded.file(`EduMotion-Studio-${STUDIO_VERSION}/package.json`));
  assert.ok(loaded.file(`EduMotion-Studio-${STUDIO_VERSION}/electron/main.ts`));
});
