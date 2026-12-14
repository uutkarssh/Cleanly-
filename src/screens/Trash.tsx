import { useCallback, useEffect, useState } from 'react';
import { androidExtras, type TrashItem } from '../android/bridge';
import { Icon } from '../components/Icon';
import { CleanButton, Empty, ScreenHead } from '../components/ui';
import { formatBytes, sum, timeAgo } from '../lib/format';
import { useStore } from '../state';
import './files.css';

/**
 * The in-app Trash: user files removed by Cleanly land here first (the desktop
 * safety model), and can be restored or permanently deleted — the permanent
 * step always asks first. Only exists on Android; other builds use the OS bin.
 */
export default function Trash() {
  const { toast } = useStore();
  const [items, setItems] = useState<TrashItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const load = useCallback(async () => {
    if (!androidExtras) { setItems([]); return; }
    try { setItems(await androidExtras.listTrash()); } catch { setItems([]); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const restore = async (id: string) => {
    if (!androidExtras) return;
    setBusy(true);
    try {
      const r = await androidExtras.restoreFromTrash(id);
      toast(r.ok ? 'Restored to its folder' : 'Could not restore it', r.ok ? 'ok' : 'err');
      await load();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not restore it', 'err');
    } finally { setBusy(false); }
  };

  const emptyAll = async () => {
    if (!androidExtras) return;
    setConfirming(false);
    setBusy(true);
    try {
      const r = await androidExtras.emptyTrash(null);
      toast(`Deleted ${formatBytes(r.freed)} for good`);
      await load();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not empty the Trash', 'err');
    } finally { setBusy(false); }
  };

  const total = sum((items ?? []).map((t) => t.size));

  return (
    <div className="screen">
      <ScreenHead title="Trash" sub="Files Cleanly removed live here until you restore or delete them for good." />

      {items === null ? (
        <section className="card-w rise">
          <div className="fx-wait">
            <span className="orb"><Icon name="trash" /></span>
            <h3>Opening the Trash</h3>
          </div>
        </section>
      ) : items.length === 0 ? (
        <section className="card-w rise">
          <Empty icon="check" title="Trash is empty" text="Nothing is waiting for a decision. Removed files will appear here first." />
        </section>
      ) : (
        <>
          <section className="card-w fx-panel rise" style={{ animationDelay: '0.06s' }}>
            <div className="fx-panel-head">
              <h2>Waiting for you</h2>
              <span className="fx-count">{items.length} items · {formatBytes(total)}</span>
            </div>
            <div className="list fx-list">
              {items.map((t) => (
                <div key={t.id} className="row">
                  <span className="chip-ico warm"><Icon name="trash" /></span>
                  <div className="grow">
                    <div className="title" title={t.name}>{t.name}</div>
                    <div className="sub mono" title={t.from}>{t.from || 'unknown folder'}</div>
                  </div>
                  <span className="fx-meta">trashed {timeAgo(t.trashedAt)}</span>
                  <span className="size">{formatBytes(t.size)}</span>
                  <button type="button" className="btn small" disabled={busy} onClick={() => void restore(t.id)}>
                    <Icon name="arrow" style={{ transform: 'rotate(180deg)' }} />
                    Restore
                  </button>
                </div>
              ))}
            </div>
          </section>

          {confirming ? (
            <div className="fx-dock" role="alertdialog" aria-label="Confirm empty Trash">
              <span className="chip-ico warm"><Icon name="warning" /></span>
              <div className="grow">
                <div className="fx-dock-q">Delete all {items.length} items ({formatBytes(total)}) for good?</div>
                <div className="fx-dock-note warn">That part can't be undone.</div>
              </div>
              <button type="button" className="btn ghost" onClick={() => setConfirming(false)}>Cancel</button>
              <button type="button" className="btn primary danger" onClick={() => void emptyAll()}>Delete</button>
            </div>
          ) : (
            <div className="fx-dock">
              <div className="grow">
                <div className="fx-dock-num">{formatBytes(total)}<small>in the Trash</small></div>
                <div className="fx-dock-sub">Restore anything, or delete it for good</div>
              </div>
              <CleanButton label={busy ? 'Deleting' : 'Empty Trash'} sub={`${items.length} items`} icon="trash" busy={busy} onClick={() => setConfirming(true)} />
            </div>
          )}
        </>
      )}
    </div>
  );
}
