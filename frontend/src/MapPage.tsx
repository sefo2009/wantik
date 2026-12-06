import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import * as L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { SessionUser } from './api';
import { listAreasGeo, saveAreaView } from './areasGeoApi';
import type { AreaGeo } from './areasGeoApi';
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
import './picker.css';
import { layerLabel, makeBase } from './tiles';

type Layer = 'street' | 'satellite';
type Filter = 'all' | DeviceStatus;

const COLOR: Record<DeviceStatus, string> = {
  online: '#12a37b',
  offline: '#e5566f',
  unchecked: '#8a9a90',
  draft: '#e59a14',
};



const NAMES_FROM_ZOOM = 16;



const FILTERS: Filter[] = ['all', 'online', 'offline', 'unchecked', 'draft'];

const statusLabel = (s: DeviceStatus, m: MapText): string =>
  s === 'online' ? m.stOnline : s === 'offline' ? m.stOffline : s === 'draft' ? m.stDraft : m.stUnchecked;

const dotIcon = (s: DeviceStatus): L.DivIcon =>
  L.divIcon({
    className: 'wt-dot',
    html: `<span style="background:${COLOR[s]};width:18px;height:18px"></span>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
    popupAnchor: [0, -10],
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
  const [params] = useSearchParams();
  const focusId = params.get('device');
  // A technician only ever sees the village of their own account.
  const scopeArea = lockedAreaId ?? (tech ? (user.areaId ?? undefined) : undefined);

  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const tiles = useRef<L.TileLayer[]>([]);
  const pins = useRef<L.LayerGroup | null>(null);
  const villagePins = useRef<L.LayerGroup | null>(null);
  const me = useRef<L.CircleMarker | null>(null);
  const fitted = useRef(false);
  const markers = useRef<Map<string, L.Marker>>(new Map());
  const pendingOpen = useRef<string | null>(null);
  const focused = useRef<string | null>(null);

  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [total, setTotal] = useState(0);
  const [geo, setGeo] = useState<AreaGeo[]>([]);
  const [geoReady, setGeoReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [layer, setLayer] = useState<Layer>('satellite');
  const [filter, setFilter] = useState<Filter>('all');
  const [areaId, setAreaId] = useState('');
  const [editMode, setEditMode] = useState(false);
  const [addMode, setAddMode] = useState(false);
  const [draftAt, setDraftAt] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(
    async (quiet = false) => {
      if (!quiet) setLoading(true);
      try {
        const r = await listDeviceRows({ sort: 'name', dir: 'asc', page: 1, pageSize: 1000, areaId: scopeArea });
        setDevices(r.items);
        setTotal(r.total);
        setError(false);
      } catch {
        if (!quiet) setError(true);
      } finally {
        if (!quiet) setLoading(false);
      }
    },
    [scopeArea],
  );

  const loadGeo = useCallback(() => {
    listAreasGeo()
      .then(setGeo)
      .catch(() => undefined)
      .finally(() => setGeoReady(true));
  }, []);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(true), 30_000);
    return () => clearInterval(id);
  }, [load]);

  useEffect(() => {
    loadGeo();
  }, [loadGeo]);

  // Create the map once.
  useEffect(() => {
    const el = box.current;
    if (!el || map.current) return;
    const mp = L.map(el).setView([29.5, 31], 7);
    map.current = mp;
    pins.current = L.layerGroup().addTo(mp);
    villagePins.current = L.layerGroup().addTo(mp);
    const sync = () => {
      const z = mp.getZoom();
      el.classList.toggle('names-on', z >= NAMES_FROM_ZOOM);
      el.classList.toggle('v-on', z < NAMES_FROM_ZOOM);
    };
    mp.on('zoomend', sync);
    sync();
    const t = setTimeout(() => mp.invalidateSize(), 0);
    return () => {
      clearTimeout(t);
      mp.remove();
      map.current = null;
      pins.current = null;
      villagePins.current = null;
      tiles.current = [];
      me.current = null;
      fitted.current = false;
      markers.current.clear();
    };
  }, []);

  useEffect(() => {
    const mp = map.current;
    if (!mp) return;
    tiles.current.forEach((t) => t.remove());
    tiles.current = makeBase(layer);
    tiles.current.forEach((t) => t.addTo(mp));
  }, [layer]);

  const options = (() => {
    const byId = new Map<string, string>();
    geo.forEach((a) => byId.set(a.id, a.name));
    devices.forEach((d) => {
      if (!byId.has(d.areaId)) byId.set(d.areaId, d.areaName);
    });
    return [...byId.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  })();

  const scoped = devices.filter((d) => !areaId || d.areaId === areaId);
  const shown = scoped.filter((d) => filter === 'all' || d.status === filter);
  const count = (f: Filter): number => (f === 'all' ? scoped.length : scoped.filter((d) => d.status === f).length);
  const countIn = (id: string): number => devices.filter((d) => d.areaId === id).length;

  const fitPoints = useCallback((points: L.LatLngTuple[]) => {
    const mp = map.current;
    if (!mp || points.length === 0) return;
    if (points.length === 1) mp.setView(points[0], 16);
    else mp.fitBounds(L.latLngBounds(points).pad(0.25), { maxZoom: 16 });
  }, []);

  const fitTo = useCallback((list: DeviceRow[]) => fitPoints(list.map((d) => [d.latitude, d.longitude] as L.LatLngTuple)), [fitPoints]);

  // Opens the popup of the device the person came for, as soon as its dot exists.
  const openPending = () => {
    const id = pendingOpen.current;
    if (!id) return;
    const mk = markers.current.get(id);
    if (!mk) return;
    pendingOpen.current = null;
    mk.openPopup();
  };

  // First view: every village with its name. A technician opens on their own village.
  useEffect(() => {
    if (fitted.current || !geoReady || loading) return;
    const own = scopeArea ? geo.find((a) => a.id === scopeArea) : undefined;
    if (own?.centerLat != null && own.centerLng != null) {
      map.current?.setView([own.centerLat, own.centerLng], own.zoom);
      fitted.current = true;
      return;
    }
    const points: L.LatLngTuple[] = [
      ...geo.filter((a) => a.centerLat != null && a.centerLng != null).map((a) => [a.centerLat as number, a.centerLng as number] as L.LatLngTuple),
      ...devices.map((d) => [d.latitude, d.longitude] as L.LatLngTuple),
    ];
    if (points.length > 0) {
      fitPoints(points);
      fitted.current = true;
    }
  }, [geo, geoReady, devices, loading, scopeArea, fitPoints]);

  // "?device=ID": go to that device, zoom in and open its details.
  useEffect(() => {
    const mp = map.current;
    if (!mp || !focusId || focused.current === focusId) return;
    const d = devices.find((x) => x.id === focusId);
    if (!d) return;
    focused.current = focusId;
    fitted.current = true;
    pendingOpen.current = d.id;
    if (filter !== 'all') setFilter('all');
    if (areaId && d.areaId !== areaId) setAreaId('');
    mp.setView([d.latitude, d.longitude], 18);
    openPending();
    // Runs when the devices arrive or the target changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [devices, focusId]);

  // Choosing a village goes to its saved place.
  useEffect(() => {
    if (!fitted.current || pendingOpen.current) return;
    const a = areaId ? geo.find((x) => x.id === areaId) : undefined;
    if (a?.centerLat != null && a.centerLng != null) map.current?.setView([a.centerLat, a.centerLng], a.zoom);
    else if (areaId) fitTo(devices.filter((d) => d.areaId === areaId));
    else {
      const points: L.LatLngTuple[] = [
        ...geo.filter((x) => x.centerLat != null && x.centerLng != null).map((x) => [x.centerLat as number, x.centerLng as number] as L.LatLngTuple),
        ...devices.map((d) => [d.latitude, d.longitude] as L.LatLngTuple),
      ];
      fitPoints(points);
    }
    // Only when the chosen village changes, not on every refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [areaId]);

  // Village names.
  useEffect(() => {
    const group = villagePins.current;
    if (!group) return;
    group.clearLayers();
    geo.forEach((a) => {
      if (a.centerLat == null || a.centerLng == null) return;
      const el = document.createElement('div');
      el.className = 'wt-village';
      const name = document.createElement('b');
      name.textContent = a.name;
      const num = document.createElement('small');
      num.textContent = `${countIn(a.id)} ${m.devicesWord}`;
      el.append(name, num);
      const marker = L.marker([a.centerLat, a.centerLng], {
        icon: L.divIcon({ className: 'wt-village-wrap', html: el, iconSize: [0, 0], iconAnchor: [0, 0] }),
        title: a.name,
        keyboard: true,
      });
      if (admin) marker.on('click', () => setAreaId(a.id));
      marker.addTo(group);
    });
    // The counts come from `devices`, which is listed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geo, devices, lang, admin]);

  // Device dots with their names.
  useEffect(() => {
    const group = pins.current;
    if (!group) return;
    group.clearLayers();
    markers.current.clear();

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
      const a = document.createElement('a');
      a.className = 'mp-dir';
      a.href = `https://www.google.com/maps/dir/?api=1&destination=${d.latitude},${d.longitude}&travelmode=driving`;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = m.directions;
      links.append(a);
      root.append(links);
      return root;
    };

    shown.forEach((d) => {
      const marker = L.marker([d.latitude, d.longitude], {
        icon: dotIcon(d.status),
        draggable: editMode,
        title: d.name,
        keyboard: true,
      });
      marker.bindTooltip(d.name, { permanent: true, direction: 'top', offset: [0, -8], className: 'wt-name' });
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
      markers.current.set(d.id, marker);
    });
    openPending();
    // `shown` is derived from devices, areaId and filter, which are listed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [devices, filter, areaId, editMode, lang]);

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

  async function saveView() {
    const mp = map.current;
    if (!mp || !areaId) return;
    const c = mp.getCenter();
    try {
      await saveAreaView(areaId, c.lat, c.lng, mp.getZoom());
      setNotice({ ok: true, text: lang === 'ar' ? 'تم حفظ مكان البلد' : 'Village place saved' });
      loadGeo();
    } catch {
      setNotice({ ok: false, text: m.saveFail });
    }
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
        {admin && !lockedAreaId && options.length > 0 && (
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
        {admin && areaId && (
          <button type="button" className="xbtn plum" onClick={() => void saveView()}>
            <Icon name="pin" size={16} />
            {lang === 'ar' ? 'حفظ العرض كمكان للبلد' : 'Save this view as the village place'}
          </button>
        )}
        <button type="button" className="xbtn teal" disabled={locating} onClick={locate}>
          <Icon name="pin" size={16} />
          {locating ? m.locating : m.locate}
        </button>
        <button type="button" className="xbtn ghost" onClick={() => setAreaId((a) => (a ? '' : a))}>
          <Icon name="expand" size={16} />
          {m.fit}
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
        <div className="pk-layers" role="radiogroup" aria-label={m.layers} style={{ right: '.6rem', left: 'auto', insetInlineEnd: 'auto' }}>
          <label>
            <input type="radio" name="map-layer" checked={layer === 'street'} onChange={() => setLayer('street')} />
            {layerLabel('street', lang)}
          </label>
          <label>
            <input type="radio" name="map-layer" checked={layer === 'satellite'} onChange={() => setLayer('satellite')} />
            {layerLabel('satellite', lang)}
          </label>
        </div>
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