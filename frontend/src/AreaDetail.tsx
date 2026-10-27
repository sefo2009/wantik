import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { setAreaActive } from './api';
import type { SessionUser } from './api';
import { listAreaOverview } from './areasOverviewApi';
import type { AreaOverview } from './areasOverviewApi';
import { CredsDialog, OffDialog, ResetDialog } from './Areas';
import type { Creds } from './Areas';
import { listDeviceRows } from './devicesTableApi';
import type { DeviceRow, DeviceRowsPage } from './devicesTableApi';
import MapPage from './MapPage';
import SupportChat from './SupportChat';
import StatTile from './StatTile';
import Icon from './Icons';
import type { IconName } from './Icons';
import DataTable, { Pager } from './DataTable';
import type { Col, SortDir } from './DataTable';
import { useLang } from './lang';
import { A } from './areasText';
import { AP } from './areasPageText';
import { DV } from './devicesText';
import { DT } from './devicesTableText';
import './monitor.css';
import './areas.css';
import './support.css';

type Tab = 'home' | 'map' | 'devices' | 'support';
type Dialog = { kind: 'reset' } | { kind: 'off' } | { kind: 'creds'; creds: Creds };
type AreaState = 'loading' | 'ok' | 'missing' | 'error';

const TABS: Array<{ id: Tab; icon: IconName }> = [
  { id: 'home', icon: 'home' },
  { id: 'map', icon: 'map' },
  { id: 'devices', icon: 'devices' },
  { id: 'support', icon: 'chat' },
];

const TAB_LABEL = {
  en: { home: 'Home', map: 'Map', devices: 'Devices', support: 'Support' },
  ar: { home: 'الرئيسية', map: 'الخريطة', devices: 'الأجهزة', support: 'الدعم الفني' },
} as const;

const OFFLINE_TEXT = {
  en: { title: 'Devices not connected', none: 'All checked devices are connected.' },
  ar: { title: 'الأجهزة المقطوعة', none: 'كل الأجهزة المفحوصة متصلة.' },
} as const;

function OfflineList({ areaId }: { areaId: string }) {
  const { lang } = useLang();
  const o = OFFLINE_TEXT[lang];
  const [rows, setRows] = useState<DeviceRow[] | null>(null);

  useEffect(() => {
    let off = false;
    const load = () =>
      listDeviceRows({ areaId, status: 'offline', sort: 'name', dir: 'asc', page: 1, pageSize: 10 })
        .then((r) => {
          if (!off) setRows(r.items);
        })
        .catch(() => undefined);
    void load();
    const id = setInterval(() => void load(), 30_000);
    return () => {
      off = true;
      clearInterval(id);
    };
  }, [areaId]);

  return (
    <section className="panel">
      <h3 className="section-title">
        <Icon name="offline" size={20} />
        {o.title}
      </h3>
      {rows === null ? (
        <div className="skel" aria-hidden="true"><i /><i /></div>
      ) : rows.length === 0 ? (
        <p className="note">{o.none}</p>
      ) : (
        <ul className="off-list">
          {rows.map((d) => (
            <li key={d.id}>
              <b>{d.name}</b>
              <code className="chip" dir="ltr">{d.ipAddress ?? '—'}</code>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function AreaDevices({ areaId }: { areaId: string }) {
  const { lang } = useLang();
  const p = AP[lang];
  const x = DV[lang];
  const t = DT[lang];
  const [data, setData] = useState<DeviceRowsPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [q, setQ] = useState('');
  const [dq, setDq] = useState('');
  const [sortKey, setSortKey] = useState('name');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [page, setPage] = useState(1);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDq(q.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [q]);

  useEffect(() => {
    let off = false;
    setError(false);
    listDeviceRows({ q: dq || undefined, areaId, sort: sortKey, dir: sortDir, page, pageSize: 30 })
      .then((r) => {
        if (!off) setData(r);
      })
      .catch(() => {
        if (!off) setError(true);
      })
      .finally(() => {
        if (!off) setLoading(false);
      });
    return () => {
      off = true;
    };
  }, [areaId, dq, sortKey, sortDir, page, tick]);

  useEffect(() => {
    if (data && data.items.length === 0 && page > 1) setPage(page - 1);
  }, [data, page]);

  function onSort(key: string) {
    if (key === sortKey) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir('asc');
    }
    setPage(1);
  }

  const fmt = (iso: string | null) =>
    iso
      ? new Date(iso).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', {
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        })
      : '—';

  const stateTag = (d: DeviceRow): ReactNode => {
    if (d.status === 'online') return <span className="tag2 ok">{t.stOnline}</span>;
    if (d.status === 'offline') return <span className="tag2 bad">{t.stOffline}</span>;
    if (d.status === 'draft') return <span className="tag2 warn">{x.draft}</span>;
    return <span className="tag2 off">{t.stUnchecked}</span>;
  };

  const columns: Col<DeviceRow>[] = [
    {
      key: 'name',
      label: t.colName,
      sortable: true,
      cell: (d) => (
        <div className="cell-main">
          <span className="av" aria-hidden="true"><Icon name="devices" size={18} /></span>
          <div>
            <b>{d.name}</b>
            {d.deviceType && <small>{d.deviceType}</small>}
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      label: t.colStatus,
      sortable: true,
      cell: (d) => (
        <div className="st-col">
          {stateTag(d)}
          {d.status === 'online' && d.latencyMs !== null && <small dir="ltr">{d.latencyMs} ms</small>}
        </div>
      ),
    },
    { key: 'ip', label: t.colIp, sortable: true, cell: (d) => (d.ipAddress ? <code className="chip" dir="ltr">{d.ipAddress}</code> : '—') },
    {
      key: 'protocol',
      label: t.colProtocol,
      sortable: true,
      cell: (d) => (d.protocol ? <span className={`tag2 ${d.protocol === 'https' ? 'https' : 'http'}`}>{d.protocol}</span> : '—'),
    },
    { key: 'server', label: t.colServer, sortable: true, cell: (d) => (d.serverName ? <span className="tag2 srv">{d.serverName}</span> : '—') },
    { key: 'lastCheck', label: t.colLast, sortable: true, cell: (d) => fmt(d.lastCheckAt) },
  ];

  const filtered = dq !== '';

  return (
    <section className="panel">
      <h3 className="section-title">
        <Icon name="devices" size={20} />
        {p.devicesTitle}
      </h3>
      <div className="tools">
        <span />
        <input type="search" value={q} placeholder={p.searchDevices} aria-label={p.searchDevices} onChange={(e) => setQ(e.target.value)} />
      </div>
      {loading && !data ? (
        <div className="skel" aria-hidden="true"><i /><i /><i /></div>
      ) : error ? (
        <p className="banner" role="alert">{p.devicesFail}</p>
      ) : !data || data.items.length === 0 ? (
        <div className="empty">
          <Icon name="devices" size={48} />
          <b>{filtered ? p.noMatch : p.noDevices}</b>
        </div>
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={data.items}
            rowKey={(d) => d.id}
            sortKey={sortKey}
            sortDir={sortDir}
            onSort={onSort}
            labels={{ ops: t.colOps, select: t.selectRow, selectPage: t.selectPage, sort: t.sortBy }}
          />
          <Pager
            page={page}
            pageSize={data.pageSize}
            total={data.total}
            onPage={setPage}
            text={{ showing: t.showing, to: t.to, ofTotal: t.ofTotal, results: t.results, prev: t.prev, next: t.next }}
          />
        </>
      )}
    </section>
  );
}

export default function AreaDetail({ user }: { user: SessionUser }) {
  const { id = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const { lang } = useLang();
  const a = A[lang];
  const p = AP[lang];
  const labels = TAB_LABEL[lang];

  const requested = params.get('tab');
  const tab: Tab = TABS.some((x) => x.id === requested) ? (requested as Tab) : 'home';

  const [area, setArea] = useState<AreaOverview | null>(null);
  const [areaState, setAreaState] = useState<AreaState>('loading');
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [notice, setNotice] = useState('');

  const loadArea = useCallback(async () => {
    try {
      const all = await listAreaOverview();
      const found = all.find((r) => r.id === id) ?? null;
      setArea(found);
      setAreaState(found ? 'ok' : 'missing');
    } catch {
      setAreaState('error');
    }
  }, [id]);

  useEffect(() => {
    void loadArea();
    const timer = setInterval(() => void loadArea(), 30_000);
    return () => clearInterval(timer);
  }, [loadArea]);

  async function activate() {
    setNotice('');
    try {
      await setAreaActive(id, true);
      setNotice(p.activated);
      await loadArea();
    } catch {
      setNotice(a.generic);
    }
  }

  const fmt = (iso: string | null, withTime = true) =>
    iso
      ? new Date(iso).toLocaleString(
          lang === 'ar' ? 'ar-EG' : 'en-GB',
          withTime
            ? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }
            : { day: 'numeric', month: 'short', year: 'numeric' },
        )
      : p.never;

  if (areaState === 'loading') {
    return <section className="panel"><div className="skel" aria-hidden="true"><i /><i /><i /></div></section>;
  }

  if (areaState !== 'ok' || !area) {
    return (
      <section className="panel empty">
        <span className="tbadge tone-warn"><Icon name="areas" size={28} /></span>
        <b>{areaState === 'error' ? p.loadFail : p.notFound}</b>
        <Link className="xbtn green" to="/areas">{p.back}</Link>
      </section>
    );
  }

  return (
    <>
      <section className="hero area-hero">
        <div className="hero-top">
          <Link className="hero-back" to="/areas">
            <Icon name="chevron" size={18} />
            {p.back}
          </Link>
          <div className="hero-actions">
            <button type="button" className="xbtn glass" onClick={() => { setNotice(''); setDialog({ kind: 'reset' }); }}>
              <Icon name="key" size={16} />
              {p.resetPw}
            </button>
            {area.isActive ? (
              <button type="button" className="xbtn glass" onClick={() => { setNotice(''); setDialog({ kind: 'off' }); }}>
                <Icon name="offline" size={16} />
                {p.deactivate}
              </button>
            ) : (
              <button type="button" className="xbtn glass" onClick={() => void activate()}>
                <Icon name="online" size={16} />
                {p.activate}
              </button>
            )}
          </div>
        </div>
        <h1>{area.name}</h1>
        <div className="hero-chips">
          <span className={`hero-chip ${area.isActive ? 'good' : 'bad'}`}>{area.isActive ? p.active : p.inactive}</span>
          {area.username && <span className="hero-chip" dir="ltr">{p.loginLabel}: {area.username}</span>}
          <span className="hero-chip">{p.lastLoginLabel}: {fmt(area.lastLoginAt)}</span>
          <span className="hero-chip">{p.addedOn} {fmt(area.createdAt, false)}</span>
        </div>
      </section>

      {notice && <p className="banner okb" role="status">{notice}</p>}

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
            {labels[tb.id]}
          </button>
        ))}
      </div>

      {tab === 'home' && (
        <>
          <div className="tiles">
            <StatTile tone="plum" icon="devices" label={p.tileDevices} value={area.deviceCount} />
            <StatTile tone="ok" icon="online" label={p.tileOnline} value={area.online} />
            <StatTile tone="bad" icon="offline" label={p.tileOffline} value={area.offline} />
            <StatTile tone="warn" icon="pulse" label={p.tileWaiting} value={area.unchecked} hint={`${area.draft} ${p.hintDrafts}`} />
          </div>
          <OfflineList areaId={id} />
        </>
      )}
      {tab === 'map' && <MapPage user={user} lockedAreaId={id} />}
      {tab === 'devices' && <AreaDevices areaId={id} />}
      {tab === 'support' && (
        <section className="panel">
          <SupportChat areaId={id} side="admin" title={area.name} />
        </section>
      )}

      {dialog?.kind === 'reset' && (
        <ResetDialog x={a} area={area} onClose={() => setDialog(null)} onDone={(c) => setDialog({ kind: 'creds', creds: c })} />
      )}
      {dialog?.kind === 'off' && (
        <OffDialog
          x={a}
          area={area}
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null);
            setNotice(p.deactivated);
            void loadArea();
          }}
        />
      )}
      {dialog?.kind === 'creds' && <CredsDialog x={a} creds={dialog.creds} onClose={() => setDialog(null)} />}
    </>
  );
}