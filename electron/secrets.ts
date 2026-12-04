import fs from 'node:fs';
import path from 'node:path';
import { safeStorage } from 'electron';

const SECRET_FILE_NAME = 'gemini-api-key.dpapi';

function getSecretFilePath(userDataDir: string): string {
  return path.join(userDataDir, SECRET_FILE_NAME);
}

/**
 * Stores the Gemini API key encrypted natively using Windows DPAPI
 * (via Electron safeStorage). Rejects storage if OS-level encryption
 * is unavailable instead of falling back to weak obfuscation/Base64.
 */
export function saveDesktopGeminiKey(userDataDir: string, apiKey: string): void {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    throw new Error('مفتاح API فارغ.');
  }
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error(
      'التشفير الأصلي للنظام (Windows DPAPI) غير متاح في هذه الجلسة.'
    );
  }
  fs.mkdirSync(userDataDir, { recursive: true });
  const encryptedBuffer = safeStorage.encryptString(trimmed);
  const filePath = getSecretFilePath(userDataDir);
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, encryptedBuffer);
  fs.renameSync(tmpPath, filePath);
}

export function loadDesktopGeminiKey(userDataDir: string): string | null {
  const filePath = getSecretFilePath(userDataDir);
  if (!fs.existsSync(filePath)) {
    return null;
  }
  if (!safeStorage.isEncryptionAvailable()) {
    return null;
  }
  const encryptedBuffer = fs.readFileSync(filePath);
  if (encryptedBuffer.length === 0) {
    return null;
  }
  try {
    const decrypted = safeStorage.decryptString(encryptedBuffer).trim();
    return decrypted || null;
  } catch {
    return null;
  }
}

export function clearDesktopGeminiKey(userDataDir: string): void {
  const filePath = getSecretFilePath(userDataDir);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}
