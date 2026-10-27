import { useId, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import type { Area } from './api';
import type { ServerItem } from './serversApi';
import type { GroupItem } from './groupsApi';
import { createDevice, deviceError, updateDevice } from './devicesApi';
import type { DeviceInput, DeviceItem } from './devicesApi';
import Modal from './Modal';
import type { DevicesText } from './devicesText';
import type { MoreText } from './moreText';

const IPV4 = /^((25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(25[0-5]|2[0-4]\d|1?\d?\d)$/;

const isPort = (v: string) => {
  const n = Number(v);
  return v.trim() !== '' && Number.isInteger(n) && n >= 1 && n <= 65535;
};
const isCoord = (v: string, max: number) => {
  const n = Number(v);
  return v.trim() !== '' && Number.isFinite(n) && Math.abs(n) <= max;
};

interface FormState {
  name: string;
  ip: string;
  areaId: string;
  serverId: string;
  groupId: string;
  type: string;
  lat: string;
  lng: string;
  protocol: string;
  port: string;
  winbox: string;
  api: string;
  check: string;
}

interface Props {
  x: DevicesText;
  g: MoreText;
  device: DeviceItem | null;
  areas: Area[];
  servers: ServerItem[];
  groups: GroupItem[];
  onClose: () => void;
  onSaved: (message: string) => void;
}

export default function DeviceForm({ x, g, device, areas, servers, groups, onClose, onSaved }: Props) {
  const id = useId();
  const [f, setF] = useState<FormState>({
    name: device?.name ?? '',
    ip: device?.ipAddress ?? '',
    areaId: device?.areaId ?? areas[0]?.id ?? '',
    serverId: device?.serverId ?? '',
    groupId: device?.groupId ?? '',
    type: device?.deviceType ?? '',
    lat: device ? String(device.latitude) : '',
    lng: device ? String(device.longitude) : '',
    protocol: device?.protocol ?? 'http',
    port: String(device?.port ?? 80),
    winbox: String(device?.winboxPort ?? 8291),
    api: device?.apiMode ?? 'none',
    check: device?.checkMethod ?? 'icmp',
  });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [form, setForm] = useState('');
  const [adv, setAdv] = useState(false);
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);

  const on = (k: keyof FormState) => (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF((p) => ({ ...p, [k]: e.target.value }));

  const groupOptions = groups.filter((gr) => !f.serverId || !gr.serverId || gr.serverId === f.serverId);

  function onServer(e: ChangeEvent<HTMLSelectElement>) {
    const serverId = e.target.value;
    setF((p) => {
      const current = groups.find((gr) => gr.id === p.groupId);
      const fits = !current || !serverId || !current.serverId || current.serverId === serverId;
      return { ...p, serverId, groupId: fits ? p.groupId : '' };
    });
  }

  function locate() {
    if (!navigator.geolocation) {
      setErrs((p) => ({ ...p, loc: x.geoFail }));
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
        setErrs((p) => ({ ...p, loc: x.geoFail }));
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    const e: Record<string, string> = {};
    if (f.name.trim().length < 2) e.name = x.errName;
    if (!IPV4.test(f.ip.trim())) e.ip = x.errIp;
    if (!f.areaId) e.area = x.errArea;
    if (!isCoord(f.lat, 90)) e.lat = x.errLat;
    if (!isCoord(f.lng, 180)) e.lng = x.errLng;
    if (!isPort(f.port)) e.port = x.errPort;
    if (!isPort(f.winbox)) e.winbox = x.errPort;
    setErrs(e);
    setForm('');
    if (Object.keys(e).length > 0) {
      if (e.winbox) setAdv(true);
      return;
    }

    const body: DeviceInput = {
      name: f.name.trim(),
      ipAddress: f.ip.trim(),
      areaId: f.areaId,
      serverId: f.serverId || null,
      groupId: f.groupId || null,
      latitude: Number(Number(f.lat).toFixed(6)),
      longitude: Number(Number(f.lng).toFixed(6)),
      deviceType: f.type.trim() || null,
      protocol: f.protocol,
      port: Number(f.port),
      checkMethod: f.check,
      winboxPort: Number(f.winbox),
      apiMode: f.api,
      apiPort: f.api === 'api' ? 8728 : f.api === 'api-ssl' ? 8729 : null,
    };

    setSaving(true);
    try {
      if (device) await updateDevice(device.id, body);
      else await createDevice(body);
      onSaved(device ? x.updated : x.created);
    } catch (err) {
      setForm(deviceError(err, x));
      setSaving(false);
    }
  }

  return (
    <Modal title={device ? x.editTitle : x.createTitle} closeLabel={x.close} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="mdl-body">
          {device?.isDraft && <p className="banner warn" role="note">{x.draftNote}</p>}

          <div className={`f${errs.name ? ' bad' : ''}`}>
            <label htmlFor={`${id}n`}>{x.fName}</label>
            <input id={`${id}n`} value={f.name} maxLength={120} autoFocus onChange={on('name')} aria-invalid={!!errs.name} />
            <p className="hint">{x.fNameHint}</p>
            {errs.name && <p className="err" role="alert">{errs.name}</p>}
          </div>

          <div className={`f${errs.area ? ' bad' : ''}`}>
            <label htmlFor={`${id}a`}>{x.fArea}</label>
            <select id={`${id}a`} value={f.areaId} onChange={on('areaId')}>
              {areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            {errs.area && <p className="err" role="alert">{errs.area}</p>}
          </div>

          <div className="grid2">
            <div className="f">
              <label htmlFor={`${id}s`}>{x.fServer}</label>
              <select id={`${id}s`} value={f.serverId} onChange={onServer}>
                <option value="">{x.none}</option>
                {servers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div className="f">
              <label htmlFor={`${id}g`}>{g.fGroup}</label>
              <select id={`${id}g`} value={f.groupId} onChange={on('groupId')}>
                <option value="">{g.noGroup}</option>
                {groupOptions.map((gr) => <option key={gr.id} value={gr.id}>{gr.name}</option>)}
              </select>
            </div>
          </div>
          <p className="hint">{g.fGroupHint}</p>

          <div className={`f${errs.ip ? ' bad' : ''}`}>
            <label htmlFor={`${id}i`}>{x.fIp}</label>
            <input id={`${id}i`} dir="ltr" inputMode="decimal" value={f.ip} maxLength={15} autoComplete="off" onChange={on('ip')} aria-invalid={!!errs.ip} />
            <p className="hint">{x.fIpHint}</p>
            {errs.ip && <p className="err" role="alert">{errs.ip}</p>}
          </div>

          <div className="grid2">
            <div className="f">
              <label htmlFor={`${id}p`}>{x.fProtocol}</label>
              <select id={`${id}p`} value={f.protocol} onChange={on('protocol')}>
                <option value="http">HTTP</option>
                <option value="https">HTTPS</option>
              </select>
            </div>
            <div className={`f${errs.port ? ' bad' : ''}`}>
              <label htmlFor={`${id}po`}>{x.fPort}</label>
              <input id={`${id}po`} dir="ltr" inputMode="numeric" value={f.port} onChange={on('port')} aria-invalid={!!errs.port} />
              {errs.port && <p className="err" role="alert">{errs.port}</p>}
            </div>
          </div>

          <div className="f">
            <label htmlFor={`${id}t`}>{x.fType}</label>
            <input id={`${id}t`} value={f.type} maxLength={40} onChange={on('type')} />
            <p className="hint">{x.fTypeHint}</p>
          </div>

          <div className="grid2">
            <div className={`f${errs.lat ? ' bad' : ''}`}>
              <label htmlFor={`${id}la`}>{x.fLat}</label>
              <input id={`${id}la`} dir="ltr" inputMode="decimal" value={f.lat} onChange={on('lat')} aria-invalid={!!errs.lat} />
              {errs.lat && <p className="err" role="alert">{errs.lat}</p>}
            </div>
            <div className={`f${errs.lng ? ' bad' : ''}`}>
              <label htmlFor={`${id}lo`}>{x.fLng}</label>
              <input id={`${id}lo`} dir="ltr" inputMode="decimal" value={f.lng} onChange={on('lng')} aria-invalid={!!errs.lng} />
              {errs.lng && <p className="err" role="alert">{errs.lng}</p>}
            </div>
          </div>
          <div className="actions">
            <button type="button" className="cta-ghost" onClick={locate} disabled={locating}>
              {locating ? x.locating : x.useMyLocation}
            </button>
          </div>
          {errs.loc && <p className="err" role="alert">{errs.loc}</p>}

          <details className="adv" open={adv} onToggle={(ev) => setAdv(ev.currentTarget.open)}>
            <summary>{x.advanced}</summary>
            <div className="grid2">
              <div className={`f${errs.winbox ? ' bad' : ''}`}>
                <label htmlFor={`${id}w`}>{x.fWinbox}</label>
                <input id={`${id}w`} dir="ltr" inputMode="numeric" value={f.winbox} onChange={on('winbox')} aria-invalid={!!errs.winbox} />
                {errs.winbox && <p className="err" role="alert">{errs.winbox}</p>}
              </div>
              <div className="f">
                <label htmlFor={`${id}ap`}>{x.fApi}</label>
                <select id={`${id}ap`} value={f.api} onChange={on('api')}>
                  <option value="none">{x.apiNone}</option>
                  <option value="api">{x.apiPlain}</option>
                  <option value="api-ssl">{x.apiSsl}</option>
                </select>
              </div>
              <div className="f">
                <label htmlFor={`${id}c`}>{x.fCheck}</label>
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
          <button type="submit" className="cta" disabled={saving}>
            {device ? (saving ? x.saving : x.save) : saving ? x.creating : x.create}
          </button>
        </div>
      </form>
    </Modal>
  );
}