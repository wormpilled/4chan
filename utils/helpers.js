// /var/www/html/violent_monkey/4chan/utils/helpers.js
(function() {
	'use strict';
	
	window.VMUtils = window.VMUtils || {};

	if (window.VMUtils.isHelpersLoaded) {
		return;
	}

	const newUtils = {
		waitForElement: function(selector, timeout = 5000, parent = document.body) {
			return new Promise((resolve, reject) => {
				const element = parent.querySelector(selector);
				if (element) {
					resolve(element);
					return;
				}

				let observer;
				let intervalId;
				let timeoutId;

				const cleanup = () => {
					if (observer) observer.disconnect();
					if (intervalId) clearInterval(intervalId);
					if (timeoutId) clearTimeout(timeoutId);
				};

				const check = () => {
					const el = parent.querySelector(selector);
					if (el) {
						cleanup();
						resolve(el);
					}
				};

				observer = new MutationObserver(check);
				observer.observe(document.body, { childList: true, subtree: true });
				intervalId = setInterval(check, 100);

				timeoutId = setTimeout(() => {
					cleanup();
					reject(new Error(`Element ${selector} not found within ${timeout}ms`));
				}, timeout);
			});
		},
		
		debounce: function(func, wait) {
			let timeout;
			return function executedFunction(...args) {
				const later = () => {
					clearTimeout(timeout);
					func(...args);
				};
				clearTimeout(timeout);
				timeout = setTimeout(later, wait);
			};
		},
		
		log: function(message, level = 'info', component = 'VMUtils') {
			const timestamp = new Date().toLocaleTimeString();
			const prefix = `[${timestamp}] [${component}]`;
			const style = 'color: #8884FF'; // Default color for util logs
			console[level](`%c${prefix} ${message}`, style);
		},
		
		showNotification: function(message, type = 'info', duration = 4000) {
			const colors = {
				info: '#2c3e50',
				success: '#27ae60',
				error: '#c0392b'
			};
			
			const notification = document.createElement('div');
			notification.id = `vm-notification-${Date.now()}`;
			notification.style.cssText = `
                position: fixed; bottom: 20px; left: 20px; background: ${colors[type] || colors.info}; color: white;
                padding: 12px 20px; border-radius: 8px; font-family: system-ui, sans-serif;
                font-size: 14px; z-index: 10001; box-shadow: 0 5px 15px rgba(0,0,0,0.3);
                opacity: 0; transform: translateY(-30px);
                transition: all 0.4s cubic-bezier(0.25, 1, 0.5, 1);
            `;
			notification.textContent = message;
			document.body.appendChild(notification);
			
			setTimeout(() => {
				notification.style.opacity = '1';
				notification.style.transform = 'translateY(0)';
			}, 50);
			
			const remove = () => {
				if (!document.body.contains(notification)) return;
				notification.style.opacity = '0';
				notification.style.transform = 'translateY(-30px)';
				setTimeout(() => notification.remove(), 500);
			};
			
			const update = (newMessage, newType) => {
				notification.textContent = newMessage;
				if (newType && colors[newType]) {
					notification.style.backgroundColor = colors[newType];
				}
			};
			
			const timeoutId = setTimeout(remove, duration);
			
			return {
				remove: () => {
					clearTimeout(timeoutId);
					remove();
				},
				update
			};
		}
	};

	// Add helpers to the namespace, but do not overwrite existing properties
	// This makes the load order more robust.
	for (const key in newUtils) {
		if (!Object.prototype.hasOwnProperty.call(window.VMUtils, key)) {
			window.VMUtils[key] = newUtils[key];
		}
	}
	
	window.VMUtils.isHelpersLoaded = true;
	
	// Use its own logger if it exists, otherwise fallback to console.log
	const logFn = window.VMUtils.log || console.log;
	logFn('🔧 Violent Monkey Helpers loaded and populated.', 'info', 'VMUtils');
	
})();