"use strict";

// electron/preload.ts
var import_electron = require("electron");
import_electron.contextBridge.exposeInMainWorld("edumotionDesktop", {
  platform: process.platform,
  setGeminiApiKey: (apiKey) => import_electron.ipcRenderer.invoke("edumotion:set-gemini-key", apiKey),
  getGeminiKeyStatus: () => import_electron.ipcRenderer.invoke("edumotion:get-gemini-key-status"),
  clearGeminiApiKey: () => import_electron.ipcRenderer.invoke("edumotion:clear-gemini-key"),
  getProviderKeyStatus: () => import_electron.ipcRenderer.invoke("edumotion:provider-key-status"),
  setProviderKey: (id, apiKey, secretKey) => import_electron.ipcRenderer.invoke("edumotion:provider-set-key", id, apiKey, secretKey),
  clearProviderKey: (id) => import_electron.ipcRenderer.invoke("edumotion:provider-clear-key", id),
  getDataDirectory: () => import_electron.ipcRenderer.invoke("edumotion:get-data-dir"),
  getUpdateState: () => import_electron.ipcRenderer.invoke("edumotion:get-update-state"),
  checkForUpdates: () => import_electron.ipcRenderer.invoke("edumotion:check-updates"),
  downloadUpdate: () => import_electron.ipcRenderer.invoke("edumotion:download-update"),
  installUpdate: () => import_electron.ipcRenderer.invoke("edumotion:install-update"),
  createPreUpdateBackup: (reason) => import_electron.ipcRenderer.invoke("edumotion:create-preupdate-backup", reason),
  listPreUpdateBackups: () => import_electron.ipcRenderer.invoke("edumotion:list-preupdate-backups"),
  restorePreUpdateBackup: (backupId) => import_electron.ipcRenderer.invoke("edumotion:restore-preupdate-backup", backupId),
  onUpdateEvent: (listener) => {
    const wrapped = (_event, state) => {
      listener(state);
    };
    import_electron.ipcRenderer.on("edumotion:update-event", wrapped);
    return () => import_electron.ipcRenderer.removeListener("edumotion:update-event", wrapped);
  }
});
