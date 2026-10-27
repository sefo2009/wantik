import { useCallback, useEffect, useState } from 'react';
import { listClients } from './clientsApi';
import type { ClientItem, ClientsReply } from './clientsApi';
import StatTile from './StatTile';
import Icon from './Icons';
import DataTable, { Pager } from './DataTable';
import type { Col } from './DataTable';
import { useClientTable } from './useClientTable';
import { useLang } from './lang';
import { CT } from './clientsText';
import { DT } from './devicesTableText';
import './table.css';
import './monitor.css';

const PAGE = 30;

function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v >= 100 ? 0 : 1)} ${units[i]}`;
}

// RouterOS writes durations like 1d2h3m4s.
function uptimeSeconds(u: string | null): number | null {
  if (!u) return null;
  const mult: Record<string, number> = { w: 604800, d: 86400, h: 3600, m: 60, s: 1 };
  const re = /(\d+)([wdhms])/g;
  let total = 0;
  let found = false;
  let m: RegExpExecArray | null = re.exec(u);
  while (m) {
    found = true;
    total += Number(m[1]) * mult[m[2]];
    m = re.exec(u);
  }
  return found ? total : null;
}

export default function Clients() {
  const { lang } = useLang();
  const c = CT[lang];
  const t = DT[lang];
  const [data, setData] = useState<ClientsReply | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const [q, setQ] = useState('');
  const [serverId, setServerId] = useState('');
  const [page, setPage] = useState(1);
  const [stamp, setStamp] = useState<Date | null>(null);

  const load = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      setData(await listClients());
      setStamp(new Date());
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), 60_000);
    return () => clearInterval(id);
  }, [load]);

  const items = data?.items ?? [];
  const needle = q.trim().toLowerCase();
  const filtered = items.filter(
    (i) =>
      (!serverId || i.serverId === serverId) &&
      (!needle ||
        i.user.toLowerCase().includes(needle) ||
        (i.address ?? '').includes(needle) ||
        (i.mac ?? '').toLowerCase().includes(needle)),
  );

  const table = useClientTable<ClientItem>(
    filtered,
    {
      user: (r) => r.user,
      ip: (r) => r.address,
      mac: (r) => r.mac,
      server: (r) => r.serverName,
      uptime: (r) => uptimeSeconds(r.uptime),
      usage: (r) => r.bytesIn + r.bytesOut,
    },
    'user',
  );

  const servers = Array.from(new Map(items.map((i) => [i.serverId, i.serverName])).entries());
  const pageRows = table.rows.slice((page - 1) * PAGE, page * PAGE);

  const columns: Col<ClientItem>[] = [
    {
      key: 'user',
      label: c.cUser,
      sortable: true,
      cell: (r) => (
        <div className="cell-main">
          <span className="av" aria-hidden="true"><Icon name="user" size={18} /></span>
          <b dir="ltr">{r.user || '—'}</b>
        </div>
      ),
    },
    { key: 'ip', label: c.cIp, sortable: true, cell: (r) => (r.address ? <code className="chip" dir="ltr">{r.address}</code> : '—') },
    { key: 'mac', label: c.cMac, sortable: true, cell: (r) => <span dir="ltr">{r.mac ?? '—'}</span> },
    { key: 'server', label: c.cServer, sortable: true, cell: (r) => <span className="tag2 srv">{r.serverName}</span> },
    { key: 'uptime', label: c.cUptime, sortable: true, cell: (r) => <span dir="ltr">{r.uptime ?? '—'}</span> },
    {
      key: 'usage',
      label: c.cUsage,
      sortable: true,
      cell: (r) => (
        <span dir="ltr" className="usage">
          <Icon name="arrowDown" size={12} /> {fmtBytes(r.bytesOut)} · <Icon name="arrowUp" size={12} /> {fmtBytes(r.bytesIn)}
        </span>
      ),
    },
  ];

  const nothingToRead = data !== null && data.serversRead === 0 && data.serversFailed === 0;

  return (
    <section className="panel">
      <div className="pg-head">
        <div>
          <h3>{c.title}</h3>
          <p className="sub2">{c.subtitle}</p>
        </div>
      </div>

      <div className="tiles">
        <StatTile tone="ok" icon="users" label={c.tileClients} value={items.length} />
        <StatTile tone="plum" icon="server" label={c.tileServers} value={data?.serversRead ?? 0} />
        <StatTile tone="bad" icon="offline" label={c.tileFailed} value={data?.serversFailed ?? 0} />
      </div>

      <div className="actbar" style={{ marginTop: '1rem' }}>
        <button type="button" className="xbtn teal" disabled={refreshing} onClick={() => void load(true)}>
          <Icon name="refresh" size={16} />
          {refreshing ? c.refreshing : c.refresh}
        </button>
        <span className="sp" />
        {stamp && <small className="sub-line">{c.updated} {stamp.toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-GB')} · {c.auto}</small>}
      </div>

      {data && data.serversFailed > 0 && <p className="banner warn" role="status">{data.serversFailed} {c.partial}</p>}
      {data && data.serversSkipped > 0 && <p className="note">{data.serversSkipped} {c.skipped}</p>}

      <div className="tools">
        <div className="grp">
          <select value={serverId} aria-label={c.allServers} onChange={(e) => { setServerId(e.target.value); setPage(1); }}>
            <option value="">{c.allServers}</option>
            {servers.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </div>
        <input type="search" value={q} placeholder={c.search} aria-label={c.search} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
      </div>

      {loading && !data ? (
        <div className="skel" aria-hidden="true"><i /><i /><i /></div>
      ) : error && !data ? (
        <p className="banner" role="alert">
          {c.loadFail} <button type="button" className="link" onClick={() => void load(true)}>{c.retry}</button>
        </p>
      ) : nothingToRead ? (
        <div className="empty">
          <Icon name="server" size={48} />
          <b>{c.noApiTitle}</b>
          <p>{c.noApiBody}</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty">
          <Icon name="users" size={48} />
          <b>{items.length === 0 ? c.emptyTitle : c.noMatch}</b>
          {items.length === 0 && <p>{c.emptyBody}</p>}
        </div>
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={pageRows}
            rowKey={(r) => `${r.serverId}|${r.mac ?? ''}|${r.address ?? ''}|${r.user}`}
            sortKey={table.sortKey}
            sortDir={table.sortDir}
            onSort={(k) => {
              table.onSort(k);
              setPage(1);
            }}
            labels={{ ops: t.colOps, select: t.selectRow, selectPage: t.selectPage, sort: t.sortBy }}
          />
          <Pager
            page={page}
            pageSize={PAGE}
            total={filtered.length}
            onPage={setPage}
            text={{ showing: t.showing, to: t.to, ofTotal: t.ofTotal, results: t.results, prev: t.prev, next: t.next }}
          />
        </>
      )}
    </section>
  );
}