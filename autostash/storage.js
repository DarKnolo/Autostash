/* global chrome */

/** @returns {Promise<Array>} */
export async function loadRules() {
    const { rules = [] } = await chrome.storage.sync.get({ rules: [] });
    return rules;
}

/** @param {Array} rules */
export async function saveRules(rules) {
    await chrome.storage.sync.set({ rules });
}
