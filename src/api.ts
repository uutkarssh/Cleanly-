import type { CleanlyApi } from '../shared/types';
import { createAndroidBridge, isAndroidApp } from './android/bridge';
import { createMockApi } from './mock';

declare global {
  interface Window {
    cleanly?: CleanlyApi;
  }
}

/** True when the UI runs in a plain browser (npm run demo) with demo data. */
export const isDemo = !window.cleanly && !isAndroidApp;
export { isAndroidApp };

/** The bridge to the Electron main process or the Android native shell; in a browser it falls back to demo data. */
export const api: CleanlyApi = window.cleanly ?? (isAndroidApp ? createAndroidBridge() : createMockApi());
