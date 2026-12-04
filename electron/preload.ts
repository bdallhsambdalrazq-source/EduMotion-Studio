import { contextBridge, ipcRenderer } from 'electron';
import type { DesktopUpdateState, PreUpdateBackupInfo } from '../src/types/studio';

contextBridge.exposeInMainWorld('edumotionDesktop', {
  platform: process.platform,
  setGeminiApiKey: (apiKey: string) =>
    ipcRenderer.invoke('edumotion:set-gemini-key', apiKey) as Promise<{
      configured: boolean;
    }>,
  getGeminiKeyStatus: () =>
    ipcRenderer.invoke('edumotion:get-gemini-key-status') as Promise<{
      configured: boolean;
    }>,
  clearGeminiApiKey: () =>
    ipcRenderer.invoke('edumotion:clear-gemini-key') as Promise<{
      configured: boolean;
    }>,
  getProviderKeyStatus: () =>
    ipcRenderer.invoke('edumotion:provider-key-status') as Promise<{ configured: string[] }>,
  setProviderKey: (id: string, apiKey: string, secretKey?: string) =>
    ipcRenderer.invoke('edumotion:provider-set-key', id, apiKey, secretKey) as Promise<{ configured: string[] }>,
  clearProviderKey: (id: string) =>
    ipcRenderer.invoke('edumotion:provider-clear-key', id) as Promise<{ configured: string[] }>,
  getDataDirectory: () =>
    ipcRenderer.invoke('edumotion:get-data-dir') as Promise<string>,
  getUpdateState: () =>
    ipcRenderer.invoke('edumotion:get-update-state') as Promise<DesktopUpdateState>,
  checkForUpdates: () =>
    ipcRenderer.invoke('edumotion:check-updates') as Promise<DesktopUpdateState>,
  downloadUpdate: () =>
    ipcRenderer.invoke('edumotion:download-update') as Promise<DesktopUpdateState>,
  installUpdate: () =>
    ipcRenderer.invoke('edumotion:install-update') as Promise<{
      installing: boolean;
      backupId: string;
    }>,
  createPreUpdateBackup: (reason: string) =>
    ipcRenderer.invoke('edumotion:create-preupdate-backup', reason) as Promise<PreUpdateBackupInfo>,
  listPreUpdateBackups: () =>
    ipcRenderer.invoke('edumotion:list-preupdate-backups') as Promise<PreUpdateBackupInfo[]>,
  restorePreUpdateBackup: (backupId: string) =>
    ipcRenderer.invoke('edumotion:restore-preupdate-backup', backupId) as Promise<PreUpdateBackupInfo>,
  onUpdateEvent: (listener: (state: DesktopUpdateState) => void) => {
    const wrapped = (_event: unknown, state: unknown) => {
      listener(state as DesktopUpdateState);
    };
    ipcRenderer.on('edumotion:update-event', wrapped);
    return () => ipcRenderer.removeListener('edumotion:update-event', wrapped);
  },
});
