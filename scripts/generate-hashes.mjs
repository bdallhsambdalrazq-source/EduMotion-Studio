import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const requireInstaller = process.argv.includes('--require-installer');
const releaseDir = path.resolve(process.cwd(), 'release');

if (!fs.existsSync(releaseDir)) {
  console.error('ERROR: release/ directory does not exist.');
  process.exit(1);
}

const files = fs
  .readdirSync(releaseDir)
  .filter((name) => /\.(exe|msi|zip|AppImage|dmg|deb)$/i.test(name))
  .sort();

if (files.length === 0) {
  console.error('ERROR: No release binaries or archives found in release/.');
  process.exit(1);
}

if (requireInstaller && !files.some((name) => /Setup.*\.exe$/i.test(name))) {
  console.error('ERROR: Expected Windows Setup.exe installer in release/, but none was found.');
  process.exit(1);
}

const expectedHashes = new Map();
const lines = files.map((name) => {
  const full = path.join(releaseDir, name);
  const hash = crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex');
  expectedHashes.set(name, hash);
  return `${hash}  ${name}`;
});

const outPath = path.join(releaseDir, 'SHA256SUMS.txt');
fs.writeFileSync(outPath, `${lines.join('\n')}\n`, 'utf8');

// Read back and verify every entry in SHA256SUMS.txt matches disk bytes
const writtenLines = fs.readFileSync(outPath, 'utf8').trim().split(/\r?\n/).filter(Boolean);
if (writtenLines.length !== files.length) {
  console.error('ERROR: SHA256SUMS.txt entry count mismatch.');
  process.exit(1);
}

for (const line of writtenLines) {
  const match = line.match(/^([a-f0-9]{64})  (.+)$/);
  if (!match) {
    console.error(`ERROR: Invalid SHA256SUMS.txt line: ${line}`);
    process.exit(1);
  }
  const [, recordedHash, fileName] = match;
  const actualHash = crypto
    .createHash('sha256')
    .update(fs.readFileSync(path.join(releaseDir, fileName)))
    .digest('hex');
  if (recordedHash !== actualHash || expectedHashes.get(fileName) !== actualHash) {
    console.error(`ERROR: SHA-256 verification failed for ${fileName}`);
    process.exit(1);
  }
  console.log(`VERIFIED  ${fileName}  ${actualHash}`);
}

console.log(`Successfully wrote and verified ${writtenLines.length} checksum(s) in ${outPath}`);
