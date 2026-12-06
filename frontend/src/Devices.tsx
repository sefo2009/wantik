import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { listAreas } from './api';
import type { Area, SessionUser } from './api';
import { listServers } from './serversApi';
import type { ServerItem } from './serversApi';
import { listGroups } from './groupsApi';
import type { GroupItem } from './groupsApi';
import { deleteDevice, deviceError } from './devicesApi';
import { checkDevices, deleteDevices, downloadExport, listDeviceRows, setNotify } from './devicesTableApi';
import type { DeviceRow, DeviceRowsPage } from './devicesTableApi';
import { useLang } from './lang';
import Icon from './Icons';
import DeviceForm from './DeviceForm';
import ImportDialog from './ImportDialog';
import BulkDialog from './BulkDialog';
import ConfirmDialog from './ConfirmDialog';
import DataTable, { ColumnMenu, Pager } from './DataTable';
import type { Col, MenuItem, SortDir } from './DataTable';
import { loadSet, saveSet } from './tableTools';
import { DV } from './devicesText';
import { DT } from './devicesTableText';
import { MX } from './moreText';
import './monitor.css';
import './areas.css';

type Dialog =
  | { kind: 'form'; device: DeviceRow | null }
  | { kind: 'delete'; device: DeviceRow }
  | { kind: 'deleteMany' }
    | { kind: 'import' }
  | { kind: 'bulk' };

interface Notice {
  ok: boolean;
  text: string;
}

interface Progress {
  done: number;
  total: number;
}

const COLS_KEY = 'wt-devices-cols-v2';
const DEFAULT_COLS = ['name', 'status', 'ip', 'protocol', 'server', 'group', 'notify'];

export default function Devices({ user }: { user: SessionUser }) {
  const { lang } = useLang();
  const x = DV[lang];
  const t = DT[lang];
  const g = MX[lang];
  const admin = user.role === 'admin';
    const navigate = useNavigate();

  const [data, setData] = useState<DeviceRowsPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [q, setQ] = useState('');
  const [dq, setDq] = useState('');
  const [areaId, setAreaId] = useState('');
  const [serverId, setServerId] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(30);
  const [sortKey, setSortKey] = useState('name');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [areas, setAreas] = useState<Area[]>([]);
  const [servers, setServers] = useState<ServerItem[]>([]);
  const [groups, setGroups] = useState<GroupItem[]>([]);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [reload, setReload] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [progress, setProgress] = useState<Progress | null>(null);
  const [exporting, setExporting] = useState(false);
  const [visible, setVisible] = useState<Set<string>>(() => loadSet(COLS_KEY, DEFAULT_COLS));

  useEffect(() => {
    if (!admin) return;
    let off = false;
    Promise.all([listAreas(), listServers(), listGroups()])
      .then(([a, s, gr]) => {
        if (off) return;
        setAreas(a);
        setServers(s);
        setGroups(gr);
      })
      .catch(() => undefined);
    return () => {
      off = true;
    };
  }, [admin, reload]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDq(q.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [q]);

  useEffect(() => {
    let off = false;
    setLoading(true);
    setError(false);
    listDeviceRows({
      q: dq || undefined,
      areaId: areaId || undefined,
      serverId: serverId || undefined,
      status: status || undefined,
      sort: sortKey,
      dir: sortDir,
      page,
      pageSize,
    })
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
  }, [dq, areaId, serverId, status, sortKey, sortDir, page, pageSize, reload]);

  useEffect(() => {
    if (data && data.items.length === 0 && page > 1) setPage(page - 1);
  }, [data, page]);

  const activeAreas = areas.filter((a) => a.isActive);
  const checking = progress !== null;
  const filtered = dq !== '' || areaId !== '' || serverId !== '' || status !== '';

  const fmt = (iso: string | null) =>
    iso
      ? new Date(iso).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', {
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        })
      : '—';

  function onSort(key: string) {
    if (key === sortKey) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir('asc');
    }
    setPage(1);
  }

  function toggleOne(id: string) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function togglePage() {
    const ids = data?.items.map((d) => d.id) ?? [];
    setSelected((s) => {
      const next = new Set(s);
      if (ids.length > 0 && ids.every((id) => next.has(id))) ids.forEach((id) => next.delete(id));
      else ids.forEach((id) => next.add(id));
      return next;
    });
  }

  async function runCheck(ids?: string[]) {
    setNotice(null);
    let online = 0;
    let offline = 0;
    let done = 0;
    const count = (r: Awaited<ReturnType<typeof checkDevices>>) => {
      r.results.forEach((res) => (res.status === 'online' ? online++ : offline++));
      done += r.checked;
    };
    setProgress({ done: 0, total: ids?.length ?? 0 });
    try {
      if (ids) {
        for (let i = 0; i < ids.length; i += 50) {
          count(await checkDevices({ ids: ids.slice(i, i + 50) }));
          setProgress({ done, total: ids.length });
        }
      } else {
        let after: string | undefined;
        for (;;) {
          const r = await checkDevices({ afterId: after, batch: 50 });
          count(r);
          setProgress({ done, total: r.total ?? done });
          if (!r.nextAfter) break;
          after = r.nextAfter;
        }
      }
      setNotice({ ok: true, text: `${t.checkDone}: ${online} ${t.stOnline} · ${offline} ${t.stOffline}` });
    } catch (e) {
      setNotice({ ok: false, text: deviceError(e, x) || t.checkFail });
    } finally {
      setProgress(null);
      setReload((n) => n + 1);
    }
  }

  async function runExport() {
    setNotice(null);
    setExporting(true);
    try {
      await downloadExport();
    } catch {
      setNotice({ ok: false, text: t.exportFail });
    } finally {
      setExporting(false);
    }
  }

  async function toggleNotify(d: DeviceRow) {
    setNotice(null);
    try {
      await setNotify([d.id], !(d.notifyEnabled ?? true));
      setReload((n) => n + 1);
    } catch (e) {
      setNotice({ ok: false, text: deviceError(e, x) });
    }
  }

  function finish(text: string) {
    setDialog(null);
    setNotice({ ok: true, text });
    setReload((n) => n + 1);
  }

  const stateTag = (d: DeviceRow): ReactNode => {
    if (d.status === 'online') return <span className="tag2 ok">{t.stOnline}</span>;
    if (d.status === 'offline') return <span className="tag2 bad">{t.stOffline}</span>;
    if (d.status === 'draft') return <span className="tag2 warn">{x.draft}</span>;
    return <span className="tag2 off">{t.stUnchecked}</span>;
  };

  const nameCell = (d: DeviceRow): ReactNode => (
    <div className="cell-main">
      <span className="av" aria-hidden="true"><Icon name="devices" size={18} /></span>
      <div>
        <button type="button" className="name-link" onClick={() => navigate(`/map?device=${d.id}`)}><b>{d.name}</b></button>
        {d.deviceType && <small>{d.deviceType}</small>}
      </div>
    </div>
  );

  const statusCell = (d: DeviceRow): ReactNode => (
    <div className="st-col">
      {stateTag(d)}
      {d.status === 'online' && d.latencyMs !== null && <small dir="ltr">{d.latencyMs} ms</small>}
    </div>
  );

  const adminCols: Col<DeviceRow>[] = [
    { key: 'name', label: t.colName, sortable: true, cell: nameCell },
    { key: 'status', label: t.colStatus, sortable: true, cell: statusCell },
    { key: 'ip', label: t.colIp, sortable: true, cell: (d) => (d.ipAddress ? <code className="chip" dir="ltr">{d.ipAddress}</code> : '—') },
    {
      key: 'protocol',
      label: t.colProtocol,
      sortable: true,
      cell: (d) => (d.protocol ? <span className={`tag2 ${d.protocol === 'https' ? 'https' : 'http'}`}>{d.protocol}</span> : '—'),
    },
    { key: 'server', label: t.colServer, sortable: true, cell: (d) => (d.serverName ? <span className="tag2 srv">{d.serverName}</span> : '—') },
    { key: 'group', label: g.colGroup, sortable: true, cell: (d) => (d.groupName ? <span className="tag2 grp">{d.groupName}</span> : '—') },
    {
      key: 'notify',
      label: g.colNotify,
      sortable: true,
      cell: (d) => {
        const on = d.notifyEnabled ?? true;
        return (
          <button
            type="button"
            className={`nt-btn${on ? ' on' : ''}`}
            aria-pressed={on}
            aria-label={on ? g.notifyOn : g.notifyOff}
            title={on ? g.notifyOn : g.notifyOff}
            onClick={() => void toggleNotify(d)}
          >
            <Icon name={on ? 'check' : 'offline'} size={16} />
          </button>
        );
      },
    },
    { key: 'area', label: t.colArea, sortable: true, cell: (d) => d.areaName },
    { key: 'lastCheck', label: t.colLast, sortable: true, cell: (d) => fmt(d.lastCheckAt) },
  ];

  const fieldCols: Col<DeviceRow>[] = [
    { key: 'name', label: t.colName, sortable: true, cell: nameCell },
    { key: 'status', label: t.colStatus, sortable: true, cell: statusCell },
    { key: 'area', label: t.colArea, sortable: true, cell: (d) => d.areaName },
    { key: 'location', label: t.colLocation, cell: (d) => <span dir="ltr">{d.latitude.toFixed(4)}, {d.longitude.toFixed(4)}</span> },
  ];

  const columns = admin ? adminCols.filter((c) => c.key === 'name' || visible.has(c.key)) : fieldCols;

  const menu = (d: DeviceRow): MenuItem[] => [
    { label: t.opCheck, icon: 'pulse', disabled: d.isDraft || checking, onClick: () => void runCheck([d.id]) },
        { label: lang === 'ar' ? 'عرض على الخريطة' : 'Show on map', icon: 'map', onClick: () => navigate(`/map?device=${d.id}`) },
    { label: x.edit, icon: 'edit', onClick: () => { setNotice(null); setDialog({ kind: 'form', device: d }); } },
    { label: x.remove, icon: 'trash', danger: true, onClick: () => { setNotice(null); setDialog({ kind: 'delete', device: d }); } },
  ];

  const pct = progress && progress.total > 0 ? Math.min(100, Math.round((progress.done / progress.total) * 100)) : 0;

  return (
    <section className="panel">
      <div className="pg-head">
        <div>
          <h3>{x.title}</h3>
          <p className="sub2">{x.subtitle}</p>
        </div>
      </div>

      {admin && (
        <div className="actbar">
          <button
            type="button"
            className="xbtn green"
            disabled={activeAreas.length === 0}
            title={activeAreas.length === 0 ? x.needArea : undefined}
            onClick={() => { setNotice(null); setDialog({ kind: 'form', device: null }); }}
          >
            <Icon name="plus" size={16} />
            {x.add}
          </button>
          <button type="button" className="xbtn amber" disabled={exporting} onClick={() => void runExport()}>
            <Icon name="download" size={16} />
            {t.exportBtn}
          </button>
          <button type="button" className="xbtn plum" onClick={() => { setNotice(null); setDialog({ kind: 'import' }); }}>
            <Icon name="upload" size={16} />
            {t.importBtn}
          </button>
          <span className="sp" />
                    <button
            type="button"
            className="xbtn coral"
            disabled={activeAreas.length === 0}
            title={activeAreas.length === 0 ? x.needArea : undefined}
            onClick={() => { setNotice(null); setDialog({ kind: 'bulk' }); }}
          >
            <Icon name="plus" size={16} />
            {lang === 'ar' ? 'إضافة دفعة' : 'Add batch'}
          </button> 
          <button type="button" className="xbtn teal" disabled={checking} onClick={() => void runCheck()}>
            <Icon name="pulse" size={16} />
            {checking ? t.checking : t.checkAll}
          </button>
        </div>
      )}

      {progress && (
        <div className="prog" role="status">
          <span>{t.checking} {progress.done}{progress.total > 0 ? ` / ${progress.total}` : ''}</span>
          <div className="bar"><i style={{ width: `${pct}%` }} /></div>
        </div>
      )}

      {notice && <p className={`banner${notice.ok ? ' okb' : ''}`} role={notice.ok ? 'status' : 'alert'}>{notice.text}</p>}

      {admin && selected.size > 0 && (
        <div className="selbar" role="status">
          <span>{selected.size} {t.selected}</span>
          <span className="sp" />
          <button type="button" className="xbtn teal" disabled={checking} onClick={() => void runCheck([...selected])}>
            <Icon name="pulse" size={16} />
            {t.checkSelected}
          </button>
          <button type="button" className="xbtn coral" onClick={() => setDialog({ kind: 'deleteMany' })}>
            <Icon name="trash" size={16} />
            {t.deleteSelected}
          </button>
          <button type="button" className="xbtn ghost" onClick={() => setSelected(new Set())}>{t.clearSelection}</button>
        </div>
      )}

      <div className="tools">
        <div className="grp">
          <select value={status} aria-label={t.allStates} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="">{t.allStates}</option>
            <option value="online">{t.stOnline}</option>
            <option value="offline">{t.stOffline}</option>
            <option value="unchecked">{t.stUnchecked}</option>
            <option value="draft">{x.draft}</option>
          </select>
          {admin && (
            <>
              <select value={serverId} aria-label={x.allServers} onChange={(e) => { setServerId(e.target.value); setPage(1); }}>
                <option value="">{x.allServers}</option>
                {servers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <select value={areaId} aria-label={x.allAreas} onChange={(e) => { setAreaId(e.target.value); setPage(1); }}>
                <option value="">{x.allAreas}</option>
                {areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </>
          )}
        </div>
        <input
          type="search"
          value={q}
          placeholder={admin ? x.search : x.searchField}
          aria-label={admin ? x.search : x.searchField}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      <div className="tools">
        <div className="grp">
          {admin && (
            <ColumnMenu
              label={t.fields}
              columns={adminCols.filter((c) => c.key !== 'name').map((c) => ({ key: c.key, label: c.label }))}
              visible={visible}
              onChange={(next) => { setVisible(next); saveSet(COLS_KEY, next); }}
            />
          )}
          <select value={pageSize} aria-label="30" onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}>
            <option value={30}>30</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
            <option value={1000}>{t.all}</option>
          </select>
          {admin && (
            <button type="button" className="xbtn ghost" onClick={togglePage}>
              <Icon name="check" size={16} />
              {t.selectAll}
            </button>
          )}
        </div>
      </div>

      {loading && !data ? (
        <div className="skel" aria-hidden="true"><i /><i /><i /></div>
      ) : error ? (
        <p className="banner" role="alert">
          {x.loadFail} <button type="button" className="link" onClick={() => setReload((n) => n + 1)}>{x.retry}</button>
        </p>
      ) : !data || data.items.length === 0 ? (
        <div className="empty">
          <Icon name="devices" size={48} />
          <b>{filtered ? x.noMatch : x.emptyTitle}</b>
          {!filtered && <p>{admin ? x.emptyBody : x.emptyField}</p>}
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
            selected={admin ? selected : undefined}
            onToggle={admin ? toggleOne : undefined}
            onTogglePage={admin ? togglePage : undefined}
            menu={admin ? menu : undefined}
            labels={{ ops: t.colOps, select: t.selectRow, selectPage: t.selectPage, sort: t.sortBy }}
          />
          <Pager
            page={page}
            pageSize={pageSize}
            total={data.total}
            onPage={setPage}
            text={{ showing: t.showing, to: t.to, ofTotal: t.ofTotal, results: t.results, prev: t.prev, next: t.next }}
          />
        </>
      )}

      {dialog?.kind === 'form' && (
        <DeviceForm
          x={x}
          g={g}
          device={dialog.device}
          areas={dialog.device ? areas : activeAreas}
          servers={servers}
          groups={groups}
          onClose={() => setDialog(null)}
          onSaved={(m) => finish(m)}
        />
      )}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          title={`${x.delTitle} · ${dialog.device.name}`}
          body={x.delBody}
          confirmLabel={x.delBtn}
          cancelLabel={x.cancel}
          closeLabel={x.close}
          fail={(e) => deviceError(e, x)}
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            const id = dialog.device.id;
            await deleteDevice(id);
            setSelected((s) => {
              const next = new Set(s);
              next.delete(id);
              return next;
            });
            finish(x.deleted);
          }}
        />
      )}
      {dialog?.kind === 'deleteMany' && (
        <ConfirmDialog
          title={`${t.delManyTitle} (${selected.size})`}
          body={t.delManyBody}
          confirmLabel={x.delBtn}
          cancelLabel={x.cancel}
          closeLabel={x.close}
          fail={(e) => deviceError(e, x)}
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            const ids = [...selected];
            for (let i = 0; i < ids.length; i += 200) await deleteDevices(ids.slice(i, i + 200));
            setSelected(new Set());
            finish(t.deletedMany);
          }}
        />
      )}
            {dialog?.kind === 'bulk' && (
        <BulkDialog
          x={x}
          areas={activeAreas}
          servers={servers}
          groups={groups}
          onClose={() => setDialog(null)}
          onDone={(msg) => finish(msg)}
        />
      )}
      {dialog?.kind === 'import' && (
        <ImportDialog x={x} t={t} onClose={() => setDialog(null)} onDone={(n) => finish(`${t.importDone}: ${n}`)} />
      )}
    </section>
  );
}