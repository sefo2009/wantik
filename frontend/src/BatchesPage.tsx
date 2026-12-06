import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError } from './api';
import { batchCode, deleteBatch, exportBatch, listBatches, pushBatch, refreshBatches } from './batchesApi';
import type { Batch } from './batchesApi';
import { cardsError } from './cardsApi';
import Modal from './Modal';
import StatTile from './StatTile';
import Icon from './Icons';
import DataTable, { Pager } from './DataTable';
import type { Col, MenuItem } from './DataTable';
import { useClientTable } from './useClientTable';
import { useLang } from './lang';
import { BT } from './batchesText';
import type { BatchesText } from './batchesText';
import { CX } from './cardsText';
import { DT } from './devicesTableText';
import './monitor.css';
import './cards.css';

const PAGE = 30;

function DeleteDialog({
  b,
  batch,
  fail,
  onClose,
  onDone,
}: {
  b: BatchesText;
  batch: Batch;
  fail: (e: unknown) => string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [router, setRouter] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function go() {
    setBusy(true);
    setErr('');
    try {
      await deleteBatch(batch.id, router);
      onDone();
    } catch (e) {
      setErr(fail(e));
      setBusy(false);
    }
  }

  return (
    <Modal title={`${b.delTitle} · ${batchCode(batch.number)}`} closeLabel={b.close} onClose={onClose}>
      <div className="mdl-body">
        <p className="lead">{b.delBody}</p>
        <label className="check">
          <input type="checkbox" checked={router} onChange={(e) => setRouter(e.target.checked)} />
          {b.delRouter}
        </label>
        {err && <p className="banner" role="alert">{err}</p>}
      </div>
      <div className="mdl-foot">
        <button type="button" className="cta-ghost" onClick={onClose}>{b.cancel}</button>
        <button type="button" className="cta cta-danger" disabled={busy} onClick={() => void go()}>{b.delBtn}</button>
      </div>
    </Modal>
  );
}

export default function BatchesPage() {
  const { lang } = useLang();
  const b = BT[lang];
  const c = CX[lang];
  const t = DT[lang];
    const navigate = useNavigate();
  const [rows, setRows] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [serverId, setServerId] = useState('');
  const [areaId, setAreaId] = useState('');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState<Batch | null>(null);

  const load = useCallback(async (quiet = false) => {
    try {
      setRows(await listBatches());
      setError(false);
    } catch {
      if (!quiet) setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const message = (e: unknown): string => {
    if (e instanceof ApiError) {
      if (e.code === 'BATCH_BUSY') return b.busy;
      if (e.code === 'PACKAGE_MISSING') return b.packageMissing;
      if (e.code === 'GENERATE_FAILED') return b.genFailed;
    }
    return cardsError(e, c);
  };

  async function run(fn: () => Promise<string>) {
    setNotice(null);
    setBusy(true);
    try {
      setNotice({ ok: true, text: await fn() });
    } catch (e) {
      setNotice({ ok: false, text: message(e) });
    } finally {
      setBusy(false);
      await load(true);
    }
  }

  const refreshAll = () =>
    run(async () => {
      const r = await refreshBatches();
      return `${b.refreshed}${r.failed > 0 ? ` · ${r.failed} ${b.failedRead}` : ''}`;
    });

  const servers = Array.from(new Map(rows.map((r) => [r.serverId, r.serverName])).entries());
  const areas = Array.from(new Map(rows.filter((r) => r.areaId).map((r) => [r.areaId as string, r.areaName ?? ''])).entries());
  const shown = rows.filter((r) => (!serverId || r.serverId === serverId) && (!areaId || r.areaId === areaId));

  const table = useClientTable<Batch>(
    shown,
    {
      id: (r) => r.number,
      package: (r) => r.packageName,
      server: (r) => r.serverName,
      area: (r) => r.areaName,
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
  const page30 = table.rows.slice((page - 1) * PAGE, page * PAGE);

  const sum = (k: 'total' | 'unused' | 'active' | 'expired'): number => shown.reduce((s, r) => s + r[k], 0);

  const columns: Col<Batch>[] = [
    {
      key: 'id',
      label: b.cId,
      sortable: true,
      cell: (r) => (
        <div className="cell-main">
          <span className="av" aria-hidden="true"><Icon name="ticket" size={18} /></span>
          <div>
            <b dir="ltr">{batchCode(r.number)}</b>
            {r.status === 'partial' && <small><span className="tag2 warn">{b.partial}</span></small>}
          </div>
        </div>
      ),
    },
    { key: 'package', label: b.cPackage, sortable: true, cell: (r) => r.packageName },
    { key: 'server', label: b.cServer, sortable: true, cell: (r) => <span className="tag2 srv">{r.serverName}</span> },
    { key: 'area', label: b.cArea, sortable: true, cell: (r) => (r.areaName ? <span className="tag2 grp">{r.areaName}</span> : '—') },
    {
      key: 'type',
      label: b.cType,
      sortable: true,
      cell: (r) => (
        <span className={`tag2 ${r.cardType === 'userpass' ? 'http' : 'https'}`}>
          {r.cardType === 'userpass' ? b.typeUserPass : b.typeUserOnly}
        </span>
      ),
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
      cell: (r) =>
        new Date(r.createdAt).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', {
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        }),
    },
  ];

  const menu = (r: Batch): MenuItem[] => [
    {
      label: b.mRefresh,
      icon: 'refresh',
      onClick: () =>
        void run(async () => {
          await refreshBatches(r.id);
          return b.refreshed;
        }),
    },
    ...(r.unpushed > 0
      ? [
          {
            label: `${b.mPush} (${r.unpushed})`,
            icon: 'upload' as const,
            onClick: () =>
              void run(async () => {
                const x = await pushBatch(r.id);
                return `${b.pushed}: ${x.pushed}`;
              }),
          },
        ]
      : []),
    {
      label: b.mExport,
      icon: 'download',
      onClick: () =>
        void run(async () => {
          await exportBatch(r);
          return b.mExport;
        }),
    },
        { label: lang === 'ar' ? 'طباعة الكروت' : 'Print cards', icon: 'ticket', onClick: () => navigate(`/cards/batches/${r.id}/print`) },
    { label: b.mDelete, icon: 'trash', danger: true, onClick: () => { setNotice(null); setDel(r); } },
  ];

  return (
    <section className="panel">
      <div className="pg-head">
        <div>
          <h3>{b.title}</h3>
          <p className="sub2">{b.subtitle}</p>
        </div>
      </div>

      <div className="tiles">
        <StatTile tone="plum" icon="ticket" label={b.tBatches} value={shown.length} />
        <StatTile tone="warn" icon="bolt" label={b.tUnused} value={sum('unused')} />
        <StatTile tone="ok" icon="online" label={b.tActive} value={sum('active')} />
        <StatTile tone="bad" icon="offline" label={b.tExpired} value={sum('expired')} />
      </div>

      <div className="actbar" style={{ marginTop: '1rem' }}>
        <Link to="/cards/batches/new" className="xbtn green">
          <Icon name="plus" size={16} />
          {b.add}
        </Link>
        <button type="button" className="xbtn teal" disabled={busy || rows.length === 0} onClick={() => void refreshAll()}>
          <Icon name="refresh" size={16} />
          {busy ? b.refreshing : b.refresh}
        </button>
      </div>

      {notice && <p className={`banner${notice.ok ? ' okb' : ''}`} role={notice.ok ? 'status' : 'alert'}>{notice.text}</p>}

      <div className="tools">
        <div className="grp">
          <select value={serverId} aria-label={b.allServers} onChange={(e) => { setServerId(e.target.value); setPage(1); }}>
            <option value="">{b.allServers}</option>
            {servers.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
          <select value={areaId} aria-label={b.allAreas} onChange={(e) => { setAreaId(e.target.value); setPage(1); }}>
            <option value="">{b.allAreas}</option>
            {areas.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </div>
      </div>

      {loading && rows.length === 0 ? (
        <div className="skel" aria-hidden="true"><i /><i /><i /></div>
      ) : error ? (
        <p className="banner" role="alert">
          {b.loadFail} <button type="button" className="link" onClick={() => void load()}>{b.retry}</button>
        </p>
      ) : shown.length === 0 ? (
        <div className="empty">
          <Icon name="ticket" size={48} />
          <b>{b.emptyTitle}</b>
          <p>{b.emptyBody}</p>
        </div>
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={page30}
            rowKey={(r) => r.id}
            sortKey={table.sortKey}
            sortDir={table.sortDir}
            onSort={(k) => {
              table.onSort(k);
              setPage(1);
            }}
            menu={menu}
            labels={{ ops: t.colOps, select: t.selectRow, selectPage: t.selectPage, sort: t.sortBy }}
          />
          <Pager
            page={page}
            pageSize={PAGE}
            total={shown.length}
            onPage={setPage}
            text={{ showing: t.showing, to: t.to, ofTotal: t.ofTotal, results: t.results, prev: t.prev, next: t.next }}
          />
        </>
      )}

      {del && (
        <DeleteDialog
          b={b}
          batch={del}
          fail={message}
          onClose={() => setDel(null)}
          onDone={() => {
            setDel(null);
            setNotice({ ok: true, text: b.deleted });
            void load(true);
          }}
        />
      )}
    </section>
  );
}