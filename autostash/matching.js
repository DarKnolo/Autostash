/**
 * Converts a wildcard pattern to a RegExp.
 * @param {string} pattern
 * @returns {RegExp}
 */
export function wildcardToRegex(pattern) {
    const escaped = pattern.trim().replaceAll(/[.+?^${}()|[\]\\]/g, String.raw`\$&`);
    return new RegExp('^' + escaped.replaceAll('*', '.*') + '$');
}

/**
 * Checks if a rule matches a given URL.
 * @param {{ type?: string, pattern: string }} rule
 * @param {string} url
 * @returns {boolean}
 */
export function isRuleMatch(rule, url) {
    if (!url?.startsWith('http')) return false;
    if (rule.type === 'redirect') {
        return url.replace(/\/$/, '') === rule.pattern.replace(/\/$/, '');
    }
    const regex = wildcardToRegex(rule.pattern);
    return regex.test(url);
}
