// /var/www/html/violent_monkey/4chan/utils/storage.js
(function() {
    'use strict';
    
    window.VMUtils = window.VMUtils || {};

    if (window.VMUtils.storage) {
        return;
    }

    const log = (msg) => window.VMUtils?.log ? window.VMUtils.log(msg, 'info', 'VMStorage') : console.log(`[VMStorage] ${msg}`);

    class StorageManager {
        constructor() {
            this.prefix = 'vm-4chan-';
            log('🔧 LocalStorage manager loaded.');
        }

        _getKey(type, board) {
            return `${this.prefix}${type}-${board}`;
        }

        _getSet(key) {
            try {
                const item = localStorage.getItem(key);
                return item ? new Set(JSON.parse(item)) : new Set();
            } catch (e) {
                console.error(`[VMStorage] Error parsing storage key "${key}":`, e);
                return new Set();
            }
        }

        _saveSet(key, set) {
            localStorage.setItem(key, JSON.stringify(Array.from(set)));
        }

        // --- Watched Threads ---
        getWatched(board) {
            const key = this._getKey('watched', board);
            return Array.from(this._getSet(key));
        }

        addWatched(board, threadId) {
            const key = this._getKey('watched', board);
            const watched = this._getSet(key);
            if (!watched.has(threadId)) {
                watched.add(threadId.toString());
                this._saveSet(key, watched);
                log(`Added thread ${threadId} to watched on /${board}/`);
            }
        }

        removeWatched(board, threadId) {
            const key = this._getKey('watched', board);
            const watched = this._getSet(key);
            if (watched.has(threadId.toString())) {
                watched.delete(threadId.toString());
                this._saveSet(key, watched);
                log(`Removed thread ${threadId} from watched on /${board}/`);
            }
        }

        // --- Hidden Threads ---
        getHidden(board) {
            const key = this._getKey('hidden', board);
            return Array.from(this._getSet(key));
        }

        addHidden(board, threadId) {
            const key = this._getKey('hidden', board);
            const hidden = this._getSet(key);
             if (!hidden.has(threadId)) {
                hidden.add(threadId.toString());
                this._saveSet(key, hidden);
                log(`Hid thread ${threadId} on /${board}/`);
            }
        }

        removeHidden(board, threadId) {
            const key = this._getKey('hidden', board);
            const hidden = this._getSet(key);
            if (hidden.has(threadId.toString())) {
                hidden.delete(threadId.toString());
                this._saveSet(key, hidden);
                log(`Unhid thread ${threadId} on /${board}/`);
            }
        }
    }

    window.VMUtils.storage = new StorageManager();

})();