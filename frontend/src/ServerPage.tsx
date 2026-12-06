import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ApiError } from './api';
import { deleteServer } from './serversApi';
import { listServerRows } from './serversOpsApi';
import type { ServerRow } from './serversOpsApi';
import { listCardServers } from './cardsApi';
import type { CardServer } from './cardsApi';
import { listDeviceRows } from './devicesTableApi';
import { listBatches } from './batchesApi';
import { listClients } from './clientsApi';
import { listBackups } from './backupsApi';
import { WriteCodeDialog } from './PackagesPage';
import { FormDialog } from './Servers';
import ServerInstallDialog from './ServerInstallDialog';
import ServerConnection from './ServerConnection';
import ConfirmDialog from './ConfirmDialog';
import StatTile from './StatTile';
import Icon from './Icons';
import type { IconName } from './Icons';
import { ServerBackups, ServerCards, ServerClients, ServerDevices } from './ServerTabs';
import { useLang } from './lang';
import { SV } from './serversText';
import { TT } from './serversTableText';
import { CX } from './cardsText';
import { SPG } from './serverPageText';
import './monitor.css';
import './areas.css';
import './support.css';
import './servers.css';
import './table.css';
import './serverpage.css';

type Tab = 'overview' | 'connection' | 'devices' | 'clients' | 'cards' | 'backups';
type Dialog = 'edit' | 'read' | 'write' | 'delete';
type State = 'loading' | 'ok' | 'missing' | 'error';

const TABS: Array<{ id: Tab; icon: IconName }> = [
  { id: 'overview', icon: 'home' },
  { id: 'connection', icon: 'key' },
  { id: 'devices', icon: 'devices' },
  { id: 'clients', icon: 'users' },
  { id: 'cards', icon: 'ticket' },
  { id: 'backups', icon: 'backup' },
];

interface Counts {
  online: number;
  offline: number;
  batches: number;
  backups: number;
  clients: number | null;
}

export default function ServerPage() {
  const { id = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { lang } = useLang();
  const p = SPG[lang];
  const x = SV[lang];
  const m = TT[lang];
  const c = CX[lang];
  const locale = lang === 'ar' ? 'ar-EG' : 'en-GB';

  const requested = params.get('tab');
  const tab: Tab = TABS.some((t) => t.id === requested) ? (requested as Tab) : 'overview';
  const tabLabel: Record<Tab, string> = {
    overview: p.tabOverview,
    connection: p.tabConnection,
    devices: p.tabDevices,
    clients: p.tabClients,
    cards: p.tabCards,
    backups: p.tabBackups,
  };

  const [row, setRow] = useState<ServerRow | null>(null);
  const [card, setCard] = useState<CardServer | null>(null);
  const [state, setState] = useState<State>('loading');
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [counts, setCounts] = useState<Counts>({ online: 0, offline: 0, batches: 0, backups: 0, clients: null });

  const load = useCallback(async () => {
    try {
      const [rows, cs] = await Promise.all([listServerRows(), listCardServers().catch(() => [] as CardServer[])]);
      const r = rows.find((s) => s.id === id) ?? null;
      setRow(r);
      setCard(cs.find((s) => s.id === id) ?? null);
      setState(r ? 'ok' : 'missing');
    } catch {
      setState('error');
    }
  }, [id]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 30_000);
    return () => clearInterval(timer);
  }, [load]);

  useEffect(() => {
    if (state !== 'ok') return;
    let off = false;
    const total = (status: string) =>
      listDeviceRows({ serverId: id, status, sort: 'name', dir: 'asc', page: 1, pageSize: 1 }).then((r) => r.total);
    Promise.all([
      total('online'),
      total('offline'),
      listBatches().then((b) => b.filter((i) => i.serverId === id).length),
      listBackups().then((b) => b.filter((i) => i.serverId === id).length),
    ])
      .then(([online, offline, batches, backups]) => {
        if (!off) setCounts((prev) => ({ ...prev, online, offline, batches, backups }));
      })
      .catch(() => undefined);
    listClients()
      .then((r) => {
        if (!off) setCounts((prev) => ({ ...prev, clients: r.items.filter((i) => i.serverId === id).length }));
      })
      .catch(() => undefined);
    return () => {
      off = true;
    };
  }, [id, state]);

  async function copyWinbox() {
    if (!row?.ipAddress) return;
    const text = `${row.ipAddress}:${row.winboxPort}`;
    try {
      await navigator.clipboard.writeText(text);
      setNotice({ ok: true, text: `${p.copied}: ${text}` });
    } catch {
      setNotice({ ok: false, text: x.generic });
    }
  }

  const fmt = (iso: string | null): string =>
    iso ? new Date(iso).toLocaleString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : p.na;

  if (state === 'loading') {
    return <section className="panel"><div className="skel" aria-hidden="true"><i /><i /><i /></div></section>;
  }

  if (state !== 'ok' || !row) {
    return (
      <section className="panel empty">
        <span className="tbadge tone-warn"><Icon name="server" size={28} /></span>
        <b>{state === 'error' ? p.loadFail : p.notFound}</b>
        {state === 'error' && <button type="button" className="link" onClick={() => void load()}>{p.retry}</button>}
        <Link className="xbtn green" to="/servers">{p.back}</Link>
      </section>
    );
  }

  const hasIp = !!row.ipAddress;
  const open = (d: Dialog) => {
    setNotice(null);
    setDialog(d);
  };
  const cell = (label: string, value: string) => (
    <div className="info-cell">
      <small>{label}</small>
      <b dir="ltr">{value}</b>
    </div>
  );

  return (
    <>
      <section className="hero area-hero">
        <div className="hero-top">
          <Link className="hero-back" to="/servers">
            <Icon name="chevron" size={18} />
            {p.back}
          </Link>
          <div className="hero-actions">
            <button type="button" className="xbtn glass" onClick={() => open('edit')}>
              <Icon name="edit" size={16} />
              {p.edit}
            </button>
            {hasIp && (
              <>
                <button type="button" className="xbtn glass" onClick={() => void copyWinbox()}>
                  <Icon name="server" size={16} />
                  {p.copyWinbox}
                </button>
                <button
                  type="button"
                  className="xbtn glass"
                  onClick={() => window.open(`http://${row.ipAddress}/userman`, '_blank', 'noopener,noreferrer')}
                >
                  <Icon name="users" size={16} />
                  {p.openUserman}
                </button>
              </>
            )}
            <button type="button" className="xbtn glass" onClick={() => open('delete')}>
              <Icon name="trash" size={16} />
              {p.remove}
            </button>
          </div>
        </div>
        <h1>{row.name}</h1>
        <div className="hero-chips">
          <span className={`hero-chip ${row.status === 'online' ? 'good' : row.status === 'offline' ? 'bad' : ''}`}>
            {row.status === 'online' ? m.sOnline : row.status === 'offline' ? m.sOffline : m.sUnchecked}
          </span>
          {hasIp && <span className="hero-chip" dir="ltr">{row.ipAddress}</span>}
          {(row.boardName || row.routerosVersion) && (
            <span className="hero-chip" dir="ltr">{[row.boardName, row.routerosVersion].filter(Boolean).join(' · ')}</span>
          )}
          <span className="hero-chip">{p.rLast}: {fmt(row.lastCheckAt)}</span>
        </div>
      </section>

      {notice && <p className={`banner${notice.ok ? ' okb' : ''}`} role={notice.ok ? 'status' : 'alert'}>{notice.text}</p>}

      <div className="tabs" role="tablist">
        {TABS.map((tb) => (
          <button
            key={tb.id}
            type="button"
            role="tab"
            aria-selected={tab === tb.id}
            className={`tab${tab === tb.id ? ' on' : ''}`}
            onClick={() => setParams({ tab: tb.id }, { replace: true })}
          >
            <Icon name={tb.icon} size={16} />
            {tabLabel[tb.id]}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <>
          <div className="tiles">
            <StatTile tone="plum" icon="devices" label={p.tDevices} value={counts.online + counts.offline} />
            <StatTile tone="ok" icon="online" label={p.tOnlineDev} value={counts.online} />
            <StatTile tone="bad" icon="offline" label={p.tOfflineDev} value={counts.offline} />
            <StatTile tone="warn" icon="users" label={p.tClients} value={counts.clients ?? 0} hint={counts.clients === null ? '…' : undefined} />
            <StatTile tone="ok" icon="ticket" label={p.tBatches} value={counts.batches} />
            <StatTile tone="plum" icon="backup" label={p.tBackups} value={counts.backups} />
          </div>
          <section className="panel">
            <h3 className="section-title"><Icon name="server" size={20} />{p.routerTitle}</h3>
            <div className="info-grid">
              {cell(p.rIdentity, row.routerIdentity ?? p.na)}
              {cell(p.rModel, row.boardName ?? p.na)}
              {cell(p.rVersion, row.routerosVersion ?? p.na)}
              {cell(p.rIp, row.ipAddress ?? p.na)}
              {cell(p.rWinbox, String(row.winboxPort))}
              {cell(p.rApi, String(row.apiPort ?? 8728))}
            </div>
          </section>
        </>
      )}

      {tab === 'connection' && (
        <ServerConnection
          row={row}
          card={card}
          reload={load}
          onEdit={() => open('edit')}
          onRead={() => open('read')}
          onWrite={() => open('write')}
        />
      )}
      {tab === 'devices' && <ServerDevices serverId={id} />}
      {tab === 'clients' && <ServerClients serverId={id} />}
      {tab === 'cards' && <ServerCards serverId={id} />}
      {tab === 'backups' && <ServerBackups serverId={id} controlReady={!!card?.verifiedAt} />}

      {dialog === 'edit' && (
        <FormDialog
          x={x}
          server={row}
          onClose={() => setDialog(null)}
          onSaved={(text) => {
            setDialog(null);
            setNotice({ ok: true, text });
            void load();
          }}
        />
      )}
      {dialog === 'read' && (
        <ServerInstallDialog x={x} m={m} server={row} onClose={() => setDialog(null)} onGenerated={() => void load()} />
      )}
      {dialog === 'write' && card && (
        <WriteCodeDialog c={c} server={card} onClose={() => setDialog(null)} onDone={() => void load()} />
      )}
      {dialog === 'delete' && (
        <ConfirmDialog
          title={`${p.delTitle} · ${row.name}`}
          body={p.delBody}
          confirmLabel={p.delBtn}
          cancelLabel={p.cancel}
          closeLabel={p.close}
          fail={(e) => (e instanceof ApiError && e.code === 'SERVER_HAS_DEVICES' ? x.hasDevices : x.generic)}
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            await deleteServer(id);
            navigate('/servers');
          }}
        />
      )}
    </>
  );
}