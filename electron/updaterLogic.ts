import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  CompatibilityValidationResult,
  DesktopUpdateState,
  PreUpdateBackupInfo,
} from '../src/types/studio';
import { SCHEMA_VERSION, STUDIO_VERSION } from '../src/utils/studioLogic';

/** ملفات الأسرار المشفّرة (DPAPI) التي تُنسخ مع بيانات المستخدم قبل كل تحديث. */
const SECRET_FILE_NAMES = ['gemini-api-key.dpapi', 'provider-keys.dpapi', 'update-config.json'];

export function compareSemver(a: string, b: string): number {
  const cleanA = a.replace(/^v/i, '').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  const cleanB = b.replace(/^v/i, '').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(cleanA.length, cleanB.length, 3);
  for (let i = 0; i < len; i += 1) {
    const va = cleanA[i] ?? 0;
    const vb = cleanB[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export function isUpdateCompatible(opts: {
  currentVersion: string;
  candidateVersion: string;
  minCompatibleVersion?: string;
  platform?: NodeJS.Platform | string;
}): CompatibilityValidationResult {
  const { currentVersion, candidateVersion, minCompatibleVersion, platform } = opts;

  if (platform && platform !== 'win32' && platform !== 'linux') {
    return {
      compatible: false,
      reason: `Unsupported target platform for Windows NSIS update: ${platform}`,
      requiresMigration: false,
    };
  }

  if (!/^\d+\.\d+\.\d+/.test(candidateVersion.replace(/^v/i, ''))) {
    return {
      compatible: false,
      reason: `Malformed candidate version "${candidateVersion}"`,
      requiresMigration: false,
    };
  }

  if (compareSemver(candidateVersion, currentVersion) <= 0) {
    return {
      compatible: false,
      reason: `Candidate version ${candidateVersion} is not newer than installed ${currentVersion}`,
      requiresMigration: false,
    };
  }

  if (minCompatibleVersion && compareSemver(currentVersion, minCompatibleVersion) < 0) {
    return {
      compatible: false,
      reason: `Installed version ${currentVersion} is older than minimum direct-upgrade requirement ${minCompatibleVersion}`,
      requiresMigration: false,
    };
  }

  return {
    compatible: true,
    reason: 'Compatible incremental upgrade',
    requiresMigration: true,
  };
}

/**
 * Verifies SHA-512 checksum against either base64 (electron-updater standard latest.yml)
 * or hex digest using timing-safe comparison.
 */
export function verifyBufferSha512(buffer: Buffer | Uint8Array, expectedDigest: string): boolean {
  const cleaned = expectedDigest.trim();
  if (!cleaned) return false;

  const hash = crypto.createHash('sha512').update(buffer);
  const computedBase64 = hash.digest('base64');
  const computedHex = Buffer.from(computedBase64, 'base64').toString('hex');

  const expectedBuf = Buffer.from(cleaned, 'utf8');
  const base64Buf = Buffer.from(computedBase64, 'utf8');
  const hexBuf = Buffer.from(computedHex, 'utf8');

  if (expectedBuf.length === base64Buf.length && crypto.timingSafeEqual(expectedBuf, base64Buf)) {
    return true;
  }
  if (
    expectedBuf.length === hexBuf.length &&
    crypto.timingSafeEqual(Buffer.from(cleaned.toLowerCase(), 'utf8'), hexBuf)
  ) {
    return true;
  }
  return false;
}

export interface ParsedReleaseManifest {
  version: string;
  sha512: string;
  path: string;
  minAppVersion?: string;
}

export function validateReleaseManifest(opts: {
  manifest: Partial<ParsedReleaseManifest>;
  currentVersion: string;
}): { valid: boolean; reason?: string } {
  const { manifest, currentVersion } = opts;
  if (!manifest.version || !manifest.path) {
    return { valid: false, reason: 'Release manifest is missing version or installer artifact path' };
  }
  if (!manifest.sha512 || manifest.sha512.trim().length < 32) {
    return { valid: false, reason: 'Release manifest is missing valid SHA-512 checksum' };
  }
  const compat = isUpdateCompatible({
    currentVersion,
    candidateVersion: manifest.version,
    minCompatibleVersion: manifest.minAppVersion,
  });
  if (!compat.compatible) {
    return { valid: false, reason: compat.reason };
  }
  return { valid: true };
}

function getBackupStats(dirPath: string): { fileCount: number; totalBytes: number } {
  if (!fs.existsSync(dirPath)) return { fileCount: 0, totalBytes: 0 };
  let fileCount = 0;
  let totalBytes = 0;
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        fileCount += 1;
        totalBytes += fs.statSync(full).size;
      }
    }
  };
  walk(dirPath);
  return { fileCount, totalBytes };
}

/**
 * Creates a full pre-update snapshot of `edumotion-data` and DPAPI secret file
 * inside `userDataRoot/backups/<id>` cleanly separated from Program Files binaries.
 */
export function createPreUpdateDataBackup(
  userDataRoot: string,
  reason: string
): PreUpdateBackupInfo {
  const resolvedRoot = path.resolve(userDataRoot);
  const dataDir = path.join(resolvedRoot, 'edumotion-data');
  const backupsDir = path.join(resolvedRoot, 'backups');
  fs.mkdirSync(backupsDir, { recursive: true });

  const id = `bkp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const targetDir = path.join(backupsDir, id);
  const targetDataDir = path.join(targetDir, 'edumotion-data');
  fs.mkdirSync(targetDir, { recursive: true });

  if (fs.existsSync(dataDir)) {
    fs.cpSync(dataDir, targetDataDir, { recursive: true, force: true });
  } else {
    fs.mkdirSync(targetDataDir, { recursive: true });
  }

  let hasSecretsSnapshot = false;
  for (const secretName of SECRET_FILE_NAMES) {
    const secretSrc = path.join(resolvedRoot, secretName);
    if (fs.existsSync(secretSrc)) {
      fs.copyFileSync(secretSrc, path.join(targetDir, secretName));
      hasSecretsSnapshot = true;
    }
  }

  const stats = getBackupStats(targetDataDir);
  const info: PreUpdateBackupInfo = {
    id,
    createdAt: new Date().toISOString(),
    reason: reason.trim().slice(0, 140) || 'Pre-update snapshot',
    appVersion: STUDIO_VERSION,
    schemaVersion: SCHEMA_VERSION,
    fileCount: stats.fileCount,
    totalBytes: stats.totalBytes,
    hasSecretsSnapshot,
    path: targetDir,
  };

  fs.writeFileSync(path.join(targetDir, 'manifest.json'), JSON.stringify(info, null, 2), 'utf8');

  // Keep latest 10 backups
  const all = listPreUpdateBackups(resolvedRoot);
  for (const stale of all.slice(10)) {
    try {
      fs.rmSync(stale.path, { recursive: true, force: true });
    } catch {
      // ignore pruning error
    }
  }

  return info;
}

export function listPreUpdateBackups(userDataRoot: string): PreUpdateBackupInfo[] {
  const backupsDir = path.join(path.resolve(userDataRoot), 'backups');
  if (!fs.existsSync(backupsDir)) return [];

  const results: PreUpdateBackupInfo[] = [];
  for (const entry of fs.readdirSync(backupsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const manifestPath = path.join(backupsDir, entry.name, 'manifest.json');
    if (!fs.existsSync(manifestPath)) continue;
    try {
      const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as PreUpdateBackupInfo;
      if (parsed && parsed.id) {
        results.push(parsed);
      }
    } catch {
      // skip invalid manifest
    }
  }

  return results.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export function restorePreUpdateDataBackup(
  userDataRoot: string,
  backupId: string
): PreUpdateBackupInfo {
  if (!/^[a-zA-Z0-9_-]{3,80}$/.test(backupId)) {
    throw new Error('Invalid backup identifier');
  }

  const resolvedRoot = path.resolve(userDataRoot);
  const backupDir = path.join(resolvedRoot, 'backups', backupId);
  const manifestPath = path.join(backupDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) throw new Error('Pre-update backup not found');

  let info: PreUpdateBackupInfo;
  try {
    info = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as PreUpdateBackupInfo;
  } catch {
    throw new Error('Pre-update backup manifest is invalid JSON');
  }
  if (!info || typeof info !== 'object' || info.id !== backupId) {
    throw new Error('Pre-update backup manifest does not match the requested backup');
  }

  const backupDataDir = path.join(backupDir, 'edumotion-data');
  if (!fs.existsSync(backupDataDir) || !fs.statSync(backupDataDir).isDirectory()) {
    throw new Error('Pre-update backup data folder is missing');
  }

  const liveDataDir = path.join(resolvedRoot, 'edumotion-data');
  const transactionId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const stagingRoot = path.join(resolvedRoot, `.restore-staging-${transactionId}`);
  const rollbackRoot = path.join(resolvedRoot, `.restore-rollback-${transactionId}`);
  const stagedDataDir = path.join(stagingRoot, 'edumotion-data');
  const stagedSecretsDir = path.join(stagingRoot, 'secrets');
  const rollbackDataDir = path.join(rollbackRoot, 'edumotion-data');
  const rollbackSecretsDir = path.join(rollbackRoot, 'secrets');
  fs.mkdirSync(stagedSecretsDir, { recursive: true });
  fs.mkdirSync(rollbackSecretsDir, { recursive: true });

  const secretExistedBefore = new Map<string, boolean>();
  const secretExistsInBackup = new Map<string, boolean>();
  let oldDataMoved = false;
  let newDataInstalled = false;

  try {
    // Stage and validate every backup input before touching the live user data.
    fs.cpSync(backupDataDir, stagedDataDir, { recursive: true, force: true, errorOnExist: true });
    for (const secretName of SECRET_FILE_NAMES) {
      const backupSecret = path.join(backupDir, secretName);
      const liveSecret = path.join(resolvedRoot, secretName);
      const stagedSecret = path.join(stagedSecretsDir, secretName);
      const rollbackSecret = path.join(rollbackSecretsDir, secretName);
      const hasBackupSecret = fs.existsSync(backupSecret) && fs.statSync(backupSecret).isFile();
      const hadLiveSecret = fs.existsSync(liveSecret) && fs.statSync(liveSecret).isFile();
      secretExistsInBackup.set(secretName, hasBackupSecret);
      secretExistedBefore.set(secretName, hadLiveSecret);
      if (hasBackupSecret) fs.copyFileSync(backupSecret, stagedSecret);
      if (hadLiveSecret) fs.copyFileSync(liveSecret, rollbackSecret);
    }

    if (fs.existsSync(liveDataDir)) {
      fs.renameSync(liveDataDir, rollbackDataDir);
      oldDataMoved = true;
    }
    fs.renameSync(stagedDataDir, liveDataDir);
    newDataInstalled = true;

    // Restore the exact secret state captured in the snapshot. Secrets added later
    // are removed when they were not present in the selected backup.
    for (const secretName of SECRET_FILE_NAMES) {
      const target = path.join(resolvedRoot, secretName);
      const staged = path.join(stagedSecretsDir, secretName);
      if (secretExistsInBackup.get(secretName)) {
        const replacement = `${target}.restore-${transactionId}`;
        fs.copyFileSync(staged, replacement);
        fs.rmSync(target, { force: true });
        fs.renameSync(replacement, target);
      } else if (fs.existsSync(target)) {
        fs.rmSync(target, { force: true });
      }
    }

    fs.rmSync(rollbackRoot, { recursive: true, force: true });
    fs.rmSync(stagingRoot, { recursive: true, force: true });
    return info;
  } catch (error) {
    // Roll back both the data folder and every secret if any part of the swap fails.
    let rollbackCompleted = false;
    try {
      if (newDataInstalled && fs.existsSync(liveDataDir)) {
        fs.rmSync(liveDataDir, { recursive: true, force: true });
      }
      if (oldDataMoved && fs.existsSync(rollbackDataDir)) {
        fs.renameSync(rollbackDataDir, liveDataDir);
      }
      for (const secretName of SECRET_FILE_NAMES) {
        const target = path.join(resolvedRoot, secretName);
        const rollbackSecret = path.join(rollbackSecretsDir, secretName);
        if (secretExistedBefore.get(secretName) && fs.existsSync(rollbackSecret)) {
          const replacement = `${target}.rollback-${transactionId}`;
          fs.copyFileSync(rollbackSecret, replacement);
          fs.rmSync(target, { force: true });
          fs.renameSync(replacement, target);
        } else if (secretExistedBefore.has(secretName) && fs.existsSync(target)) {
          fs.rmSync(target, { force: true });
        }
      }
      rollbackCompleted = true;
    } catch {
      // Preserve the original failure; rollback artifacts are intentionally retained
      // for manual recovery if the filesystem itself prevents rollback.
    }
    if (rollbackCompleted) {
      try { fs.rmSync(rollbackRoot, { recursive: true, force: true }); } catch { /* best effort */ }
    }
    throw error;
  } finally {
    try { fs.rmSync(stagingRoot, { recursive: true, force: true }); } catch { /* best effort */ }
  }
}

export class UpdaterStateTracker {
  private state: DesktopUpdateState;

  constructor(opts: {
    supported: boolean;
    currentVersion?: string;
    schemaVersion?: number;
    feedUrl?: string;
  }) {
    this.state = {
      supported: opts.supported,
      status: 'idle',
      currentVersion: opts.currentVersion || STUDIO_VERSION,
      schemaVersion: opts.schemaVersion ?? SCHEMA_VERSION,
      availableVersion: null,
      releaseDate: null,
      releaseNotes: null,
      downloadPercent: 0,
      transferredBytes: 0,
      totalBytes: 0,
      feedUrl: opts.feedUrl || '',
      lastCheckedAt: null,
      errorMessage: null,
      lastBackupId: null,
    };
  }

  getState(): DesktopUpdateState {
    return { ...this.state };
  }

  markChecking(): DesktopUpdateState {
    this.state = {
      ...this.state,
      status: 'checking',
      errorMessage: null,
      lastCheckedAt: new Date().toISOString(),
    };
    return this.getState();
  }

  markAvailable(info: {
    version: string;
    releaseDate?: string | null;
    releaseNotes?: string | null;
  }): DesktopUpdateState {
    const compat = isUpdateCompatible({
      currentVersion: this.state.currentVersion,
      candidateVersion: info.version,
    });
    if (!compat.compatible) {
      return this.markError(compat.reason);
    }
    this.state = {
      ...this.state,
      status: 'available',
      availableVersion: info.version,
      releaseDate: info.releaseDate ?? null,
      releaseNotes: info.releaseNotes ?? null,
      downloadPercent: 0,
      errorMessage: null,
    };
    return this.getState();
  }

  markNotAvailable(): DesktopUpdateState {
    this.state = {
      ...this.state,
      status: 'not-available',
      availableVersion: null,
      downloadPercent: 0,
      errorMessage: null,
    };
    return this.getState();
  }

  markDownloading(progress: { percent: number; transferred: number; total: number }): DesktopUpdateState {
    this.state = {
      ...this.state,
      status: 'downloading',
      downloadPercent: Math.max(0, Math.min(100, Math.round(progress.percent))),
      transferredBytes: progress.transferred,
      totalBytes: progress.total,
      errorMessage: null,
    };
    return this.getState();
  }

  markDownloaded(version?: string): DesktopUpdateState {
    this.state = {
      ...this.state,
      status: 'downloaded',
      availableVersion: version || this.state.availableVersion,
      downloadPercent: 100,
      errorMessage: null,
    };
    return this.getState();
  }

  markBackupCreated(backupId: string): DesktopUpdateState {
    this.state = {
      ...this.state,
      lastBackupId: backupId,
    };
    return this.getState();
  }

  markError(reason: string): DesktopUpdateState {
    this.state = {
      ...this.state,
      status: 'error',
      errorMessage: reason,
    };
    return this.getState();
  }

  markRolledBack(backupId: string, reason?: string): DesktopUpdateState {
    this.state = {
      ...this.state,
      status: 'rolled-back',
      lastBackupId: backupId,
      errorMessage: reason ?? null,
    };
    return this.getState();
  }
}


/** يقبل رابط تحديث HTTPS صالحًا فقط؛ وإلا يعيد سلسلة فارغة (التحديث معطّل). */
export function normalizeFeedUrl(value: unknown): string {
  if (typeof value !== 'string') return '';
  try {
    const u = new URL(value.trim());
    if (u.protocol !== 'https:' || !u.hostname || u.username || u.password) return '';
    return u.toString().replace(/\/+$/, '');
  } catch {
    return '';
  }
}

/** الأولوية: متغير البيئة ثم ملف update-config.json في مجلد بيانات المستخدم. */
export function resolveUpdateFeedUrl(
  env: Record<string, string | undefined>,
  configJson: string | null,
  packagedConfigYaml: string | null = null
): string {
  const fromEnv = normalizeFeedUrl(env.EDUMOTION_UPDATE_URL);
  if (fromEnv) return fromEnv;
  if (configJson) {
    try {
      const fromUserConfig = normalizeFeedUrl(JSON.parse(configJson)?.feedUrl);
      if (fromUserConfig) return fromUserConfig;
    } catch {
      // Fall through to the packaged electron-builder configuration.
    }
  }
  const packagedUrl = packagedConfigYaml?.match(/^url:\s*(?:"([^"]+)"|'([^']+)'|([^\s#]+))\s*(?:#.*)?$/im);
  return normalizeFeedUrl(packagedUrl?.[1] ?? packagedUrl?.[2] ?? packagedUrl?.[3]);
}
