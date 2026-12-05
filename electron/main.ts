import { randomBytes } from 'node:crypto';
import { app, BrowserWindow, ipcMain, shell } from 'electron';
import updaterPkg from 'electron-updater';
import { spawn, type ChildProcess } from 'node:child_process';
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import type { DesktopUpdateState } from '../src/types/studio';
import { SCHEMA_VERSION, STUDIO_VERSION } from '../src/utils/studioLogic';
import {
  clearDesktopGeminiKey,
  loadDesktopGeminiKey,
  saveDesktopGeminiKey,
} from './secrets';
import {
  clearProviderKey,
  configuredProviderIds,
  isKeyProviderId,
  loadProviderKeys,
  saveProviderKey,
  type StoredKeyMap,
} from './providerKeys';
import {
  createPreUpdateDataBackup,
  listPreUpdateBackups,
  restorePreUpdateDataBackup,
  UpdaterStateTracker,
  resolveUpdateFeedUrl,
} from './updaterLogic';

const { autoUpdater } = updaterPkg;

let mainWindow: BrowserWindow | null = null;
let serverProcess: ChildProcess | null = null;
let activePort = 3000;

function readUpdateConfig(): string | null {
  try {
    return fs.readFileSync(path.join(app.getPath('userData'), 'update-config.json'), 'utf8');
  } catch {
    return null;
  }
}
function readPackagedUpdateConfig(): string | null {
  if (!app.isPackaged) return null;
  try {
    return fs.readFileSync(path.join(process.resourcesPath, 'app-update.yml'), 'utf8');
  } catch {
    return null;
  }
}
const updateFeedUrl = resolveUpdateFeedUrl(
  process.env,
  readUpdateConfig(),
  readPackagedUpdateConfig()
);
const updateTracker = new UpdaterStateTracker({
  supported: true,
  currentVersion: STUDIO_VERSION,
  schemaVersion: SCHEMA_VERSION,
  feedUrl: updateFeedUrl,
});

function assertTrustedIpcSender(event: unknown): void {
  const ipcEvent = event as {
    sender?: unknown;
    senderFrame?: { url?: string } | null;
  };
  const frameUrl = ipcEvent?.senderFrame?.url;
  let trustedOrigin = false;
  try {
    trustedOrigin = Boolean(frameUrl) && new URL(frameUrl as string).origin === `http://127.0.0.1:${activePort}`;
  } catch {
    trustedOrigin = false;
  }

  if (!mainWindow || ipcEvent?.sender !== mainWindow.webContents || !trustedOrigin) {
    throw new Error('تم رفض طلب IPC من مصدر غير موثوق.');
  }
}

function broadcastUpdateState(nextState: DesktopUpdateState) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('edumotion:update-event', nextState);
  }
}

function setupAutoUpdater() {
  try {
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = false;
    if (updateFeedUrl) {
      autoUpdater.setFeedURL({
        provider: 'generic',
        url: updateFeedUrl,
      });
    }

    autoUpdater.on('checking-for-update', () => {
      broadcastUpdateState(updateTracker.markChecking());
    });

    autoUpdater.on('update-available', (info: unknown) => {
      const rec = (info && typeof info === 'object' ? info : {}) as {
        version?: string;
        releaseDate?: string;
        releaseNotes?: string | Array<{ note?: string }>;
      };
      const notes =
        typeof rec.releaseNotes === 'string'
          ? rec.releaseNotes
          : Array.isArray(rec.releaseNotes)
          ? rec.releaseNotes.map((r) => r.note || '').filter(Boolean).join('\n')
          : null;
      broadcastUpdateState(
        updateTracker.markAvailable({
          version: rec.version || STUDIO_VERSION,
          releaseDate: rec.releaseDate ?? null,
          releaseNotes: notes,
        })
      );
    });

    autoUpdater.on('update-not-available', () => {
      broadcastUpdateState(updateTracker.markNotAvailable());
    });

    autoUpdater.on('download-progress', (progress: unknown) => {
      const p = (progress && typeof progress === 'object' ? progress : {}) as {
        percent?: number;
        transferred?: number;
        total?: number;
      };
      broadcastUpdateState(
        updateTracker.markDownloading({
          percent: p.percent ?? 0,
          transferred: p.transferred ?? 0,
          total: p.total ?? 0,
        })
      );
    });

    autoUpdater.on('update-downloaded', (info: unknown) => {
      const rec = (info && typeof info === 'object' ? info : {}) as { version?: string };
      broadcastUpdateState(updateTracker.markDownloaded(rec.version));
    });

    autoUpdater.on('error', (err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err || 'Update check error');
      broadcastUpdateState(updateTracker.markError(msg));
    });
  } catch (err) {
    console.warn('[EduMotion Updater] Failed to initialize autoUpdater:', err);
  }
}

function findFreePort(preferred: number): Promise<number> {
  return new Promise((resolve) => {
    const tester = net.createServer();
    tester.once('error', () => {
      const randomServer = net.createServer();
      randomServer.listen(0, '127.0.0.1', () => {
        const address = randomServer.address();
        const freePort =
          address && typeof address === 'object' ? address.port : preferred + 1;
        randomServer.close(() => resolve(freePort));
      });
    });
    tester.listen(preferred, '127.0.0.1', () => {
      tester.close(() => resolve(preferred));
    });
  });
}

async function waitForServerReady(port: number, timeoutMs = 15000): Promise<void> {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/storage/status`);
      if (res.ok || res.status === 422) {
        return;
      }
    } catch {
      // Wait and retry
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('انتهت مهلة تشغيل الخادم المحلي لتطبيق EduMotion Studio.');
}

function stopLocalServer() {
  if (serverProcess && !serverProcess.killed) {
    serverProcess.kill();
    serverProcess = null;
  }
}

// رمز عشوائي لكل تشغيل: يسمح لهذه العملية فقط بدفع المفاتيح إلى الخادم المحلي.
const internalToken = randomBytes(32).toString('hex');

function collectProviderKeys(): StoredKeyMap {
  const keys = loadProviderKeys(app.getPath('userData'));
  // ترحيل: مفتاح Gemini القديم المخزن في ملف مستقل يبقى صالحًا.
  if (!keys.gemini) {
    const legacy = loadDesktopGeminiKey(app.getPath('userData'));
    if (legacy) keys.gemini = { apiKey: legacy };
  }
  return keys;
}

async function pushProviderKeysToServer(port: number): Promise<void> {
  const res = await fetch(`http://127.0.0.1:${port}/internal/provider-keys`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: `http://127.0.0.1:${port}`,
      'x-edumotion-internal-token': internalToken,
    },
    body: JSON.stringify({ keys: collectProviderKeys() }),
  });
  if (!res.ok) {
    throw new Error(`تعذر تمرير مفاتيح المزودين إلى الخادم المحلي (${res.status}).`);
  }
}

async function startLocalServer(port: number): Promise<void> {
  stopLocalServer();
  const userDataDir = path.join(app.getPath('userData'), 'edumotion-data');
  const dpapiKey = loadDesktopGeminiKey(app.getPath('userData'));
  const appRoot = app.isPackaged ? path.resolve(__dirname, '..') : process.cwd();
  const serverWorkingDirectory = app.isPackaged ? process.resourcesPath : appRoot;
  const distDir = path.join(appRoot, 'dist');
  const serverEntry = path.join(appRoot, 'dist-electron', 'server.mjs');

  const env: NodeJS.ProcessEnv = {
    ...process.env,
    ELECTRON_RUN_AS_NODE: '1',
    NODE_ENV: 'production',
    PORT: String(port),
    HOST: '127.0.0.1',
    EDUMOTION_DATA_DIR: userDataDir,
    EDUMOTION_DIST_DIR: distDir,
    EDUMOTION_PROJECT_ROOT: appRoot,
    EDUMOTION_INTERNAL_TOKEN: internalToken,
  };

  if (dpapiKey) {
    env.GEMINI_API_KEY = dpapiKey;
  }

  serverProcess = spawn(process.execPath, [serverEntry], {
    cwd: serverWorkingDirectory,
    env,
    stdio: 'pipe',
  });

  const serverStartError = new Promise<never>((_resolve, reject) => {
    serverProcess?.once('error', reject);
  });

  serverProcess.on('exit', (code: number | null) => {
    if (code !== 0 && code !== null) {
      console.error(`[EduMotion Desktop] Local server exited with code ${code}`);
    }
  });

  await Promise.race([waitForServerReady(port), serverStartError]);
  await pushProviderKeysToServer(port);
}

async function createMainWindow() {
  activePort = await findFreePort(3000);
  await startLocalServer(activePort);

  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    title: 'EduMotion Studio',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      shell.openExternal(url).catch(() => {});
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, navigationUrl) => {
    let allowed = false;
    try {
      allowed = new URL(navigationUrl).origin === `http://127.0.0.1:${activePort}`;
    } catch {
      allowed = false;
    }
    if (!allowed) {
      event.preventDefault();
      if (navigationUrl.startsWith('https://') || navigationUrl.startsWith('http://')) {
        shell.openExternal(navigationUrl).catch(() => {});
      }
    }
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  await mainWindow.loadURL(`http://127.0.0.1:${activePort}`);
}

ipcMain.handle('edumotion:set-gemini-key', async (event, apiKey: unknown) => {
  assertTrustedIpcSender(event);
  if (typeof apiKey !== 'string') {
    throw new Error('صيغة المفتاح غير صالحة.');
  }
  saveDesktopGeminiKey(app.getPath('userData'), apiKey);
  await startLocalServer(activePort);
  if (mainWindow && !mainWindow.isDestroyed()) {
    await mainWindow.loadURL(`http://127.0.0.1:${activePort}`);
  }
  return { configured: true };
});

ipcMain.handle('edumotion:get-gemini-key-status', (event) => {
  assertTrustedIpcSender(event);
  const key = loadDesktopGeminiKey(app.getPath('userData')) || process.env.GEMINI_API_KEY;
  return { configured: Boolean(key) };
});

ipcMain.handle('edumotion:clear-gemini-key', async (event) => {
  assertTrustedIpcSender(event);
  clearDesktopGeminiKey(app.getPath('userData'));
  await startLocalServer(activePort);
  return { configured: Boolean(process.env.GEMINI_API_KEY) };
});

ipcMain.handle('edumotion:provider-key-status', (event) => {
  assertTrustedIpcSender(event);
  return { configured: configuredProviderIds(collectProviderKeys()) };
});

ipcMain.handle('edumotion:provider-set-key', async (event, id: unknown, apiKey: unknown, secretKey: unknown) => {
  assertTrustedIpcSender(event);
  if (!isKeyProviderId(id)) throw new Error('مزود غير معروف.');
  if (typeof apiKey !== 'string') throw new Error('مفتاح API غير صالح.');
  if (secretKey !== undefined && secretKey !== null && typeof secretKey !== 'string') {
    throw new Error('المفتاح السري غير صالح.');
  }
  saveProviderKey(app.getPath('userData'), id, { apiKey, secretKey: (secretKey as string | undefined) || undefined });
  await pushProviderKeysToServer(activePort);
  return { configured: configuredProviderIds(collectProviderKeys()) };
});

ipcMain.handle('edumotion:provider-clear-key', async (event, id: unknown) => {
  assertTrustedIpcSender(event);
  if (!isKeyProviderId(id)) throw new Error('مزود غير معروف.');
  clearProviderKey(app.getPath('userData'), id);
  if (id === 'gemini') clearDesktopGeminiKey(app.getPath('userData'));
  await pushProviderKeysToServer(activePort);
  return { configured: configuredProviderIds(collectProviderKeys()) };
});

ipcMain.handle('edumotion:get-data-dir', (event) => {
  assertTrustedIpcSender(event);
  return path.join(app.getPath('userData'), 'edumotion-data');
});

// Auto-update & Pre-update data backup / rollback IPC handlers
ipcMain.handle('edumotion:get-update-state', (event) => {
  assertTrustedIpcSender(event);
  return updateTracker.getState();
});

ipcMain.handle('edumotion:check-updates', async (event) => {
  assertTrustedIpcSender(event);
  if (!app.isPackaged) {
    const state = updateTracker.markError(
      'فحص التحديثات التلقائي يتطلب النسخة المثبتة من Windows EXE وخادم التحديثات المنشور.'
    );
    broadcastUpdateState(state);
    return state;
  }
  if (!updateFeedUrl) {
    const state = updateTracker.markError(
      'لم يُضبط خادم تحديثات بعد. اضبط EDUMOTION_UPDATE_URL أو أنشئ update-config.json (رابط HTTPS) في مجلد بيانات التطبيق.'
    );
    broadcastUpdateState(state);
    return state;
  }
  broadcastUpdateState(updateTracker.markChecking());
  try {
    await autoUpdater.checkForUpdates();
    return updateTracker.getState();
  } catch (err) {
    const state = updateTracker.markError(
      err instanceof Error ? err.message : 'فشل الاتصال بخادم التحديثات.'
    );
    broadcastUpdateState(state);
    return state;
  }
});

ipcMain.handle('edumotion:download-update', async (event) => {
  assertTrustedIpcSender(event);
  if (!app.isPackaged) {
    throw new Error('تنزيل التحديثات متاح في النسخة المثبتة من التطبيق فقط.');
  }
  await autoUpdater.downloadUpdate();
  return updateTracker.getState();
});

ipcMain.handle('edumotion:install-update', (event) => {
  assertTrustedIpcSender(event);
  const current = updateTracker.getState();
  const backup = createPreUpdateDataBackup(
    app.getPath('userData'),
    `before-install-${current.availableVersion || 'next'}`
  );
  broadcastUpdateState(updateTracker.markBackupCreated(backup.id));
  autoUpdater.quitAndInstall(false, true);
  return { installing: true, backupId: backup.id };
});

ipcMain.handle('edumotion:create-preupdate-backup', (event, reason: unknown) => {
  assertTrustedIpcSender(event);
  const label = typeof reason === 'string' && reason.trim() ? reason.trim() : 'Manual Pre-Update Backup';
  const backup = createPreUpdateDataBackup(app.getPath('userData'), label);
  broadcastUpdateState(updateTracker.markBackupCreated(backup.id));
  return backup;
});

ipcMain.handle('edumotion:list-preupdate-backups', (event) => {
  assertTrustedIpcSender(event);
  return listPreUpdateBackups(app.getPath('userData'));
});

ipcMain.handle('edumotion:restore-preupdate-backup', async (event, backupId: unknown) => {
  assertTrustedIpcSender(event);
  if (typeof backupId !== 'string') {
    throw new Error('معرّف النسخة الاحتياطية غير صالح.');
  }
  const restored = restorePreUpdateDataBackup(app.getPath('userData'), backupId);
  await startLocalServer(activePort);
  if (mainWindow && !mainWindow.isDestroyed()) {
    await mainWindow.loadURL(`http://127.0.0.1:${activePort}`);
  }
  broadcastUpdateState(
    updateTracker.markRolledBack(restored.id, 'تمت استعادة نسخة البيانات الاحتياطية بنجاح.')
  );
  return restored;
});

app.whenReady().then(() => {
  setupAutoUpdater();
  createMainWindow().catch((err) => {
    console.error('[EduMotion Desktop] Failed to launch:', err);
    stopLocalServer();
    app.quit();
  });
  if (app.isPackaged) {
    setTimeout(() => {
      if (!updateFeedUrl) return;
      autoUpdater.checkForUpdates().catch((err: unknown) => {
        const message = err instanceof Error ? err.message : 'فشل فحص التحديثات تلقائيًا.';
        broadcastUpdateState(updateTracker.markError(message));
      });
    }, 5000);
  }
});

app.on('window-all-closed', () => {
  stopLocalServer();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  stopLocalServer();
});
