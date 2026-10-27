import { useCallback, useEffect, useId, useState } from 'react';
import type { FormEvent } from 'react';
import { ApiError, createArea, listAreas, resetAreaPassword, setAreaActive } from './api';
import type { Area } from './api';
import { useLang } from './lang';
import Modal from './Modal';
import PasswordField from './PasswordField';
import { A } from './areasText';
import type { AreasText } from './areasText';

export interface Creds {
  areaName: string;
  username: string;
  password: string;
  reset: boolean;
}

type Dialog =
  | { kind: 'create' }
  | { kind: 'reset'; area: Area }
  | { kind: 'off'; area: Area }
  | { kind: 'creds'; creds: Creds };

interface Notice {
  ok: boolean;
  text: string;
}

function serverError(err: unknown, x: AreasText): { name?: string; username?: string; form?: string } {
  if (err instanceof ApiError) {
    if (err.code === 'AREA_NAME_TAKEN') return { name: x.nameTaken };
    if (err.code === 'USERNAME_TAKEN') return { username: x.userTaken };
    if (err.status === 400) return { form: x.badInput };
    if (err.status === 403) return { form: x.forbidden };
    if (err.status === 0) return { form: x.network };
  }
  return { form: x.generic };
}

export function CreateDialog({ x, onClose, onCreated }: { x: AreasText; onClose: () => void; onCreated: (c: Creds) => void }) {
  const nameId = useId();
  const userId = useId();
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [errs, setErrs] = useState<{ name?: string; username?: string; password?: string; form?: string }>({});
  const [saving, setSaving] = useState(false);

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    const e: typeof errs = {};
    if (name.trim().length < 2) e.name = x.errName;
    if (!/^[A-Za-z0-9._-]{3,60}$/.test(username)) e.username = x.errUser;
    if (password.length < 12) e.password = x.errPw;
    setErrs(e);
    if (Object.keys(e).length > 0) return;
    setSaving(true);
    try {
      await createArea(name.trim(), username, password);
      onCreated({ areaName: name.trim(), username, password, reset: false });
    } catch (err) {
      setErrs(serverError(err, x));
      setSaving(false);
    }
  }

  return (
    <Modal title={x.createTitle} closeLabel={x.close} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="mdl-body">
          <p className="lead">{x.createHint}</p>
          <div className={`f${errs.name ? ' bad' : ''}`}>
            <label htmlFor={nameId}>{x.fName}</label>
            <input id={nameId} value={name} maxLength={120} autoFocus onChange={(e) => setName(e.target.value)} aria-invalid={!!errs.name} />
            <p className="hint">{x.fNameHint}</p>
            {errs.name && <p className="err" role="alert">{errs.name}</p>}
          </div>
          <div className={`f${errs.username ? ' bad' : ''}`}>
            <label htmlFor={userId}>{x.fUser}</label>
            <input id={userId} dir="ltr" value={username} maxLength={60} autoComplete="off" autoCapitalize="none" spellCheck={false}
              onChange={(e) => setUsername(e.target.value)} aria-invalid={!!errs.username} />
            <p className="hint">{x.fUserHint}</p>
            {errs.username && <p className="err" role="alert">{errs.username}</p>}
          </div>
          <PasswordField label={x.fPass} value={password} onChange={setPassword} x={x} error={errs.password} />
          {errs.form && <p className="banner" role="alert">{errs.form}</p>}
        </div>
        <div className="mdl-foot">
          <button type="button" className="cta-ghost" onClick={onClose}>{x.cancel}</button>
          <button type="submit" className="cta" disabled={saving}>{saving ? x.creating : x.create}</button>
        </div>
      </form>
    </Modal>
  );
}

export function ResetDialog({ x, area, onClose, onDone }: { x: AreasText; area: Area; onClose: () => void; onDone: (c: Creds) => void }) {
  const [password, setPassword] = useState('');
  const [err, setErr] = useState<string>('');
  const [form, setForm] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    setForm('');
    if (password.length < 12) return setErr(x.errPw);
    setErr('');
    setSaving(true);
    try {
      await resetAreaPassword(area.id, password);
      onDone({ areaName: area.name, username: area.username ?? '', password, reset: true });
    } catch (e) {
      setForm(serverError(e, x).form ?? x.generic);
      setSaving(false);
    }
  }

  return (
    <Modal title={`${x.resetTitle} · ${area.name}`} closeLabel={x.close} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="mdl-body">
          <p className="lead">{x.resetHint}</p>
          <PasswordField label={x.newPass} value={password} onChange={setPassword} x={x} error={err} autoFocus />
          {form && <p className="banner" role="alert">{form}</p>}
        </div>
        <div className="mdl-foot">
          <button type="button" className="cta-ghost" onClick={onClose}>{x.cancel}</button>
          <button type="submit" className="cta" disabled={saving}>{saving ? x.saving : x.save}</button>
        </div>
      </form>
    </Modal>
  );
}

export function OffDialog({ x, area, onClose, onDone }: { x: AreasText; area: Area; onClose: () => void; onDone: () => void }) {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState('');

  async function confirm() {
    setSaving(true);
    setForm('');
    try {
      await setAreaActive(area.id, false);
      onDone();
    } catch (e) {
      setForm(serverError(e, x).form ?? x.generic);
      setSaving(false);
    }
  }

  return (
    <Modal title={`${x.offTitle} · ${area.name}`} closeLabel={x.close} onClose={onClose}>
      <div className="mdl-body">
        <p className="lead">{x.offBody}</p>
        {form && <p className="banner" role="alert">{form}</p>}
      </div>
      <div className="mdl-foot">
        <button type="button" className="cta-ghost" onClick={onClose}>{x.cancel}</button>
        <button type="button" className="cta cta-danger" disabled={saving} onClick={() => void confirm()}>{x.offBtn}</button>
      </div>
    </Modal>
  );
}

export function CredsDialog({ x, creds, onClose }: { x: AreasText; creds: Creds; onClose: () => void }) {
  const [copied, setCopied] = useState<'idle' | 'ok' | 'fail'>('idle');
  const text = `${x.lblArea}: ${creds.areaName}\n${x.lblUser}: ${creds.username}\n${x.lblPass}: ${creds.password}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied('ok');
    } catch {
      setCopied('fail');
    }
  }

  return (
    <Modal title={creds.reset ? x.credsReset : x.credsCreated} closeLabel={x.close} onClose={onClose}>
      <div className="mdl-body">
        <p className="banner warn" role="note">{x.credsWarn}</p>
        <dl className="creds">
          <dt>{x.lblArea}</dt><dd>{creds.areaName}</dd>
          <dt>{x.lblUser}</dt><dd dir="ltr" className="mono">{creds.username}</dd>
          <dt>{x.lblPass}</dt><dd dir="ltr" className="mono">{creds.password}</dd>
        </dl>
        <div className="actions">
          <button type="button" className="cta-ghost" onClick={() => void copy()}>{x.copyAll}</button>
          <span role="status" className={`copied${copied === 'fail' ? ' bad' : ''}`}>
            {copied === 'ok' ? x.copied : copied === 'fail' ? x.copyFail : ''}
          </span>
        </div>
      </div>
      <div className="mdl-foot">
        <button type="button" className="cta" onClick={onClose}>{x.done}</button>
      </div>
    </Modal>
  );
}

export default function Areas() {
  const { lang } = useLang();
  const x = A[lang];
  const [areas, setAreas] = useState<Area[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      setAreas(await listAreas());
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function activate(area: Area) {
    setNotice(null);
    try {
      await setAreaActive(area.id, true);
      setNotice({ ok: true, text: x.activated });
      await load();
    } catch (e) {
      setNotice({ ok: false, text: serverError(e, x).form ?? x.generic });
    }
  }

  const fmt = (iso: string) =>
    new Date(iso).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <section className="panel">
      <div className="pg-head">
        <div>
          <h3>{x.title}</h3>
          <p className="sub2">{x.subtitle}</p>
        </div>
        <button type="button" className="cta" onClick={() => { setNotice(null); setDialog({ kind: 'create' }); }}>
          + {x.add}
        </button>
      </div>

      {notice && <p className={`banner${notice.ok ? ' okb' : ''}`} role={notice.ok ? 'status' : 'alert'}>{notice.text}</p>}

      {loading ? (
        <div className="skel" aria-hidden="true"><i /><i /><i /></div>
      ) : loadError ? (
        <p className="banner" role="alert">
          {x.loadFail} <button type="button" className="link" onClick={() => void load()}>{x.retry}</button>
        </p>
      ) : areas.length === 0 ? (
        <div className="empty">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" />
          </svg>
          <b>{x.emptyTitle}</b>
          <p>{x.emptyBody}</p>
          <button type="button" className="cta" onClick={() => setDialog({ kind: 'create' })}>+ {x.add}</button>
        </div>
      ) : (
        <div className="dt-wrap">
          <table className="dt">
            <thead>
              <tr><th>{x.colArea}</th><th>{x.colAccount}</th><th>{x.colStatus}</th><th>{x.colActions}</th></tr>
            </thead>
            <tbody>
              {areas.map((a) => (
                <tr key={a.id}>
                  <td data-label={x.colArea}>
                    <div className="cell-main">
                      <span className="av" aria-hidden="true">{[...a.name.trim()][0] ?? '?'}</span>
                      <div><b>{a.name}</b><small>{x.createdOn} {fmt(a.createdAt)}</small></div>
                    </div>
                  </td>
                  <td data-label={x.colAccount}><code className="chip" dir="ltr">{a.username}</code></td>
                  <td data-label={x.colStatus}>
                    <div className="st-row">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={a.isActive}
                        aria-label={a.isActive ? x.switchOff : x.switchOn}
                        className={`sw${a.isActive ? ' on' : ''}`}
                        onClick={() => (a.isActive ? setDialog({ kind: 'off', area: a }) : void activate(a))}
                      ><span /></button>
                      <span className={`st ${a.isActive ? 'ok' : 'off'}`}>{a.isActive ? x.active : x.inactive}</span>
                    </div>
                  </td>
                  <td data-label={x.colActions}>
                    <button type="button" className="cta-ghost" onClick={() => { setNotice(null); setDialog({ kind: 'reset', area: a }); }}>
                      {x.changePw}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {dialog?.kind === 'create' && (
        <CreateDialog x={x} onClose={() => setDialog(null)}
          onCreated={(c) => { setDialog({ kind: 'creds', creds: c }); void load(); }} />
      )}
      {dialog?.kind === 'reset' && (
        <ResetDialog x={x} area={dialog.area} onClose={() => setDialog(null)}
          onDone={(c) => setDialog({ kind: 'creds', creds: c })} />
      )}
      {dialog?.kind === 'off' && (
        <OffDialog x={x} area={dialog.area} onClose={() => setDialog(null)}
          onDone={() => { setDialog(null); setNotice({ ok: true, text: x.deactivated }); void load(); }} />
      )}
      {dialog?.kind === 'creds' && <CredsDialog x={x} creds={dialog.creds} onClose={() => setDialog(null)} />}
    </section>
  );
}