import { ProviderError, type ProviderId } from './types';

const SECRET_PATTERNS: RegExp[] = [
  /sk-[A-Za-z0-9_\-]{12,}/g,
  /sk-ant-[A-Za-z0-9_\-]{12,}/g,
  /AIza[0-9A-Za-z_\-]{20,}/g,
  /key_[A-Za-z0-9]{16,}/g,
  /Bearer\s+[A-Za-z0-9._\-]{12,}/gi,
  /eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}/g,
];

/** يزيل أي مفتاح محتمل من نص قبل تسجيله أو إظهاره. */
export function redactSecrets(text: string, extra: string[] = []): string {
  let out = text;
  for (const s of extra) {
    if (s && s.length >= 6) out = out.split(s).join('[REDACTED]');
  }
  for (const re of SECRET_PATTERNS) out = out.replace(re, '[REDACTED]');
  return out;
}

export interface FetchJsonOptions {
  provider: ProviderId;
  method?: 'GET' | 'POST' | 'DELETE';
  headers?: Record<string, string>;
  body?: unknown;
  timeoutMs?: number;
  retries?: number;
  signal?: AbortSignal;
  secrets?: string[];
  /** عند true يُرجع الاستجابة الخام (Buffer) بدل JSON. */
  raw?: boolean;
}

function mapStatus(
  provider: ProviderId,
  status: number,
  bodyText: string,
  secrets: string[]
): ProviderError {
  const snippet = redactSecrets(bodyText.slice(0, 300), secrets);
  if (status === 401)
    return new ProviderError('INVALID_KEY', `مفتاح ${provider} غير صالح أو منتهي (401).`, 401, provider);
  if (status === 403)
    return new ProviderError('FORBIDDEN', `رُفضت الصلاحية لدى ${provider} (403). تحقق من صلاحيات المفتاح. ${snippet}`, 403, provider);
  if (status === 402)
    return new ProviderError('QUOTA_OR_BILLING', `حساب ${provider} يحتاج رصيدًا أو اشتراكًا (402).`, 402, provider);
  if (status === 429) {
    const billing = /quota|billing|credit|insufficient/i.test(bodyText);
    return new ProviderError(
      billing ? 'QUOTA_OR_BILLING' : 'RATE_LIMITED',
      billing
        ? `نفد الرصيد/الحصة لدى ${provider}. تحقق من الفوترة.`
        : `تجاوزت حد الطلبات لدى ${provider}. أعد المحاولة بعد قليل.`,
      429,
      provider,
      !billing
    );
  }
  if (status >= 500)
    return new ProviderError('UPSTREAM', `خطأ مؤقت من خادم ${provider} (${status}).`, 502, provider, true);
  return new ProviderError('BAD_REQUEST', `رفض ${provider} الطلب (${status}): ${snippet}`, 400, provider);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function fetchProvider(
  url: string,
  opts: FetchJsonOptions
): Promise<{ status: number; json?: any; buffer?: Buffer; contentType: string }> {
  const secrets = opts.secrets ?? [];
  const retries = opts.retries ?? 2;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 60_000);
    const onAbort = () => controller.abort();
    opts.signal?.addEventListener('abort', onAbort);
    try {
      let parsedUrl: URL;
      try { parsedUrl = new URL(url); } catch {
        throw new ProviderError('BAD_REQUEST', 'رابط المزود غير صالح.', 400, opts.provider);
      }
      const loopbackHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
      const localOllama = opts.provider === 'ollama'
        && parsedUrl.protocol === 'http:'
        && loopbackHosts.has(parsedUrl.hostname);
      if (parsedUrl.protocol !== 'https:' && !localOllama) {
        throw new ProviderError('BAD_REQUEST', 'يُسمح باتصالات HTTPS فقط، باستثناء Ollama المحلي على loopback.', 400, opts.provider);
      }
      const res = await fetch(url, {
        method: opts.method ?? (opts.body === undefined ? 'GET' : 'POST'),
        headers: {
          ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          ...opts.headers,
        },
        body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
        signal: controller.signal,
      });
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        const pe = mapStatus(opts.provider, res.status, text, secrets);
        const retryAfterRaw = res.headers.get('retry-after');
        if (pe.retryable && retryAfterRaw) {
          const sec = Number(retryAfterRaw);
          if (Number.isFinite(sec) && sec > 0 && sec <= 15) {
            await sleep(sec * 1000);
          }
        }
        throw pe;
      }
      if (opts.raw) {
        return { status: res.status, buffer: Buffer.from(await res.arrayBuffer()), contentType };
      }
      const text = await res.text();
      let json: any = undefined;
      try {
        json = text ? JSON.parse(text) : undefined;
      } catch {
        throw new ProviderError('UPSTREAM', `استجابة غير مفهومة من ${opts.provider}.`, 502, opts.provider);
      }
      return { status: res.status, json, contentType };
    } catch (err) {
      let mapped: ProviderError;
      if (err instanceof ProviderError) mapped = err;
      else if ((err as Error)?.name === 'AbortError') {
        mapped = opts.signal?.aborted
          ? new ProviderError('TIMEOUT', 'أُلغي الطلب.', 499, opts.provider)
          : new ProviderError('TIMEOUT', `انتهت مهلة الاتصال بـ ${opts.provider}.`, 504, opts.provider, true);
      } else {
        mapped = new ProviderError(
          'NETWORK',
          opts.provider === 'ollama'
            ? 'تعذر الاتصال بخدمة Ollama المحلية. تأكد أن التطبيق يعمل وأن المنفذ المحلي متاح.'
            : `تعذر الاتصال بـ ${opts.provider}. تحقق من الإنترنت.`,
          503,
          opts.provider,
          true
        );
      }
      lastErr = mapped;
      if (!mapped.retryable || attempt === retries || opts.signal?.aborted) throw mapped;
      await sleep(700 * 2 ** attempt);
    } finally {
      clearTimeout(timer);
      opts.signal?.removeEventListener('abort', onAbort);
    }
  }
  throw lastErr;
}
