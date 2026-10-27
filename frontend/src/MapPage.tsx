import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import * as L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { SessionUser } from './api';
import { listAreaOverview } from './areasOverviewApi';
import { listDeviceRows } from './devicesTableApi';
import type { DeviceRow, DeviceStatus } from './devicesTableApi';
import { createDraft, updateDeviceLocation } from './mapApi';
import { useLang } from './lang';
import Modal from './Modal';
import Icon from './Icons';
import { MP } from './mapText';
import type { MapText } from './mapText';
import './table.css';
import './monitor.css';
import './mapview.css';

type Layer = 'street' | 'satellite' | 'hybrid';
type Filter = 'all' | DeviceStatus;

const COLOR: Record<DeviceStatus, string> = {
  online: '#12a37b',
  offline: '#e5566f',
  unchecked: '#8a9a90',
  draft: '#e59a14',
};

const OSM = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const SAT = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const LABELS =
  'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}';

function makeLayers(layer: Layer): L.TileLayer[] {
  if (layer === 'street') return [L.tileLayer(OSM, { attribution: '© OpenStreetMap contributors', maxZoom: 19 })];
  const sat = L.tileLayer(SAT, { attribution: 'Tiles © Esri', maxZoom: 19 });
  return layer === 'satellite' ? [sat] : [sat, L.tileLayer(LABELS, { maxZoom: 19 })];
}

const FILTERS: Filter[] = ['all', 'online', 'offline', 'unchecked', 'draft'];
const BUBBLE_ZOOM = 11;

const statusLabel = (s: DeviceStatus, m: MapText): string =>
  s === 'online' ? m.stOnline : s === 'offline' ? m.stOffline : s === 'draft' ? m.stDraft : m.stUnchecked;

const pinIcon = (s: DeviceStatus): L.DivIcon =>
  L.divIcon({
    className: 'wt-pin',
    html: `<span class="wt-pin-dot" style="background:${COLOR[s]}"></span>`,
    iconSize: [22, 22],
    iconAnchor: [11, 26],
    popupAnchor: [0, -24],
  });

function DraftDialog({
  m,
  at,
  onClose,
  onCreated,
}: {
  m: MapText;
  at: { lat: number; lng: number };
  onClose: () => void;
  onCreated: () => void;
}) {
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) {
      setErr(m.errName);
      return;
    }
    setBusy(true);
    setErr('');
    try {
      await createDraft(name.trim(), at.lat, at.lng);
      onCreated();
    } catch {
      setErr(m.saveFail);
      setBusy(false);
    }
  }

  return (
    <Modal title={m.draftTitle} closeLabel={m.close} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="mdl-body">
          <div className={`f${err ? ' bad' : ''}`}>
            <label htmlFor="draft-name">{m.draftName}</label>
            <input id="draft-name" value={name} maxLength={120} autoFocus onChange={(e) => setName(e.target.value)} aria-invalid={!!err} />
            <p className="hint">{m.draftNameHint}</p>
            {err && <p className="err" role="alert">{err}</p>}
          </div>
          <p className="hint" dir="ltr">{at.lat.toFixed(6)}, {at.lng.toFixed(6)}</p>
        </div>
        <div className="mdl-foot">
          <button type="button" className="cta-ghost" onClick={onClose}>{m.cancel}</button>
          <button type="submit" className="cta" disabled={busy}>{busy ? m.draftCreating : m.draftCreate}</button>
        </div>
      </form>
    </Modal>
  );
}

export default function MapPage({ user, lockedAreaId }: { user: SessionUser; lockedAreaId?: string }) {
  const { lang } = useLang();
  const m = MP[lang];
  const admin = user.role === 'admin';
  const tech = user.role === 'technician';

  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const tiles = useRef<L.TileLayer[]>([]);
  const pins = useRef<L.LayerGroup | null>(null);
  const me = useRef<L.CircleMarker | null>(null);
  const fitted = useRef(false);

  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [total, setTotal] = useState(0);
  const [areaNames, setAreaNames] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [layer, setLayer] = useState<Layer>('street');
  const [filter, setFilter] = useState<Filter>('all');
  const [areaId, setAreaId] = useState('');
  const [bubbleZoom, setBubbleZoom] = useState(true);
  const [editMode, setEditMode] = useState(false);
  const [addMode, setAddMode] = useState(false);
  const [draftAt, setDraftAt] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const r = await listDeviceRows({ sort: 'name', dir: 'asc', page: 1, pageSize: 1000, areaId: lockedAreaId });
      setDevices(r.items);
      setTotal(r.total);
      setError(false);
    } catch {
      if (!quiet) setError(true);
    } finally {
      if (!quiet) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(true), 30_000);
    return () => clearInterval(id);
  }, [load]);

  useEffect(() => {
    if (!admin) return;
    listAreaOverview()
      .then((a) => setAreaNames(a.filter((x) => x.isActive).map((x) => ({ id: x.id, name: x.name }))))
      .catch(() => undefined);
  }, [admin]);

  useEffect(() => {
    const el = box.current;
    if (!el || map.current) return;
    const mp = L.map(el).setView([30.04, 31.23], 6);
    map.current = mp;
    pins.current = L.layerGroup().addTo(mp);
    mp.on('zoomend', () => setBubbleZoom(mp.getZoom() < BUBBLE_ZOOM));
    const t = setTimeout(() => mp.invalidateSize(), 0);
    return () => {
      clearTimeout(t);
      mp.remove();
      map.current = null;
      pins.current = null;
      tiles.current = [];
      me.current = null;
      fitted.current = false;
    };
  }, []);

  useEffect(() => {
    const mp = map.current;
    if (!mp) return;
    tiles.current.forEach((t) => t.remove());
    tiles.current = makeLayers(layer);
    tiles.current.forEach((t) => t.addTo(mp));
  }, [layer]);

  const options = (() => {
    const byId = new Map<string, string>();
    areaNames.forEach((a) => byId.set(a.id, a.name));
    devices.forEach((d) => {
      if (!byId.has(d.areaId)) byId.set(d.areaId, d.areaName);
    });
    return [...byId.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  })();

  const scoped = devices.filter((d) => !areaId || d.areaId === areaId);
  const shown = scoped.filter((d) => filter === 'all' || d.status === filter);
  const count = (f: Filter): number => (f === 'all' ? scoped.length : scoped.filter((d) => d.status === f).length);
  const countIn = (id: string): number => devices.filter((d) => d.areaId === id).length;
  const bubbles = areaId === '' && bubbleZoom && options.length > 1;

  const fitTo = useCallback((list: DeviceRow[]) => {
    const mp = map.current;
    if (!mp || list.length === 0) return;
    mp.fitBounds(L.latLngBounds(list.map((d) => [d.latitude, d.longitude] as L.LatLngTuple)).pad(0.2), { maxZoom: 16 });
  }, []);

  useEffect(() => {
    if (!fitted.current && devices.length > 0) {
      fitTo(devices);
      fitted.current = true;
    }
  }, [devices, fitTo]);

  useEffect(() => {
    if (!fitted.current) return;
    fitTo(areaId ? devices.filter((d) => d.areaId === areaId) : devices);
    // Only when the chosen area changes, not on every refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [areaId]);

  useEffect(() => {
    const group = pins.current;
    if (!group) return;
    group.clearLayers();

    if (bubbles) {
      const groups = new Map<string, { name: string; list: DeviceRow[] }>();
      shown.forEach((d) => {
        const g = groups.get(d.areaId) ?? { name: d.areaName, list: [] };
        g.list.push(d);
        groups.set(d.areaId, g);
      });
      groups.forEach((g, id) => {
        const lat = g.list.reduce((s, d) => s + d.latitude, 0) / g.list.length;
        const lng = g.list.reduce((s, d) => s + d.longitude, 0) / g.list.length;
        const bad = g.list.some((d) => d.status === 'offline');
        const good = g.list.some((d) => d.status === 'online');
        const el = document.createElement('div');
        el.className = 'wt-bubble';
        el.style.background = bad ? '#e5566f' : good ? '#12a37b' : '#7a8a82';
        const name = document.createElement('b');
        name.textContent = g.name;
        const num = document.createElement('span');
        num.textContent = `${g.list.length} ${m.devicesWord}`;
        el.append(name, num);
        const marker = L.marker([lat, lng], {
          icon: L.divIcon({ className: 'wt-bubble-wrap', html: el, iconSize: [96, 44], iconAnchor: [48, 22] }),
          title: g.name,
          keyboard: true,
        });
        marker.on('click', () => setAreaId(id));
        marker.addTo(group);
      });
      return;
    }

    const row = (label: string, value: string): HTMLElement => {
      const r = document.createElement('div');
      r.className = 'mp-row';
      const a = document.createElement('span');
      a.textContent = label;
      const b = document.createElement('b');
      b.textContent = value;
      r.append(a, b);
      return r;
    };

    // Popups are built with textContent only, so a device name can never run as HTML.
    const popup = (d: DeviceRow): HTMLElement => {
      const root = document.createElement('div');
      root.className = 'mp-pop';
      root.dir = document.documentElement.dir;
      const title = document.createElement('b');
      title.className = 'mp-title';
      title.textContent = d.name;
      const tag = document.createElement('span');
      tag.className = 'mp-tag';
      tag.style.background = COLOR[d.status];
      tag.textContent = statusLabel(d.status, m);
      root.append(title, tag, row(m.area, d.areaName));
      if (d.ipAddress) root.append(row(m.ip, d.ipAddress));
      if (d.serverName) root.append(row(m.server, d.serverName));
      root.append(
        row(
          m.lastCheck,
          d.lastCheckAt
            ? new Date(d.lastCheckAt).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', {
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
              })
            : m.never,
        ),
        row(m.coords, `${d.latitude.toFixed(5)}, ${d.longitude.toFixed(5)}`),
      );
      if (d.isDraft) {
        const note = document.createElement('p');
        note.className = 'mp-note';
        note.textContent = m.draftNote;
        root.append(note);
      }
      const links = document.createElement('div');
      links.className = 'mp-links';
      const link = (href: string, text: string, alt: boolean): HTMLAnchorElement => {
        const a = document.createElement('a');
        a.className = alt ? 'mp-dir alt' : 'mp-dir';
        a.href = href;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = text;
        return a;
      };
      links.append(
        link(`https://www.google.com/maps/dir/?api=1&destination=${d.latitude},${d.longitude}&travelmode=driving`, m.directions, false),
        link(`https://earth.google.com/web/@${d.latitude},${d.longitude},0a,800d,35y,0h,0t,0r`, m.earth, true),
      );
      root.append(links);
      return root;
    };

    shown.forEach((d) => {
      const marker = L.marker([d.latitude, d.longitude], {
        icon: pinIcon(d.status),
        draggable: editMode,
        title: d.name,
        keyboard: true,
      });
      marker.bindPopup(() => popup(d), { minWidth: 230 });
      marker.on('dragend', () => {
        const p = marker.getLatLng();
        updateDeviceLocation(d.id, p.lat, p.lng)
          .then(() => {
            setNotice({ ok: true, text: m.saved });
            setDevices((prev) =>
              prev.map((x) =>
                x.id === d.id ? { ...x, latitude: Number(p.lat.toFixed(6)), longitude: Number(p.lng.toFixed(6)) } : x,
              ),
            );
          })
          .catch(() => {
            marker.setLatLng([d.latitude, d.longitude]);
            setNotice({ ok: false, text: m.saveFail });
          });
      });
      marker.addTo(group);
    });
    // `shown` is derived from devices, areaId and filter, which are listed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [devices, filter, areaId, editMode, lang, bubbles]);

  useEffect(() => {
    const mp = map.current;
    if (!mp || !addMode) return;
    const onClick = (e: L.LeafletMouseEvent) => {
      setDraftAt({ lat: e.latlng.lat, lng: e.latlng.lng });
      setAddMode(false);
    };
    mp.on('click', onClick);
    mp.getContainer().style.cursor = 'crosshair';
    return () => {
      mp.off('click', onClick);
      mp.getContainer().style.cursor = '';
    };
  }, [addMode]);

  function openGoogle(kind: 'maps' | 'earth') {
    const mp = map.current;
    if (!mp) return;
    const c = mp.getCenter();
    const z = Math.round(mp.getZoom());
    const pos = `${c.lat.toFixed(6)},${c.lng.toFixed(6)}`;
    const url =
      kind === 'maps'
        ? `https://www.google.com/maps/@${pos},${z}z${layer === 'street' ? '' : '/data=!3m1!1e3'}`
        : `https://earth.google.com/web/@${pos},0a,${Math.max(300, Math.round(35_000_000 / 2 ** z))}d,35y,0h,0t,0r`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  function locate() {
    const mp = map.current;
    if (!mp) return;
    if (!navigator.geolocation) {
      setNotice({ ok: false, text: m.geoFail });
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const at: L.LatLngTuple = [pos.coords.latitude, pos.coords.longitude];
        me.current?.remove();
        me.current = L.circleMarker(at, { radius: 9, color: '#ffffff', weight: 3, fillColor: '#a8478c', fillOpacity: 1 })
          .addTo(mp)
          .bindTooltip(m.you);
        mp.setView(at, Math.max(mp.getZoom(), 15));
        setLocating(false);
      },
      () => {
        setNotice({ ok: false, text: m.geoFail });
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  return (
    <section className="panel">
      <div className="pg-head">
        <div>
          <h3>{m.title}</h3>
          <p className="sub2">{m.subtitle}</p>
        </div>
      </div>

      <div className="actbar">
        {!tech && !lockedAreaId && options.length > 0 && (
          <label className="area-pick">
            <Icon name="areas" size={18} />
            <span>{m.areaLabel}</span>
            <select value={areaId} onChange={(e) => setAreaId(e.target.value)}>
              <option value="">{m.allAreas} · {devices.length}</option>
              {options.map((a) => (
                <option key={a.id} value={a.id}>{a.name} · {countIn(a.id)}</option>
              ))}
            </select>
          </label>
        )}
        <div className="seg" role="group" aria-label={m.layers}>
          <button type="button" className={layer === 'street' ? 'on' : ''} aria-pressed={layer === 'street'} onClick={() => setLayer('street')}>
            <Icon name="map" size={16} /> {m.street}
          </button>
          <button type="button" className={layer === 'satellite' ? 'on' : ''} aria-pressed={layer === 'satellite'} onClick={() => setLayer('satellite')}>
            <Icon name="globe" size={16} /> {m.satellite}
          </button>
          <button type="button" className={layer === 'hybrid' ? 'on' : ''} aria-pressed={layer === 'hybrid'} onClick={() => setLayer('hybrid')}>
            <Icon name="list" size={16} /> {m.hybrid}
          </button>
        </div>
        <button type="button" className="xbtn teal" disabled={locating} onClick={locate}>
          <Icon name="pin" size={16} />
          {locating ? m.locating : m.locate}
        </button>
        <button type="button" className="xbtn ghost" onClick={() => fitTo(shown)}>
          <Icon name="expand" size={16} />
          {m.fit}
        </button>
        <button type="button" className="xbtn amber" onClick={() => openGoogle('maps')}>
          <Icon name="map" size={16} />
          {m.googleMaps}
        </button>
        <button type="button" className="xbtn plum" onClick={() => openGoogle('earth')}>
          <Icon name="globe" size={16} />
          {m.googleEarth}
        </button>
        <span className="sp" />
        {tech && (
          <button
            type="button"
            className={`xbtn ${addMode ? 'coral' : 'amber'}`}
            aria-pressed={addMode}
            onClick={() => {
              setNotice(null);
              setEditMode(false);
              setAddMode((a) => !a);
            }}
          >
            <Icon name="plus" size={16} />
            {addMode ? m.addCancel : m.addDraft}
          </button>
        )}
        {(admin || tech) && (
          <button
            type="button"
            className={`xbtn ${editMode ? 'coral' : 'green'}`}
            aria-pressed={editMode}
            onClick={() => {
              setNotice(null);
              setAddMode(false);
              setEditMode((e) => !e);
            }}
          >
            <Icon name="edit" size={16} />
            {editMode ? m.editOff : m.editOn}
          </button>
        )}
      </div>

      {notice && <p className={`banner${notice.ok ? ' okb' : ''}`} role={notice.ok ? 'status' : 'alert'}>{notice.text}</p>}
      {addMode && <p className="note" role="status">{m.addHint}</p>}
      {editMode && <p className="note" role="status">{m.editHint}</p>}
      {total > devices.length && <p className="note">{m.truncated}</p>}
      {error && (
        <p className="banner" role="alert">
          {m.loadFail} <button type="button" className="link" onClick={() => void load()}>{m.retry}</button>
        </p>
      )}

      <div className="mchips" role="group" aria-label={m.title}>
        {FILTERS.map((f) => (
          <button key={f} type="button" className={`mchip${filter === f ? ' on' : ''}`} aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {f !== 'all' && <span className="mdot" style={{ background: COLOR[f] }} />}
            {f === 'all' ? m.all : statusLabel(f, m)} · {count(f)}
          </button>
        ))}
      </div>

      <div className="map-shell">
        <div className="map-box" style={{ height: 'calc(100vh - 380px)', minHeight: 480 }} ref={box} role="application" aria-label={m.title} />
      </div>
      {!loading && !error && devices.length === 0 && <p className="note">{m.emptyHint}</p>}

      {draftAt && (
        <DraftDialog
          m={m}
          at={draftAt}
          onClose={() => setDraftAt(null)}
          onCreated={() => {
            setDraftAt(null);
            setNotice({ ok: true, text: m.draftCreated });
            void load(true);
          }}
        />
      )}
    </section>
  );
}