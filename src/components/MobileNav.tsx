import { useEffect, useState } from 'react';
import type { IconName } from '../../shared/types';
import { isAndroidApp } from '../api';
import { androidExtras } from '../android/bridge';
import { Icon } from './Icon';
import { useStore, type Screen } from '../state';

const TABS: { id: Screen; label: string; icon: IconName }[] = [
  { id: 'scan', label: 'Scan', icon: 'scan' },
  { id: 'cleanup', label: 'Cleanup', icon: 'broom' },
  { id: 'protection', label: 'Protect', icon: 'shield' },
  { id: 'speed', label: 'Speed', icon: 'gauge' },
];

const MORE: { id: Screen; label: string; icon: IconName }[] = [
  { id: 'apps', label: 'Applications', icon: 'apps' },
  { id: 'spaces', label: 'Space Map', icon: 'bubbles' },
  { id: 'large', label: 'Large Files', icon: 'file' },
  { id: 'dupes', label: 'Duplicates', icon: 'dupes' },
  { id: 'assistant', label: 'Assistant', icon: 'assist' },
  { id: 'trash', label: 'Trash', icon: 'trash' },
  { id: 'feedback', label: 'Feedback', icon: 'chat' },
  { id: 'settings', label: 'Settings', icon: 'gear' },
];

/**
 * Mobile navigation: a bottom bar with the four main items plus a More sheet.
 * The sheet dims the background, closes on Back and on a backdrop tap, and
 * scrolls inside. Rendered only on the Android app; CSS hides it elsewhere.
 */
function StorageSettingsRow() {
  const extras = androidExtras;
  if (!extras) return null;
  return (
    <button type="button" className="sheet-item" onClick={() => void extras.openStorageSettings()}>
      <Icon name="layers" />
      <span>Android storage settings</span>
    </button>
  );
}

export function MobileNav() {
  const { screen, go } = useStore();
  const [sheet, setSheet] = useState(false);

  // Back key closes the sheet (a pushed history entry pops on Back)
  useEffect(() => {
    if (!sheet) return;
    const onPop = () => setSheet(false);
    window.addEventListener('popstate', onPop);
    history.pushState({ cleanly: 'sheet' }, '');
    return () => window.removeEventListener('popstate', onPop);
  }, [sheet]);

  if (!isAndroidApp) return null;

  const jump = (s: Screen) => { setSheet(false); go(s); };

  return (
    <>
      <nav className="tabbar" role="tablist" aria-label="Sections">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-current={screen === t.id ? 'page' : undefined}
            className={`tab${screen === t.id ? ' on' : ''}`} onClick={() => go(t.id)}>
            <Icon name={t.icon} />
            <span>{t.label}</span>
          </button>
        ))}
        <button type="button" role="tab" className={`tab more${sheet ? ' on' : ''}`} onClick={() => setSheet(true)} aria-expanded={sheet}>
          <Icon name="more" />
          <span>More</span>
        </button>
      </nav>

      {sheet && (
        <>
          <div className="sheet-backdrop" onClick={() => setSheet(false)} aria-hidden="true" />
          <div className="sheet" role="dialog" aria-label="More screens">
            <div className="sheet-grip" aria-hidden="true" />
            {MORE.map((m) => (
              <button key={m.id} type="button" className={`sheet-item${screen === m.id ? ' on' : ''}`} onClick={() => jump(m.id)}>
                <Icon name={m.icon} />
                <span>{m.label}</span>
              </button>
            ))}
            <StorageSettingsRow />
          </div>
        </>
      )}
    </>
  );
}
