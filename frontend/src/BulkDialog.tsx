import { useId, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { ApiError } from './api';
import type { Area } from './api';
import type { ServerItem } from './serversApi';
import type { GroupItem } from './groupsApi';
import { bulkCreate } from './bulkApi';
import Modal from './Modal';
import { useLang } from './lang';
import { BK } from './bulkText';
import type { DevicesText } from './devicesText';

const IPV4 = /^((25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(25[0-5]|2[0-4]\d|1?\d?\d)$/;
const MAX = 500;
const toInt = (ip: string): number => ip.split('.').reduce((a, p) => a * 256 + Number(p), 0);
const isPort = (v: string): boolean => {
  const n = Number(v);
  return v.trim() !== '' && Number.isInteger(n) && n >= 1 && n <= 65535;
};
const isCoord = (v: string, max: number): boolean => {
  const n = Number(v);
  return v.trim() !== '' && Number.isFinite(n) && Math.abs(n) <= max;
};

interface FormState {
  areaId: string;
  serverId: string;
  groupId: string;
  startIp: string;
  endIp: string;
  prefix: string;
  startNumber: string;
  type: string;
  lat: string;
  lng: string;
  protocol: string;
  port: string;
  check: string;
}

interface Props {
  x: DevicesText;
  areas: Area[];
  servers: ServerItem[];
  groups: GroupItem[];
  onClose: () => void;
  onDone: (message: string) => void;
}

export default function BulkDialog({ x, areas, servers, groups, onClose, onDone }: Props) {
  const { lang } = useLang();
  const b = BK[lang];
  const id = useId();
  const [f, setF] = useState<FormState>({
    areaId: areas[0]?.id ?? '',
    serverId: '',
    groupId: '',
    startIp: '',
    endIp: '',
    prefix: '',
    startNumber: '1',
    type: '',
    lat: '',
    lng: '',
    protocol: 'http',
    port: '80',
    check: 'icmp',
  });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [form, setForm] = useState('');
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);

  const on = (k: keyof FormState) => (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF((p) => ({ ...p, [k]: e.target.value }));

  const groupOptions = groups.filter((g) => !f.serverId || !g.serverId || g.serverId === f.serverId);

  function onServer(e: ChangeEvent<HTMLSelectElement>) {
    const serverId = e.target.value;
    setF((p) => {
      const cur = groups.find((g) => g.id === p.groupId);
      const fits = !cur || !serverId || !cur.serverId || cur.serverId === serverId;
      return { ...p, serverId, groupId: fits ? p.groupId : '' };
    });
  }

  const startOk = IPV4.test(f.startIp.trim());
  const endOk = IPV4.test(f.endIp.trim());
  const count = startOk && endOk ? toInt(f.endIp.trim()) - toInt(f.startIp.trim()) + 1 : 0;
  const firstNumber = Number(f.startNumber);

  function locate() {
    if (!navigator.geolocation) {
      setErrs((p) => ({ ...p, loc: b.geoFail }));
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setF((p) => ({ ...p, lat: pos.coords.latitude.toFixed(6), lng: pos.coords.longitude.toFixed(6) }));
        setErrs((p) => ({ ...p, loc: '', lat: '', lng: '' }));
        setLocating(false);
      },
      () => {
        setErrs((p) => ({ ...p, loc: b.geoFail }));
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    const e: Record<string, string> = {};
    if (!f.areaId) e.area = b.errArea;
    if (!startOk) e.startIp = b.errIp;
    if (!endOk) e.endIp = b.errIp;
    if (startOk && endOk) {
      if (count < 1) e.endIp = b.errOrder;
      else if (count > MAX) e.endIp = b.errTooMany;
    }
    if (f.prefix.trim().length < 1) e.prefix = b.errPrefix;
    if (!Number.isInteger(firstNumber) || firstNumber < 0 || firstNumber > 999999) e.number = b.errNumber;
    if (!isCoord(f.lat, 90)) e.lat = b.errLat;
    if (!isCoord(f.lng, 180)) e.lng = b.errLng;
    if (!isPort(f.port)) e.port = b.errPort;
    setErrs(e);
    setForm('');
    if (Object.keys(e).length > 0) return;

    setBusy(true);
    try {
      const r = await bulkCreate({
        areaId: f.areaId,
        ...(f.serverId ? { serverId: f.serverId } : {}),
        ...(f.groupId ? { groupId: f.groupId } : {}),
        startIp: f.startIp.trim(),
        endIp: f.endIp.trim(),
        namePrefix: f.prefix.trim(),
        startNumber: firstNumber,
        latitude: Number(Number(f.lat).toFixed(6)),
        longitude: Number(Number(f.lng).toFixed(6)),
        ...(f.type.trim() ? { deviceType: f.type.trim() } : {}),
        protocol: f.protocol,
        port: Number(f.port),
        checkMethod: f.check,
      });
      onDone(`${b.done}: ${r.created}${r.skipped > 0 ? ` · ${r.skipped} ${b.skipped}` : ''}`);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'ALL_EXIST') setForm(b.allExist);
        else if (err.code === 'RANGE_ORDER') setErrs({ endIp: b.errOrder });
        else if (err.code === 'RANGE_TOO_LARGE') setErrs({ endIp: b.errTooMany });
        else if (err.code === 'GROUP_SERVER_MISMATCH') setForm(b.mismatch);
        else if (err.status === 403) setForm(x.forbidden);
        else if (err.status === 422) setForm(x.invalidRef);
        else if (err.status === 400) setForm(x.badInput);
        else if (err.status === 0) setForm(x.network);
        else setForm(x.generic);
      } else {
        setForm(x.generic);
      }
      setBusy(false);
    }
  }

  return (
    <Modal title={b.title} closeLabel={x.close} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="mdl-body">
          <p className="lead">{b.intro}</p>

          <div className={`f${errs.area ? ' bad' : ''}`}>
            <label htmlFor={`${id}a`}>{b.fArea}</label>
            <select id={`${id}a`} value={f.areaId} onChange={on('areaId')}>
              {areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            {errs.area && <p className="err" role="alert">{errs.area}</p>}
          </div>

          <div className="grid2">
            <div className="f">
              <label htmlFor={`${id}s`}>{b.fServer}</label>
              <select id={`${id}s`} value={f.serverId} onChange={onServer}>
                <option value="">{b.none}</option>
                {servers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div className="f">
              <label htmlFor={`${id}g`}>{b.fGroup}</label>
              <select id={`${id}g`} value={f.groupId} onChange={on('groupId')}>
                <option value="">{b.noGroup}</option>
                {groupOptions.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </div>
          </div>

          <div className="grid2">
            <div className={`f${errs.startIp ? ' bad' : ''}`}>
              <label htmlFor={`${id}si`}>{b.fStart}</label>
              <input id={`${id}si`} dir="ltr" inputMode="decimal" maxLength={15} autoComplete="off" value={f.startIp} onChange={on('startIp')} aria-invalid={!!errs.startIp} />
              {errs.startIp && <p className="err" role="alert">{errs.startIp}</p>}
            </div>
            <div className={`f${errs.endIp ? ' bad' : ''}`}>
              <label htmlFor={`${id}ei`}>{b.fEnd}</label>
              <input id={`${id}ei`} dir="ltr" inputMode="decimal" maxLength={15} autoComplete="off" value={f.endIp} onChange={on('endIp')} aria-invalid={!!errs.endIp} />
              {errs.endIp && <p className="err" role="alert">{errs.endIp}</p>}
            </div>
          </div>
          <p className="hint">{b.ipHint}</p>
          {count > 0 && count <= MAX && (
            <p className="banner okb" role="status">
              {b.will}<b>{count}</b>{b.devicesFrom}<span dir="ltr">{f.startIp.trim()}</span>{b.toWord}<span dir="ltr">{f.endIp.trim()}</span>
            </p>
          )}

          <div className="grid2">
            <div className={`f${errs.prefix ? ' bad' : ''}`}>
              <label htmlFor={`${id}p`}>{b.fPrefix}</label>
              <input id={`${id}p`} maxLength={100} value={f.prefix} onChange={on('prefix')} aria-invalid={!!errs.prefix} />
              {errs.prefix && <p className="err" role="alert">{errs.prefix}</p>}
            </div>
            <div className={`f${errs.number ? ' bad' : ''}`}>
              <label htmlFor={`${id}n`}>{b.fNumber}</label>
              <input id={`${id}n`} dir="ltr" inputMode="numeric" value={f.startNumber} onChange={on('startNumber')} aria-invalid={!!errs.number} />
              {errs.number && <p className="err" role="alert">{errs.number}</p>}
            </div>
          </div>
          <p className="hint">
            {b.fPrefixHint}
            {f.prefix.trim() && Number.isInteger(firstNumber) && <> {b.firstName}<b>{f.prefix.trim()} {firstNumber}</b></>}
          </p>

          <div className="f">
            <label htmlFor={`${id}t`}>{b.fType}</label>
            <input id={`${id}t`} maxLength={40} value={f.type} onChange={on('type')} />
          </div>

          <div className="grid2">
            <div className={`f${errs.lat ? ' bad' : ''}`}>
              <label htmlFor={`${id}la`}>{b.fLat}</label>
              <input id={`${id}la`} dir="ltr" inputMode="decimal" value={f.lat} onChange={on('lat')} aria-invalid={!!errs.lat} />
              {errs.lat && <p className="err" role="alert">{errs.lat}</p>}
            </div>
            <div className={`f${errs.lng ? ' bad' : ''}`}>
              <label htmlFor={`${id}lo`}>{b.fLng}</label>
              <input id={`${id}lo`} dir="ltr" inputMode="decimal" value={f.lng} onChange={on('lng')} aria-invalid={!!errs.lng} />
              {errs.lng && <p className="err" role="alert">{errs.lng}</p>}
            </div>
          </div>
          <div className="actions">
            <button type="button" className="cta-ghost" onClick={locate} disabled={locating}>
              {locating ? b.locating : b.locate}
            </button>
          </div>
          {errs.loc && <p className="err" role="alert">{errs.loc}</p>}
          <p className="hint">{b.spread}</p>

          <details className="adv">
            <summary>{b.advanced}</summary>
            <div className="grid2">
              <div className="f">
                <label htmlFor={`${id}pr`}>{b.fProtocol}</label>
                <select id={`${id}pr`} value={f.protocol} onChange={on('protocol')}>
                  <option value="http">HTTP</option>
                  <option value="https">HTTPS</option>
                </select>
              </div>
              <div className={`f${errs.port ? ' bad' : ''}`}>
                <label htmlFor={`${id}po`}>{b.fPort}</label>
                <input id={`${id}po`} dir="ltr" inputMode="numeric" value={f.port} onChange={on('port')} aria-invalid={!!errs.port} />
                {errs.port && <p className="err" role="alert">{errs.port}</p>}
              </div>
              <div className="f">
                <label htmlFor={`${id}c`}>{b.fCheck}</label>
                <select id={`${id}c`} value={f.check} onChange={on('check')}>
                  <option value="icmp">Ping (ICMP)</option>
                  <option value="tcp">TCP</option>
                  <option value="http">HTTP</option>
                </select>
              </div>
            </div>
          </details>

          {form && <p className="banner" role="alert">{form}</p>}
        </div>
        <div className="mdl-foot">
          <button type="button" className="cta-ghost" onClick={onClose}>{x.cancel}</button>
          <button type="submit" className="cta" disabled={busy}>{busy ? b.creating : b.create}</button>
        </div>
      </form>
    </Modal>
  );
}