import { isIP } from 'node:net';
import type { NextFunction, Request, Response } from 'express';

export function isLoopbackHost(hostname: string): boolean {
  const normalized = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (normalized === 'localhost') return true;

  const addressType = isIP(normalized);
  if (addressType === 4) return normalized.startsWith('127.');
  if (addressType === 6) {
    return normalized === '::1' || normalized.startsWith('::ffff:127.');
  }
  return false;
}

export function isTrustedLoopbackRequest(opts: {
  host?: string;
  origin?: string;
  method: string;
  port?: number;
}): boolean {
  if (
    !opts.host ||
    typeof opts.port !== 'number' ||
    !Number.isInteger(opts.port) ||
    opts.port < 1 ||
    opts.port > 65535
  ) {
    return false;
  }
  if (/[\\/?#@\s]/.test(opts.host)) return false;

  let requestUrl: URL;
  try {
    requestUrl = new URL(`http://${opts.host}`);
  } catch {
    return false;
  }

  if (
    requestUrl.username ||
    requestUrl.password ||
    requestUrl.pathname !== '/' ||
    requestUrl.search ||
    requestUrl.hash ||
    !isLoopbackHost(requestUrl.hostname) ||
    Number(requestUrl.port || 80) !== opts.port
  ) {
    return false;
  }

  const originRequired = !['GET', 'HEAD', 'OPTIONS'].includes(opts.method.toUpperCase());
  if (!opts.origin) return !originRequired;

  try {
    const originUrl = new URL(opts.origin);
    return (
      originUrl.protocol === 'http:' &&
      !originUrl.username &&
      !originUrl.password &&
      originUrl.pathname === '/' &&
      !originUrl.search &&
      !originUrl.hash &&
      originUrl.origin === requestUrl.origin
    );
  } catch {
    return false;
  }
}

export function createLoopbackRequestGuard(bindHost: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!isLoopbackHost(bindHost)) return next();

    const trusted = isTrustedLoopbackRequest({
      host: req.headers.host,
      origin: req.headers.origin,
      method: req.method,
      port: req.socket.localPort,
    });
    if (!trusted) {
      return res.status(403).json({ error: 'Request host or origin rejected.' });
    }
    return next();
  };
}
