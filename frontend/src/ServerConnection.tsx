import { useState } from 'react';
import type { ReactNode } from 'react';
import { ApiError } from './api';
import { testServer } from './serversApi';
import type { ServerRow } from './serversOpsApi';
import { cardsError, testCardServer } from './cardsApi';
import type { CardServer } from './cardsApi';
import { checkServer } from './healthApi';
import type { HealthItem } from './healthApi';
import { Rows } from './HealthPage';
import Icon from './Icons';
import { useLang } from './lang';
import { SV } from './serversText';
import type { ServersText } from './serversText';
import { CX } from './cardsText';
import { HT } from './healthText';
import { SPG } from './serverPageText';
import './monitor.css';
import './serverpage.css';

interface Props {
  row: ServerRow;
  card: CardServer | null;
  reload: () => Promise<void>;
  onEdit: () => void;
  onRead: () => void;
  onWrite: () => void;
}

interface Step {
  done: boolean;
  title: string;
  desc: string;
  actions: ReactNode;
}

function readError(e: unknown, x: ServersText): string {
  if (e instanceof ApiError) {
    switch (e.code) {
      case 'ROUTER_UNREACHABLE':
        return x.routerUnreachable;
      case 'ROUTER_AUTH_FAILED':
        return x.routerAuth;
      case 'API_NOT_CONFIGURED':
        return x.apiNotConfigured;
      default:
    }
    if (e.status === 403) return x.forbidden;
    if (e.status === 0) return x.network;
  }
  return x.generic;
}

export default function ServerConnection({ row, card, reload, onEdit, onRead, onWrite }: Props) {
  const { lang } = useLang();
  const p = SPG[lang];
  const x = SV[lang];
  const c = CX[lang];
  const h = HT[lang];

  const [busy, setBusy] = useState<'read' | 'write' | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [deep, setDeep] = useState<HealthItem[] | null>(null);
  const [deepBusy, setDeepBusy] = useState(false);

  async function runRead() {
    setNotice(null);
    setBusy('read');
    try {
      const r = await testServer(row.id);
      setNotice({ ok: true, text: `${p.readOk} ${r.identity ?? ''}` });
      await reload();
    } catch (e) {
      setNotice({ ok: false, text: readError(e, x) });
    } finally {
      setBusy(null);
    }
  }

  async function runWrite() {
    setNotice(null);
    setBusy('write');
    try {
      const r = await testCardServer(row.id);
      setNotice({ ok: true, text: `${c.testOk} ${r.identity ?? ''}` });
      await reload();
    } catch (e) {
      setNotice({ ok: false, text: cardsError(e, c) });
    } finally {
      setBusy(null);
    }
  }

  async function runDeep() {
    setDeepBusy(true);
    try {
      setDeep(await checkServer(row.id));
    } catch {
      setDeep([]);
    } finally {
      setDeepBusy(false);
      await reload();
    }
  }

  const hasIp = !!row.ipAddress;
  const steps: Step[] = [
    {
      done: hasIp,
      title: p.st1,
      desc: hasIp ? `${row.ipAddress}:${row.winboxPort}` : p.st1d,
      actions: (
        <button type="button" className="xbtn plum mini" onClick={onEdit}>{p.aEdit}</button>
      ),
    },
    {
      done: row.installState === 'installed',
      title: p.st2,
      desc: p.st2d,
      actions: (
        <>
          <button type="button" className="xbtn plum mini" disabled={!hasIp} onClick={onRead}>
            {row.installState === 'none' ? p.aReadCode : p.aReinstall}
          </button>
          {row.installState !== 'none' && (
            <button type="button" className="xbtn teal mini" disabled={busy === 'read'} onClick={() => void runRead()}>
              {busy === 'read' ? p.aTesting : p.aTest}
            </button>
          )}
        </>
      ),
    },
    {
      done: !!card?.verifiedAt,
      title: p.st3,
      desc: p.st3d,
      actions: (
        <>
          <button type="button" className="xbtn plum mini" disabled={!hasIp || !card} onClick={onWrite}>
            {p.aWriteCode}
          </button>
          {card?.writeReady && (
            <button type="button" className="xbtn teal mini" disabled={busy === 'write'} onClick={() => void runWrite()}>
              {busy === 'write' ? p.aTesting : p.aTest}
            </button>
          )}
        </>
      ),
    },
    {
      done: row.status === 'online',
      title: p.st4,
      desc: p.st4d,
      actions: (
        <button type="button" className="xbtn teal mini" disabled={deepBusy} onClick={() => void runDeep()}>
          {deepBusy ? p.aTesting : p.deepBtn}
        </button>
      ),
    },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const pct = Math.round((doneCount / steps.length) * 100);
  const port = row.apiPort ?? 8728;

  return (
    <>
      <section className="panel">
        <div className="pg-head">
          <div>
            <h3>{p.setupTitle}</h3>
            <p className="sub2">{p.setupSub}</p>
          </div>
          <span className={`tag2 ${doneCount === steps.length ? 'ok' : 'warn'}`}>
            {doneCount} {p.setupOf} {steps.length}
          </span>
        </div>

        <div className="ratio" style={{ marginTop: '.5rem' }}>
          <div className="bar"><i style={{ width: `${pct}%` }} /></div>
        </div>

        {notice && <p className={`banner${notice.ok ? ' okb' : ''}`} role={notice.ok ? 'status' : 'alert'}>{notice.text}</p>}

        <ol className="wz">
          {steps.map((s, i) => (
            <li key={s.title} className={`wz-step${s.done ? ' done' : ''}`}>
              <span className="wz-num" aria-hidden="true">{s.done ? '✓' : i + 1}</span>
              <div className="wz-body">
                <b>{s.title}</b>
                <small dir="auto">{s.desc}</small>
                <div>
                  <span className={`tag2 ${s.done ? 'ok' : 'off'}`}>{s.done ? p.done : p.todo}</span>
                </div>
              </div>
              <div className="wz-act">{s.actions}</div>
            </li>
          ))}
        </ol>
      </section>

      <section className="panel">
        <h3 className="section-title"><Icon name="pulse" size={20} />{p.deepTitle}</h3>
        <p className="note">{p.deepIntro}</p>
        <div className="actbar">
          <button type="button" className="xbtn plum" disabled={deepBusy} onClick={() => void runDeep()}>
            <Icon name="pulse" size={16} />
            {deepBusy ? p.deepRunning : p.deepBtn}
          </button>
        </div>
        {deep && (deep.length === 0 ? <p className="banner" role="alert">{h.loadFail}</p> : <Rows items={deep} h={h} />)}
      </section>

      <section className="panel">
        <h3 className="section-title"><Icon name="key" size={20} />{p.howTitle}</h3>
        <ol className="steps">
          <li>{p.how1}</li>
          <li>{p.how2}</li>
          <li>{p.how3}</li>
          <li>{p.how4}</li>
          <li>{p.how5}</li>
        </ol>
      </section>

      <section className="panel">
        <h3 className="section-title"><Icon name="offline" size={20} />{p.netTitle}</h3>
        <p className="note">{p.netBody.replace('{ip}', row.ipAddress ?? '').replace('{port}', String(port))}</p>
        {hasIp && <pre className="script">Test-NetConnection {row.ipAddress} -Port {port}</pre>}
      </section>
    </>
  );
}