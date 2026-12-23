import { useEffect } from "react";
import { useLocation } from "react-router-dom";

import { resolveRouteMetadata } from "./metadata";
import { normalizeSiteUrl } from "./siteUrl";

function upsertMeta(
  selector: string,
  attrName: "name" | "property",
  attrValue: string,
  content: string
) {
  let tag = document.head.querySelector<HTMLMetaElement>(selector);
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute(attrName, attrValue);
    document.head.appendChild(tag);
  }
  tag.setAttribute("content", content);
}

function syncCanonical(href: string | null) {
  const existing = document.head.querySelector<HTMLLinkElement>(
    'link[rel="canonical"]'
  );
  if (!href) {
    existing?.remove();
    return;
  }
  if (existing) {
    existing.setAttribute("href", href);
    return;
  }
  const link = document.createElement("link");
  link.setAttribute("rel", "canonical");
  link.setAttribute("href", href);
  document.head.appendChild(link);
}

/** Keeps document title, meta tags, and canonical URL aligned with the route. */
export function RouteMetadata() {
  const { pathname } = useLocation();

  useEffect(() => {
    const siteUrl = normalizeSiteUrl(import.meta.env.VITE_SITE_URL);
    const { title, description, canonical, robots } = resolveRouteMetadata(
      pathname,
      siteUrl
    );

    document.title = title;
    upsertMeta('meta[name="description"]', "name", "description", description);
    upsertMeta('meta[name="robots"]', "name", "robots", robots);
    upsertMeta('meta[property="og:title"]', "property", "og:title", title);
    upsertMeta(
      'meta[property="og:description"]',
      "property",
      "og:description",
      description
    );
    upsertMeta(
      'meta[property="og:url"]',
      "property",
      "og:url",
      canonical ?? `${siteUrl}/`
    );
    upsertMeta('meta[name="twitter:title"]', "name", "twitter:title", title);
    upsertMeta(
      'meta[name="twitter:description"]',
      "name",
      "twitter:description",
      description
    );
    syncCanonical(canonical);
  }, [pathname]);

  return null;
}
