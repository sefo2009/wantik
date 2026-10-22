import { useCallback, useEffect, useId, useState } from 'react';
import type { FormEvent } from 'react';
import { ApiError } from './api';
import { createServer, deleteServer, listServers, updateServer } from './serversApi';
import type { ServerItem } from './serversApi';
import { useLang } from './lang';
import Modal from './Modal';
import Icon from './Icons';
import { SV } from './serversText';
import type { ServersText } from './serversText';

type Dialog = { kind: 'form'; server: ServerItem | null } | { kind: 'delete'; server: ServerItem };

function serverError(err: unknown, x: ServersText): { name?: string; form?: string } {
  if (err instanceof ApiError) {
    if (err.code === 'SERVER_NAME_TAKEN') return { name: x.nameTaken };
    if (err.code === 'SERVER_HAS_DEVICES') return { form: x.hasDevices };
    if (err.status === 400) return { form: x.badInput };
    if (err.status === 403) return { form: x.forbidden };
    if (err.status === 0) return { form: x.network };
  }
  return { form: x.generic };
}

function FormDialog({
  x,
  server,
  onClose,
  onSaved,
}: {
  x: ServersText;
  server: ServerItem | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const nameId = useId();
  const descId = useId();
  const [name, setName] = useState(server?.name ?? '');
  const [desc, setDesc] = useState(server?.description ?? '');
  const [errs, setErrs] = useState<{ name?: string; form?: string }>({});
  const [saving, setSaving] = useState(false);

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    if (name.trim().length < 2) return setErrs({ name: x.errName });
    setErrs({});
    setSaving(true);
    try {
      if (server) await updateServer(server.id, name.trim(), desc.trim());
      else await createServer(name.trim(), desc.trim());
      onSaved(server ? x.updated : x.created);
    } catch (e) {
      setErrs(serverError(e, x));
      setSaving(false);
    }
  }

  return (
    <Modal title={server ? x.editTitle : x.createTitle} closeLabel={x.close} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="mdl-body">
          <div className={`f${errs.name ? ' bad' : ''}`}>
            <label htmlFor={nameId}>{x.fName}</label>
            <input id={nameId} value={name} maxLength={120} autoFocus onChange={(e) => setName(e.target.value)} aria-invalid={!!errs.name} />
            <p className="hint">{x.fNameHint}</p>
            {errs.name && <p className="err" role="alert">{errs.name}</p>}
          </div>
          <div className="f">
            <label htmlFor={descId}>{x.fDesc}</label>
            <input id={descId} value={desc} maxLength={500} onChange={(e) => setDesc(e.target.value)} />
            <p className="hint">{x.fDescHint}</p>
          </div>
          {errs.form && <p className="banner" role="alert">{errs.form}</p>}
        </div>
        <div className="mdl-foot">
          <button type="button" className="cta-ghost" onClick={onClose}>{x.cancel}</button>
          <button type="submit" className="cta" disabled={saving}>
            {server ? (saving ? x.saving : x.save) : saving ? x.creating : x.create}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function DeleteDialog({
  x,
  server,
  onClose,
  onDone,
}: {
  x: ServersText;
  server: ServerItem;
  onClose: () => void;
  onDone: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState('');

  async function confirm() {
    setSaving(true);
    setForm('');
    try {
      await deleteServer(server.id);
      onDone();
    } catch (e) {
      setForm(serverError(e, x).form ?? x.generic);
      setSaving(false);
    }
  }

  return (
    <Modal title={`${x.delTitle} · ${server.name}`} closeLabel={x.close} onClose={onClose}>
      <div className="mdl-body">
        <p className="lead">{x.delBody}</p>
        {form && <p className="banner" role="alert">{form}</p>}
      </div>
      <div className="mdl-foot">
        <button type="button" className="cta-ghost" onClick={onClose}>{x.cancel}</button>
        <button type="button" className="cta cta-danger" disabled={saving} onClick={() => void confirm()}>{x.delBtn}</button>
      </div>
    </Modal>
  );
}

export default function Servers() {
  const { lang } = useLang();
  const x = SV[lang];
  const [servers, setServers] = useState<ServerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      setServers(await listServers());
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const fmt = (iso: string) =>
    new Date(iso).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

  function finish(message: string) {
    setDialog(null);
    setNotice(message);
    void load();
  }

  return (
    <section className="panel">
      <div className="pg-head">
        <div>
          <h3>{x.title}</h3>
          <p className="sub2">{x.subtitle}</p>
        </div>
        <button type="button" className="cta" onClick={() => { setNotice(''); setDialog({ kind: 'form', server: null }); }}>
          + {x.add}
        </button>
      </div>

      {notice && <p className="banner okb" role="status">{notice}</p>}

      {loading ? (
        <div className="skel" aria-hidden="true"><i /><i /><i /></div>
      ) : loadError ? (
        <p className="banner" role="alert">
          {x.loadFail} <button type="button" className="link" onClick={() => void load()}>{x.retry}</button>
        </p>
      ) : servers.length === 0 ? (
        <div className="empty">
          <Icon name="server" size={48} />
          <b>{x.emptyTitle}</b>
          <p>{x.emptyBody}</p>
          <button type="button" className="cta" onClick={() => setDialog({ kind: 'form', server: null })}>+ {x.add}</button>
        </div>
      ) : (
        <div className="dt-wrap">
          <table className="dt">
            <thead>
              <tr><th>{x.colServer}</th><th>{x.colDevices}</th><th>{x.colActions}</th></tr>
            </thead>
            <tbody>
              {servers.map((s) => (
                <tr key={s.id}>
                  <td data-label={x.colServer}>
                    <div className="cell-main">
                      <span className="av" aria-hidden="true"><Icon name="server" size={20} /></span>
                      <div>
                        <b>{s.name}</b>
                        <small>{s.description || x.noDesc} · {x.addedOn} {fmt(s.createdAt)}</small>
                      </div>
                    </div>
                  </td>
                  <td data-label={x.colDevices}><span className="chip">{s.deviceCount}</span></td>
                  <td data-label={x.colActions}>
                    <div className="actions">
                      <button type="button" className="cta-ghost" onClick={() => { setNotice(''); setDialog({ kind: 'form', server: s }); }}>
                        {x.edit}
                      </button>
                      <button type="button" className="cta-ghost" onClick={() => { setNotice(''); setDialog({ kind: 'delete', server: s }); }}>
                        {x.remove}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {dialog?.kind === 'form' && (
        <FormDialog x={x} server={dialog.server} onClose={() => setDialog(null)} onSaved={finish} />
      )}
      {dialog?.kind === 'delete' && (
        <DeleteDialog x={x} server={dialog.server} onClose={() => setDialog(null)} onDone={() => finish(x.deleted)} />
      )}
    </section>
  );
}