import { useCallback, useEffect, useState } from 'react';
import {
  deleteBackup,
  downloadBackup,
  listBackupServers,
  listBackups,
  runBackup,
  setSchedule,
} from './backupsApi';
import type { BackupItem, BackupServer } from './backupsApi';
import { ApiError } from './api';
import { cardsError } from './cardsApi';
import ConfirmDialog from './ConfirmDialog';
import StatTile from './StatTile';
import Icon from './Icons';
import DataTable, { Pager } from './DataTable';
import type { Col, MenuItem } from './DataTable';
import { useClientTable } from './useClientTable';
import { useLang } from './lang';
import { BU } from './backupsText';
import { CX } from './cardsText';
import { DT } from './devicesTableText';
import './monitor.css';
import './cards.css';
import './servers.css';

const PAGE = 30;

function fmtSize(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export default function BackupsPage() {
  const { lang } = useLang();
  const b = BU[lang];
  const c = CX[lang];
  const t = DT[lang];
  const locale = lang === 'ar' ? 'ar-EG' : 'en-GB';

  const [servers, setServers] = useState<BackupServer[]>([]);
  const [items, setItems] = useState<BackupItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const [page, setPage] = useState(1);
  const [del, setDel] = useState<BackupItem | null>(null);

  const load = useCallback(async (quiet = false) => {
    try {
      const [s, i] = await Promise.all([listBackupServers(), listBackups()]);
      setServers(s);
      setItems(i);
      setError(false);
    } catch {
      if (!quiet) setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(true), 30_000);
    return () => clearInterval(id);
  }, [load]);

  const message = (e: unknown): string => {
    if (e instanceof ApiError) {
      if (e.code === 'BACKUP_FTP_FAILED') return b.ftpFailed;
      if (e.code === 'BACKUP_BUSY') return b.busy;
    }
    return cardsError(e, c);
  };

  const when = (iso: string | null): string =>
    iso ? new Date(iso).toLocaleString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : b.none;

  const label = (s: BackupServer): string => {
    if (!s.enabled) return '0';
    return String(s.intervalHours);
  };

  async function changeSchedule(s: BackupServer, value: string) {
    setNotice(null);
    const hours = Number(value);
    try {
      await setSchedule(s.id, hours > 0, hours > 0 ? hours : s.intervalHours);
      setNotice({ ok: true, text: b.saved });
      await load(true);
    } catch (e) {
      setNotice({ ok: false, text: message(e) });
    }
  }

  async function backupNow(s: BackupServer) {
    setNotice(null);
    setRunningId(s.id);
    try {
      const r = await runBackup(s.id);
      setNotice({ ok: true, text: `${b.done} (${fmtSize(r.sizeBytes)})${r.sentTelegram ? ` ${b.sentTg}` : ''}` });
    } catch (e) {
      setNotice({ ok: false, text: message(e) });
    } finally {
      setRunningId(null);
      await load(true);
    }
  }

  async function download(i: BackupItem) {
    setNotice(null);
    try {
      await downloadBackup(i);
    } catch {
      setNotice({ ok: false, text: b.dlFail });
    }
  }

  const shown = items.filter((i) => !filter || i.serverId === filter);
  const table = useClientTable<BackupItem>(
    shown,
    {
      server: (r) => r.serverName,
      file: (r) => r.filename,
      size: (r) => r.sizeBytes,
      source: (r) => r.source,
      telegram: (r) => (r.sentTelegram ? 1 : 0),
      time: (r) => r.createdAt,
    },
    'time',
    'desc',
  );
  const rows = table.rows.slice((page - 1) * PAGE, page * PAGE);

  const columns: Col<BackupItem>[] = [
    {
      key: 'server',
      label: b.cServer,
      sortable: true,
      cell: (r) => (
        <div className="cell-main">
          <span className="av" aria-hidden="true"><Icon name="backup" size={18} /></span>
          <b>{r.serverName}</b>
        </div>
      ),
    },
    { key: 'file', label: b.cFile, sortable: true, cell: (r) => <code className="chip" dir="ltr">{r.filename}</code> },
    { key: 'size', label: b.cSize, sortable: true, cell: (r) => <span dir="ltr">{fmtSize(r.sizeBytes)}</span> },
    {
      key: 'source',
      label: b.cSource,
      sortable: true,
      cell: (r) => <span className={`tag2 ${r.source === 'auto' ? 'ok' : 'warn'}`}>{r.source === 'auto' ? b.auto : b.manual}</span>,
    },
    {
      key: 'telegram',
      label: b.cTelegram,
      sortable: true,
      cell: (r) => <span className={`tag2 ${r.sentTelegram ? 'ok' : 'off'}`}>{r.sentTelegram ? '✓' : '—'}</span>,
    },
    { key: 'time', label: b.cTime, sortable: true, cell: (r) => when(r.createdAt) },
  ];

  const menu = (r: BackupItem): MenuItem[] => [
    { label: b.download, icon: 'download', onClick: () => void download(r) },
    { label: b.remove, icon: 'trash', danger: true, onClick: () => { setNotice(null); setDel(r); } },
  ];

  return (
    <>
      <section className="panel">
        <div className="pg-head">
          <div>
            <h3>{b.title}</h3>
            <p className="sub2">{b.subtitle}</p>
          </div>
        </div>
        <p className="note">{b.note}</p>

        <div className="tiles">
          <StatTile tone="plum" icon="server" label={b.tServers} value={servers.length} />
          <StatTile tone="ok" icon="backup" label={b.tBackups} value={items.length} />
          <StatTile tone="warn" icon="history" label={b.tAuto} value={servers.filter((s) => s.enabled).length} />
        </div>

        {notice && <p className={`banner${notice.ok ? ' okb' : ''}`} role={notice.ok ? 'status' : 'alert'}>{notice.text}</p>}

        {loading && servers.length === 0 ? (
          <div className="skel" aria-hidden="true"><i /><i /></div>
        ) : error ? (
          <p className="banner" role="alert">
            {b.loadFail} <button type="button" className="link" onClick={() => void load()}>{b.retry}</button>
          </p>
        ) : servers.length === 0 ? (
          <p className="note">{b.noServers}</p>
        ) : (
          <ul className="srv-list" style={{ marginTop: '1rem' }}>
            {servers.map((s) => (
              <li key={s.id}>
                <div className="info">
                  <span className="av" aria-hidden="true"><Icon name="server" size={18} /></span>
                  <b>{s.name}</b>
                  {s.ipAddress && <code className="chip" dir="ltr">{s.ipAddress}</code>}
                  {!s.ready && <span className="tag2 off">{b.notReady}</span>}
                  <small className="sub-line">{b.lastBackup}: {when(s.lastBackupAt)} · {s.backupCount} {b.count}</small>
                  {s.lastStatus === 'failed' && <span className="tag2 bad">{b.failed}</span>}
                </div>
                <div className="btns">
                  <select
                    className="bk-select"
                    aria-label={b.schedTitle}
                    value={label(s)}
                    disabled={!s.ready}
                    onChange={(e) => void changeSchedule(s, e.target.value)}
                  >
                    <option value="0">{b.off}</option>
                    <option value="2">{b.every2}</option>
                    <option value="4">{b.every4}</option>
                    <option value="6">{b.every6}</option>
                    <option value="12">{b.every12}</option>
                    <option value="24">{b.every24}</option>
                  </select>
                  <button type="button" className="xbtn teal mini" disabled={!s.ready || runningId === s.id} onClick={() => void backupNow(s)}>
                    {runningId === s.id ? b.running : b.backupNow}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel">
        <h3 className="section-title"><Icon name="backup" size={20} />{b.listTitle}</h3>
        <div className="tools">
          <div className="grp">
            <select value={filter} aria-label={b.allServers} onChange={(e) => { setFilter(e.target.value); setPage(1); }}>
              <option value="">{b.allServers}</option>
              {servers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
        </div>

        {loading && items.length === 0 ? (
          <div className="skel" aria-hidden="true"><i /><i /></div>
        ) : shown.length === 0 ? (
          <div className="empty">
            <Icon name="backup" size={48} />
            <b>{b.emptyTitle}</b>
            <p>{b.emptyBody}</p>
          </div>
        ) : (
          <>
            <DataTable
              columns={columns}
              rows={rows}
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
      </section>

      {del && (
        <ConfirmDialog
          title={`${b.delTitle} · ${del.serverName}`}
          body={b.delBody}
          confirmLabel={b.delBtn}
          cancelLabel={b.cancel}
          closeLabel={b.close}
          fail={message}
          onClose={() => setDel(null)}
          onConfirm={async () => {
            await deleteBackup(del.id);
            setDel(null);
            setNotice({ ok: true, text: b.deleted });
            await load(true);
          }}
        />
      )}
    </>
  );
}