import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const root = process.cwd();
const requiredArtifacts = [
  'dist/index.html',
  'dist-electron/main.cjs',
  'dist-electron/preload.cjs',
  'dist-electron/server.mjs',
];

for (const rel of requiredArtifacts) {
  const full = path.join(root, rel);
  if (!fs.existsSync(full) || fs.statSync(full).size === 0) {
    console.error(`SMOKE FAIL: Missing or empty build artifact: ${rel}`);
    process.exit(1);
  }
}
console.log('SMOKE PASS: All desktop build artifacts exist and are non-empty.');

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
    srv.on('error', reject);
  });
}

function getWithHostHeader(url, host) {
  const target = new URL(url);
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: target.hostname,
      port: target.port,
      path: target.pathname,
      headers: { Host: host },
    }, (res) => {
      res.resume();
      resolve(res.statusCode);
    });
    req.on('error', reject);
    req.end();
  });
}

async function waitForServer(baseUrl, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/api/projects`);
      if (res.ok) return;
    } catch {
      // retry until ready
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for built server at ${baseUrl}`);
}

const tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'edumotion-smoke-'));
const port = await getFreePort();
const baseUrl = `http://127.0.0.1:${port}`;

const child = spawn(process.execPath, [path.join(root, 'dist-electron/server.mjs')], {
  env: {
    ...process.env,
    NODE_ENV: 'production',
    HOST: '127.0.0.1',
    PORT: String(port),
    EDUMOTION_DATA_DIR: tmpDataDir,
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let stderrLog = '';
child.stderr.on('data', (d) => {
  stderrLog += d.toString();
});

try {
  await waitForServer(baseUrl);
  console.log(`SMOKE PASS: Built server responded on ${baseUrl}`);

  assert.equal(await getWithHostHeader(`${baseUrl}/api/projects`, `attacker.example:${port}`), 403);

  const originlessWriteRes = await fetch(`${baseUrl}/api/projects`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Untrusted Request' }),
  });
  assert.equal(originlessWriteRes.status, 403);
  console.log('SMOKE PASS: Loopback API rejects hostile Host headers and originless writes.');

  const listRes = await fetch(`${baseUrl}/api/projects`);
  assert.equal(listRes.status, 200);
  const listJson = await listRes.json();
  assert.ok(Array.isArray(listJson.projects));

  const createRes = await fetch(`${baseUrl}/api/projects`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: baseUrl },
    body: JSON.stringify({ title: 'Smoke Test Course', description: 'Post-build verification' }),
  });
  assert.equal(createRes.status, 201);
  const created = await createRes.json();
  const projectId = created.project?.id;
  assert.ok(projectId, 'Expected created project id');

  const snapRes = await fetch(`${baseUrl}/api/projects/${encodeURIComponent(projectId)}/snapshots`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: baseUrl },
    body: JSON.stringify({ label: 'Smoke Snapshot' }),
  });
  assert.equal(snapRes.status, 201);

  const diagRes = await fetch(`${baseUrl}/api/diagnostics`);
  assert.equal(diagRes.status, 200);
  const diag = await diagRes.json();
  assert.ok(Array.isArray(diag.issues));

  const libRes = await fetch(`${baseUrl}/api/library/assets`);
  assert.equal(libRes.status, 200);

  console.log('SMOKE PASS: Projects, snapshots, diagnostics, and asset library APIs verified.');
} catch (err) {
  console.error('SMOKE FAIL:', err);
  if (stderrLog) console.error('Server stderr:\n', stderrLog);
  process.exitCode = 1;
} finally {
  child.kill('SIGTERM');
  fs.rmSync(tmpDataDir, { recursive: true, force: true });
}
