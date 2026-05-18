#!/usr/bin/env node
/**
 * Build script for Autostash — generates browser-specific packages.
 * Usage: node build.js
 * Output: dist/chrome/, dist/firefox/
 */
import { cpSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const src = resolve(__dirname, 'autostash');
const dist = resolve(__dirname, 'dist');

// Clean
rmSync(dist, { recursive: true, force: true });

// --- Chrome / Edge ---
const chromeDist = resolve(dist, 'chrome');
cpSync(src, chromeDist, { recursive: true });

// --- Firefox ---
const firefoxDist = resolve(dist, 'firefox');
cpSync(src, firefoxDist, { recursive: true });

// Patch Firefox manifest
const manifest = JSON.parse(readFileSync(resolve(firefoxDist, 'manifest.json'), 'utf8'));

// Firefox uses "scripts" instead of "service_worker"
manifest.background = { scripts: ['background.js'], type: 'module' };

// Add Firefox addon ID and data collection disclosure
manifest.browser_specific_settings = {
    gecko: {
        id: 'autostash@darknolo',
        strict_min_version: '140.0',
        data_collection_permissions: { required: ['none'], optional: [] }
    }
};

// Firefox doesn't allow empty rule_resources array
delete manifest.declarative_net_request;

// Remove default_popup — Firefox will use action.onClicked to open a popup window
// so the file picker doesn't kill the extension
delete manifest.action.default_popup;

writeFileSync(resolve(firefoxDist, 'manifest.json'), JSON.stringify(manifest, null, 2));

console.log('✓ dist/chrome/ — ready for Chrome & Edge');
console.log('✓ dist/firefox/ — ready for Firefox');
