import { useCallback, useEffect, useId, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import {
  cardsError,
  createPackage,
  deletePackage,
  getWriteCode,
  listCardServers,
  listPackages,
  syncPackage,
  testCardServer,
  updatePackage,
} from './cardsApi';
import type { CardPackage, CardServer, PackageInput, WriteCode } from './cardsApi';
import ConfirmDialog from './ConfirmDialog';
import Modal from './Modal';
import StatTile from './StatTile';
import Icon from './Icons';
import DataTable from './DataTable';
import type { Col, MenuItem } from './DataTable';
import { useClientTable } from './useClientTable';
import { useLang } from './lang';
import { CX } from './cardsText';
import type { CardsText } from './cardsText';
import { DT } from './devicesTableText';
import './monitor.css';
import './cards.css';

const IPV4 = /^((25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(25[0-5]|2[0-4]\d|1?\d?\d)$/;
const IP_KEY = 'wt-system-ip';

type Dialog =
  | { kind: 'form'; pkg: CardPackage | null }
  | { kind: 'delete'; pkg: CardPackage }
  | { kind: 'sync'; pkg: CardPackage }
  | { kind: 'code'; server: CardServer };

const toInt = (s: string): number | null => {
  const t = s.trim();
  return t === '' ? null : Number(t);
};
const okInt = (n: number | null, lo: number, hi: number): boolean => n === null || (Number.isInteger(n) && n >= lo && n <= hi);

export function WriteCodeDialog(    { c, server, onClose, onDone }: { c: CardsText; server: CardServer; onClose: () => void; onDone: () => void }) {
  const [ip, setIp] = useState(() => {
    try {
      return localStorage.getItem(IP_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [code, setCode] = useState<WriteCode | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);

  async function generate() {
    setErr('');
    if (!IPV4.test(ip.trim())) {
      setErr(c.badInput);
      return;
    }
    setBusy(true);
    try {
      setCode(await getWriteCode(server.id, ip.trim()));
      try {
        localStorage.setItem(IP_KEY, ip.trim());
      } catch {
        /* storage unavailable */
      }
      onDone();
    } catch (e) {
      setErr(cardsError(e, c));
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code.script);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setErr(c.generic);
    }
  }

  return (
    <Modal title={`${c.codeTitle} · ${server.name}`} closeLabel={c.close} onClose={onClose}>
      <div className="mdl-body">
        <p className="banner warn" role="note">{c.codeNote}</p>
        {!code ? (
          <>
            <p className="lead">{c.codeIntro}</p>
            <div className={`f${err ? ' bad' : ''}`}>
              <label htmlFor="wc-ip">{c.codeIpLabel}</label>
              <input id="wc-ip" dir="ltr" inputMode="decimal" autoFocus maxLength={15} value={ip} onChange={(e) => setIp(e.target.value)} />
              <p className="hint">{c.codeIpHint}</p>
            </div>
          </>
        ) : (
          <>
            <p className="banner warn" role="note">{c.codeWarn}</p>
            <pre className="script">{code.script}</pre>
            <div className="actions">
              <button type="button" className="xbtn amber" onClick={() => void copy()}>
                <Icon name="check" size={16} />
                {copied ? c.copied : c.copyCode}
              </button>
            </div>
            <ol className="steps">
              <li>{c.step1}</li>
              <li>{c.step2}</li>
              <li>{c.step3}</li>
              <li>{c.step4}</li>
            </ol>
          </>
        )}
        {err && <p className="banner" role="alert">{err}</p>}
      </div>
      <div className="mdl-foot">
        {!code ? (
          <>
            <button type="button" className="cta-ghost" onClick={onClose}>{c.cancel}</button>
            <button type="button" className="cta" disabled={busy} onClick={() => void generate()}>
              {busy ? c.generating : c.generate}
            </button>
          </>
        ) : (
          <button type="button" className="cta" onClick={onClose}>{c.done}</button>
        )}
      </div>
    </Modal>
  );
}

function PackageForm({
  c,
  pkg,
  onClose,
  onSaved,
}: {
  c: CardsText;
  pkg: CardPackage | null;
  onClose: () => void;
  onSaved: (m: string) => void;
}) {
  const id = useId();
  const hours = pkg?.uptimeHours ?? null;
  const [f, setF] = useState({
    name: pkg?.name ?? '',
    profile: pkg?.profileName ?? '',
    price: pkg ? String(pkg.price) : '0',
    down: pkg?.downloadMbps != null ? String(pkg.downloadMbps) : '',
    up: pkg?.uploadMbps != null ? String(pkg.uploadMbps) : '',
    shared: pkg ? String(pkg.sharedUsers) : '1',
    quota: pkg?.quotaMb != null ? String(Number((pkg.quotaMb / 1024).toFixed(2))) : '',
    time: hours === null ? '' : hours % 24 === 0 ? String(hours / 24) : String(hours),
    unit: hours !== null && hours % 24 === 0 ? 'days' : 'hours',
    mac: pkg?.macCookie ?? false,
    macDays: String(pkg?.macCookieDays ?? 30),
    notes: pkg?.notes ?? '',
  });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [form, setForm] = useState('');
  const [saving, setSaving] = useState(false);

  const on = (k: keyof typeof f) => (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF((p) => ({ ...p, [k]: e.target.value }));

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    const e: Record<string, string> = {};
    const price = Number(f.price.trim().replace(',', '.'));
    const down = toInt(f.down);
    const up = toInt(f.up);
    const shared = Number(f.shared);
    const quotaGb = f.quota.trim() === '' ? null : Number(f.quota.trim().replace(',', '.'));
    const timeVal = toInt(f.time);
    const macDays = Number(f.macDays);

    if (f.name.trim().length < 2) e.name = c.errName;
    if (!/^[A-Za-z0-9_-]{2,30}$/.test(f.profile)) e.profile = c.errProfile;
    if (!Number.isFinite(price) || price < 0) e.price = c.errNumber;
    if (!okInt(down, 1, 10000)) e.down = c.errNumber;
    if (!okInt(up, 1, 10000)) e.up = c.errNumber;
    if (!Number.isInteger(shared) || shared < 1 || shared > 100) e.shared = c.errNumber;
    if (quotaGb !== null && (!Number.isFinite(quotaGb) || quotaGb <= 0)) e.quota = c.errNumber;
    if (timeVal !== null && (!Number.isInteger(timeVal) || timeVal < 1)) e.time = c.errNumber;
    if (f.mac && (!Number.isInteger(macDays) || macDays < 1 || macDays > 365)) e.macDays = c.errMacDays;
    setErrs(e);
    setForm('');
    if (Object.keys(e).length > 0) return;

    const uptimeHours = timeVal === null ? null : f.unit === 'days' ? timeVal * 24 : timeVal;
    const body: PackageInput = {
      name: f.name.trim(),
      profileName: f.profile,
      price: Number(price.toFixed(2)),
      downloadMbps: down,
      uploadMbps: up,
      sharedUsers: shared,
      quotaMb: quotaGb === null ? null : Math.max(1, Math.round(quotaGb * 1024)),
      uptimeHours,
      macCookie: f.mac,
      macCookieDays: f.mac ? macDays : null,
      notes: f.notes.trim() || null,
    };
    setSaving(true);
    try {
      if (pkg) await updatePackage(pkg.id, body);
      else await createPackage(body);
      onSaved(pkg ? c.updated : c.created);
    } catch (err) {
      setForm(cardsError(err, c));
      setSaving(false);
    }
  }

  const field = (key: keyof typeof f, label: string, opts: { hint?: string; dir?: 'ltr'; mode?: 'numeric' | 'decimal'; max?: number } = {}) => (
    <div className={`f${errs[key] ? ' bad' : ''}`}>
      <label htmlFor={`${id}${key}`}>{label}</label>
      <input
        id={`${id}${key}`}
        dir={opts.dir}
        inputMode={opts.mode}
        maxLength={opts.max}
        value={String(f[key])}
        onChange={on(key)}
        aria-invalid={!!errs[key]}
      />
      {opts.hint && <p className="hint">{opts.hint}</p>}
      {errs[key] && <p className="err" role="alert">{errs[key]}</p>}
    </div>
  );

  return (
    <Modal title={pkg ? c.editTitle : c.createTitle} closeLabel={c.close} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="mdl-body">
          {field('name', c.fName, { hint: c.fNameHint, max: 60 })}
          {field('profile', c.fProfile, { hint: c.fProfileHint, dir: 'ltr', max: 30 })}
          <div className="grid2">
            {field('price', c.fPrice, { dir: 'ltr', mode: 'decimal' })}
            {field('shared', c.fShared, { dir: 'ltr', mode: 'numeric' })}
          </div>
          <p className="hint">{c.fSharedHint}</p>
          <div className="grid2">
            {field('down', c.fDown, { dir: 'ltr', mode: 'numeric' })}
            {field('up', c.fUp, { dir: 'ltr', mode: 'numeric' })}
          </div>
          <p className="hint">{c.fSpeedHint}</p>
          {field('quota', c.fQuota, { hint: c.fQuotaHint, dir: 'ltr', mode: 'decimal' })}
          <div className="grid2">
            {field('time', c.fTime, { dir: 'ltr', mode: 'numeric' })}
            <div className="f">
              <label htmlFor={`${id}unit`}>&nbsp;</label>
              <select id={`${id}unit`} value={f.unit} onChange={on('unit')}>
                <option value="hours">{c.unitHours}</option>
                <option value="days">{c.unitDays}</option>
              </select>
            </div>
          </div>
          <p className="hint">{c.fTimeHint}</p>
          <label className="check">
            <input type="checkbox" checked={f.mac} onChange={(e) => setF((p) => ({ ...p, mac: e.target.checked }))} />
            {c.fMac}
          </label>
          <p className="hint">{c.fMacHint}</p>
          {f.mac && field('macDays', c.fMacDays, { dir: 'ltr', mode: 'numeric' })}
          {field('notes', c.fNotes, { max: 500 })}
          {form && <p className="banner" role="alert">{form}</p>}
        </div>
        <div className="mdl-foot">
          <button type="button" className="cta-ghost" onClick={onClose}>{c.cancel}</button>
          <button type="submit" className="cta" disabled={saving}>
            {pkg ? (saving ? c.saving : c.save) : saving ? c.creating : c.create}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function SyncDialog({
  c,
  pkg,
  servers,
  onClose,
}: {
  c: CardsText;
  pkg: CardPackage;
  servers: CardServer[];
  onClose: () => void;
}) {
  const ready = servers.filter((s) => s.writeReady);
  const [serverId, setServerId] = useState(ready[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');

  async function go() {
    setBusy(true);
    setErr('');
    setOk('');
    try {
      const r = await syncPackage(pkg.id, serverId);
      setOk(`${r.result === 'created' ? c.syncCreated : c.syncUpdated} ${r.routerProfile}`);
    } catch (e) {
      setErr(cardsError(e, c));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={`${c.syncTitle} · ${pkg.name}`} closeLabel={c.close} onClose={onClose}>
      <div className="mdl-body">
        <p className="lead">{c.syncIntro}</p>
        {ready.length === 0 ? (
          <p className="banner warn" role="note">{c.noReady}</p>
        ) : (
          <div className="f">
            <label htmlFor="sync-srv">{c.syncServer}</label>
            <select id="sync-srv" value={serverId} onChange={(e) => setServerId(e.target.value)}>
              {ready.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
        )}
        {ok && <p className="banner okb" role="status"><span dir="ltr">{ok}</span></p>}
        {err && <p className="banner" role="alert">{err}</p>}
      </div>
      <div className="mdl-foot">
        <button type="button" className="cta-ghost" onClick={onClose}>{c.close}</button>
        <button type="button" className="cta" disabled={busy || ready.length === 0} onClick={() => void go()}>
          {busy ? c.syncing : c.syncGo}
        </button>
      </div>
    </Modal>
  );
}

export default function PackagesPage() {
  const { lang } = useLang();
  const c = CX[lang];
  const t = DT[lang];
  const [packages, setPackages] = useState<CardPackage[]>([]);
  const [servers, setServers] = useState<CardServer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const [p, s] = await Promise.all([listPackages(), listCardServers()]);
      setPackages(p);
      setServers(s);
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

  const table = useClientTable<CardPackage>(
    packages,
    {
      name: (r) => r.name,
      price: (r) => r.price,
      speed: (r) => r.downloadMbps,
      quota: (r) => r.quotaMb,
      time: (r) => r.uptimeHours,
      shared: (r) => r.sharedUsers,
      mac: (r) => (r.macCookie ? 1 : 0),
    },
    'name',
  );

  const readyCount = servers.filter((s) => s.writeReady).length;

  const fmtGb = (mb: number): string => `${Number((mb / 1024).toFixed(2))} ${c.gbWord}`;
  const fmtTime = (h: number): string => (h % 24 === 0 ? `${h / 24} ${c.daysWord}` : `${h} ${c.hoursWord}`);

  async function runTest(s: CardServer) {
    setNotice(null);
    setTestingId(s.id);
    try {
      const r = await testCardServer(s.id);
      setNotice({ ok: true, text: `${c.testOk} ${r.identity ?? s.name}` });
      await load(true);
    } catch (e) {
      setNotice({ ok: false, text: cardsError(e, c) });
    } finally {
      setTestingId(null);
    }
  }

  function finish(text: string) {
    setDialog(null);
    setNotice({ ok: true, text });
    void load(true);
  }

  const columns: Col<CardPackage>[] = [
    {
      key: 'name',
      label: c.cName,
      sortable: true,
      cell: (r) => (
        <div className="cell-main">
          <span className="av" aria-hidden="true"><Icon name="bolt" size={18} /></span>
          <div>
            <b>{r.name}</b>
            <small dir="ltr">{r.routerProfile}</small>
          </div>
        </div>
      ),
    },
    { key: 'price', label: c.cPrice, sortable: true, cell: (r) => <b dir="ltr">{r.price}</b> },
    {
      key: 'speed',
      label: c.cSpeed,
      sortable: true,
      cell: (r) =>
        r.downloadMbps === null && r.uploadMbps === null ? (
          c.unlimited
        ) : (
          <span dir="ltr">{r.downloadMbps ?? r.uploadMbps} / {r.uploadMbps ?? r.downloadMbps} Mbps</span>
        ),
    },
    { key: 'quota', label: c.cQuota, sortable: true, cell: (r) => (r.quotaMb === null ? c.unlimited : fmtGb(r.quotaMb)) },
    { key: 'time', label: c.cTime, sortable: true, cell: (r) => (r.uptimeHours === null ? c.unlimited : fmtTime(r.uptimeHours)) },
    { key: 'shared', label: c.cShared, sortable: true, cell: (r) => <span className="chip">{r.sharedUsers}</span> },
    {
      key: 'mac',
      label: c.cMac,
      sortable: true,
      cell: (r) =>
        r.macCookie ? <span className="tag2 ok">{c.yes} · {r.macCookieDays} {c.daysWord}</span> : <span className="tag2 off">{c.no}</span>,
    },
  ];

  const menu = (r: CardPackage): MenuItem[] => [
    { label: c.syncMenu, icon: 'upload', onClick: () => { setNotice(null); setDialog({ kind: 'sync', pkg: r }); } },
    { label: c.edit, icon: 'edit', onClick: () => { setNotice(null); setDialog({ kind: 'form', pkg: r }); } },
    { label: c.remove, icon: 'trash', danger: true, onClick: () => { setNotice(null); setDialog({ kind: 'delete', pkg: r }); } },
  ];

  return (
    <>
      <section className="panel">
        <div className="pg-head">
          <div>
            <h3>{c.srvTitle}</h3>
            <p className="sub2">{c.srvIntro}</p>
          </div>
        </div>
        {loading && servers.length === 0 ? (
          <div className="skel" aria-hidden="true"><i /><i /></div>
        ) : servers.length === 0 ? (
          <p className="note">{c.noServers}</p>
        ) : (
          <ul className="srv-list">
            {servers.map((s) => (
              <li key={s.id}>
                <div className="info">
                  <span className="av" aria-hidden="true"><Icon name="server" size={18} /></span>
                  <b>{s.name}</b>
                  {s.ipAddress && <code className="chip" dir="ltr">{s.ipAddress}</code>}
                  {s.writeReady ? (
                    <span className={`tag2 ${s.verifiedAt ? 'ok' : 'warn'}`}>{s.verifiedAt ? c.verified : c.notVerified}</span>
                  ) : (
                    <span className="tag2 off">{c.notReady}</span>
                  )}
                </div>
                <div className="btns">
                  <button type="button" className="xbtn plum mini" disabled={!s.ipAddress} onClick={() => { setNotice(null); setDialog({ kind: 'code', server: s }); }}>
                    {c.genCode}
                  </button>
                  {s.writeReady && (
                    <button type="button" className="xbtn teal mini" disabled={testingId === s.id} onClick={() => void runTest(s)}>
                      {testingId === s.id ? c.testing : c.test}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel">
        <div className="pg-head">
          <div>
            <h3>{c.pkTitle}</h3>
            <p className="sub2">{c.pkSubtitle}</p>
          </div>
        </div>

        <div className="tiles">
          <StatTile tone="plum" icon="bolt" label={c.tPackages} value={packages.length} />
          <StatTile tone="ok" icon="online" label={c.tReady} value={readyCount} />
          <StatTile tone="warn" icon="offline" label={c.tNotReady} value={servers.length - readyCount} />
        </div>

        <div className="actbar" style={{ marginTop: '1rem' }}>
          <button type="button" className="xbtn green" onClick={() => { setNotice(null); setDialog({ kind: 'form', pkg: null }); }}>
            <Icon name="plus" size={16} />
            {c.pkAdd}
          </button>
        </div>

        {notice && <p className={`banner${notice.ok ? ' okb' : ''}`} role={notice.ok ? 'status' : 'alert'}>{notice.text}</p>}

        {loading && packages.length === 0 ? (
          <div className="skel" aria-hidden="true"><i /><i /><i /></div>
        ) : error ? (
          <p className="banner" role="alert">
            {c.loadFail} <button type="button" className="link" onClick={() => void load()}>{c.retry}</button>
          </p>
        ) : packages.length === 0 ? (
          <div className="empty">
            <Icon name="bolt" size={48} />
            <b>{c.emptyTitle}</b>
            <p>{c.emptyBody}</p>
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

      {dialog?.kind === 'form' && <PackageForm c={c} pkg={dialog.pkg} onClose={() => setDialog(null)} onSaved={finish} />}
      {dialog?.kind === 'sync' && <SyncDialog c={c} pkg={dialog.pkg} servers={servers} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'code' && (
        <WriteCodeDialog c={c} server={dialog.server} onClose={() => setDialog(null)} onDone={() => void load(true)} />
      )}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          title={`${c.delTitle} · ${dialog.pkg.name}`}
          body={c.delBody}
          confirmLabel={c.delBtn}
          cancelLabel={c.cancel}
          closeLabel={c.close}
          fail={(e) => cardsError(e, c)}
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            await deletePackage(dialog.pkg.id);
            finish(c.deleted);
          }}
        />
      )}
    </>
  );
}