import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from './api';
import { listDeviceRows } from './devicesTableApi';
import type { DeviceRow, DeviceRowsPage } from './devicesTableApi';
import { listClients } from './clientsApi';
import type { ClientItem } from './clientsApi';
import { batchCode, listBatches } from './batchesApi';
import type { Batch } from './batchesApi';
import { downloadBackup, listBackupServers, listBackups, runBackup, setSchedule } from './backupsApi';
import type { BackupItem, BackupServer } from './backupsApi';
import { cardsError } from './cardsApi';
import DataTable, { Pager } from './DataTable';
import type { Col, MenuItem, SortDir } from './DataTable';
import { useClientTable } from './useClientTable';
import Icon from './Icons';
import { useLang } from './lang';
import { DT } from './devicesTableText';
import { DV } from './devicesText';
import { CT } from './clientsText';
import { BT } from './batchesText';
import { BU } from './backupsText';
import { CX } from './cardsText';
import { SPG } from './serverPageText';
import './monitor.css';
import './table.css';

const PAGE = 30;

export function ServerDevices({ serverId }: { serverId: string }) {
  const { lang } = useLang();
  const t = DT[lang];
  const x = DV[lang];
  const p = SPG[lang];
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
    listDeviceRows({ q: dq || undefined, serverId, sort: sortKey, dir: sortDir, page, pageSize: PAGE })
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
  }, [serverId, dq, sortKey, sortDir, page, tick]);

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
      ? new Date(iso).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
      : '—';

  const tag = (d: DeviceRow) =>
    d.status === 'online' ? (
      <span className="tag2 ok">{t.stOnline}</span>
    ) : d.status === 'offline' ? (
      <span className="tag2 bad">{t.stOffline}</span>
    ) : d.status === 'draft' ? (
      <span className="tag2 warn">{x.draft}</span>
    ) : (
      <span className="tag2 off">{t.stUnchecked}</span>
    );

  const columns: Col<DeviceRow>[] = [
    {
      key: 'name',
      label: t.colName,
      sortable: true,
      cell: (d) => (
        <div className="cell-main">
          <span className="av" aria-hidden="true"><Icon name="devices" size={18} /></span>
          <b>{d.name}</b>
        </div>
      ),
    },
    { key: 'status', label: t.colStatus, sortable: true, cell: tag },
    { key: 'ip', label: t.colIp, sortable: true, cell: (d) => (d.ipAddress ? <code className="chip" dir="ltr">{d.ipAddress}</code> : '—') },
    { key: 'area', label: t.colArea, sortable: true, cell: (d) => d.areaName },
    { key: 'lastCheck', label: t.colLast, sortable: true, cell: (d) => fmt(d.lastCheckAt) },
  ];

  return (
    <section className="panel">
      <div className="actbar">
        <Link to="/devices" className="xbtn teal"><Icon name="devices" size={16} />{p.devicesManage}</Link>
      </div>
      <div className="tools">
        <span />
        <input type="search" value={q} placeholder={x.search} aria-label={x.search} onChange={(e) => setQ(e.target.value)} />
      </div>
      {loading && !data ? (
        <div className="skel" aria-hidden="true"><i /><i /><i /></div>
      ) : error ? (
        <p className="banner" role="alert">{x.loadFail}</p>
      ) : !data || data.items.length === 0 ? (
        <div className="empty">
          <Icon name="devices" size={48} />
          <b>{dq ? x.noMatch : x.emptyTitle}</b>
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
            pageSize={PAGE}
            total={data.total}
            onPage={setPage}
            text={{ showing: t.showing, to: t.to, ofTotal: t.ofTotal, results: t.results, prev: t.prev, next: t.next }}
          />
        </>
      )}
    </section>
  );
}

export function ServerClients({ serverId }: { serverId: string }) {
  const { lang } = useLang();
  const c = CT[lang];
  const t = DT[lang];
  const p = SPG[lang];
  const [items, setItems] = useState<ClientItem[] | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const r = await listClients();
      setItems(r.items.filter((i) => i.serverId === serverId));
      setError(false);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }, [serverId]);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), 60_000);
    return () => clearInterval(id);
  }, [load]);

  const table = useClientTable<ClientItem>(
    items ?? [],
    {
      user: (r) => r.user,
      ip: (r) => r.address,
      mac: (r) => r.mac,
      uptime: (r) => r.uptime,
      usage: (r) => r.bytesIn + r.bytesOut,
    },
    'user',
  );
  const rows = table.rows.slice((page - 1) * PAGE, page * PAGE);

  const mb = (n: number): string => `${(n / 1024 / 1024).toFixed(1)} MB`;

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
    { key: 'uptime', label: c.cUptime, sortable: true, cell: (r) => <span dir="ltr">{r.uptime ?? '—'}</span> },
    { key: 'usage', label: c.cUsage, sortable: true, cell: (r) => <span dir="ltr">{mb(r.bytesIn + r.bytesOut)}</span> },
  ];

  return (
    <section className="panel">
      <div className="actbar">
        <button type="button" className="xbtn teal" disabled={busy} onClick={() => void load()}>
          <Icon name="refresh" size={16} />
          {busy ? c.refreshing : c.refresh}
        </button>
        <small className="sub-line">{p.clientsNote}</small>
      </div>
      {error && !items ? (
        <p className="banner" role="alert">{c.loadFail}</p>
      ) : !items ? (
        <div className="skel" aria-hidden="true"><i /><i /></div>
      ) : items.length === 0 ? (
        <div className="empty">
          <Icon name="users" size={48} />
          <b>{c.emptyTitle}</b>
          <p>{c.emptyBody}</p>
        </div>
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(r) => `${r.mac ?? ''}|${r.address ?? ''}|${r.user}`}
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
            total={items.length}
            onPage={setPage}
            text={{ showing: t.showing, to: t.to, ofTotal: t.ofTotal, results: t.results, prev: t.prev, next: t.next }}
          />
        </>
      )}
    </section>
  );
}

export function ServerCards({ serverId }: { serverId: string }) {
  const { lang } = useLang();
  const b = BT[lang];
  const t = DT[lang];
  const p = SPG[lang];
  const [rows, setRows] = useState<Batch[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let off = false;
    listBatches()
      .then((r) => {
        if (!off) setRows(r.filter((x) => x.serverId === serverId));
      })
      .catch(() => {
        if (!off) setError(true);
      });
    return () => {
      off = true;
    };
  }, [serverId]);

  const table = useClientTable<Batch>(
    rows ?? [],
    {
      id: (r) => r.number,
      package: (r) => r.packageName,
      type: (r) => r.cardType,
      price: (r) => r.price,
      total: (r) => r.total,
      active: (r) => r.active,
      unused: (r) => r.unused,
      expired: (r) => r.expired,
      date: (r) => r.createdAt,
    },
    'id',
    'desc',
  );

  const columns: Col<Batch>[] = [
    {
      key: 'id',
      label: b.cId,
      sortable: true,
      cell: (r) => (
        <div className="cell-main">
          <span className="av" aria-hidden="true"><Icon name="ticket" size={18} /></span>
          <b dir="ltr">{batchCode(r.number)}</b>
        </div>
      ),
    },
    { key: 'package', label: b.cPackage, sortable: true, cell: (r) => r.packageName },
    {
      key: 'type',
      label: b.cType,
      sortable: true,
      cell: (r) => <span className={`tag2 ${r.cardType === 'userpass' ? 'http' : 'https'}`}>{r.cardType === 'userpass' ? b.typeUserPass : b.typeUserOnly}</span>,
    },
    { key: 'price', label: b.cPrice, sortable: true, cell: (r) => <b dir="ltr">{r.price}</b> },
    { key: 'total', label: b.cTotal, sortable: true, cell: (r) => <span className="chip">{r.total}</span> },
    { key: 'active', label: b.cActive, sortable: true, cell: (r) => <span className="tag2 ok">{r.active}</span> },
    { key: 'unused', label: b.cUnused, sortable: true, cell: (r) => <span className="tag2 warn">{r.unused}</span> },
    { key: 'expired', label: b.cExpired, sortable: true, cell: (r) => <span className="tag2 bad">{r.expired}</span> },
    {
      key: 'date',
      label: b.cDate,
      sortable: true,
      cell: (r) => new Date(r.createdAt).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short' }),
    },
  ];

  return (
    <section className="panel">
      <div className="actbar">
        <Link to="/cards/batches/new" className="xbtn green"><Icon name="plus" size={16} />{p.cardsNew}</Link>
        <Link to="/cards/batches" className="xbtn ghost">{p.cardsAll}</Link>
      </div>
      {error ? (
        <p className="banner" role="alert">{b.loadFail}</p>
      ) : !rows ? (
        <div className="skel" aria-hidden="true"><i /><i /></div>
      ) : rows.length === 0 ? (
        <div className="empty">
          <Icon name="ticket" size={48} />
          <b>{p.noCards}</b>
        </div>
      ) : (
        <DataTable
          columns={columns}
          rows={table.rows}
          rowKey={(r) => r.id}
          sortKey={table.sortKey}
          sortDir={table.sortDir}
          onSort={table.onSort}
          labels={{ ops: t.colOps, select: t.selectRow, selectPage: t.selectPage, sort: t.sortBy }}
        />
      )}
    </section>
  );
}

function fmtSize(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function ServerBackups({ serverId, controlReady }: { serverId: string; controlReady: boolean }) {
  const { lang } = useLang();
  const b = BU[lang];
  const c = CX[lang];
  const t = DT[lang];
  const p = SPG[lang];
  const [srv, setSrv] = useState<BackupServer | null>(null);
  const [items, setItems] = useState<BackupItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [running, setRunning] = useState(false);

  const load = useCallback(async () => {
    try {
      const [s, i] = await Promise.all([listBackupServers(), listBackups()]);
      setSrv(s.find((x) => x.id === serverId) ?? null);
      setItems(i.filter((x) => x.serverId === serverId));
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [serverId]);

  useEffect(() => {
    void load();
  }, [load]);

  const message = (e: unknown): string => {
    if (e instanceof ApiError) {
      if (e.code === 'BACKUP_FTP_FAILED') return b.ftpFailed;
      if (e.code === 'BACKUP_BUSY') return b.busy;
    }
    return cardsError(e, c);
  };

  async function changeSchedule(value: string) {
    setNotice(null);
    const hours = Number(value);
    try {
      await setSchedule(serverId, hours > 0, hours > 0 ? hours : (srv?.intervalHours ?? 24));
      setNotice({ ok: true, text: b.saved });
      await load();
    } catch (e) {
      setNotice({ ok: false, text: message(e) });
    }
  }

  async function now() {
    setNotice(null);
    setRunning(true);
    try {
      const r = await runBackup(serverId);
      setNotice({ ok: true, text: `${b.done} (${fmtSize(r.sizeBytes)})${r.sentTelegram ? ` ${b.sentTg}` : ''}` });
    } catch (e) {
      setNotice({ ok: false, text: message(e) });
    } finally {
      setRunning(false);
      await load();
    }
  }

  const table = useClientTable<BackupItem>(
    items,
    { file: (r) => r.filename, size: (r) => r.sizeBytes, source: (r) => r.source, time: (r) => r.createdAt },
    'time',
    'desc',
  );

  const columns: Col<BackupItem>[] = [
    { key: 'file', label: b.cFile, sortable: true, cell: (r) => <code className="chip" dir="ltr">{r.filename}</code> },
    { key: 'size', label: b.cSize, sortable: true, cell: (r) => <span dir="ltr">{fmtSize(r.sizeBytes)}</span> },
    {
      key: 'source',
      label: b.cSource,
      sortable: true,
      cell: (r) => <span className={`tag2 ${r.source === 'auto' ? 'ok' : 'warn'}`}>{r.source === 'auto' ? b.auto : b.manual}</span>,
    },
    {
      key: 'time',
      label: b.cTime,
      sortable: true,
      cell: (r) => new Date(r.createdAt).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
    },
  ];

  const menu = (r: BackupItem): MenuItem[] => [
    {
      label: b.download,
      icon: 'download',
      onClick: () => {
        downloadBackup(r).catch(() => setNotice({ ok: false, text: b.dlFail }));
      },
    },
  ];

  const value = srv?.enabled ? String(srv.intervalHours) : '0';

  return (
    <section className="panel">
      <p className="note">{p.backupsNote}</p>
      {!controlReady && <p className="banner warn" role="note">{p.noControl}</p>}
      <div className="actbar">
        <select className="bk-select" aria-label={b.schedTitle} value={value} disabled={!controlReady} onChange={(e) => void changeSchedule(e.target.value)}>
          <option value="0">{b.off}</option>
          <option value="2">{b.every2}</option>
          <option value="4">{b.every4}</option>
          <option value="6">{b.every6}</option>
          <option value="12">{b.every12}</option>
          <option value="24">{b.every24}</option>
        </select>
        <button type="button" className="xbtn teal" disabled={!controlReady || running} onClick={() => void now()}>
          <Icon name="backup" size={16} />
          {running ? b.running : b.backupNow}
        </button>
        {srv?.lastStatus === 'failed' && <span className="tag2 bad">{b.failed}</span>}
      </div>
      {notice && <p className={`banner${notice.ok ? ' okb' : ''}`} role={notice.ok ? 'status' : 'alert'}>{notice.text}</p>}
      {loading ? (
        <div className="skel" aria-hidden="true"><i /><i /></div>
      ) : error ? (
        <p className="banner" role="alert">{b.loadFail}</p>
      ) : items.length === 0 ? (
        <div className="empty">
          <Icon name="backup" size={48} />
          <b>{b.emptyTitle}</b>
          <p>{b.emptyBody}</p>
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
    </section>
  );
}