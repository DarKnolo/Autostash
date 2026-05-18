import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock chrome.storage.sync
const store = {};
globalThis.chrome = {
    storage: {
        sync: {
            get: vi.fn((defaults) => Promise.resolve({ ...defaults, ...store })),
            set: vi.fn((data) => { Object.assign(store, data); return Promise.resolve(); }),
        },
    },
};

// Import after mock is set up
const { loadRules, saveRules } = await import('../autostash/storage.js');

describe('storage', () => {
    beforeEach(() => {
        delete store.rules;
        vi.clearAllMocks();
    });

    it('loadRules returns empty array when no rules stored', async () => {
        const rules = await loadRules();
        expect(rules).toEqual([]);
    });

    it('loadRules returns stored rules', async () => {
        store.rules = [{ id: 1, pattern: 'https://x.com', key: 'k', value: 'v', type: 'localStorage', enabled: true }];
        const rules = await loadRules();
        expect(rules).toHaveLength(1);
        expect(rules[0].pattern).toBe('https://x.com');
    });

    it('saveRules persists rules to chrome.storage.sync', async () => {
        const testRules = [{ id: 42, pattern: 'https://y.com', key: 'a', value: 'b', type: 'localStorage', enabled: true }];
        await saveRules(testRules);
        expect(chrome.storage.sync.set).toHaveBeenCalledWith({ rules: testRules });
    });

    it('does not alter the data shape', async () => {
        const rule = { id: 99, pattern: 'https://z.com/*', key: 'flag', value: 'true', type: 'redirect', enabled: false };
        await saveRules([rule]);
        store.rules = [rule];
        const loaded = await loadRules();
        expect(loaded[0]).toEqual(rule);
    });
});
