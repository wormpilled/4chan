// /var/www/html/violent_monkey/4chan/master.user.js
// ==UserScript==
// @name         4chan Master Controller
// @namespace    http://127.0.0.1/violent_monkey/
// @version      1.1
// @description  Master controller for 4chan enhancements
// @author       wormpilled
// @match        https://*.4chan.org/*
// @grant        GM_xmlhttpRequest
// @connect      a.4cdn.org
// @run-at       document-start
// ==/UserScript==

(function() {
	'use strict';
	
	// --- Global Namespace Setup ---
	window.VMUtils = window.VMUtils || {};
	
	// CRITICAL: Set up privileged functions IMMEDIATELY
	if (typeof GM_xmlhttpRequest !== 'undefined') {
		window.VMUtils.httpRequest = GM_xmlhttpRequest;
		// Also store it in a place the loaded scripts can definitely access
		window.ChanMaster_GM_xmlhttpRequest = GM_xmlhttpRequest;
		console.log('[4chan Master] ✅ GM_xmlhttpRequest attached to VMUtils.httpRequest and global reference');
	} else {
		console.error('[4chan Master] ❌ GM_xmlhttpRequest is not available!');
		// Create a non-functional placeholder to prevent crashes
		window.VMUtils.httpRequest = function() {
			throw new Error('GM_xmlhttpRequest is not available');
		};
	}
	
	// Configuration
	const CONFIG = {
		baseUrl: 'http://127.0.0.1/violent_monkey/4chan/',
		debug: true,
		scripts: [{
			name: 'ui-tweaks',
			file: 'scripts/ui-tweaks.js',
			enabled: true,
			runOn: ['document-ready'],
			conditions: () => true // Always run
		},
		{
			name: 'thread-enhancer',
			file: 'scripts/thread-enhancer.js',
			enabled: true,
			runOn: ['document-ready'],
			conditions: () => window.location.href.includes('/thread/') && document.querySelector('div.thread[id^="t"]')
		},
		{
			name: 'catalog-reformer',
			file: 'scripts/catalog-reformer.js',
			enabled: true,
			runOn: ['document-ready'],
			conditions: () => document.getElementById('threads') && window.location.pathname.endsWith('/catalog')
		},
		{
			name: 'post-highlighter',
			file: 'scripts/post-highlighter.js',
			enabled: true,
			runOn: ['document-ready'],
			conditions: () => window.location.href.includes('/thread/') // Run in threads
		}
		],
		styles: [
			'styles/custom.css'
		],
		utils: [
			'utils/helpers.js',
			'utils/storage.js'
		]
	};
	
	// Script Manager Class
	class ScriptManager {
		constructor() {
			this.loadedScripts = new Set();
			this.loadedStyles = new Set();
			this.scriptCache = new Map();
			this.isReady = false;
			
			this.log('🚀 4chan Master Controller initialized');
			this.log(`httpRequest available: ${typeof window.VMUtils.httpRequest === 'function'}`);
			this.init();
		}
		
		log(message, type = 'info') {
			if (!CONFIG.debug) return;
			const prefix = '[4chan Master]';
			const styles = {
				info: 'color: #8884FF',
				success: 'color: #4CAF50',
				warning: 'color: #FF9800',
				error: 'color: #F44336'
			};
			console.log(`%c${prefix} ${message}`, styles[type] || styles.info);
		}
		
		async init() {
			// Verify httpRequest is still available
			if (typeof window.VMUtils.httpRequest !== 'function') {
				this.log('CRITICAL: httpRequest not available during init!', 'error');
			}
			
			// Load all utility scripts first
			await this.loadUtilities();
			
			// Load styles and set up event listeners
			await this.loadStyles();
			this.setupEventListeners();
			
			if (document.readyState === 'loading') {
				document.addEventListener('DOMContentLoaded', () => this.onDocumentReady());
			} else {
				this.onDocumentReady();
			}
		}
		
		async loadUtilities() {
			this.log('📚 Loading utilities...');
			for (const util of CONFIG.utils) {
				try {
					await this.loadScript(`${CONFIG.baseUrl}${util}`, 'utility');
					this.log(`✅ Loaded utility: ${util}`, 'success');
				} catch (error) {
					this.log(`❌ Failed to load utility ${util}: ${error.message}`, 'error');
				}
			}
			
			// Verify httpRequest is still available after loading utilities
			if (typeof window.VMUtils.httpRequest !== 'function') {
				this.log('WARNING: httpRequest was overwritten by utilities!', 'warning');
				// Restore it
				if (typeof GM_xmlhttpRequest !== 'undefined') {
					window.VMUtils.httpRequest = GM_xmlhttpRequest;
					this.log('✅ Restored httpRequest function', 'success');
				}
			}
		}
		
		async loadStyles() {
			for (const style of CONFIG.styles) {
				await this.loadCSS(`${CONFIG.baseUrl}${style}`);
			}
		}
		
		setupEventListeners() {
			document.addEventListener('click', () => this.onUserInteraction(), { passive: true });
			document.addEventListener('keydown', () => this.onUserInteraction(), { passive: true });
			
			let currentUrl = location.href;
			setInterval(() => {
				if (location.href !== currentUrl) {
					currentUrl = location.href;
					this.onUrlChange();
				}
			}, 500);
		}
		
		async onDocumentReady() {
			this.isReady = true;
			this.log('📄 Document ready, loading scripts...');
			this.log(`httpRequest check: ${typeof window.VMUtils.httpRequest === 'function'}`);
			await this.loadScriptsByTrigger('document-ready');
			setTimeout(() => this.addDebugControls(), 2000);
		}
		
		async onUserInteraction() {
			if (!this.isReady) return;
			await this.loadScriptsByTrigger('user-interaction');
		}
		
		async onUrlChange() {
			this.log('🔄 URL changed, re-evaluating scripts...');
			this.loadedScripts.clear();
			await this.loadScriptsByTrigger('document-ready');
		}
		
		async loadScriptsByTrigger(trigger) {
			const scriptsToLoad = CONFIG.scripts.filter(script =>
			script.enabled &&
			script.runOn.includes(trigger) &&
			!this.loadedScripts.has(script.name)
			);
			
			this.log(`🔍 Checking ${scriptsToLoad.length} scripts for trigger: ${trigger}`);
			
			for (const script of scriptsToLoad) {
				try {
					const conditionsMet = script.conditions();
					this.log(`📋 Script ${script.name}: conditions ${conditionsMet ? '✅ met' : '❌ not met'}`);
					
					if (conditionsMet) {
						await this.loadScript(`${CONFIG.baseUrl}${script.file}`, script.name);
						this.loadedScripts.add(script.name);
					}
				} catch (error) {
					this.log(`❌ Error processing script ${script.name}: ${error.message}`, 'error');
				}
			}
		}
		
		async loadScript(url, name) {
			if (this.scriptCache.has(url)) {
				this.log(`📋 Using cached script: ${name}`);
				// Make sure httpRequest is still available before re-executing
				this.ensureHttpRequestAvailable();
				(1, eval)(this.scriptCache.get(url)); 
				return this.scriptCache.get(url);
			}
			
			try {
				this.log(`📥 Loading script: ${name} from ${url}`);
				const scriptContent = await new Promise((resolve, reject) => {
					GM_xmlhttpRequest({
						method: 'GET',
						url: url,
						headers: { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' },
						onload: res => (res.status === 200) ? resolve(res.responseText) : reject(new Error(`HTTP ${res.status}`)),
														onerror: res => reject(new Error(`Network error: ${res.statusText}`)),
														ontimeout: () => reject(new Error('Request timeout')),
														timeout: 10000
					});
				});
				
				// Ensure httpRequest is available before executing the script
				this.ensureHttpRequestAvailable();
				
				(1, eval)(scriptContent);
				
				this.log(`✅ Successfully executed: ${name}`, 'success');
				this.scriptCache.set(url, scriptContent);
				return scriptContent;
				
			} catch (error) {
				this.log(`❌ Failed to load ${name}: ${error.message}`, 'error');
				throw error;
			}
		}
		
		injectScript(scriptContent, name) {
			// This method is no longer used but kept for compatibility
		}
		
		ensureHttpRequestAvailable() {
			// Make sure VMUtils exists
			window.VMUtils = window.VMUtils || {};
			
			// Ensure httpRequest is available 
			if (typeof window.VMUtils.httpRequest !== 'function') {
				if (typeof GM_xmlhttpRequest !== 'undefined') {
					window.VMUtils.httpRequest = GM_xmlhttpRequest;
					this.log('🔧 Restored httpRequest function before script execution');
				} else {
					this.log('❌ Cannot restore httpRequest - GM_xmlhttpRequest not available', 'error');
				}
			}
		}
		
		async loadCSS(url) {
			if (this.loadedStyles.has(url)) return;
			
			try {
				const cssContent = await new Promise((resolve, reject) => {
					GM_xmlhttpRequest({
						method: 'GET',
						url: url,
						headers: { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' },
						onload: res => (res.status === 200) ? resolve(res.responseText) : reject(new Error(`HTTP ${res.status}`)),
														onerror: res => reject(new Error(`Network error: ${res.statusText}`)),
														timeout: 5000
					});
				});
				
				const style = document.createElement('style');
				style.textContent = cssContent;
				document.head.appendChild(style);
				this.loadedStyles.add(url);
				this.log(`🎨 Loaded stylesheet: ${url.split('/').pop()}`, 'success');
			} catch (error) {
				this.log(`❌ Failed to load CSS ${url}: ${error.message}`, 'error');
			}
		}
		
		addDebugControls() {
			if (document.querySelector('.debug-controls-4chan')) return;
			
			const debugPanel = document.createElement('div');
			debugPanel.className = 'debug-controls-4chan';
			debugPanel.style.cssText = `
			position: fixed; bottom: 10px; right: 10px; z-index: 10000;
			background: rgba(0,0,0,0.8); color: white; padding: 10px;
			border-radius: 5px; font-family: monospace; font-size: 12px;
			border: 1px solid #555;
			`;
			
			const loadedList = Array.from(this.loadedScripts).join(', ') || 'none';
			const httpReqStatus = typeof window.VMUtils.httpRequest === 'function' ? '✅' : '❌';
			debugPanel.innerHTML = `
			<div><strong>🍀 4chan Master</strong></div>
			<div>HTTP Req: ${httpReqStatus}</div>
			<div>Loaded: ${loadedList}</div>
			<button onclick="window.ChanMaster.forceLoadAll()" style="font-size:10px; padding: 2px 8px; background: #555; color: white; border: 1px solid #888; border-radius: 3px; cursor: pointer; margin-top: 5px;">
			Force Load All
			</button>
			`;
			document.body.appendChild(debugPanel);
		}
		
		async forceLoadAll() {
			this.log('🔧 Force loading all scripts...');
			for (const script of CONFIG.scripts) {
				if (!this.loadedScripts.has(script.name)) {
					try {
						await this.loadScript(`${CONFIG.baseUrl}${script.file}`, script.name);
						this.loadedScripts.add(script.name);
					} catch (error) {
						this.log(`❌ Failed to force load ${script.name}: ${error.message}`, 'error');
					}
				}
			}
		}
	}
	
	window.ChanMaster = new ScriptManager();
	
})();
