import { useCallback, useEffect, useId, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { ApiError } from './api';
import { createServer, deleteServer, listServers, testServer, updateServer } from './serversApi';
import type { RouterProbe, ServerInput, ServerItem } from './serversApi';
import { useLang } from './lang';
import Modal from './Modal';
import Icon from './Icons';
import { SV } from './serversText';
import type { ServersText } from './serversText';

const IPV4 = /^((25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(25[0-5]|2[0-4]\d|1?\d?\d)$/;

const isPort = (v: string) => {
  const n = Number(v);
  return v.trim() !== '' && Number.isInteger(n) && n >= 1 && n <= 65535;
};

type Dialog =
  | { kind: 'form'; server: ServerItem | null }
  | { kind: 'delete'; server: ServerItem }
  | { kind: 'probe'; server: ServerItem; probe: RouterProbe };

interface Notice {
  ok: boolean;
  text: string;
}

function apiError(err: unknown, x: ServersText): { name?: string; form?: string } {
  if (err instanceof ApiError) {
    switch (err.code) {
      case 'SERVER_NAME_TAKEN':
        return { name: x.nameTaken };
      case 'SERVER_HAS_DEVICES':
        return { form: x.hasDevices };
      case 'API_NOT_CONFIGURED':
        return { form: x.apiNotConfigured };
      case 'API_NEEDS_DETAILS':
      case 'CREDENTIALS_INCOMPLETE':
        return { form: x.errApiNeeds };
      case 'ROUTER_UNREACHABLE':
        return { form: x.routerUnreachable };
      case 'ROUTER_AUTH_FAILED':
        return { form: x.routerAuth };
      default:
    }
    if (err.status === 400) return { form: x.badInput };
    if (err.status === 403) return { form: x.forbidden };
    if (err.status === 0) return { form: x.network };
  }
  return { form: x.generic };
}

interface FormState {
  name: string;
  desc: string;
  ip: string;
  winbox: string;
  mode: string;
  apiPort: string;
  user: string;
  pass: string;
}

export function FormDialog({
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
  const id = useId();
  const [f, setF] = useState<FormState>({
    name: server?.name ?? '',
    desc: server?.description ?? '',
    ip: server?.ipAddress ?? '',
    winbox: String(server?.winboxPort ?? 8291),
    mode: server?.apiMode ?? 'none',
    apiPort: String(server?.apiPort ?? 8728),
    user: server?.apiUsername ?? '',
    pass: '',
  });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [form, setForm] = useState('');
  const [saving, setSaving] = useState(false);

  const on = (k: keyof FormState) => (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF((p) => ({ ...p, [k]: e.target.value }));

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    const e: Record<string, string> = {};
    if (f.name.trim().length < 2) e.name = x.errName;
    if (f.ip.trim() && !IPV4.test(f.ip.trim())) e.ip = x.errIp;
    if (!isPort(f.winbox)) e.winbox = x.errPort;
    if (f.mode === 'api') {
      if (!f.ip.trim() && !e.ip) e.ip = x.errIp;
      if (!isPort(f.apiPort)) e.apiPort = x.errPort;
      if (!f.user.trim()) e.user = x.errApiNeeds;
      if (!f.pass && !server?.hasCredentials) e.pass = x.errPassNew;
    }
    setErrs(e);
    setForm('');
    if (Object.keys(e).length > 0) return;

    const body: ServerInput = {
      name: f.name.trim(),
      description: f.desc.trim(),
      winboxPort: Number(f.winbox),
      apiMode: f.mode,
      ...(f.ip.trim() ? { ipAddress: f.ip.trim() } : {}),
      ...(f.mode === 'api'
        ? {
            apiPort: Number(f.apiPort),
            apiUsername: f.user.trim(),
            ...(f.pass ? { apiPassword: f.pass } : {}),
          }
        : {}),
    };

    setSaving(true);
    try {
      if (server) await updateServer(server.id, body);
      else await createServer(body);
      onSaved(server ? x.updated : x.created);
    } catch (err) {
      const r = apiError(err, x);
      if (r.name) setErrs({ name: r.name });
      else setForm(r.form ?? x.generic);
      setSaving(false);
    }
  }

  return (
    <Modal title={server ? x.editTitle : x.createTitle} closeLabel={x.close} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="mdl-body">
          <div className={`f${errs.name ? ' bad' : ''}`}>
            <label htmlFor={`${id}n`}>{x.fName}</label>
            <input id={`${id}n`} value={f.name} maxLength={120} autoFocus onChange={on('name')} aria-invalid={!!errs.name} />
            <p className="hint">{x.fNameHint}</p>
            {errs.name && <p className="err" role="alert">{errs.name}</p>}
          </div>
          <div className="f">
            <label htmlFor={`${id}d`}>{x.fDesc}</label>
            <input id={`${id}d`} value={f.desc} maxLength={500} onChange={on('desc')} />
            <p className="hint">{x.fDescHint}</p>
          </div>

          <details className="adv" open={server !== null}>
            <summary>{x.advanced}</summary>
            <div className="grid2">
              <div className={`f${errs.ip ? ' bad' : ''}`}>
                <label htmlFor={`${id}i`}>{x.fIp}</label>
                <input id={`${id}i`} dir="ltr" inputMode="decimal" value={f.ip} maxLength={15} autoComplete="off" onChange={on('ip')} aria-invalid={!!errs.ip} />
                <p className="hint">{x.fIpHint}</p>
                {errs.ip && <p className="err" role="alert">{errs.ip}</p>}
              </div>
              <div className={`f${errs.winbox ? ' bad' : ''}`}>
                <label htmlFor={`${id}w`}>{x.fWinbox}</label>
                <input id={`${id}w`} dir="ltr" inputMode="numeric" value={f.winbox} onChange={on('winbox')} aria-invalid={!!errs.winbox} />
                {errs.winbox && <p className="err" role="alert">{errs.winbox}</p>}
              </div>
              <div className="f">
                <label htmlFor={`${id}m`}>{x.fApi}</label>
                <select id={`${id}m`} value={f.mode} onChange={on('mode')}>
                  <option value="none">{x.apiNone}</option>
                  <option value="api">{x.apiOn}</option>
                </select>
              </div>
              {f.mode === 'api' && (
                <>
                  <div className={`f${errs.apiPort ? ' bad' : ''}`}>
                    <label htmlFor={`${id}p`}>{x.fApiPort}</label>
                    <input id={`${id}p`} dir="ltr" inputMode="numeric" value={f.apiPort} onChange={on('apiPort')} aria-invalid={!!errs.apiPort} />
                    {errs.apiPort && <p className="err" role="alert">{errs.apiPort}</p>}
                  </div>
                  <div className={`f${errs.user ? ' bad' : ''}`}>
                    <label htmlFor={`${id}u`}>{x.fUser}</label>
                    <input id={`${id}u`} dir="ltr" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={60}
                      value={f.user} onChange={on('user')} aria-invalid={!!errs.user} />
                    <p className="hint">{x.fUserHint}</p>
                    {errs.user && <p className="err" role="alert">{errs.user}</p>}
                  </div>
                  <div className={`f${errs.pass ? ' bad' : ''}`}>
                    <label htmlFor={`${id}pw`}>{x.fPass}</label>
                    <input id={`${id}pw`} dir="ltr" type="password" autoComplete="new-password" maxLength={128}
                      value={f.pass} onChange={on('pass')} aria-invalid={!!errs.pass} />
                    <p className="hint">{x.fPassHint}</p>
                    {errs.pass && <p className="err" role="alert">{errs.pass}</p>}
                  </div>
                </>
              )}
            </div>
          </details>

          {form && <p className="banner" role="alert">{form}</p>}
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
      setForm(apiError(e, x).form ?? x.generic);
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

function ProbeDialog({
  x,
  server,
  probe,
  onClose,
}: {
  x: ServersText;
  server: ServerItem;
  probe: RouterProbe;
  onClose: () => void;
}) {
  const na = x.resNA;
  return (
    <Modal title={`${x.testOk} · ${server.name}`} closeLabel={x.close} onClose={onClose}>
      <div className="mdl-body">
        <dl className="creds">
          <dt>{x.resName}</dt><dd dir="ltr">{probe.identity ?? na}</dd>
          <dt>{x.resVersion}</dt><dd dir="ltr">{probe.version ?? na}</dd>
          <dt>{x.resBoard}</dt><dd dir="ltr">{probe.boardName ?? na}</dd>
          <dt>{x.resCpu}</dt><dd dir="ltr">{probe.cpuLoad !== null ? `${probe.cpuLoad}%` : na}</dd>
          <dt>{x.resUptime}</dt><dd dir="ltr">{probe.uptime ?? na}</dd>
          <dt>{x.resHotspot}</dt><dd dir="ltr">{probe.hotspotActive !== null ? probe.hotspotActive : na}</dd>
        </dl>
      </div>
      <div className="mdl-foot">
        <button type="button" className="cta" onClick={onClose}>{x.close}</button>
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
  const [notice, setNotice] = useState<Notice | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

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
    setNotice({ ok: true, text: message });
    void load();
  }

  async function runTest(s: ServerItem) {
    setNotice(null);
    setTestingId(s.id);
    try {
      const probe = await testServer(s.id);
      setDialog({ kind: 'probe', server: s, probe });
      void load();
    } catch (e) {
      setNotice({ ok: false, text: apiError(e, x).form ?? x.generic });
    } finally {
      setTestingId(null);
    }
  }

  async function copyWinbox(s: ServerItem) {
    if (!s.ipAddress) return;
    try {
      await navigator.clipboard.writeText(`${s.ipAddress}:${s.winboxPort}`);
      setCopiedId(s.id);
      setTimeout(() => setCopiedId((id) => (id === s.id ? null : id)), 2000);
    } catch {
      setNotice({ ok: false, text: x.generic });
    }
  }

  const ready = (s: ServerItem) => s.apiMode === 'api' && !!s.ipAddress && s.hasCredentials;

  return (
    <section className="panel">
      <div className="pg-head">
        <div>
          <h3>{x.title}</h3>
          <p className="sub2">{x.subtitle}</p>
        </div>
        <button type="button" className="cta" onClick={() => { setNotice(null); setDialog({ kind: 'form', server: null }); }}>
          + {x.add}
        </button>
      </div>

      {notice && (
        <p className={`banner${notice.ok ? ' okb' : ''}`} role={notice.ok ? 'status' : 'alert'}>{notice.text}</p>
      )}

      {loading && servers.length === 0 ? (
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
              <tr>
                <th>{x.colServer}</th><th>{x.colDevices}</th><th>{x.colConnection}</th><th>{x.colActions}</th>
              </tr>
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
                  <td data-label={x.colConnection}>
                    <div className="st-row">
                      <span className={`tag2 ${ready(s) ? 'ok' : 'off'}`}>{ready(s) ? x.connected : x.notConfigured}</span>
                      {s.ipAddress && <code className="chip" dir="ltr">{s.ipAddress}</code>}
                    </div>
                    {(s.routerosVersion || s.boardName) && (
                      <small dir="ltr">{[s.boardName, s.routerosVersion].filter(Boolean).join(' · ')}</small>
                    )}
                  </td>
                  <td data-label={x.colActions}>
                    <div className="actions">
                      {ready(s) && (
                        <button type="button" className="cta-ghost" disabled={testingId === s.id} onClick={() => void runTest(s)}>
                          {testingId === s.id ? x.testing : x.test}
                        </button>
                      )}
                      {s.ipAddress && (
                        <button type="button" className="cta-ghost" onClick={() => void copyWinbox(s)}>
                          {copiedId === s.id ? x.copied : x.copyWinbox}
                        </button>
                      )}
                      <button type="button" className="cta-ghost" onClick={() => { setNotice(null); setDialog({ kind: 'form', server: s }); }}>
                        {x.edit}
                      </button>
                      <button type="button" className="cta-ghost" onClick={() => { setNotice(null); setDialog({ kind: 'delete', server: s }); }}>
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
      {dialog?.kind === 'probe' && (
        <ProbeDialog x={x} server={dialog.server} probe={dialog.probe} onClose={() => setDialog(null)} />
      )}
    </section>
  );
}