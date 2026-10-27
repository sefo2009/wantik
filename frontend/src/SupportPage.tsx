import { useCallback, useEffect, useState } from 'react';
import type { SessionUser } from './api';
import { listThreads } from './supportApi';
import type { ThreadItem } from './supportApi';
import SupportChat from './SupportChat';
import Icon from './Icons';
import { useLang } from './lang';
import { SP } from './supportText';
import './support.css';

function AdminInbox() {
  const { lang } = useLang();
  const p = SP[lang];
  const [threads, setThreads] = useState<ThreadItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);

  const load = useCallback(async (quiet = false) => {
    try {
      setThreads(await listThreads());
      setError(false);
    } catch {
      if (!quiet) setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') void load(true);
    }, 10_000);
    return () => clearInterval(id);
  }, [load]);

  const current = threads.find((t) => t.areaId === selected) ?? null;

  const preview = (t: ThreadItem): string => {
    if (!t.lastAt) return '';
    const body = t.lastKind === 'image' ? p.image : t.lastKind === 'audio' ? p.voice : (t.lastText ?? '');
    return `${t.lastFrom === 'admin' ? `${p.you}: ` : ''}${body}`;
  };

  const when = (iso: string | null): string => {
    if (!iso) return '';
    const d = new Date(iso);
    const locale = lang === 'ar' ? 'ar-EG' : 'en-GB';
    return d.toDateString() === new Date().toDateString()
      ? d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
      : d.toLocaleDateString(locale, { day: 'numeric', month: 'short' });
  };

  return (
    <section className="panel">
      <div className="pg-head">
        <div>
          <h3>{p.title}</h3>
          <p className="sub2">{p.adminSubtitle}</p>
        </div>
      </div>

      {loading ? (
        <div className="skel" aria-hidden="true"><i /><i /><i /></div>
      ) : error ? (
        <p className="banner" role="alert">
          {p.loadFail} <button type="button" className="link" onClick={() => void load()}>{p.retry}</button>
        </p>
      ) : threads.length === 0 ? (
        <div className="empty">
          <Icon name="chat" size={48} />
          <b>{p.noThreads}</b>
        </div>
      ) : (
        <div className={`inbox${current ? ' has-chat' : ''}`}>
          <div className="threads" role="list" aria-label={p.inbox}>
            {threads.map((t) => (
              <button
                key={t.areaId}
                type="button"
                role="listitem"
                className={`thread${t.areaId === selected ? ' on' : ''}`}
                aria-current={t.areaId === selected}
                onClick={() => setSelected(t.areaId)}
              >
                <span className="av" aria-hidden="true">{[...t.name.trim()][0] ?? '?'}</span>
                <span className="tx">
                  <b>{t.name}{!t.isActive ? ` · ${p.inactive}` : ''}</b>
                  <small>{preview(t)}</small>
                </span>
                <span className="st-col">
                  <small>{when(t.lastAt)}</small>
                  {t.unread > 0 && <span className="udot">{t.unread}</span>}
                </span>
              </button>
            ))}
          </div>

          <div className="chat-pane">
            {current ? (
              <>
                <button type="button" className="cta-ghost inbox-back" onClick={() => setSelected(null)}>
                  {p.back}
                </button>
                <SupportChat key={current.areaId} areaId={current.areaId} side="admin" title={current.name} />
              </>
            ) : (
              <div className="pick-hint">{p.pick}</div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

export default function SupportPage({ user }: { user: SessionUser }) {
  const { lang } = useLang();
  const p = SP[lang];

  if (user.role === 'admin') return <AdminInbox />;

  if (!user.areaId) {
    return (
      <section className="panel empty">
        <Icon name="chat" size={48} />
        <b>{p.noArea}</b>
      </section>
    );
  }

  return (
    <section className="panel">
      <div className="pg-head">
        <div>
          <h3>{p.title}</h3>
          <p className="sub2">{p.techSubtitle}</p>
        </div>
      </div>
      <SupportChat areaId={user.areaId} side="area" title={p.adminName} />
    </section>
  );
}