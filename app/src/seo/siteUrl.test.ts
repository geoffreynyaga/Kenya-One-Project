import {
  DEFAULT_SITE_URL,
  normalizeSiteUrl,
  rewriteSiteOrigin,
  toAbsoluteUrl,
} from "./siteUrl";

describe("normalizeSiteUrl", () => {
  test("falls back to DEFAULT_SITE_URL when empty or invalid", () => {
    expect(normalizeSiteUrl(undefined)).toBe(DEFAULT_SITE_URL);
    expect(normalizeSiteUrl("")).toBe(DEFAULT_SITE_URL);
    expect(normalizeSiteUrl("   ")).toBe(DEFAULT_SITE_URL);
    expect(normalizeSiteUrl("not-a-url")).toBe(DEFAULT_SITE_URL);
    expect(normalizeSiteUrl("ftp://ostrich.aero")).toBe(DEFAULT_SITE_URL);
  });

  test("strips trailing slashes from valid http(s) URLs", () => {
    expect(normalizeSiteUrl("https://ostrich.aero/")).toBe(
      "https://ostrich.aero"
    );
    expect(normalizeSiteUrl("https://ostrich.pages.dev///")).toBe(
      "https://ostrich.pages.dev"
    );
    expect(normalizeSiteUrl("https://example.com/ostrich/")).toBe(
      "https://example.com/ostrich"
    );
  });
});

describe("toAbsoluteUrl", () => {
  test("joins root and nested paths cleanly", () => {
    expect(toAbsoluteUrl("/", "https://ostrich.aero/")).toBe(
      "https://ostrich.aero/"
    );
    expect(toAbsoluteUrl("/drones", "https://ostrich.aero")).toBe(
      "https://ostrich.aero/drones"
    );
    expect(toAbsoluteUrl("sitemap.xml", "https://ostrich.aero/")).toBe(
      "https://ostrich.aero/sitemap.xml"
    );
  });
});

describe("rewriteSiteOrigin", () => {
  test("replaces all occurrences of the default origin", () => {
    const input = `Sitemap: ${DEFAULT_SITE_URL}/sitemap.xml\n${DEFAULT_SITE_URL}/drones`;
    expect(rewriteSiteOrigin(input, "https://ostrich.aero/")).toBe(
      "Sitemap: https://ostrich.aero/sitemap.xml\nhttps://ostrich.aero/drones"
    );
  });

  test("leaves content unchanged when the target matches the default", () => {
    const input = `<link rel="canonical" href="${DEFAULT_SITE_URL}/" />`;
    expect(rewriteSiteOrigin(input, DEFAULT_SITE_URL)).toBe(input);
  });
});
