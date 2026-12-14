import type { CleanlyApi } from '../shared/types';
import { Capacitor } from '@capacitor/core';
import { createAndroidBridge, isAndroidApp } from './android/bridge';
import { createMockApi } from './mock';

declare global {
  interface Window {
    cleanly?: CleanlyApi;
  }
}

/** True when the UI runs in a plain browser (npm run demo) with demo data. */
export const isDemo = !window.cleanly && !Capacitor.isNativePlatform();
export { isAndroidApp };

/** The bridge to the Electron main process or the Android native shell; in a browser it falls back to demo data. */
// Forced (?android=1) mode keeps the demo mock: there is no native bridge in a browser.
export const api: CleanlyApi = window.cleanly ?? (Capacitor.isNativePlatform() ? createAndroidBridge() : createMockApi());
