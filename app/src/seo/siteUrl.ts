export const DEFAULT_SITE_URL = "https://ostrich-design.netlify.app";

/**
 * Normalize a configured deployment origin (for example from VITE_SITE_URL)
 * into a bare scheme+host origin with no trailing slash. Falls back to
 * DEFAULT_SITE_URL when unset or invalid.
 */
export function normalizeSiteUrl(raw?: string | null): string {
  const trimmed = raw?.trim();
  if (!trimmed) return DEFAULT_SITE_URL;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return DEFAULT_SITE_URL;
    }
    const basePath = parsed.pathname.replace(/\/+$/, "");
    return `${parsed.origin}${basePath}`;
  } catch {
    return DEFAULT_SITE_URL;
  }
}

/** Resolve a route or asset path against the configured site origin. */
export function toAbsoluteUrl(
  path: string,
  siteUrl: string = DEFAULT_SITE_URL
): string {
  const origin = normalizeSiteUrl(siteUrl);
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${origin}${normalizedPath}`;
}

/**
 * Rewrite occurrences of the default canonical origin in static SEO assets
 * (index.html, robots.txt, sitemap.xml, llms.txt) when building for another
 * host such as a Cloudflare Pages custom domain.
 */
export function rewriteSiteOrigin(
  content: string,
  siteUrl: string,
  defaultOrigin: string = DEFAULT_SITE_URL
): string {
  const target = normalizeSiteUrl(siteUrl);
  const source = normalizeSiteUrl(defaultOrigin);
  if (target === source) return content;
  return content.split(source).join(target);
}
