import { useEffect, useState } from 'react';
import { listEvents } from './monitorApi';
import type { EventItem, EventsPage } from './monitorApi';
import { useLang } from './lang';
import Icon from './Icons';
import DataTable, { Pager } from './DataTable';
import type { Col, SortDir } from './DataTable';
import { DV } from './devicesText';
import { DT } from './devicesTableText';
import { MX } from './moreText';
import './monitor.css';

export default function MonitorLog() {
  const { lang } = useLang();
  const x = DV[lang];
  const t = DT[lang];
  const g = MX[lang];
  const [data, setData] = useState<EventsPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [q, setQ] = useState('');
  const [dq, setDq] = useState('');
  const [status, setStatus] = useState('');
  const [sortKey, setSortKey] = useState('time');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDq(q.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [q]);

  useEffect(() => {
    const id = setInterval(() => setReload((n) => n + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    let off = false;
    setError(false);
    listEvents({ q: dq || undefined, status: status || undefined, sort: sortKey, dir: sortDir, page, pageSize: 30 })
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
  }, [dq, status, sortKey, sortDir, page, reload]);

  function onSort(key: string) {
    if (key === sortKey) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir(key === 'time' ? 'desc' : 'asc');
    }
    setPage(1);
  }

  const fmt = (iso: string) =>
    new Date(iso).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

  const columns: Col<EventItem>[] = [
    {
      key: 'name',
      label: g.logDevice,
      sortable: true,
      cell: (e) => (
        <div className="cell-main">
          <span className="av" aria-hidden="true"><Icon name="devices" size={18} /></span>
          <div>
            <b>{e.name}</b>
            <small>{e.areaName}</small>
          </div>
        </div>
      ),
    },
    { key: 'ip', label: g.logIp, sortable: true, cell: (e) => (e.ip ? <code className="chip" dir="ltr">{e.ip}</code> : '—') },
    { key: 'server', label: g.logServer, sortable: true, cell: (e) => (e.serverName ? <span className="tag2 srv">{e.serverName}</span> : '—') },
    {
      key: 'status',
      label: g.logState,
      sortable: true,
      cell: (e) => (e.status === 'online' ? <span className="tag2 ok">{t.stOnline}</span> : <span className="tag2 bad">{t.stOffline}</span>),
    },
    { key: 'time', label: g.logTime, sortable: true, cell: (e) => fmt(e.at) },
  ];

  const filtered = dq !== '' || status !== '';

  return (
    <section className="panel">
      <div className="pg-head">
        <div>
          <h3>{g.logTitle}</h3>
          <p className="sub2">{g.logSubtitle}</p>
        </div>
      </div>

      <p className="note">{g.logAuto}</p>

      <div className="actbar">
        <button type="button" className="xbtn teal" onClick={() => setReload((n) => n + 1)}>
          <Icon name="refresh" size={16} />
          {g.logRefresh}
        </button>
      </div>

      <div className="tools">
        <div className="grp">
          <select value={status} aria-label={t.allStates} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="">{t.allStates}</option>
            <option value="online">{t.stOnline}</option>
            <option value="offline">{t.stOffline}</option>
          </select>
        </div>
        <input type="search" value={q} placeholder={g.logSearch} aria-label={g.logSearch} onChange={(e) => setQ(e.target.value)} />
      </div>

      {loading && !data ? (
        <div className="skel" aria-hidden="true"><i /><i /><i /></div>
      ) : error ? (
        <p className="banner" role="alert">
          {x.loadFail} <button type="button" className="link" onClick={() => setReload((n) => n + 1)}>{x.retry}</button>
        </p>
      ) : !data || data.items.length === 0 ? (
        <div className="empty">
          <Icon name="history" size={48} />
          <b>{filtered ? x.noMatch : g.logEmptyTitle}</b>
          {!filtered && <p>{g.logEmptyBody}</p>}
        </div>
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={data.items}
            rowKey={(e) => e.id}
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