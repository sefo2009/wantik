import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listNotifications, markNotificationsRead, refreshAlerts } from './notificationsApi';
import type { NotificationItem, NotificationsPage as PageData } from './notificationsApi';
import { Pager } from './DataTable';
import Icon from './Icons';
import { useLang } from './lang';
import { NT } from './notificationsText';
import { DT } from './devicesTableText';
import { playDing, setSoundEnabled, soundEnabled } from './notifySound';
import './monitor.css';
import './notifications.css';

export default function NotificationsPage() {
  const { lang } = useLang();
  const n = NT[lang];
  const t = DT[lang];
  const navigate = useNavigate();
  const [data, setData] = useState<PageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [page, setPage] = useState(1);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [sound, setSound] = useState(soundEnabled);

  const load = useCallback(
    async (quiet = false) => {
      try {
        setData(await listNotifications(page, unreadOnly));
        setError(false);
      } catch {
        if (!quiet) setError(true);
      } finally {
        setLoading(false);
      }
    },
    [page, unreadOnly],
  );

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(true), 20_000);
    return () => clearInterval(id);
  }, [load]);

  const text = (i: NotificationItem): string => {
    const map: Record<string, string> = {
      device_offline: n.devOffline,
      device_online: n.devOnline,
      server_offline: n.srvOffline,
      server_online: n.srvOnline,
      backup_failed: n.backupFailed,
    };
    return (map[i.kind] ?? n.generic).replace('{name}', i.title);
  };

  const when = (iso: string): string =>
    new Date(iso).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });

  async function open(i: NotificationItem) {
    if (!i.read) {
      await markNotificationsRead([i.id]).catch(() => undefined);
      refreshAlerts();
      void load(true);
    }
        if (i.refType === 'device') navigate('/devices/log');
    else if (i.refType === 'server') navigate('/servers');
    else if (i.refType === 'area' && i.refId) navigate(`/areas/${i.refId}?tab=support`);
    else if (i.refType === 'dish') navigate('/dishes');
  }

  async function markAll() {
    await markNotificationsRead().catch(() => undefined);
    refreshAlerts();
    void load(true);
  }

  function toggleSound() {
    const next = !sound;
    setSound(next);
    setSoundEnabled(next);
    if (next) playDing(true);
  }

  const items = data?.items ?? [];

  return (
    <section className="panel">
      <div className="pg-head">
        <div>
          <h3>{n.title}</h3>
          <p className="sub2">{n.subtitle}</p>
        </div>
      </div>

      <div className="actbar">
        <button type="button" className="xbtn green" onClick={() => void markAll()}>
          <Icon name="check" size={16} />
          {n.markAll}
        </button>
        <button type="button" className={`xbtn ${sound ? 'plum' : 'ghost'}`} aria-pressed={sound} onClick={toggleSound}>
          <Icon name="bell" size={16} />
          {sound ? n.soundOn : n.soundOff}
        </button>
        <button type="button" className="xbtn ghost" onClick={() => playDing(true)}>{n.testSound}</button>
      </div>
      <p className="note">{n.soundNote}</p>

      <div className="mchips" role="group">
        <button type="button" className={`mchip${!unreadOnly ? ' on' : ''}`} aria-pressed={!unreadOnly} onClick={() => { setUnreadOnly(false); setPage(1); }}>
          {n.all}
        </button>
        <button type="button" className={`mchip${unreadOnly ? ' on' : ''}`} aria-pressed={unreadOnly} onClick={() => { setUnreadOnly(true); setPage(1); }}>
          {n.onlyUnread}
        </button>
      </div>

      {loading && !data ? (
        <div className="skel" aria-hidden="true"><i /><i /><i /></div>
      ) : error ? (
        <p className="banner" role="alert">
          {n.loadFail} <button type="button" className="link" onClick={() => void load()}>{n.retry}</button>
        </p>
      ) : items.length === 0 ? (
        <div className="empty">
          <Icon name="bell" size={48} />
          <b>{n.emptyTitle}</b>
          <p>{n.emptyBody}</p>
        </div>
      ) : (
        <>
          <ul className="nlist">
            {items.map((i) => (
              <li key={i.id}>
                <button type="button" className={`nbtn${i.read ? '' : ' unread'}`} onClick={() => void open(i)}>
                <span className={`tbadge tone-${i.kind.endsWith('_online') ? 'ok' : i.kind === 'support_message' ? 'plum' : i.severity === 'critical' ? 'bad' : 'warn'}`}>
                    <Icon name={i.kind.endsWith('_online') ? 'online' : i.kind === 'support_message' ? 'chat' : i.kind === 'dish_renewal' ? 'dish' : i.kind === 'backup_failed' ? 'backup' : 'offline'} size={22} />
                  </span>
                  <span className="ntext">
                    <b>{text(i)}</b>
                    <small>{when(i.createdAt)}</small>
                  </span>
                  {!i.read && <span className="ndot" role="img" aria-label={n.newBadge} />}
                </button>
              </li>
            ))}
          </ul>
          {data && (
            <Pager
              page={page}
              pageSize={data.pageSize}
              total={data.total}
              onPage={setPage}
              text={{ showing: t.showing, to: t.to, ofTotal: t.ofTotal, results: t.results, prev: t.prev, next: t.next }}
            />
          )}
        </>
      )}
    </section>
  );
}