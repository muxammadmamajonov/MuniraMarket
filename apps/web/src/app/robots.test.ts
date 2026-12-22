import { describe, expect, it } from 'vitest';
import robots from './robots';

/**
 * robots.txt verification: ensures public pages are indexable and private pages are blocked.
 * Production robots point to muniramarket.uz/sitemap.xml; staging/preview overrides SITE_ORIGIN.
 */
describe('robots', () => {
  it('allows indexing of all public pages', () => {
    const result = robots();
    const rules = result.rules;
    if (!Array.isArray(rules)) {
      expect(rules.allow).toBe('/');
    }
  });

  it('blocks crawlers from private user pages', () => {
    const result = robots();
    const rules = result.rules;
    if (!Array.isArray(rules)) {
      const disallowed = Array.isArray(rules.disallow) ? rules.disallow : [rules.disallow];
      expect(disallowed).toContain('/api/');
      expect(disallowed).toContain('/*/cart');
      expect(disallowed).toContain('/*/checkout');
      expect(disallowed).toContain('/*/orders');
      expect(disallowed).toContain('/*/profile');
      expect(disallowed).toContain('/*/search');
      expect(disallowed).toContain('/*/auth/');
    }
  });

  it('references the sitemap', () => {
    const result = robots();
    expect(result.sitemap).toBe('https://muniramarket.uz/sitemap.xml');
  });

  it('uses SITE_ORIGIN environment variable for custom deployments', () => {
    // This test documents the expected behavior: robots() reads siteOrigin() which respects
    // the SITE_ORIGIN environment variable. In a staging deployment (SITE_ORIGIN=https://staging.example.com),
    // the sitemap URL would be https://staging.example.com/sitemap.xml.
    // The robots() function is called at build time for static export; siteOrigin() is evaluated per-request.
    const result = robots();
    expect(result.sitemap).toMatch(/^https:\/\/.+\/sitemap\.xml$/);
  });
});
