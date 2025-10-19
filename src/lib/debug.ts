/**
 * Debug logging utility - only outputs when debug mode is enabled
 * Enable via URL: ?debug=2025-secure-debug
 */

let debugEnabled = false;

if (typeof window !== 'undefined') {
  // Check sessionStorage first (persists during session)
  debugEnabled = sessionStorage.getItem('debugMode') === 'true';
}

/**
 * Initialize debug mode from URL parameter
 * Call this once on app mount
 */
export function initDebugMode() {
  if (typeof window === 'undefined') return;

  const params = new URLSearchParams(window.location.search);
  const debugParam = params.get('debug');
  const expectedToken = process.env.NEXT_PUBLIC_DEBUG_TOKEN;

  if (debugParam === expectedToken) {
    debugEnabled = true;
    sessionStorage.setItem('debugMode', 'true');
    console.log('[DEBUG MODE ENABLED]');
  } else if (debugParam === 'off') {
    debugEnabled = false;
    sessionStorage.removeItem('debugMode');
    console.log('[DEBUG MODE DISABLED]');
  }
}

/**
 * Debug log - only outputs when debug mode is enabled
 * Use this instead of console.log for debug messages
 */
export function debugLog(...args: unknown[]) {
  if (debugEnabled) {
    console.log(...args);
  }
}
