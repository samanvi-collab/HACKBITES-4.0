const rawApiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? '').trim();

export const API_BASE_URL = rawApiBaseUrl.replace(/\/+$/, '');

export function buildApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${normalizedPath}` : normalizedPath;
}

export function resolveMediaUrl(ref: string | null): string | null {
  if (!ref) return null;
  if (ref.startsWith('/uploads/') && API_BASE_URL) {
    return `${API_BASE_URL}${ref}`;
  }
  return ref;
}
