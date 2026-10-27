import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { setAreaActive } from './api';
import { listAreaOverview } from './areasOverviewApi';
import type { AreaOverview } from './areasOverviewApi';
import { CreateDialog, CredsDialog, OffDialog, ResetDialog } from './Areas';
import type { Creds } from './Areas';
import StatTile from './StatTile';
import Icon from './Icons';
import DataTable from './DataTable';
import type { Col, MenuItem } from './DataTable';
import { useClientTable } from './useClientTable';
import { useLang } from './lang';
import { A } from './areasText';
import { AP } from './areasPageText';
import { DT } from './devicesTableText';
import './monitor.css';
import './areas.css';

type Dialog =
  | { kind: 'create' }
  | { kind: 'reset'; area: AreaOverview }
  | { kind: 'off'; area: AreaOverview }
  | { kind: 'creds'; creds: Creds };

interface Notice {
  ok: boolean;
  text: string;
}

export default function AreasPage() {
  const { lang } = useLang();
  const a = A[lang];
  const p = AP[lang];
  const t = DT[lang];
  const navigate = useNavigate();
  const [rows, setRows] = useState<AreaOverview[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setLoadError(false);
    try {
      setRows(await listAreaOverview());
    } catch {
      if (!quiet) setLoadError(true);
    } finally {
      if (!quiet) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(true), 30_000);
    return () => clearInterval(id);
  }, [load]);

  const table = useClientTable<AreaOverview>(
    rows,
    {
      name: (r) => r.name,
      account: (r) => r.username,
      devices: (r) => r.deviceCount,
      health: (r) => r.online,
      offline: (r) => r.offline,
      status: (r) => (r.isActive ? 0 : 1),
      login: (r) => r.lastLoginAt,
    },
    'name',
  );

  const totalDevices = rows.reduce((s, r) => s + r.deviceCount, 0);
  const totalOnline = rows.reduce((s, r) => s + r.online, 0);
  const totalOffline = rows.reduce((s, r) => s + r.offline, 0);

  const fmt = (iso: string | null) =>
    iso
      ? new Date(iso).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', {
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        })
      : p.never;

  async function activate(r: AreaOverview) {
    setNotice(null);
    try {
      await setAreaActive(r.id, true);
      setNotice({ ok: true, text: p.activated });
      await load(true);
    } catch {
      setNotice({ ok: false, text: a.generic });
    }
  }

  const columns: Col<AreaOverview>[] = [
    {
      key: 'name',
      label: p.cArea,
      sortable: true,
      cell: (r) => (
        <button type="button" className="name-link" onClick={() => navigate(`/areas/${r.id}`)}>
          <span className="av" aria-hidden="true">{[...r.name.trim()][0] ?? '?'}</span>
          <b>{r.name}</b>
        </button>
      ),
    },
    { key: 'account', label: p.cAccount, sortable: true, cell: (r) => (r.username ? <code className="chip" dir="ltr">{r.username}</code> : '—') },
    { key: 'devices', label: p.cDevices, sortable: true, cell: (r) => <span className="chip">{r.deviceCount}</span> },
    {
      key: 'health',
      label: p.cHealth,
      sortable: true,
      cell: (r) => {
        const pct = r.deviceCount > 0 ? Math.round((r.online / r.deviceCount) * 100) : 0;
        return (
          <div className="ratio">
            <div className="bar"><i style={{ width: `${pct}%` }} /></div>
            <small>{r.online} / {r.deviceCount}</small>
          </div>
        );
      },
    },
    {
      key: 'offline',
      label: p.cOffline,
      sortable: true,
      cell: (r) => (r.offline > 0 ? <span className="tag2 bad">{r.offline}</span> : <span className="tag2 off">0</span>),
    },
    {
      key: 'status',
      label: p.cStatus,
      sortable: true,
      cell: (r) => <span className={`tag2 ${r.isActive ? 'ok' : 'off'}`}>{r.isActive ? p.active : p.inactive}</span>,
    },
    { key: 'login', label: p.cLogin, sortable: true, cell: (r) => fmt(r.lastLoginAt) },
  ];

  const menu = (r: AreaOverview): MenuItem[] => [
    { label: p.open, icon: 'areas', onClick: () => navigate(`/areas/${r.id}`) },
    { label: p.resetPw, icon: 'key', onClick: () => { setNotice(null); setDialog({ kind: 'reset', area: r }); } },
    r.isActive
      ? { label: p.deactivate, icon: 'offline', danger: true, onClick: () => { setNotice(null); setDialog({ kind: 'off', area: r }); } }
      : { label: p.activate, icon: 'online', onClick: () => void activate(r) },
  ];

  return (
    <section className="panel">
      <div className="pg-head">
        <div>
          <h3>{p.title}</h3>
          <p className="sub2">{p.subtitle}</p>
        </div>
      </div>

      <div className="tiles">
        <StatTile tone="plum" icon="areas" label={p.tileAreas} value={rows.length} />
        <StatTile tone="warn" icon="devices" label={p.tileDevices} value={totalDevices} />
        <StatTile tone="ok" icon="online" label={p.tileOnline} value={totalOnline} />
        <StatTile tone="bad" icon="offline" label={p.tileOffline} value={totalOffline} />
      </div>

      <div className="actbar" style={{ marginTop: '1rem' }}>
        <button type="button" className="xbtn green" onClick={() => { setNotice(null); setDialog({ kind: 'create' }); }}>
          <Icon name="plus" size={16} />
          {p.add}
        </button>
      </div>

      {notice && <p className={`banner${notice.ok ? ' okb' : ''}`} role={notice.ok ? 'status' : 'alert'}>{notice.text}</p>}

      {loading && rows.length === 0 ? (
        <div className="skel" aria-hidden="true"><i /><i /><i /></div>
      ) : loadError ? (
        <p className="banner" role="alert">
          {p.loadFail} <button type="button" className="link" onClick={() => void load()}>{p.retry}</button>
        </p>
      ) : rows.length === 0 ? (
        <div className="empty">
          <Icon name="areas" size={48} />
          <b>{p.emptyTitle}</b>
          <p>{p.emptyBody}</p>
        </div>
      ) : (
        <DataTable
          columns={columns}
          rows={table.rows}
          rowKey={(r) => r.id}
          sortKey={table.sortKey}
          sortDir={table.sortDir}
          onSort={table.onSort}
          menu={menu}
          labels={{ ops: t.colOps, select: t.selectRow, selectPage: t.selectPage, sort: t.sortBy }}
        />
      )}

      {dialog?.kind === 'create' && (
        <CreateDialog
          x={a}
          onClose={() => setDialog(null)}
          onCreated={(c) => {
            setDialog({ kind: 'creds', creds: c });
            void load(true);
          }}
        />
      )}
      {dialog?.kind === 'reset' && (
        <ResetDialog x={a} area={dialog.area} onClose={() => setDialog(null)} onDone={(c) => setDialog({ kind: 'creds', creds: c })} />
      )}
      {dialog?.kind === 'off' && (
        <OffDialog
          x={a}
          area={dialog.area}
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null);
            setNotice({ ok: true, text: p.deactivated });
            void load(true);
          }}
        />
      )}
      {dialog?.kind === 'creds' && <CredsDialog x={a} creds={dialog.creds} onClose={() => setDialog(null)} />}
    </section>
  );
}