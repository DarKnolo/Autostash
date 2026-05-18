import { describe, it, expect } from 'vitest';
import { wildcardToRegex, isRuleMatch } from '../autostash/matching.js';

describe('wildcardToRegex', () => {
    it('matches exact URL', () => {
        expect(wildcardToRegex('https://example.com').test('https://example.com')).toBe(true);
    });

    it('does not match different URL', () => {
        expect(wildcardToRegex('https://example.com').test('https://other.com')).toBe(false);
    });

    it('matches wildcard at end', () => {
        const re = wildcardToRegex('https://example.com/*');
        expect(re.test('https://example.com/page')).toBe(true);
        expect(re.test('https://example.com/')).toBe(true);
        expect(re.test('https://other.com/page')).toBe(false);
    });

    it('matches wildcard subdomain', () => {
        const re = wildcardToRegex('https://*.example.com/*');
        expect(re.test('https://sub.example.com/path')).toBe(true);
        expect(re.test('https://a.b.example.com/path')).toBe(true);
        expect(re.test('https://example.com/path')).toBe(false);
    });

    it('escapes regex special characters', () => {
        const re = wildcardToRegex('https://example.com/path?q=1');
        expect(re.test('https://example.com/path?q=1')).toBe(true);
        expect(re.test('https://example.com/pathXq=1')).toBe(false);
    });

    it('trims whitespace', () => {
        expect(wildcardToRegex('  https://example.com  ').test('https://example.com')).toBe(true);
    });
});

describe('isRuleMatch', () => {
    it('returns false for non-http URLs', () => {
        expect(isRuleMatch({ pattern: '*', type: 'localStorage' }, 'chrome://extensions')).toBe(false);
        expect(isRuleMatch({ pattern: '*', type: 'localStorage' }, null)).toBe(false);
        expect(isRuleMatch({ pattern: '*', type: 'localStorage' }, undefined)).toBe(false);
    });

    it('matches localStorage rules with wildcards', () => {
        const rule = { pattern: 'https://example.com/*', type: 'localStorage' };
        expect(isRuleMatch(rule, 'https://example.com/page')).toBe(true);
        expect(isRuleMatch(rule, 'https://other.com/page')).toBe(false);
    });

    it('matches redirect rules with exact URL', () => {
        const rule = { pattern: 'https://example.com/from', type: 'redirect' };
        expect(isRuleMatch(rule, 'https://example.com/from')).toBe(true);
        expect(isRuleMatch(rule, 'https://example.com/from/extra')).toBe(false);
    });

    it('normalizes trailing slashes for redirects', () => {
        const rule = { pattern: 'https://example.com/path/', type: 'redirect' };
        expect(isRuleMatch(rule, 'https://example.com/path')).toBe(true);
        expect(isRuleMatch(rule, 'https://example.com/path/')).toBe(true);
    });

    it('returns false for invalid patterns', () => {
        const rule = { pattern: '[invalid', type: 'localStorage' };
        expect(isRuleMatch(rule, 'https://example.com')).toBe(false);
    });

    it('treats rules without type as localStorage (wildcard matching)', () => {
        const rule = { pattern: 'https://example.com/*' };
        expect(isRuleMatch(rule, 'https://example.com/page')).toBe(true);
    });
});
