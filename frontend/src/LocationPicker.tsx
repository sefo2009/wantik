import { useEffect, useRef, useState } from 'react';
import * as L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import Modal from './Modal';
import { useLang } from './lang';
import { layerLabel, makeBase } from './tiles';
import type { BaseLayer } from './tiles';
import './picker.css';

interface Props {
  initial: { lat: number; lng: number } | null;
  onPick: (lat: number, lng: number) => void;
  onClose: () => void;
}

const TEXT = {
  ar: {
    title: '📍 حدد موقع الجهاز',
    hint: 'اضغط على الخريطة في مكان العمود، أو اسحب الدبوس.',
    layers: 'نوع الخريطة',
    locate: 'موقعي',
    save: '✔ حفظ',
    cancel: 'إلغاء',
    close: 'إغلاق',
    none: 'لم تختر مكاناً بعد',
    geo: 'تعذّر تحديد موقعك. اسمح بالوصول للموقع من المتصفح.',
  },
  en: {
    title: '📍 Pick the device location',
    hint: 'Tap the map where the pole is, or drag the pin.',
    layers: 'Map type',
    locate: 'My location',
    save: '✔ Save',
    cancel: 'Cancel',
    close: 'Close',
    none: 'No place chosen yet',
    geo: 'Could not get your location. Allow location access in the browser.',
  },
} as const;

const PIN = L.divIcon({ className: 'pk-pin', html: '<span></span>', iconSize: [26, 26], iconAnchor: [13, 30] });
const round = (n: number): number => Number(n.toFixed(6));

export default function LocationPicker({ initial, onPick, onClose }: Props) {
  const { lang } = useLang();
  const t = TEXT[lang];
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const tiles = useRef<L.TileLayer[]>([]);
  const marker = useRef<L.Marker | null>(null);
  const placeRef = useRef<(lat: number, lng: number) => void>(() => undefined);
  const [pos, setPos] = useState(initial);
  const [layer, setLayer] = useState<BaseLayer>('satellite');
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState('');

  placeRef.current = (lat: number, lng: number) => {
    const p = { lat: round(lat), lng: round(lng) };
    setPos(p);
    const mp = map.current;
    if (!mp) return;
    if (marker.current) {
      marker.current.setLatLng([p.lat, p.lng]);
      return;
    }
    const m = L.marker([p.lat, p.lng], { icon: PIN, draggable: true }).addTo(mp);
    m.on('dragend', () => {
      const q = m.getLatLng();
      setPos({ lat: round(q.lat), lng: round(q.lng) });
    });
    marker.current = m;
  };

  useEffect(() => {
    const el = box.current;
    if (!el || map.current) return;
    const start: L.LatLngTuple = initial ? [initial.lat, initial.lng] : [29.0027, 30.9595];
    const mp = L.map(el).setView(start, initial ? 18 : 15);
    map.current = mp;
    mp.on('click', (e: L.LeafletMouseEvent) => placeRef.current(e.latlng.lat, e.latlng.lng));
    if (initial) placeRef.current(initial.lat, initial.lng);
    const timer = setTimeout(() => mp.invalidateSize(), 150);
    return () => {
      clearTimeout(timer);
      mp.remove();
      map.current = null;
      marker.current = null;
      tiles.current = [];
    };
  }, []);

  useEffect(() => {
    const mp = map.current;
    if (!mp) return;
    tiles.current.forEach((x) => x.remove());
    tiles.current = makeBase(layer);
    tiles.current.forEach((x) => x.addTo(mp));
  }, [layer]);

  function locate() {
    setErr('');
    if (!navigator.geolocation) {
      setErr(t.geo);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => {
        map.current?.setView([p.coords.latitude, p.coords.longitude], 18);
        placeRef.current(p.coords.latitude, p.coords.longitude);
      },
      () => setErr(t.geo),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  return (
    <Modal title={t.title} closeLabel={t.close} onClose={onClose}>
      <div className="mdl-body">
        <p className="hint">{t.hint}</p>
        <div className="pk-wrap">
          <div className="pk-map" ref={box} role="application" aria-label={t.title} />
          <div className="pk-lyr">
            <button type="button" className="pk-toggle" aria-expanded={open} aria-label={t.layers} title={t.layers} onClick={() => setOpen((o) => !o)}>
              ◫
            </button>
            {open && (
              <div className="pk-lyr-list" role="radiogroup" aria-label={t.layers}>
                {(['street', 'satellite'] as BaseLayer[]).map((l) => (
                  <label key={l}>
                    <input type="radio" name="pk-layer" checked={layer === l} onChange={() => setLayer(l)} />
                    {layerLabel(l, lang)}
                  </label>
                ))}
              </div>
            )}
          </div>
          <button type="button" className="pk-locate" aria-label={t.locate} title={t.locate} onClick={locate}>
            ➤
          </button>
        </div>
        <p className="pk-coords" dir="ltr">{pos ? `${pos.lat}, ${pos.lng}` : t.none}</p>
        {err && <p className="banner" role="alert">{err}</p>}
      </div>
      <div className="mdl-foot">
        <button type="button" className="cta pk-save" disabled={!pos} onClick={() => pos && onPick(pos.lat, pos.lng)}>
          {t.save}
        </button>
        <button type="button" className="cta-ghost" onClick={onClose}>{t.cancel}</button>
      </div>
    </Modal>
  );
}