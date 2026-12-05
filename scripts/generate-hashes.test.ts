import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptPath = fileURLToPath(new URL('./generate-hashes.mjs', import.meta.url));

test('writes SHA256SUMS using GitHub-normalized release asset names', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'edumotion-hash-test-'));
  const releaseDir = path.join(tempRoot, 'release');
  const installerBytes = Buffer.from('test installer');
  const sourceBytes = Buffer.from('test source archive');

  try {
    fs.mkdirSync(releaseDir);
    fs.writeFileSync(path.join(releaseDir, 'EduMotion Studio Setup.exe'), installerBytes);
    fs.writeFileSync(path.join(releaseDir, 'EduMotion-Studio-v1.0.1-Source.zip'), sourceBytes);
    execFileSync(process.execPath, [scriptPath, '--require-installer'], {
      cwd: tempRoot,
      stdio: 'pipe',
    });

    const sums = fs.readFileSync(path.join(releaseDir, 'SHA256SUMS.txt'), 'utf8');
    assert.ok(
      sums.includes(
        `${crypto.createHash('sha256').update(installerBytes).digest('hex')}  EduMotion.Studio.Setup.exe`
      )
    );
    assert.ok(
      sums.includes(
        `${crypto.createHash('sha256').update(sourceBytes).digest('hex')}  EduMotion-Studio-v1.0.1-Source.zip`
      )
    );
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});
