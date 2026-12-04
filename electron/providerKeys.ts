import fs from 'node:fs';
import path from 'node:path';
import { safeStorage } from 'electron';

/** مزودو الخدمة المسموح تخزين مفاتيحهم (قائمة بيضاء ثابتة). */
export const KEY_PROVIDER_IDS = ['gemini', 'openai', 'anthropic', 'elevenlabs', 'runway', 'luma', 'kling', 'openrouter'] as const;
export type KeyProviderId = (typeof KEY_PROVIDER_IDS)[number];

export interface StoredCredentials {
  apiKey: string;
  secretKey?: string;
}
export type StoredKeyMap = Partial<Record<KeyProviderId, StoredCredentials>>;

const FILE = 'provider-keys.dpapi';

export function isKeyProviderId(v: unknown): v is KeyProviderId {
  return typeof v === 'string' && (KEY_PROVIDER_IDS as readonly string[]).includes(v);
}

/** يقرأ كل المفاتيح المشفّرة بتشفير نظام التشغيل. يعيد {} عند عدم التوفر/التلف. */
export function loadProviderKeys(userDataDir: string): StoredKeyMap {
  const file = path.join(userDataDir, FILE);
  if (!fs.existsSync(file) || !safeStorage.isEncryptionAvailable()) return {};
  try {
    const enc = fs.readFileSync(file);
    if (enc.length === 0) return {};
    const parsed = JSON.parse(safeStorage.decryptString(enc));
    const out: StoredKeyMap = {};
    for (const id of KEY_PROVIDER_IDS) {
      const k = parsed?.[id];
      if (k && typeof k.apiKey === 'string' && k.apiKey) {
        out[id] = { apiKey: k.apiKey, secretKey: typeof k.secretKey === 'string' && k.secretKey ? k.secretKey : undefined };
      }
    }
    return out;
  } catch {
    return {};
  }
}

function writeAll(userDataDir: string, keys: StoredKeyMap): void {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('التشفير الأصلي للنظام (Windows DPAPI) غير متاح؛ لن تُحفظ المفاتيح بصيغة غير مشفّرة.');
  }
  fs.mkdirSync(userDataDir, { recursive: true });
  const file = path.join(userDataDir, FILE);
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, safeStorage.encryptString(JSON.stringify(keys)));
  fs.renameSync(tmp, file);
}

export function saveProviderKey(userDataDir: string, id: KeyProviderId, creds: StoredCredentials): StoredKeyMap {
  const apiKey = creds.apiKey.trim();
  if (!apiKey || apiKey.length > 600) throw new Error('مفتاح API فارغ أو طويل بشكل غير طبيعي.');
  const secretKey = creds.secretKey?.trim() || undefined;
  if (secretKey && secretKey.length > 600) throw new Error('المفتاح السري طويل بشكل غير طبيعي.');
  const keys = loadProviderKeys(userDataDir);
  keys[id] = { apiKey, secretKey };
  writeAll(userDataDir, keys);
  return keys;
}

export function clearProviderKey(userDataDir: string, id: KeyProviderId): StoredKeyMap {
  const keys = loadProviderKeys(userDataDir);
  delete keys[id];
  writeAll(userDataDir, keys);
  return keys;
}

/** أسماء المزودين المهيأين فقط، دون أي قيمة سرية. */
export function configuredProviderIds(keys: StoredKeyMap): KeyProviderId[] {
  return KEY_PROVIDER_IDS.filter((id) => Boolean(keys[id]?.apiKey));
}
