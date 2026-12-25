import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { configDefaults, defineConfig } from "vitest/config";

const DEFAULT_SITE_URL = "https://ostrich.geoffreynyaga.com";
const STATIC_SEO_FILES = ["robots.txt", "sitemap.xml", "llms.txt"];

function normalizeSiteUrl(raw?: string): string {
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

function rewriteSiteOrigin(content: string, siteUrl: string): string {
  if (siteUrl === DEFAULT_SITE_URL) return content;
  return content.split(DEFAULT_SITE_URL).join(siteUrl);
}

function seoSiteUrlPlugin(siteUrl: string): Plugin {
  const normalized = normalizeSiteUrl(siteUrl);
  return {
    name: "ostrich-seo-site-url",
    transformIndexHtml(html) {
      return rewriteSiteOrigin(html, normalized);
    },
    writeBundle(options) {
      if (normalized === DEFAULT_SITE_URL) return;
      const outDir = options.dir ?? resolve(process.cwd(), "build");
      for (const file of STATIC_SEO_FILES) {
        const target = resolve(outDir, file);
        if (!existsSync(target)) continue;
        const current = readFileSync(target, "utf8");
        writeFileSync(target, rewriteSiteOrigin(current, normalized), "utf8");
      }
    },
  };
}

const REPO_ROOT = fileURLToPath(new URL("..", import.meta.url));
const siteUrl = normalizeSiteUrl(process.env.VITE_SITE_URL);

const proofs = "**/*.proof.test.{ts,tsx}";
const properties = "**/*.pbt.test.{ts,tsx}";
const benchmark = "src/drones/tests/benchmark/**/*.test.ts";

export default defineConfig({
  // Relative asset paths, so the bundle also resolves when it is not served
  // from a domain root.
  base: "./",
  plugins: [react(), seoSiteUrlPlugin(siteUrl)],
  server: {
    // tauri.conf.json names this port as devUrl.
    port: 3000,
    strictPort: true,
    // OstrichBrand.tsx imports brand/ostrich-header.svg from the repo root.
    fs: {
      allow: [REPO_ROOT],
    },
  },
  build: {
    // tauri.conf.json names this directory as frontendDist.
    outDir: "build",
  },
  test: {
    globals: true,
    projects: [
      {
        extends: true,
        test: {
          name: "app",
          environment: "jsdom",
          setupFiles: "./src/setupTests.js",
          exclude: [...configDefaults.exclude, proofs, properties, benchmark],
        },
      },
      { extends: true, test: { name: "proofs", include: [proofs] } },
      { extends: true, test: { name: "pbt", include: [properties] } },
      { extends: true, test: { name: "benchmark", include: [benchmark] } },
    ],
    css: true,
  },
});
