import { ICONS } from './icons.js';

const parser = new DOMParser();
export function setIcon(el, svg) {
    el.replaceChildren(parser.parseFromString(svg, 'image/svg+xml').documentElement);
}

const contextConfig = {
    localStorage: { name: 'LocalStorage', keyPlaceholder: 'Key', valuePlaceholder: 'Value', showKey: true },
    redirect: { name: 'Redirect', keyPlaceholder: 'N/A', valuePlaceholder: 'Redirect to URL', showKey: false },
};

/**
 * Creates a DOM element for a single rule.
 * @param {object} rule
 * @param {boolean} isActive
 * @param {HTMLTemplateElement} template
 * @param {number|null} editingRuleId
 * @returns {HTMLLIElement}
 */
export function createRuleElement(rule, isActive, template, editingRuleId) {
    const li = document.createElement('li');
    li.appendChild(template.content.cloneNode(true));
    li.dataset.ruleId = rule.id;
    li.setAttribute('tabindex', '0');
    li.classList.toggle('disabled', !rule.enabled);
    li.classList.toggle('editing', rule.id === editingRuleId);
    li.classList.toggle('active', isActive);

    const patternElement = li.querySelector('[data-role="pattern"]');
    patternElement.textContent = rule.pattern;
    patternElement.title = rule.pattern;

    li.querySelector('[data-role="key"]').textContent = rule.key;
    li.querySelector('[data-role="value"]').textContent = rule.value;

    li.querySelectorAll('[data-field]').forEach(el => el.style.display = 'none');
    const ruleType = rule.type || 'localStorage';
    li.querySelector(`[data-field="${ruleType === 'redirect' ? 'redirect' : 'key-value'}"]`).style.display = 'block';

    const isEnabled = rule.enabled !== false;
    const toggleBtn = li.querySelector('.toggle-btn');
    setIcon(toggleBtn, ICONS.POWER_ON);
    toggleBtn.classList.toggle('enabled', isEnabled);
    toggleBtn.title = isEnabled ? 'Disable rule' : 'Enable rule';
    toggleBtn.setAttribute('aria-label', isEnabled ? 'Disable rule' : 'Enable rule');

    setIcon(li.querySelector('.copy-btn'), ICONS.COPY);
    setIcon(li.querySelector('.edit-btn'), ICONS.EDIT);
    setIcon(li.querySelector('.delete-btn'), ICONS.TRASH);

    return li;
}

/**
 * Shows a toast notification. Max 3 visible; removed on animation end.
 * @param {string} message
 * @param {'success'|'error'} type
 */
export function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    toast.addEventListener('animationend', (e) => {
        if (e.animationName === 'toast-out') toast.remove();
    });
    container.appendChild(toast);
    // Limit to 3 visible toasts
    while (container.children.length > 3) {
        container.firstChild.remove();
    }
}

/**
 * Renders the key/value suggestions dropdown.
 * @param {Array<{key: string, value: string}>} items
 * @param {HTMLElement} kvSuggestions
 * @param {HTMLInputElement} keyInput
 * @param {HTMLInputElement} valueInput
 */
export function renderSuggestionsDropdown(items, kvSuggestions, keyInput, valueInput) {
    kvSuggestions.replaceChildren();
    if (items.length === 0) {
        const itemEl = document.createElement('div');
        itemEl.className = 'suggestion-item';
        itemEl.textContent = 'No items found on this page.';
        kvSuggestions.appendChild(itemEl);
    } else {
        items.forEach(item => {
            const itemEl = document.createElement('div');
            itemEl.className = 'kv-suggestion-item';
            const keyDiv = document.createElement('div');
            keyDiv.className = 'key';
            keyDiv.textContent = item.key;
            const valDiv = document.createElement('div');
            valDiv.className = 'value';
            valDiv.textContent = item.value;
            itemEl.appendChild(keyDiv);
            itemEl.appendChild(valDiv);
            itemEl.addEventListener('click', () => {
                keyInput.value = item.key;
                valueInput.value = item.value;
                kvSuggestions.style.display = 'none';
                valueInput.focus();
            });
            kvSuggestions.appendChild(itemEl);
        });
    }
    kvSuggestions.style.display = 'block';
}

/**
 * Updates form and context switcher UI for the current context.
 * @param {object} params
 * @param {string} params.currentContext
 * @param {number|null} params.editingRuleId
 * @param {object} params.els - DOM elements
 */
export function updateUIForContext({ currentContext, editingRuleId, els }) {
    const config = contextConfig[currentContext];

    els.formTitle.textContent = `Add New ${config.name} Rule`;
    els.rulesTitle.textContent = `Your ${config.name} Rules`;
    els.addRuleBtn.textContent = editingRuleId ? 'Update Rule' : 'Add Rule';

    const keyInputContainer = document.getElementById('key-input-container');
    keyInputContainer.style.display = config.showKey ? 'flex' : 'none';
    els.keyInput.required = config.showKey;
    els.keyInput.placeholder = config.keyPlaceholder;

    els.valueInput.placeholder = config.valuePlaceholder;
    els.urlPatternInput.placeholder = currentContext === 'redirect' ? 'Exact URL to match (e.g. https://site.com)' : 'URL pattern to match (supports wildcards)';
    els.urlPatternInput.title = currentContext === 'redirect' ? 'Enter the exact URL that should trigger the redirect' : 'URL pattern using wildcards like https://*.domain.com/*';

    els.contextSwitcher.querySelectorAll('button').forEach(btn => {
        const isActive = btn.dataset.context === currentContext;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-pressed', String(isActive));
    });
}

export { contextConfig };
