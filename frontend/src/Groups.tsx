import { useCallback, useEffect, useId, useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError } from './api';
import { listServers } from './serversApi';
import type { ServerItem } from './serversApi';
import { createGroup, deleteGroup, listGroups, updateGroup } from './groupsApi';
import type { GroupItem } from './groupsApi';
import { useLang } from './lang';
import Modal from './Modal';
import ConfirmDialog from './ConfirmDialog';
import Icon from './Icons';
import DataTable from './DataTable';
import type { Col, MenuItem } from './DataTable';
import { useClientTable } from './useClientTable';
import { DV } from './devicesText';
import type { DevicesText } from './devicesText';
import { DT } from './devicesTableText';
import { MX } from './moreText';
import type { MoreText } from './moreText';
import './monitor.css';

type Dialog = { kind: 'form'; group: GroupItem | null } | { kind: 'delete'; group: GroupItem };

function groupError(err: unknown, g: MoreText, x: DevicesText): { name?: string; form?: string } {
  if (err instanceof ApiError) {
    if (err.code === 'GROUP_NAME_TAKEN') return { name: g.groupNameTaken };
    if (err.code === 'GROUP_HAS_DEVICES') return { form: g.groupHasDevices };
    if (err.code === 'GROUP_SERVER_CONFLICT') return { form: g.groupServerConflict };
    if (err.status === 400) return { form: x.badInput };
    if (err.status === 403) return { form: x.forbidden };
    if (err.status === 422) return { form: x.invalidRef };
    if (err.status === 0) return { form: x.network };
  }
  return { form: x.generic };
}

function GroupForm({
  x,
  g,
  group,
  servers,
  onClose,
  onSaved,
}: {
  x: DevicesText;
  g: MoreText;
  group: GroupItem | null;
  servers: ServerItem[];
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const id = useId();
  const [name, setName] = useState(group?.name ?? '');
  const [serverId, setServerId] = useState(group?.serverId ?? '');
  const [errs, setErrs] = useState<{ name?: string; form?: string }>({});
  const [saving, setSaving] = useState(false);

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    if (name.trim().length < 2) return setErrs({ name: g.errGroupName });
    setErrs({});
    setSaving(true);
    try {
      if (group) await updateGroup(group.id, name.trim(), serverId || null);
      else await createGroup(name.trim(), serverId || null);
      onSaved(group ? g.groupUpdated : g.groupCreated);
    } catch (e) {
      setErrs(groupError(e, g, x));
      setSaving(false);
    }
  }

  return (
    <Modal title={group ? g.groupEditTitle : g.groupAddTitle} closeLabel={x.close} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="mdl-body">
          <div className={`f${errs.name ? ' bad' : ''}`}>
            <label htmlFor={`${id}n`}>{g.fGroupName}</label>
            <input id={`${id}n`} value={name} maxLength={120} autoFocus onChange={(e) => setName(e.target.value)} aria-invalid={!!errs.name} />
            <p className="hint">{g.fGroupNameHint}</p>
            {errs.name && <p className="err" role="alert">{errs.name}</p>}
          </div>
          <div className="f">
            <label htmlFor={`${id}s`}>{g.fGroupServer}</label>
            <select id={`${id}s`} value={serverId} onChange={(e) => setServerId(e.target.value)}>
              <option value="">{x.none}</option>
              {servers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <p className="hint">{g.fGroupServerHint}</p>
          </div>
          {errs.form && <p className="banner" role="alert">{errs.form}</p>}
        </div>
        <div className="mdl-foot">
          <button type="button" className="cta-ghost" onClick={onClose}>{x.cancel}</button>
          <button type="submit" className="cta" disabled={saving}>
            {group ? (saving ? x.saving : g.groupSave) : saving ? x.creating : g.groupCreate}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function Groups({ startCreate = false }: { startCreate?: boolean }) {
  const { lang } = useLang();
  const x = DV[lang];
  const t = DT[lang];
  const g = MX[lang];
  const navigate = useNavigate();
  const [groups, setGroups] = useState<GroupItem[]>([]);
  const [servers, setServers] = useState<ServerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [q, setQ] = useState('');
  const [dialog, setDialog] = useState<Dialog | null>(startCreate ? { kind: 'form', group: null } : null);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const [gr, sv] = await Promise.all([listGroups(), listServers()]);
      setGroups(gr);
      setServers(sv);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const needle = q.trim().toLowerCase();
  const shown = needle
    ? groups.filter((gr) => gr.name.toLowerCase().includes(needle) || (gr.serverName ?? '').toLowerCase().includes(needle))
    : groups;

  const table = useClientTable<GroupItem>(
    shown,
    {
      name: (r) => r.name,
      server: (r) => r.serverName,
      devices: (r) => r.deviceCount,
      added: (r) => r.createdAt,
    },
    'name',
  );

  const fmt = (iso: string) =>
    new Date(iso).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

  function closeDialog() {
    setDialog(null);
    if (startCreate) navigate('/groups');
  }

  function finish(message: string) {
    setNotice(message);
    closeDialog();
    void load();
  }

  const columns: Col<GroupItem>[] = [
    {
      key: 'name',
      label: g.gcolName,
      sortable: true,
      cell: (r) => (
        <div className="cell-main">
          <span className="av" aria-hidden="true"><Icon name="tag" size={18} /></span>
          <b>{r.name}</b>
        </div>
      ),
    },
    { key: 'server', label: g.gcolServer, sortable: true, cell: (r) => (r.serverName ? <span className="tag2 srv">{r.serverName}</span> : '—') },
    { key: 'devices', label: g.gcolDevices, sortable: true, cell: (r) => <span className="chip">{r.deviceCount}</span> },
    { key: 'added', label: g.gcolAdded, sortable: true, cell: (r) => fmt(r.createdAt) },
  ];

  const menu = (r: GroupItem): MenuItem[] => [
    { label: x.edit, icon: 'edit', onClick: () => { setNotice(''); setDialog({ kind: 'form', group: r }); } },
    { label: x.remove, icon: 'trash', danger: true, onClick: () => { setNotice(''); setDialog({ kind: 'delete', group: r }); } },
  ];

  return (
    <section className="panel">
      <div className="pg-head">
        <div>
          <h3>{g.groupsTitle}</h3>
          <p className="sub2">{g.groupsSubtitle}</p>
        </div>
      </div>

      <div className="actbar">
        <button type="button" className="xbtn green" onClick={() => { setNotice(''); setDialog({ kind: 'form', group: null }); }}>
          <Icon name="plus" size={16} />
          {g.groupAdd}
        </button>
      </div>

      {notice && <p className="banner okb" role="status">{notice}</p>}

      <div className="tools">
        <span />
        <input type="search" value={q} placeholder={g.searchGroups} aria-label={g.searchGroups} onChange={(e) => setQ(e.target.value)} />
      </div>

      {loading && groups.length === 0 ? (
        <div className="skel" aria-hidden="true"><i /><i /><i /></div>
      ) : error ? (
        <p className="banner" role="alert">
          {x.loadFail} <button type="button" className="link" onClick={() => void load()}>{x.retry}</button>
        </p>
      ) : groups.length === 0 ? (
        <div className="empty">
          <Icon name="tag" size={48} />
          <b>{g.groupsEmptyTitle}</b>
          <p>{g.groupsEmptyBody}</p>
        </div>
      ) : shown.length === 0 ? (
        <div className="empty">
          <Icon name="tag" size={48} />
          <b>{x.noMatch}</b>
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
        <GroupForm x={x} g={g} group={dialog.group} servers={servers} onClose={closeDialog} onSaved={finish} />
      )}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          title={`${x.delTitle} · ${dialog.group.name}`}
          body={g.groupDelBody}
          confirmLabel={x.delBtn}
          cancelLabel={x.cancel}
          closeLabel={x.close}
          fail={(e) => groupError(e, g, x).form ?? x.generic}
          onClose={closeDialog}
          onConfirm={async () => {
            await deleteGroup(dialog.group.id);
            finish(g.groupDeleted);
          }}
        />
      )}
    </section>
  );
}