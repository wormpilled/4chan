// /var/www/html/violent_monkey/4chan/scripts/post-highlighter.js
(function() {
    'use strict';
    const log = (msg, level = 'info') => window.VMUtils?.log(msg, level, 'PostHighlighter');

    let postCache = new Map();
    let currentPopup = null;
    let hideTimeout = null;

    function createPopup() {
        if (document.getElementById('post-lookup-popup')) {
            return document.getElementById('post-lookup-popup');
        }
        const popup = document.createElement('div');
        popup.id = 'post-lookup-popup';
        popup.style.display = 'none';
        document.body.appendChild(popup);
        return popup;
    }

    function showPostPopup(event, postData) {
        clearTimeout(hideTimeout);
        const target = event.target;
        const popup = createPopup();
        
        popup.innerHTML = `
            <div class="post-popup-header">
                <span class="post-popup-no">No. ${postData.no}</span>
                <span class="post-popup-time">${postData.now}</span>
            </div>
            <div class="post-popup-body">${postData.com || '...'}</div>
        `;

        const rect = target.getBoundingClientRect();
        popup.style.display = 'block';
        popup.style.top = `${window.scrollY + rect.bottom + 5}px`;
        popup.style.left = `${window.scrollX + rect.left}px`;

        currentPopup = popup;
        popup.addEventListener('mouseenter', () => clearTimeout(hideTimeout));
        popup.addEventListener('mouseleave', hidePostPopup);
    }

    function hidePostPopup() {
        if (currentPopup) {
            hideTimeout = setTimeout(() => {
                if(currentPopup) currentPopup.style.display = 'none';
                currentPopup = null;
            }, 300);
        }
    }

    async function fetchPost(board, threadId, postId) {
        const cacheKey = `${board}-${postId}`;
        if (postCache.has(cacheKey)) {
            const cached = postCache.get(cacheKey);
            if (cached) return cached; // Return post object
            throw new Error(`Post ${postId} not found in cache.`); // Throw if it was a cached miss (null)
        }

        return new Promise((resolve, reject) => {
            if (!window.VMUtils || typeof window.VMUtils.httpRequest !== 'function') {
                return reject(new Error('httpRequest utility not available.'));
            }

            const url = `https://a.4cdn.org/${board}/thread/${threadId}.json`;
            window.VMUtils.httpRequest({
                method: 'GET',
                url: url,
                onload: function(response) {
                    if (response.status >= 200 && response.status < 300) {
                        try {
                            const data = JSON.parse(response.responseText);
                            let foundPost = null;
                            for (const post of data.posts) {
                                // Populate cache for all posts in the thread
                                postCache.set(`${board}-${post.no}`, post);
                                if (post.no == postId) {
                                    foundPost = post;
                                }
                            }
                            if (foundPost) {
                                resolve(foundPost);
                            } else {
                                // Cache the miss
                                postCache.set(cacheKey, null);
                                reject(new Error(`Post ${postId} not found in thread ${threadId}.`));
                            }
                        } catch (e) {
                            reject(new Error(`JSON parse error: ${e.message}`));
                        }
                    } else {
                         reject(new Error(`HTTP Error: ${response.status}`));
                    }
                },
                onerror: (res) => reject(new Error(`Network error fetching thread: ${res.statusText}`)),
            });
        });
    }

    function enhancePostLinks() {
        const quotelinks = document.querySelectorAll('a.quotelink');
        const board = window.location.pathname.split('/')[1];
        const threadMatch = window.location.pathname.match(/\/thread\/(\d+)/);
        if (!threadMatch) return;
        const currentThreadId = threadMatch[1];

        quotelinks.forEach(link => {
            if (link.dataset.enhanced) return;
            link.dataset.enhanced = 'true';

            link.addEventListener('mouseenter', async (event) => {
                const postId = link.textContent.replace('>>', '');
                try {
                    const postData = await fetchPost(board, currentThreadId, postId);
                    if (postData) {
                        showPostPopup(event, postData);
                    }
                } catch (error) {
                    log(error.message, 'error');
                }
            });

            link.addEventListener('mouseleave', hidePostPopup);
        });
    }

    function initialize() {
        if (!window.VMUtils) {
            log('VMUtils not ready, retrying...', 'warn');
            setTimeout(initialize, 100);
            return;
        }
        log('Loaded. Enhancing post links...');
        
        enhancePostLinks();
        
        // Use MutationObserver for new posts loaded via auto-update
        const observer = new MutationObserver(() => enhancePostLinks());
        const threadEl = document.querySelector('.thread');
        if (threadEl) {
            observer.observe(threadEl, { childList: true, subtree: false });
        }
    }

    initialize();
})();