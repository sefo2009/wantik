import { useCallback, useEffect, useState } from 'react';
import { listCardServers } from './cardsApi';
import type { CardServer } from './cardsApi';
import { checkServer, getHealth } from './healthApi';
import type { HealthItem } from './healthApi';
import Icon from './Icons';
import { useLang } from './lang';
import { HT } from './healthText';
import type { HealthText } from './healthText';
import './monitor.css';
import './servers.css';

function textKey(i: HealthItem): string {
  if (i.key === 's_login' && i.level === 'fail') return `s_login_${i.info === 'auth' ? 'auth' : 'unreachable'}`;
  if (i.key === 's_writeperm' && i.level === 'fail') return i.info === 'perm' ? 's_writeperm_perm' : 's_writeperm_error';
  return i.key;
}

export function Rows({ items, h }: { items: HealthItem[]; h: HealthText }) {
  return (
    <ul className="off-list">
      {items.map((i) => {
        const entry = h.items[textKey(i)];
        if (!entry) return null;
        const tag = i.level === 'ok' ? 'ok' : i.level === 'warn' ? 'warn' : 'bad';
        const extra =
          i.key === 'servers' && i.info
            ? i.info.split('|').join(' | ')
            : i.key === 'tables' || i.key === 'columns' || i.key === 's_ip' || i.key === 's_api_port'
              ? (i.info ?? '')
              : '';
        return (
          <li key={`${i.key}${i.info ?? ''}`} style={{ alignItems: 'flex-start' }}>
            <span style={{ display: 'grid', gap: '.25rem', minWidth: 0 }}>
              <b>{entry.title}</b>
              {extra && <code className="chip" dir="ltr" style={{ overflowWrap: 'anywhere' }}>{extra}</code>}
              {i.level !== 'ok' && <small className="sub-line">{h.fix}: {entry.hint}</small>}
            </span>
            <span className={`tag2 ${tag}`}>{i.level === 'ok' ? '✓' : i.level === 'warn' ? '!' : '✗'}</span>
          </li>
        );
      })}
    </ul>
  );
}

export default function HealthPage() {
  const { lang } = useLang();
  const h = HT[lang];
  const [items, setItems] = useState<HealthItem[] | null>(null);
  const [servers, setServers] = useState<CardServer[]>([]);
  const [deep, setDeep] = useState<Record<string, HealthItem[]>>({});
  const [running, setRunning] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    setError(false);
    try {
      const [g, s] = await Promise.all([getHealth(), listCardServers().catch(() => [] as CardServer[])]);
      setItems(g);
      setServers(s);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(s: CardServer) {
    setRunning(s.id);
    try {
      const r = await checkServer(s.id);
      setDeep((d) => ({ ...d, [s.id]: r }));
    } catch {
      setDeep((d) => ({ ...d, [s.id]: [] }));
    } finally {
      setRunning(null);
    }
  }

  const count = (l: 'ok' | 'warn' | 'fail'): number => (items ?? []).filter((i) => i.level === l).length;

  return (
    <>
      <section className="panel">
        <div className="pg-head">
          <div>
            <h3>{h.title}</h3>
            <p className="sub2">{h.subtitle}</p>
          </div>
        </div>
        <div className="actbar">
          <button type="button" className="xbtn teal" disabled={busy} onClick={() => void load()}>
            <Icon name="refresh" size={16} />
            {busy ? h.rechecking : h.recheck}
          </button>
          {items && (
            <span className="sub-line">
              {h.summary}: {count('ok')} / {count('warn')} / {count('fail')}
            </span>
          )}
        </div>

        {error ? (
          <p className="banner" role="alert">
            {h.loadFail} <button type="button" className="link" onClick={() => void load()}>{h.retry}</button>
          </p>
        ) : !items ? (
          <div className="skel" aria-hidden="true"><i /><i /><i /></div>
        ) : (
          <>
            <h4 className="section-title"><Icon name="pulse" size={18} />{h.general}</h4>
            <Rows items={items} h={h} />
          </>
        )}
      </section>

      <section className="panel">
        <h3 className="section-title"><Icon name="server" size={20} />{h.serversTitle}</h3>
        {servers.length === 0 ? (
          <p className="note">{h.noServers}</p>
        ) : (
          <ul className="srv-list">
            {servers.map((s) => (
              <li key={s.id} style={{ display: 'grid' }}>
                <div className="info" style={{ justifyContent: 'space-between' }}>
                  <span className="info">
                    <b>{s.name}</b>
                    {s.ipAddress && <code className="chip" dir="ltr">{s.ipAddress}</code>}
                  </span>
                  <button type="button" className="xbtn plum mini" disabled={running === s.id} onClick={() => void run(s)}>
                    {running === s.id ? h.deepRunning : h.deep}
                  </button>
                </div>
                {deep[s.id] && <Rows items={deep[s.id]} h={h} />}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}