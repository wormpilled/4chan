// /var/www/html/violent_monkey/4chan/scripts/catalog-reformer.js
(function() {
	'use strict';
	const log = (msg, level = 'info') => {
		if (window.VMUtils && window.VMUtils.log) {
			window.VMUtils.log(msg, level, 'CatalogReformer');
		} else {
			console[level](`[Catalog Reformer] ${msg}`);
		}
	};

	let threads = []; // Master list of all thread data objects
	let watchedThreads = [];
	let allThreads = [];
	let hiddenThreads = [];

	let modalOpen = false;
	let httpRequest = null;

	let focusedColumn = 'all'; // 'all', 'watched', or 'hidden'
	let allThreadsIndex = -1;
	let watchedThreadsIndex = -1;
	let hiddenThreadsIndex = -1;


	function initHttpRequest() {
		// Try VMUtils first
		if (window.VMUtils && typeof window.VMUtils.httpRequest === 'function') {
			httpRequest = window.VMUtils.httpRequest;
			log('Using VMUtils.httpRequest');
			return true;
		}

		// Try the global reference stored by master script
		if (window.ChanMaster_GM_xmlhttpRequest) {
			httpRequest = window.ChanMaster_GM_xmlhttpRequest;
			log('Using ChanMaster_GM_xmlhttpRequest');
			return true;
		}

		// Try accessing GM_xmlhttpRequest from parent context/unsafeWindow
		if (typeof unsafeWindow !== 'undefined' && unsafeWindow.GM_xmlhttpRequest) {
			httpRequest = unsafeWindow.GM_xmlhttpRequest;
			log('Using unsafeWindow.GM_xmlhttpRequest');
			return true;
		}

		// Check if we can use fetch as a fallback (may have CORS issues)
		if (typeof fetch !== 'undefined') {
			httpRequest = function(options) {
				fetch(options.url, {
					method: options.method || 'GET',
					headers: options.headers || {}
				}).then(response => {
					if (response.ok) {
						return response.text();
					}
					throw new Error(`HTTP ${response.status}`);
				}).then(text => {
					if (options.onload) {
						options.onload({
							status: 200,
							responseText: text
						});
					}
				}).catch(error => {
					if (options.onerror) {
						options.onerror({
							statusText: error.message
						});
					}
				});
			};
			log('Using fetch as fallback (may have CORS limitations)');
			return true;
		}

		log('No httpRequest function found anywhere!', 'error');
		return false;
	}

	function createThreadElement(threadData, originalIndex, context) {
		let actionsHtml = '';
		switch (context) {
			case 'watched':
				actionsHtml = `
                <span class="thread-action-btn thread-action-unwatch" title="Unwatch this thread (hotkey: a)">Unwatch</span>
                <span class="thread-action-btn thread-action-hide" title="Hide this thread (hotkey: x)">Hide</span>`;
				break;
			case 'hidden':
				actionsHtml = `
                <span class="thread-action-btn thread-action-unhide" title="Unhide this thread (hotkey: x)">Unhide</span>
                <span class="thread-action-btn thread-action-watch" title="Watch this thread (hotkey: a)">Watch</span>`;
				break;
			default: // normal
				actionsHtml = `
                <span class="thread-action-btn thread-action-watch" title="Watch this thread (hotkey: a)">Watch</span>
                <span class="thread-action-btn thread-action-hide" title="Hide this thread (hotkey: x)">Hide</span>`;
				break;
		}

		const newItem = document.createElement('div');
		newItem.className = `reformed-thread-item context-${context}`;
		newItem.dataset.threadId = threadData.id;
		newItem.dataset.originalIndex = originalIndex;

		newItem.innerHTML = `
            <a href="${threadData.href}" class="reformed-thread-link-wrapper">
                <img src="${threadData.thumb}" class="reformed-thread-thumb" loading="lazy">
            </a>
            <div class="reformed-thread-details">
                <div class="reformed-thread-meta">
                    <span class="reformed-thread-subject">${threadData.subject || '<em>No Subject</em>'}</span>
                    <div class="reformed-thread-meta-actions">
                        <span class="reformed-thread-action-json thread-action-btn" title="View Thread JSON (hotkey: i)">JSON</span>
                        ${actionsHtml}
                    </div>
                </div>
                <p class="reformed-thread-comment">${threadData.comment}</p>
                <div class="reformed-thread-stats">R: ${threadData.replies} / I: ${threadData.images}</div>
            </div>`;

		return newItem;
	}

	function populateColumns() {
		const board = window.location.pathname.split('/')[1];
		const watchedThreadIds = new Set(VMUtils.storage.getWatched(board));
		const hiddenThreadIds = new Set(VMUtils.storage.getHidden(board));

		const allContent = document.getElementById('all-threads-content');
		const watchedContent = document.getElementById('watched-threads-content');
		const hiddenContent = document.getElementById('hidden-threads-content');
		allContent.innerHTML = '';
		watchedContent.innerHTML = '';
		hiddenContent.innerHTML = '';

		allThreads = threads.filter(t => !watchedThreadIds.has(t.id) && !hiddenThreadIds.has(t.id));
		watchedThreads = threads.filter(t => watchedThreadIds.has(t.id));
		hiddenThreads = threads.filter(t => hiddenThreadIds.has(t.id));

		const threadMap = new Map(threads.map((t, i) => [t.id, i]));

		allThreads.forEach(thread => allContent.appendChild(createThreadElement(thread, threadMap.get(thread.id), 'normal')));
		watchedThreads.forEach(thread => watchedContent.appendChild(createThreadElement(thread, threadMap.get(thread.id), 'watched')));
		hiddenThreads.forEach(thread => hiddenContent.appendChild(createThreadElement(thread, threadMap.get(thread.id), 'hidden')));

		document.getElementById('all-count').textContent = allThreads.length;
		document.getElementById('watched-count').textContent = watchedThreads.length;
		document.getElementById('hidden-count').textContent = hiddenThreads.length;

		allThreadsIndex = Math.min(allThreadsIndex, allThreads.length - 1);
		watchedThreadsIndex = Math.min(watchedThreadsIndex, watchedThreads.length - 1);
		hiddenThreadsIndex = Math.min(hiddenThreadsIndex, hiddenThreads.length - 1);

		updateHighlight();
	}

	function toggleWatchStatus(board, threadId) {
		const isWatched = VMUtils.storage.getWatched(board).includes(threadId);
		if (isWatched) {
			VMUtils.storage.removeWatched(board, threadId);
			VMUtils.showNotification(`Thread ${threadId} unwatched.`, 'info');
		} else {
			VMUtils.storage.removeHidden(board, threadId);
			VMUtils.storage.addWatched(board, threadId);
			VMUtils.showNotification(`Thread ${threadId} watched.`, 'success');
		}
		populateColumns();
	}

	function toggleHideStatus(board, threadId) {
		const isHidden = VMUtils.storage.getHidden(board).includes(threadId);
		if (isHidden) {
			VMUtils.storage.removeHidden(board, threadId);
			VMUtils.showNotification(`Thread ${threadId} unhidden.`, 'info');
		} else {
			VMUtils.storage.removeWatched(board, threadId);
			VMUtils.storage.addHidden(board, threadId);
			VMUtils.showNotification(`Thread ${threadId} hidden.`, 'error');
		}
		populateColumns();
	}

	async function buildReformedCatalog() {
		try {
			const originalContainer = await window.VMUtils.waitForElement('#threads', 5000);
			originalContainer.style.display = 'none';

			const newContainer = document.createElement('div');
			newContainer.id = 'reformed-catalog-container';
			newContainer.innerHTML = `
                <div id="reformed-catalog-controls">
                    <button id="toggle-hidden-btn" class="control-btn">Show Hidden</button>
                </div>
                <div id="reformed-catalog-columns-wrapper">
                    <div id="all-threads-column" class="miller-column focused">
                        <div class="miller-column-header">Threads (<span id="all-count">0</span>)</div>
                        <div class="miller-column-content" id="all-threads-content"></div>
                    </div>
                    <div id="watched-threads-column" class="miller-column">
                        <div class="miller-column-header">Watched (<span id="watched-count">0</span>)</div>
                        <div class="miller-column-content" id="watched-threads-content"></div>
                    </div>
                    <div id="hidden-threads-column" class="miller-column" style="display: none;">
                        <div class="miller-column-header">Hidden (<span id="hidden-count">0</span>)</div>
                        <div class="miller-column-content" id="hidden-threads-content"></div>
                    </div>
                </div>`;
			originalContainer.parentElement.insertBefore(newContainer, originalContainer.nextSibling);

			threads = Array.from(originalContainer.querySelectorAll('.thread')).map(threadEl => {
				const id = threadEl.id.replace('thread-', '');
				const metaText = threadEl.querySelector('.meta')?.textContent || '';
				const teaserEl = threadEl.querySelector('.teaser');
				let subject = teaserEl?.querySelector('b')?.textContent.trim() || '';
				let comment = (subject ? teaserEl.querySelector('b').nextSibling?.textContent.trim() : teaserEl?.textContent.trim()) || '';
				return {
					id,
					board: window.location.pathname.split('/')[1],
					thumb: threadEl.querySelector('.thumb')?.src,
					subject,
					comment,
					replies: (metaText.match(/R:\s*(\d+)/) || [])[1] || '0',
					images: (metaText.match(/I:\s*(\d+)/) || [])[1] || '0',
					href: threadEl.querySelector('a')?.href,
				};
			});

			log(`Processed ${threads.length} threads.`);
			populateColumns();
			if (allThreads.length > 0) {
				allThreadsIndex = 0;
				updateHighlight();
			}

			document.getElementById('toggle-hidden-btn').addEventListener('click', toggleHiddenColumn);

			newContainer.addEventListener('click', (e) => {
				const target = e.target;
				if (target.classList.contains('thread-action-btn')) {
					e.preventDefault();
					e.stopPropagation();
					const threadItem = target.closest('.reformed-thread-item');
					if (!threadItem) return;

					const threadId = threadItem.dataset.threadId;
					const board = window.location.pathname.split('/')[1];

					if (target.matches('.reformed-thread-action-json')) {
						showJsonModal(parseInt(threadItem.dataset.originalIndex, 10));
					} else if (target.matches('.thread-action-watch, .thread-action-unwatch')) {
						toggleWatchStatus(board, threadId);
					} else if (target.matches('.thread-action-hide, .thread-action-unhide')) {
						toggleHideStatus(board, threadId);
					}
				}
			});

		} catch (error) {
			log(`Failed to reform catalog: ${error.message}`, 'error');
		}
	}

	function toggleHiddenColumn() {
		const hiddenColumn = document.getElementById('hidden-threads-column');
		const btn = document.getElementById('toggle-hidden-btn');
		const isVisible = hiddenColumn.style.display !== 'none';
		if (isVisible) {
			hiddenColumn.style.display = 'none';
			btn.textContent = 'Show Hidden';
			if (focusedColumn === 'hidden') {
				switchFocus(1); // Move focus away from hidden column
			}
		} else {
			hiddenColumn.style.display = 'flex';
			btn.textContent = 'Hide Hidden';
		}
	}

	function updateHighlight() {
		document.querySelectorAll('.reformed-thread-item.highlighted').forEach(el => el.classList.remove('highlighted'));
		let targetEl;
		if (focusedColumn === 'all' && allThreadsIndex > -1) {
			targetEl = document.querySelector(`#all-threads-content .reformed-thread-item:nth-child(${allThreadsIndex + 1})`);
		} else if (focusedColumn === 'watched' && watchedThreadsIndex > -1) {
			targetEl = document.querySelector(`#watched-threads-content .reformed-thread-item:nth-child(${watchedThreadsIndex + 1})`);
		} else if (focusedColumn === 'hidden' && hiddenThreadsIndex > -1) {
			targetEl = document.querySelector(`#hidden-threads-content .reformed-thread-item:nth-child(${hiddenThreadsIndex + 1})`);
		}
		if (targetEl) {
			targetEl.classList.add('highlighted');
			targetEl.scrollIntoView({
				behavior: 'smooth',
				block: 'center'
			});
		}
	}

	function updateFocus() {
		document.querySelectorAll('.miller-column').forEach(col => col.classList.remove('focused'));
		const focusedEl = document.getElementById(`${focusedColumn}-threads-column`);
		if (focusedEl) focusedEl.classList.add('focused');

		if (focusedColumn === 'all' && allThreadsIndex < 0 && allThreads.length > 0) allThreadsIndex = 0;
		if (focusedColumn === 'watched' && watchedThreadsIndex < 0 && watchedThreads.length > 0) watchedThreadsIndex = 0;
		if (focusedColumn === 'hidden' && hiddenThreadsIndex < 0 && hiddenThreads.length > 0) hiddenThreadsIndex = 0;
		updateHighlight();
	}

	function switchFocus(direction = 1) {
		const hiddenColVisible = document.getElementById('hidden-threads-column').style.display !== 'none';
		const visibleColumns = ['all', 'watched'];
		if (hiddenColVisible) visibleColumns.push('hidden');

		const currentVisibleIndex = visibleColumns.indexOf(focusedColumn);
		let nextVisibleIndex = (currentVisibleIndex + direction + visibleColumns.length) % visibleColumns.length;
		focusedColumn = visibleColumns[nextVisibleIndex];
		updateFocus();
	}

	function navigate(direction) {
		if (focusedColumn === 'all') {
			allThreadsIndex = Math.max(0, Math.min(allThreads.length - 1, allThreadsIndex + direction));
		} else if (focusedColumn === 'watched') {
			watchedThreadsIndex = Math.max(0, Math.min(watchedThreads.length - 1, watchedThreadsIndex + direction));
		} else if (focusedColumn === 'hidden') {
			hiddenThreadsIndex = Math.max(0, Math.min(hiddenThreads.length - 1, hiddenThreadsIndex + direction));
		}
		updateHighlight();
	}

	function getCurrentOriginalIndex() {
		const highlighted = document.querySelector('.reformed-thread-item.highlighted');
		return highlighted ? parseInt(highlighted.dataset.originalIndex, 10) : -1;
	}

	function performActionOnCurrent(actionFn) {
		const originalIndex = getCurrentOriginalIndex();
		if (originalIndex !== -1) {
			actionFn(originalIndex);
		}
	}

	function performStateChangeOnCurrent(actionFn) {
		const originalIndex = getCurrentOriginalIndex();
		if (originalIndex !== -1) {
			const thread = threads[originalIndex];
			actionFn(thread.board, thread.id);
		}
	}

	function showJsonModal(threadIndex) {
		if (!httpRequest) {
			log('Cannot fetch JSON, httpRequest function not available.', 'error');
			VMUtils.showNotification('Error: Cannot fetch thread data.', 'error');
			return;
		}
		if (threadIndex === -1 || modalOpen) return;
		modalOpen = true;
		const thread = threads[threadIndex];
		const modalOverlay = document.createElement('div');
		modalOverlay.id = 'json-modal-overlay';
		modalOverlay.innerHTML = `<div id="json-modal-content"><div class="modal-loader">Loading JSON...</div></div>`;
		document.body.appendChild(modalOverlay);
		modalOverlay.addEventListener('click', (e) => {
			if (e.target === modalOverlay) {
				modalOverlay.remove();
				modalOpen = false;
			}
		});

		const url = `https://a.4cdn.org/${thread.board}/thread/${thread.id}.json`;
		httpRequest({
			method: 'GET',
			url: url,
			onload: function(response) {
				const modalContent = document.getElementById('json-modal-content');
				if (!modalContent) return;
				if (response.status >= 200 && response.status < 300) {
					try {
						const data = JSON.parse(response.responseText);
						modalContent.innerHTML = `<h3>JSON for >>${thread.id}</h3><hr><pre class="json-modal-pre">${JSON.stringify(data, null, 2)}</pre>`;
					} catch (e) {
						modalContent.innerHTML = `<p>Error parsing JSON for thread ${thread.id}.</p>`;
					}
				} else {
					modalContent.innerHTML = `<p>HTTP Error ${response.status} fetching thread ${thread.id}.</p>`;
				}
			},
			onerror: (res) => {
				const m = document.getElementById('json-modal-content');
				if (m) m.innerHTML = `<p>Network error fetching thread.</p>`;
			}
		});
	}

	function handleKeyDown(e) {
		if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

		if (modalOpen) {
			if (e.key === 'Escape') {
				document.getElementById('json-modal-overlay')?.remove();
				modalOpen = false;
				e.preventDefault();
			}
			return;
		}

		switch (e.key) {
			case 'j':
			case 's':
				navigate(1);
				e.preventDefault();
				break;
			case 'k':
			case 'w':
				navigate(-1);
				e.preventDefault();
				break;
			case 'l':
			case 'Tab':
				switchFocus(1);
				e.preventDefault();
				break;
			case 'h':
				switchFocus(-1);
				e.preventDefault();
				break;
			case 'a':
				performStateChangeOnCurrent(toggleWatchStatus);
				e.preventDefault();
				break;
			case 'x':
				performStateChangeOnCurrent(toggleHideStatus);
				e.preventDefault();
				break;
			case 'i':
				performActionOnCurrent(showJsonModal);
				e.preventDefault();
				break;
			case 'Enter':
				const highlighted = document.querySelector('.reformed-thread-item.highlighted .reformed-thread-link-wrapper');
				if (highlighted) highlighted.click();
				e.preventDefault();
				break;
		}
	}

	function initialize() {
		if (!window.VMUtils || !window.VMUtils.waitForElement || !window.VMUtils.storage) {
			log('VMUtils not ready, retrying...', 'warn');
			setTimeout(initialize, 100);
			return;
		}

		if (!initHttpRequest()) {
			log('Could not initialize httpRequest immediately. Will try again.', 'warn');
			setTimeout(() => {
				if (initHttpRequest()) {
					log('Successfully initialized httpRequest after delay.');
				} else {
					log('Could not initialize httpRequest after delay. API features will fail.', 'error');
				}
			}, 500);
		}

		log('Loaded. Building catalog...');
		buildReformedCatalog();
		document.addEventListener('keydown', handleKeyDown);
	}

	initialize();
})();
