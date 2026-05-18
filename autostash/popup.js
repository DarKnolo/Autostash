/* global chrome */
import { isRuleMatch } from './matching.js';
import { loadRules, saveRules } from './storage.js';
import { ICONS } from './icons.js';
import { createRuleElement, showToast, renderSuggestionsDropdown, updateUIForContext, contextConfig } from './ui.js';

// --- State ---
let rules = [];
let editingRuleId = null;
let currentContext = 'localStorage'; // 'localStorage', 'redirect'

// --- Element Selectors ---
const ruleForm = document.getElementById('rule-form');
const urlPatternInput = document.getElementById('url-pattern');
const keyInput = document.getElementById('rule-key');
const valueInput = document.getElementById('rule-value');
const addRuleBtn = document.getElementById('add-rule-btn');
const cancelEditBtn = document.getElementById('cancel-edit-btn');

const getCurrentUrlBtn = document.getElementById('get-current-url-btn');
const getSuggestionsBtn = document.getElementById('get-suggestions-btn');
const urlSuggestions = document.getElementById('url-suggestions');
const kvSuggestions = document.getElementById('kv-suggestions');
const supportLink = document.getElementById('support-link');
const contextSwitcher = document.querySelector('.context-switcher');

const formTitle = document.getElementById('form-title');
const rulesTitle = document.getElementById('rules-title');

const activeRulesList = document.getElementById('active-rules-list');
const enabledRulesList = document.getElementById('enabled-rules-list');
const disabledRulesList = document.getElementById('disabled-rules-list');
const activeRulesContainer = document.getElementById('active-rules-container');
const enabledRulesContainer = document.getElementById('enabled-rules-container');
const disabledRulesContainer = document.getElementById('disabled-rules-container');
const noRulesMessage = document.getElementById('no-rules-message');

const ruleTemplate = document.getElementById('rule-template');

/** This function is injected into the page to read its storage. */
function getStorageItems(storageType) {
    const storage = window[storageType];
    const items = [];
    for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (key) {
            items.push({ key, value: storage.getItem(key) });
        }
    }
    return items;
}

// --- Data Logic ---
async function loadAndRenderRules() {
    const [loadedRules, [currentTab]] = await Promise.all([
        loadRules(),
        chrome.tabs.query({ active: true, currentWindow: true })
    ]);
    rules = loadedRules;
    renderUI(currentTab?.url);
}

async function persistRules() {
    await saveRules(rules);
    await loadAndRenderRules();
}

// --- UI Rendering ---
function renderUI(currentUrl) {
    updateUIForContext({ currentContext, editingRuleId, els: { formTitle, rulesTitle, addRuleBtn, keyInput, valueInput, urlPatternInput, contextSwitcher } });
    renderRules(currentUrl);
}

function renderRules(currentUrl) {
    [activeRulesList, enabledRulesList, disabledRulesList].forEach(list => list.innerHTML = '');

    const filteredRules = rules.filter(rule => (rule.type || 'localStorage') === currentContext);

    if (filteredRules.length === 0) {
        noRulesMessage.style.display = 'block';
        noRulesMessage.textContent = `You haven't added any ${contextConfig[currentContext].name} rules yet.`;
        [activeRulesContainer, enabledRulesContainer, disabledRulesContainer].forEach(c => c.style.display = 'none');
        return;
    }

    noRulesMessage.style.display = 'none';
    const activeRules = [], enabledRules = [], disabledRules = [];

    filteredRules.forEach(rule => {
        if (rule.enabled === false) disabledRules.push(rule);
        else if (isRuleMatch(rule, currentUrl)) activeRules.push(rule);
        else enabledRules.push(rule);
    });

    activeRulesContainer.style.display = activeRules.length > 0 ? 'block' : 'none';
    enabledRulesContainer.style.display = enabledRules.length > 0 ? 'block' : 'none';
    disabledRulesContainer.style.display = disabledRules.length > 0 ? 'block' : 'none';

    activeRules.forEach(rule => activeRulesList.appendChild(createRuleElement(rule, true, ruleTemplate, editingRuleId)));
    enabledRules.forEach(rule => enabledRulesList.appendChild(createRuleElement(rule, false, ruleTemplate, editingRuleId)));
    disabledRules.forEach(rule => disabledRulesList.appendChild(createRuleElement(rule, false, ruleTemplate, editingRuleId)));
}

// --- Context UI Logic ---

async function enterEditMode(rule) {
    editingRuleId = rule.id;
    currentContext = rule.type || 'localStorage';
    urlPatternInput.value = rule.pattern;
    keyInput.value = rule.key || '';
    valueInput.value = rule.value;
    addRuleBtn.textContent = 'Update Rule';
    cancelEditBtn.style.display = 'block';
    urlPatternInput.focus();
    await loadAndRenderRules();
}

async function exitEditMode() {
    editingRuleId = null;
    ruleForm.reset();
    addRuleBtn.textContent = 'Add Rule';
    cancelEditBtn.style.display = 'none';
    await loadAndRenderRules();
    urlPatternInput.focus();
}

// --- Event Handlers ---
async function handleFormSubmit(event) {
    event.preventDefault();

    const pattern = urlPatternInput.value.trim();
    const key = keyInput.value.trim();
    const value = valueInput.value.trim();

    // Simple validation for redirects
    if (currentContext === 'redirect') {
        if (!pattern.startsWith('http')) {
            showToast('Please enter a complete URL starting with http:// or https://', 'error');
            return;
        }
        if (!value.startsWith('http')) {
            showToast('Redirect target must be a complete URL starting with http:// or https://', 'error');
            return;
        }
    }

    const newRuleData = {
        pattern,
        key: currentContext === 'redirect' ? 'redirect' : key,
        value,
        type: currentContext
    };

    if (editingRuleId) {
        const ruleIndex = rules.findIndex(r => r.id === editingRuleId);
        if (ruleIndex > -1) {
            rules[ruleIndex] = { ...rules[ruleIndex], ...newRuleData };
            showToast('Rule updated successfully!');
        }
    } else {
        rules.push({ id: Date.now(), ...newRuleData, enabled: true });
        showToast('Rule added successfully!');
    }

    await persistRules();
    await exitEditMode();
    urlPatternInput.focus();
}

async function handleGetSuggestionsClick() {
    if (kvSuggestions.style.display === 'block' || currentContext !== 'localStorage') {
        kvSuggestions.style.display = 'none';
        return;
    }

    let items = [];
    try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tab?.url?.startsWith('http')) {
            showToast('Cannot get suggestions from this page.', 'error');
            return;
        }

        const results = await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func: getStorageItems,
            args: ['localStorage'],
        });
        items = results[0]?.result || [];

    } catch (e) {
        showToast('Could not retrieve data from the page.', 'error');
        console.error("Error getting suggestions:", e);
        return;
    }

    renderSuggestionsDropdown(items, kvSuggestions, keyInput, valueInput);
}

async function handleRulesListClick(event) {
    const actionButton = event.target.closest('button[data-action]');
    if (!actionButton) return;

    const ruleItem = actionButton.closest('li[data-rule-id]');
    const ruleId = Number(ruleItem.dataset.ruleId);
    const action = actionButton.dataset.action;
    const rule = rules.find(r => r.id === ruleId);
    if (!rule) return;

    switch (action) {
        case 'duplicate':
        {
            const newRule = { ...rule, id: Date.now() };
            rules.push(newRule);
            await persistRules();
            showToast('Rule duplicated. Now editing the copy.');
            await enterEditMode(newRule);
            break;
        }
        case 'edit':
            await enterEditMode(rule);
            break;
        case 'toggle':
            rule.enabled = !(rule.enabled ?? true);
            await persistRules();
            break;
        case 'delete':
        {
            const nextRule = ruleItem.nextElementSibling || ruleItem.previousElementSibling;
            rules = rules.filter(r => r.id !== ruleId);
            await persistRules();
            showToast('Rule deleted.', 'error');
            if (nextRule) {
                nextRule.querySelector('button')?.focus();
            } else {
                urlPatternInput.focus();
            }
            break;
        }
    }
}

async function handleGetCurrentUrlClick() {
    if (urlSuggestions.style.display === 'block') {
        urlSuggestions.style.display = 'none';
        return;
    }

    try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tab?.url?.startsWith('http')) {
            showToast('Cannot get URL from the current tab.', 'error');
            return;
        }

        const url = new URL(tab.url);
        let suggestions;

        if (currentContext === 'redirect') {
            // For redirects, suggest exact URLs
            suggestions = [
                tab.url,
                `${url.protocol}//${url.hostname}`,
                `${url.protocol}//${url.hostname}/`
            ];
        } else {
            // For localStorage, suggest wildcard patterns
            suggestions = generateSuggestionsForUrl(url);
        }

        urlSuggestions.innerHTML = '';
        [...new Set(suggestions)].forEach(suggestion => {
            const item = document.createElement('div');
            item.className = 'suggestion-item';
            item.textContent = suggestion;
            item.addEventListener('click', () => {
                urlPatternInput.value = suggestion;
                urlSuggestions.style.display = 'none';
                if (currentContext === 'redirect') {
                    valueInput.focus();
                } else {
                    keyInput.focus();
                }
            });
            urlSuggestions.appendChild(item);
        });
        urlSuggestions.style.display = 'block';
    } catch (e) {
        showToast('Could not parse the current URL.', 'error');
        console.error("Error generating URL suggestions:", e);
    }
}

function generateSuggestionsForUrl(url) {
    const parts = url.hostname.split('.');
    const suggestions = new Set();
    suggestions.add(`${url.protocol}//${url.hostname}${url.pathname}`);
    suggestions.add(`${url.protocol}//${url.hostname}/*`);
    if (parts.length > 1) {
        suggestions.add(`*${parts.slice(-2).join('.')}/*`);
    }
    return Array.from(suggestions);
}

// --- Initialization ---
function initialize() {
    supportLink.innerHTML = ICONS.COFFEE;
    getCurrentUrlBtn.innerHTML = ICONS.TARGET;
    getSuggestionsBtn.innerHTML = ICONS.LIST;

    ruleForm.addEventListener('submit', handleFormSubmit);
    cancelEditBtn.addEventListener('click', exitEditMode);
    getCurrentUrlBtn.addEventListener('click', handleGetCurrentUrlClick);
    getSuggestionsBtn.addEventListener('click', handleGetSuggestionsClick);

    contextSwitcher.addEventListener('click', async (e) => {
        if (e.target.tagName === 'BUTTON') {
            currentContext = e.target.dataset.context;
            await exitEditMode(); // Reset form when switching context
        }
    });

    [activeRulesList, enabledRulesList, disabledRulesList].forEach(list => {
        list.addEventListener('click', handleRulesListClick);
        list.addEventListener('keydown', (e) => {
            const li = e.target.closest('li');
            if (!li) return;
            if (e.key === 'ArrowDown' && li.nextElementSibling) {
                e.preventDefault();
                li.nextElementSibling.focus();
            } else if (e.key === 'ArrowUp' && li.previousElementSibling) {
                e.preventDefault();
                li.previousElementSibling.focus();
            }
        });
    });

    document.addEventListener('click', (e) => {
        if (!getCurrentUrlBtn.contains(e.target) && !urlSuggestions.contains(e.target)) {
            urlSuggestions.style.display = 'none';
        }
        if (!getSuggestionsBtn.contains(e.target) && !kvSuggestions.contains(e.target)) {
            kvSuggestions.style.display = 'none';
        }
    });

    loadAndRenderRules().catch(error => {
        console.error("[Autostash] Failed to initialize the popup:", error);
        showToast("Error: Could not load rules.", "error");
    });
}

initialize();
