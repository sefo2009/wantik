import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { ApiError } from './api';
import { deleteServer, testServer } from './serversApi';
import type { RouterProbe } from './serversApi';
import { checkServers, listServerRows, setServerNotify } from './serversOpsApi';
import type { ServerRow } from './serversOpsApi';
import { FormDialog } from './Servers';
import ServerInstallDialog from './ServerInstallDialog';
import ConfirmDialog from './ConfirmDialog';
import Modal from './Modal';
import Icon from './Icons';
import type { IconName } from './Icons';
import DataTable from './DataTable';
import type { Col, MenuItem } from './DataTable';
import { useClientTable } from './useClientTable';
import { useLang } from './lang';
import { SV } from './serversText';
import { TT } from './serversTableText';
import { DT } from './devicesTableText';
import { DV } from './devicesText';
import './monitor.css';
import './servers.css';

type Dialog =
  | { kind: 'form'; server: ServerRow | null }
  | { kind: 'delete'; server: ServerRow }
  | { kind: 'install'; server: ServerRow }
  | { kind: 'probe'; server: ServerRow; probe: RouterProbe };

interface Notice {
  ok: boolean;
  text: string;
}

const STATUS_RANK = { online: 0, offline: 1, unchecked: 2 } as const;
const INSTALL_RANK = { installed: 0, pending: 1, none: 2 } as const;

function Tile({ tone, icon, label, value }: { tone: string; icon: IconName; label: string; value: number }) {
  return (
    <div className="tile">
      <div>
        <small>{label}</small>
        <b>{value}</b>
      </div>
      <span className={`tbadge tone-${tone}`}><Icon name={icon} size={24} /></span>
    </div>
  );
}

export default function ServersPage() {
  const { lang } = useLang();
  const x = SV[lang];
  const m = TT[lang];
   const t = DT[lang];
  const dv = DV[lang];
  const [rows, setRows] = useState<ServerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [checking, setChecking] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setLoadError(false);
    try {
      setRows(await listServerRows());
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

  const table = useClientTable<ServerRow>(
    rows,
    {
      name: (r) => r.name,
      status: (r) => STATUS_RANK[r.status],
      install: (r) => INSTALL_RANK[r.installState],
      winbox: (r) => (r.ipAddress ? `${r.ipAddress}:${r.winboxPort}` : null),
      ip: (r) => r.ipAddress,
      version: (r) => r.routerosVersion,
      notify: (r) => (r.notifyEnabled ? 1 : 0),
    },
    'name',
  );

  const online = rows.filter((r) => r.status === 'online').length;
  const offline = rows.filter((r) => r.status === 'offline').length;
  const devices = rows.reduce((sum, r) => sum + r.deviceCount, 0);

  const fmtTime = (iso: string | null) =>
    iso
      ? new Date(iso).toLocaleTimeString(lang === 'ar' ? 'ar-EG' : 'en-GB', { hour: '2-digit', minute: '2-digit' })
      : '';

  function errMsg(e: unknown): string {
    if (e instanceof ApiError) {
      switch (e.code) {
        case 'ROUTER_UNREACHABLE':
          return x.routerUnreachable;
        case 'ROUTER_AUTH_FAILED':
          return x.routerAuth;
        case 'API_NOT_CONFIGURED':
          return x.apiNotConfigured;
        case 'SERVER_HAS_DEVICES':
          return x.hasDevices;
        default:
      }
      if (e.status === 403) return x.forbidden;
      if (e.status === 0) return x.network;
    }
    return x.generic;
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setNotice({ ok: true, text: `${m.copied}: ${text}` });
    } catch {
      setNotice({ ok: false, text: x.generic });
    }
  }

  async function runCheckAll() {
    setNotice(null);
    setChecking(true);
    try {
      const r = await checkServers();
      setNotice({ ok: true, text: `${m.checked}: ${r.online} ${m.sOnline} · ${r.offline} ${m.sOffline}` });
      await load(true);
    } catch (e) {
      setNotice({ ok: false, text: errMsg(e) });
    } finally {
      setChecking(false);
    }
  }

  async function runTest(s: ServerRow) {
    setNotice(null);
    setBusyId(s.id);
    try {
      const probe = await testServer(s.id);
      setDialog({ kind: 'probe', server: s, probe });
      void load(true);
    } catch (e) {
      setNotice({ ok: false, text: errMsg(e) });
    } finally {
      setBusyId(null);
    }
  }

  async function toggleNotify(s: ServerRow) {
    setNotice(null);
    try {
      await setServerNotify(s.id, !s.notifyEnabled);
      await load(true);
    } catch (e) {
      setNotice({ ok: false, text: errMsg(e) });
    }
  }

  function finish(text: string) {
    setDialog(null);
    setNotice({ ok: true, text });
    void load(true);
  }

  const statusTag = (r: ServerRow): ReactNode => (
    <div className="st-col">
      {r.status === 'online' && <span className="tag2 ok">{m.sOnline}</span>}
      {r.status === 'offline' && <span className="tag2 bad">{m.sOffline}</span>}
      {r.status === 'unchecked' && <span className="tag2 off">{m.sUnchecked}</span>}
      {r.lastCheckAt && <small className="sub-line">{m.lastCheck} {fmtTime(r.lastCheckAt)}</small>}
    </div>
  );

  const installTag = (r: ServerRow): ReactNode => {
    if (r.installState === 'installed') return <span className="tag2 ok">{m.iInstalled}</span>;
    if (r.installState === 'pending') return <span className="tag2 warn">{m.iPending}</span>;
    return <span className="tag2 off">{m.iNone}</span>;
  };

  const columns: Col<ServerRow>[] = [
    {
      key: 'name',
      label: m.cName,
      sortable: true,
      cell: (r) => (
        <div className="cell-main">
          <span className="av" aria-hidden="true"><Icon name="server" size={18} /></span>
          <div>
            <b>{r.name}</b>
           <small>{r.deviceCount} {dv.count}{r.boardName ? ` · ${r.boardName}` : ''}</small>
          </div>
        </div>
      ),
    },
    { key: 'status', label: m.cStatus, sortable: true, cell: statusTag },
    { key: 'install', label: m.cInstall, sortable: true, cell: installTag },
    {
      key: 'winbox',
      label: m.cWinbox,
      sortable: true,
      cell: (r) =>
        r.ipAddress ? (
          <div className="wb-cell">
            <code className="chip" dir="ltr">{r.ipAddress}:{r.winboxPort}</code>
            <button type="button" className="xbtn teal mini" onClick={() => void copy(`${r.ipAddress}:${r.winboxPort}`)}>{m.copy}</button>
          </div>
        ) : (
          '—'
        ),
    },
    { key: 'ip', label: m.cIp, sortable: true, cell: (r) => (r.ipAddress ? <code className="chip" dir="ltr">{r.ipAddress}</code> : '—') },
    { key: 'version', label: m.cVersion, sortable: true, cell: (r) => <span dir="ltr">{r.routerosVersion ?? '—'}</span> },
    {
      key: 'notify',
      label: m.cNotify,
      sortable: true,
      cell: (r) => (
        <button
          type="button"
          className={`nt-btn${r.notifyEnabled ? ' on' : ''}`}
          aria-pressed={r.notifyEnabled}
          aria-label={r.notifyEnabled ? m.notifyOn : m.notifyOff}
          title={r.notifyEnabled ? m.notifyOn : m.notifyOff}
          onClick={() => void toggleNotify(r)}
        >
          <Icon name={r.notifyEnabled ? 'check' : 'offline'} size={16} />
        </button>
      ),
    },
    { key: 'backups', label: m.cBackups, cell: () => '—' },
  ];

  const soon = (label: string, icon: IconName): MenuItem => ({
    label: `${label} (${m.soon})`,
    icon,
    disabled: true,
    onClick: () => undefined,
  });

  const menu = (r: ServerRow): MenuItem[] => {
    const hasIp = !!r.ipAddress;
    return [
      { label: m.mOpen, icon: 'server', disabled: !hasIp, onClick: () => void copy(`${r.ipAddress}:${r.winboxPort}`) },
      {
        label: m.mUserManager,
        icon: 'users',
        disabled: !hasIp,
        onClick: () => {
          window.open(`http://${r.ipAddress}/userman`, '_blank', 'noopener,noreferrer');
        },
      },
      {
        label: r.installState === 'none' ? m.mInstall : m.mReinstall,
        icon: 'key',
        disabled: !hasIp,
        onClick: () => { setNotice(null); setDialog({ kind: 'install', server: r }); },
      },
      { label: m.mTest, icon: 'pulse', disabled: r.installState === 'none' || busyId === r.id, onClick: () => void runTest(r) },
      { label: m.mEdit, icon: 'edit', onClick: () => { setNotice(null); setDialog({ kind: 'form', server: r }); } },
      soon(m.mSstp, 'globe'),
      soon(m.mOpenvpn, 'download'),
      soon(m.mBackup, 'backup'),
      soon(m.mUmBackup, 'backup'),
      soon(m.mReboot, 'refresh'),
      soon(m.mShare, 'upload'),
      { label: m.mDelete, icon: 'trash', danger: true, onClick: () => { setNotice(null); setDialog({ kind: 'delete', server: r }); } },
    ];
  };

  return (
    <section className="panel">
      <div className="pg-head">
        <div>
          <h3>{m.tTitle}</h3>
          <p className="sub2">{m.tSubtitle}</p>
        </div>
      </div>

      <div className="tiles">
        <Tile tone="plum" icon="server" label={m.tileServers} value={rows.length} />
        <Tile tone="ok" icon="online" label={m.tileOnline} value={online} />
        <Tile tone="bad" icon="offline" label={m.tileOffline} value={offline} />
        <Tile tone="warn" icon="devices" label={m.tileDevices} value={devices} />
      </div>

      <div className="actbar" style={{ marginTop: '1rem' }}>
        <button type="button" className="xbtn green" onClick={() => { setNotice(null); setDialog({ kind: 'form', server: null }); }}>
          <Icon name="plus" size={16} />
          {m.add}
        </button>
        <span className="sp" />
        <button type="button" className="xbtn teal" disabled={checking || rows.length === 0} onClick={() => void runCheckAll()}>
          <Icon name="pulse" size={16} />
          {checking ? m.checking : m.checkAll}
        </button>
      </div>

      {notice && <p className={`banner${notice.ok ? ' okb' : ''}`} role={notice.ok ? 'status' : 'alert'}>{notice.text}</p>}

      {loading && rows.length === 0 ? (
        <div className="skel" aria-hidden="true"><i /><i /><i /></div>
      ) : loadError ? (
        <p className="banner" role="alert">
          {x.loadFail} <button type="button" className="link" onClick={() => void load()}>{x.retry}</button>
        </p>
      ) : rows.length === 0 ? (
        <div className="empty">
          <Icon name="server" size={48} />
          <b>{x.emptyTitle}</b>
          <p>{x.emptyBody}</p>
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

      {dialog?.kind === 'form' && (
        <FormDialog x={x} server={dialog.server} onClose={() => setDialog(null)} onSaved={finish} />
      )}
      {dialog?.kind === 'install' && (
        <ServerInstallDialog
          x={x}
          m={m}
          server={dialog.server}
          onClose={() => setDialog(null)}
          onGenerated={() => void load(true)}
        />
      )}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          title={`${x.delTitle} · ${dialog.server.name}`}
          body={x.delBody}
          confirmLabel={x.delBtn}
          cancelLabel={x.cancel}
          closeLabel={x.close}
          fail={errMsg}
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            await deleteServer(dialog.server.id);
            finish(x.deleted);
          }}
        />
      )}
      {dialog?.kind === 'probe' && (
        <Modal title={`${x.testOk} · ${dialog.server.name}`} closeLabel={x.close} onClose={() => setDialog(null)}>
          <div className="mdl-body">
            <dl className="creds">
              <dt>{x.resName}</dt><dd dir="ltr">{dialog.probe.identity ?? x.resNA}</dd>
              <dt>{x.resVersion}</dt><dd dir="ltr">{dialog.probe.version ?? x.resNA}</dd>
              <dt>{x.resBoard}</dt><dd dir="ltr">{dialog.probe.boardName ?? x.resNA}</dd>
              <dt>{x.resCpu}</dt><dd dir="ltr">{dialog.probe.cpuLoad !== null ? `${dialog.probe.cpuLoad}%` : x.resNA}</dd>
              <dt>{x.resUptime}</dt><dd dir="ltr">{dialog.probe.uptime ?? x.resNA}</dd>
              <dt>{x.resHotspot}</dt><dd dir="ltr">{dialog.probe.hotspotActive !== null ? dialog.probe.hotspotActive : x.resNA}</dd>
            </dl>
          </div>
          <div className="mdl-foot">
            <button type="button" className="cta" onClick={() => setDialog(null)}>{x.close}</button>
          </div>
        </Modal>
      )}
    </section>
  );
}