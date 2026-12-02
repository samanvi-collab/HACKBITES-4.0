import type {IncomingMessage, ServerResponse} from 'node:http';
import {createApiApp} from '../server/app.ts';
import {OwnershipEngine} from '../server/engine/ownershipEngine.ts';

const globalForApp = globalThis as unknown as {
  __woiEngine?: OwnershipEngine;
  __woiApp?: ReturnType<typeof createApiApp>;
};

const engine = globalForApp.__woiEngine ?? new OwnershipEngine();
const app = globalForApp.__woiApp ?? createApiApp(engine);

globalForApp.__woiEngine = engine;
globalForApp.__woiApp = app;

export function normalizeVercelRequestUrl(rawUrl: string | undefined): string {
  if (!rawUrl) return '/api';
  const parsed = new URL(rawUrl, 'http://localhost');

  const rewrittenApiPath = parsed.searchParams.get('__path');
  if (rewrittenApiPath !== null) {
    parsed.searchParams.delete('__path');
    const cleanPath = rewrittenApiPath.replace(/^\/+/, '');
    const qs = parsed.searchParams.toString();
    return `/api${cleanPath ? `/${cleanPath}` : ''}${qs ? `?${qs}` : ''}`;
  }

  const rewrittenUploadPath = parsed.searchParams.get('__uploads');
  if (rewrittenUploadPath !== null) {
    parsed.searchParams.delete('__uploads');
    const cleanPath = rewrittenUploadPath.replace(/^\/+/, '');
    const qs = parsed.searchParams.toString();
    return `/uploads/${cleanPath}${qs ? `?${qs}` : ''}`;
  }

  return `${parsed.pathname}${parsed.search}`;
}

export default function handler(req: IncomingMessage, res: ServerResponse) {
  req.url = normalizeVercelRequestUrl(req.url);
  return app(req, res);
}
