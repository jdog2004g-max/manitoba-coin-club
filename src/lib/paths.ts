/**
 * Subpath-safe URL helper for GitHub Pages (e.g., https://<user>.github.io/<repo>/)
 * and custom domain deployments (base = '/').
 */
export function getBasePath(): string {
  const raw = import.meta.env.BASE_URL || '/';
  if (raw === '/') return '';
  return raw.endsWith('/') ? raw.slice(0, -1) : raw;
}

export function withBase(path: string): string {
  if (!path) return `${getBasePath()}/`;
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('mailto:') || path.startsWith('#')) {
    return path;
  }

  const base = getBasePath();
  const normalized = path.startsWith('/') ? path : `/${path}`;

  // Static files with extensions (e.g., /favicon.svg) must not receive a trailing slash
  const hasFileExtension = /\.[a-zA-Z0-9]{2,6}(?:$|[?#])/.test(normalized);
  if (normalized === '/') {
    return `${base}/`;
  }
  if (hasFileExtension || normalized.includes('#') || normalized.includes('?')) {
    return `${base}${normalized}`;
  }

  const withTrailing = normalized.endsWith('/') ? normalized : `${normalized}/`;
  return `${base}${withTrailing}`;
}

export function normalizeRoute(pathname: string): string {
  const base = getBasePath();
  let stripped = pathname;
  if (base && stripped.startsWith(base)) {
    stripped = stripped.slice(base.length) || '/';
  }
  if (stripped.length > 1 && stripped.endsWith('/')) {
    stripped = stripped.slice(0, -1);
  }
  return stripped || '/';
}

export function isCurrentPage(currentPathname: string, targetPath: string): boolean {
  return normalizeRoute(currentPathname) === normalizeRoute(targetPath);
}
