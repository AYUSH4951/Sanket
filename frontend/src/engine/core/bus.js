/**
 * Lightweight framework-free pub/sub event bus for Sanket core modules.
 * Supported events (see docs/INTERFACES.md):
 * 'alert', 'alert:clear', 'sign:state', 'sign:word', 'sign:sentence',
 * 'caption:partial', 'caption:final', 'speech:speaking', 'perm:change', 'error'
 */

/** @type {Map<string, Set<Function>>} */
const listeners = new Map();

/**
 * Subscribe a listener to an event.
 * @param {string} event
 * @param {(payload?: any) => void} fn
 * @returns {() => void} Unsubscribe function
 */
export function on(event, fn) {
  if (typeof fn !== 'function') {
    throw new TypeError('Event listener must be a function');
  }
  let set = listeners.get(event);
  if (!set) {
    set = new Set();
    listeners.set(event, set);
  }
  set.add(fn);
  return () => off(event, fn);
}

/**
 * Unsubscribe a listener from an event.
 * @param {string} event
 * @param {Function} fn
 */
export function off(event, fn) {
  const set = listeners.get(event);
  if (!set) return;
  set.delete(fn);
  if (set.size === 0) {
    listeners.delete(event);
  }
}

/**
 * Emit an event with an optional payload to all current subscribers.
 * @param {string} event
 * @param {any} [payload]
 */
export function emit(event, payload) {
  const set = listeners.get(event);
  if (!set) return;
  for (const fn of [...set]) {
    fn(payload);
  }
}
