import { isRuleMatch } from './matching.js';

// --- In-memory rule cache (read-only optimization) ---
let cachedRules = null;

async function getRules() {
    if (cachedRules === null) {
        const { rules = [] } = await chrome.storage.sync.get({ rules: [] });
        cachedRules = rules;
    }
    return cachedRules;
}

// Invalidate cache when storage changes
chrome.storage.onChanged.addListener(async (changes, namespace) => {
    if (namespace === 'sync' && changes.rules) {
        cachedRules = changes.rules.newValue || [];
        const [currentTab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (currentTab?.url) {
            updateBadgeForTab(currentTab.id, currentTab.url);
        }
    }
});

// --- Core Functions ---

async function applyLocalStorageRules(tabId, url) {
    if (!url?.startsWith('http')) return;
    const rules = await getRules();

    const matchingRules = rules.filter(rule => {
        if (rule.enabled === false || (rule.type && rule.type !== 'localStorage')) return false;
        return isRuleMatch(rule, url);
    });

    for (const rule of matchingRules) {
        chrome.scripting.executeScript({
            target: { tabId },
            func: (key, value) => {
                try { window.localStorage.setItem(key, value); } catch (_) {}
            },
            args: [rule.key, rule.value],
        });
    }
}

async function applyRedirectRules(tabId, url) {
    if (!url?.startsWith('http')) return;
    const rules = await getRules();

    const redirectRules = rules.filter(rule => !(rule.enabled === false || rule.type !== 'redirect'));
    if (redirectRules.length === 0) return;

    try {
        await chrome.scripting.executeScript({
            target: { tabId },
            func: (currentUrl, redirectRules) => {
                for (const rule of redirectRules) {
                    const normalizedCurrent = currentUrl.replace(/\/$/, '');
                    const normalizedPattern = rule.pattern.replace(/\/$/, '');
                    if (normalizedCurrent === normalizedPattern) {
                        const normalizedTarget = rule.value.replace(/\/$/, '');
                        if (normalizedCurrent !== normalizedTarget) {
                            window.location.replace(rule.value);
                            return;
                        }
                    }
                }
            },
            args: [url, redirectRules],
        });
    } catch (e) {
        // Errors can happen if navigating away quickly
    }
}

async function updateBadgeForTab(tabId, url) {
    if (!url?.startsWith('http')) {
        await chrome.action.setBadgeText({ text: '', tabId });
        return;
    }
    const rules = await getRules();
    const count = rules.filter(rule => rule.enabled !== false && isRuleMatch(rule, url)).length;

    if (count > 0) {
        await chrome.action.setBadgeText({ text: `${count}`, tabId });
        await chrome.action.setBadgeBackgroundColor({ color: '#FFFFFF', tabId });
        await chrome.action.setBadgeTextColor({ color: '#000000', tabId });
    } else {
        await chrome.action.setBadgeText({ text: '', tabId });
    }
}

// --- Event Listeners ---

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
    if (!tab.url?.startsWith('http')) return;
    updateBadgeForTab(tabId, tab.url);
    if (changeInfo.status === 'loading' && changeInfo.url) {
        await applyRedirectRules(tabId, changeInfo.url);
    }
    if (changeInfo.status === 'complete') {
        applyLocalStorageRules(tabId, tab.url);
    }
});

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
    const tab = await chrome.tabs.get(tabId);
    if (tab?.url) updateBadgeForTab(tab.id, tab.url);
});

chrome.runtime.onInstalled.addListener((details) => {
    cachedRules = null; // Force reload after install/update
    if (details.reason === 'update') {
        chrome.storage.sync.get({ rules: [] }, ({ rules }) => {
            const needsMigration = rules && rules.length > 0 && rules.some(rule => !rule.type);
            if (needsMigration) {
                const migratedRules = rules.map(rule => rule.type ? rule : { ...rule, type: 'localStorage' });
                chrome.storage.sync.set({ rules: migratedRules });
            }
        });
    }
});

chrome.runtime.onStartup.addListener(() => {
    cachedRules = null; // Force fresh load on browser startup
});

// Firefox: no default_popup, so we open popup.html as a popup window manually.
// On Chrome this listener is never called because default_popup is set.
chrome.action.onClicked.addListener(() => {
    chrome.windows.create({
        url: chrome.runtime.getURL('popup.html'),
        type: 'popup',
        width: 420,
        height: 600
    });
});
