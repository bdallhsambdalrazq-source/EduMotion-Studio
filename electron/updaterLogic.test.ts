import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { STUDIO_VERSION } from '../src/utils/studioLogic';
import {
  compareSemver,
  createPreUpdateDataBackup,
  isUpdateCompatible,
  listPreUpdateBackups,
  normalizeFeedUrl,
  resolveUpdateFeedUrl,
  restorePreUpdateDataBackup,
  UpdaterStateTracker,
  verifyBufferSha512,
} from './updaterLogic';

test('compares semver and validates update compatibility cleanly', () => {
  assert.equal(compareSemver('0.5.1', '0.5.0'), 1);
  assert.equal(compareSemver('0.5.0', '0.5.0'), 0);
  assert.equal(
    isUpdateCompatible({ currentVersion: '0.5.0', candidateVersion: '0.6.0', platform: 'win32' }).compatible,
    true
  );
  assert.equal(
    isUpdateCompatible({ currentVersion: '0.5.0', candidateVersion: '0.4.9', platform: 'win32' }).compatible,
    false
  );
});

test('verifies SHA-512 base64 and hex digests safely', () => {
  const payload = Buffer.from('edumotion-installer-payload');
  const expectedBase64 = crypto.createHash('sha512').update(payload).digest('base64');
  const expectedHex = crypto.createHash('sha512').update(payload).digest('hex');

  assert.equal(verifyBufferSha512(payload, expectedBase64), true);
  assert.equal(verifyBufferSha512(payload, expectedHex), true);
  assert.equal(verifyBufferSha512(payload, 'invalid-digest'), false);
});

test('creates and restores pre-update user data backups preserving secrets', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'edumotion-upd-test-'));
  try {
    const dataDir = path.join(root, 'edumotion-data');
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(path.join(dataDir, 'projects.json'), '{"version":1}', 'utf8');
    fs.mkdirSync(path.join(dataDir, 'reusable-assets'), { recursive: true });
    fs.writeFileSync(path.join(dataDir, 'reusable-assets', 'lesson.png'), 'asset-v1', 'utf8');
    fs.writeFileSync(path.join(root, 'gemini-api-key.dpapi'), 'encrypted-blob', 'utf8');
    fs.writeFileSync(path.join(root, 'provider-keys.dpapi'), 'providers-blob', 'utf8');

    const bkp = createPreUpdateDataBackup(root, 'Before 0.6.0 update');
    assert.equal(bkp.hasSecretsSnapshot, true);
    assert.equal(listPreUpdateBackups(root).length, 1);

    fs.writeFileSync(path.join(dataDir, 'projects.json'), '{"corrupted":true}', 'utf8');
    fs.writeFileSync(path.join(dataDir, 'reusable-assets', 'lesson.png'), 'asset-v2', 'utf8');
    restorePreUpdateDataBackup(root, bkp.id);
    assert.equal(fs.readFileSync(path.join(dataDir, 'projects.json'), 'utf8'), '{"version":1}');
    assert.equal(fs.readFileSync(path.join(dataDir, 'reusable-assets', 'lesson.png'), 'utf8'), 'asset-v1');

    fs.unlinkSync(path.join(root, 'provider-keys.dpapi'));
    restorePreUpdateDataBackup(root, bkp.id);
    assert.equal(fs.readFileSync(path.join(root, 'provider-keys.dpapi'), 'utf8'), 'providers-blob');

    const [major, minor, patch] = STUDIO_VERSION.split('.').map(Number);
    const candidateVersion = `${major}.${minor}.${patch + 1}`;
    const tracker = new UpdaterStateTracker({ supported: true });
    assert.equal(tracker.markAvailable({ version: candidateVersion }).status, 'available');
    assert.equal(tracker.markDownloaded(candidateVersion).downloadPercent, 100);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('رابط التحديث: HTTPS فقط، مع دعم إعداد electron-builder المضمّن', () => {
  assert.equal(normalizeFeedUrl('http://x.test/win'), '');
  assert.equal(normalizeFeedUrl('https://user:pw@x.test/win'), '');
  assert.equal(normalizeFeedUrl('not a url'), '');
  assert.equal(normalizeFeedUrl('https://updates.example.org/win/'), 'https://updates.example.org/win');
  assert.equal(resolveUpdateFeedUrl({}, null), '');
  assert.equal(resolveUpdateFeedUrl({}, '{bad'), '');
  assert.equal(resolveUpdateFeedUrl({}, '{"feedUrl":"https://a.example/win"}'), 'https://a.example/win');
  assert.equal(
    resolveUpdateFeedUrl({}, null, 'provider: generic\nurl: "https://github.com/example/app/releases/latest/download"\n'),
    'https://github.com/example/app/releases/latest/download'
  );
  assert.equal(resolveUpdateFeedUrl({}, null, 'provider: generic\nurl: http://unsafe.example/win\n'), '');
  assert.equal(
    resolveUpdateFeedUrl({ EDUMOTION_UPDATE_URL: 'https://env.example/win' }, '{"feedUrl":"https://a.example/win"}'),
    'https://env.example/win'
  );
  assert.equal(new UpdaterStateTracker({ supported: true, currentVersion: '0.7.0' }).getState().feedUrl, '');
});


test('restoring a backup removes credentials that were added after its snapshot', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'edumotion-upd-secrets-'));
  try {
    const dataDir = path.join(root, 'edumotion-data');
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(path.join(dataDir, 'projects.json'), '{"version":1}', 'utf8');
    const backup = createPreUpdateDataBackup(root, 'Snapshot without provider credentials');

    fs.writeFileSync(path.join(dataDir, 'projects.json'), '{"version":2}', 'utf8');
    fs.writeFileSync(path.join(root, 'provider-keys.dpapi'), 'new-secret', 'utf8');
    fs.writeFileSync(path.join(root, 'gemini-api-key.dpapi'), 'new-gemini-secret', 'utf8');

    restorePreUpdateDataBackup(root, backup.id);
    assert.equal(fs.readFileSync(path.join(dataDir, 'projects.json'), 'utf8'), '{"version":1}');
    assert.equal(fs.existsSync(path.join(root, 'provider-keys.dpapi')), false);
    assert.equal(fs.existsSync(path.join(root, 'gemini-api-key.dpapi')), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('invalid or incomplete backup is rejected before live user data is changed', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'edumotion-upd-invalid-'));
  try {
    const dataDir = path.join(root, 'edumotion-data');
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(path.join(dataDir, 'projects.json'), '{"keep":true}', 'utf8');
    const backup = createPreUpdateDataBackup(root, 'Will be corrupted');
    fs.rmSync(path.join(backup.path, 'edumotion-data'), { recursive: true, force: true });

    assert.throws(() => restorePreUpdateDataBackup(root, backup.id), /data folder is missing/);
    assert.equal(fs.readFileSync(path.join(dataDir, 'projects.json'), 'utf8'), '{"keep":true}');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});


test('keeps rollback artifacts when the filesystem prevents a complete secret rollback', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'edumotion-upd-rollback-'));
  try {
    const dataDir = path.join(root, 'edumotion-data');
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(path.join(dataDir, 'projects.json'), '{"version":1}', 'utf8');
    fs.writeFileSync(path.join(root, 'provider-keys.dpapi'), 'old-secret', 'utf8');
    const backup = createPreUpdateDataBackup(root, 'Rollback recovery fixture');

    fs.writeFileSync(path.join(dataDir, 'projects.json'), '{"version":2}', 'utf8');
    fs.rmSync(path.join(root, 'provider-keys.dpapi'));
    fs.mkdirSync(path.join(root, 'provider-keys.dpapi'));
    fs.writeFileSync(path.join(root, 'provider-keys.dpapi', 'unexpected'), 'directory-not-file');

    assert.throws(() => restorePreUpdateDataBackup(root, backup.id));
    assert.equal(fs.readFileSync(path.join(dataDir, 'projects.json'), 'utf8'), '{"version":2}');
    const rollbackArtifacts = fs.readdirSync(root).filter((name) => name.startsWith('.restore-rollback-'));
    assert.equal(rollbackArtifacts.length, 1);
    assert.ok(fs.existsSync(path.join(root, rollbackArtifacts[0], 'secrets')));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
