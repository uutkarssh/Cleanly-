import { Capacitor, registerPlugin } from '@capacitor/core';
import type {
  AiAdvice, CleanResult, CleanlyApi, DiskInfo, DuplicateGroup, FeedbackResult, InstalledApp,
  JunkCategory, LargeFile, ProtectionStatus, ScanProgress, Settings, SpaceNode, StartupItem,
  SystemInfo, TipsProfile,
} from '../../shared/types';

/** The native Cleanly plugin registered by MainActivity (CleanlyPlugin.kt). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const native = registerPlugin<any>('Cleanly');

// A QA-only override: ?android=1 in a plain browser forces the mobile shell
// (tabbar + More sheet) with mock data, so the layout can be screenshot-tested
// without a device. It never routes native calls: the demo mock stays in place.
const forced = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('android') === '1';

export const isAndroidApp = Capacitor.isNativePlatform() || forced;

/** Capacitor results are objects; arrays arrive wrapped as { value: [...] }. */
async function invoke<T>(method: string, args?: Record<string, unknown>): Promise<T> {
  const res = (await native[method](args ?? {})) as T | { value: T };
  if (res && typeof res === 'object' && 'value' in (res as Record<string, unknown>)) {
    return (res as { value: T }).value;
  }
  return res as T;
}

export interface TrashItem { id: string; name: string; from: string; size: number; trashedAt: number }

/** Android-only surface (trash + special access grants); null elsewhere. */
export interface AndroidExtras {
  listTrash(): Promise<TrashItem[]>;
  restoreFromTrash(id: string): Promise<{ ok: boolean; message: string }>;
  emptyTrash(ids: string[] | null): Promise<{ freed: number; removed: number }>;
  hasAllFilesAccess(): Promise<boolean>;
  requestAllFilesAccess(): Promise<boolean>;
  hasUsageAccess(): Promise<boolean>;
  requestUsageAccess(): Promise<boolean>;
  openStorageSettings(): Promise<void>;
}

// In forced (QA) mode there is no native side: extras stay null and the mobile
// shell still renders; the demo mock answers every CleanlyApi call.
export const androidExtras: AndroidExtras | null = Capacitor.isNativePlatform()
  ? {
      listTrash: () => invoke('listTrash'),
      restoreFromTrash: (id) => invoke('restoreFromTrash', { id }),
      emptyTrash: (ids) => invoke('emptyTrash', ids === null ? {} : { ids }),
      hasAllFilesAccess: async () => (await native.hasAllFilesAccess()).granted === true,
      requestAllFilesAccess: async () => (await native.requestAllFilesAccess()).granted === true,
      hasUsageAccess: async () => (await native.hasUsageAccess()).granted === true,
      requestUsageAccess: async () => (await native.requestUsageAccess()).granted === true,
      openStorageSettings: () => native.openStorageSettings(),
    }
  : null;

export function createAndroidBridge(): CleanlyApi {
  return {
    system: () => invoke<SystemInfo>('system'),
    disk: () => invoke<DiskInfo>('disk'),
    disks: () => invoke<DiskInfo[]>('disks'),
    fileIcons: () => Promise.resolve({}),
    scanJunk: () => invoke<JunkCategory[]>('scanJunk'),
    cleanJunk: (ids) => invoke<CleanResult>('cleanJunk', { ids }),
    scanSpaces: (root) => invoke<SpaceNode>('scanSpaces', root === undefined ? {} : { root }),
    scanLargeFiles: (minBytes) => invoke<LargeFile[]>('scanLargeFiles', { minBytes }),
    scanDuplicates: () => invoke<DuplicateGroup[]>('scanDuplicates'),
    trashPaths: (paths) => invoke<CleanResult>('trashPaths', { paths }),
    revealPath: (path) => invoke<void>('revealPath', { path }),
    startupItems: () => invoke<StartupItem[]>('startupItems'),
    setStartupItem: (id, enabled) => invoke<StartupItem[]>('setStartupItem', { id, enabled }),
    installedApps: () => invoke<InstalledApp[]>('installedApps'),
    uninstallApp: (id) => invoke<{ ok: boolean; message: string }>('uninstallApp', { id }),
    protection: () => invoke<ProtectionStatus>('protection'),
    getSettings: () => invoke<Settings>('getSettings'),
    setSettings: (patch) => invoke<Settings>('setSettings', { patch }),
    setApiKey: (provider, key) => invoke<Settings>('setApiKey', { provider, key }),
    askAi: (question, context) => invoke<AiAdvice>('askAi', { question, context }),
    tipsProfile: () => invoke<TipsProfile>('tipsProfile'),
    startTip: (req) => invoke<{ url: string }>('startTip', req as unknown as Record<string, unknown>),
    sendFeedback: (payload) => invoke<FeedbackResult>('sendFeedback', payload as unknown as Record<string, unknown>),
    openExternal: (url) => invoke<void>('openExternal', { url }),
    onProgress(cb) {
      let off: (() => void) | undefined;
      void Promise.resolve(
        (native.addListener as ((e: string, cb: (p: ScanProgress) => void) => Promise<{ remove: () => void }>) | undefined)?.('progress', cb),
      )
        .then((handle) => { off = () => handle?.remove(); })
        .catch(() => undefined);
      return () => off?.();
    },
  };
}
