import { useEffect, useState } from 'react';
import type { ChangeEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  DEFAULT_LAYOUT,
  FONTS,
  backgroundUrl,
  cardsError,
  createDesign,
  listDesigns,
  removeBackground,
  shrinkImage,
  updateDesign,
  uploadBackground,
} from './cardsApi';
import type { ElementKey, Layout } from './cardsApi';
import CardPreview from './CardPreview';
import Icon from './Icons';
import { useLang } from './lang';
import { CX } from './cardsText';
import './cards.css';

const PRESETS = [
  { id: '85.6x54', w: 85.6, h: 54 },
  { id: '90x55', w: 90, h: 55 },
  { id: '100x60', w: 100, h: 60 },
  { id: '70x40', w: 70, h: 40 },
  { id: '54x85.6', w: 54, h: 85.6 },
];

const KEYS: ElementKey[] = ['title', 'username', 'password', 'price'];

export default function DesignEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { lang } = useLang();
  const c = CX[lang];

  const [loading, setLoading] = useState(!!id);
  const [loadError, setLoadError] = useState('');
  const [name, setName] = useState('');
  const [preset, setPreset] = useState('85.6x54');
  const [w, setW] = useState('85.6');
  const [h, setH] = useState('54');
  const [bgColor, setBgColor] = useState('#ffffff');
  const [layout, setLayout] = useState<Layout>(DEFAULT_LAYOUT);
  const [active, setActive] = useState<ElementKey>('username');
  const [existing, setExisting] = useState<{ has: boolean; v: string } | null>(null);
  const [bgFile, setBgFile] = useState<File | null>(null);
  const [bgPreview, setBgPreview] = useState<string | null>(null);
  const [removeBg, setRemoveBg] = useState(false);
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);
  const [previewPx, setPreviewPx] = useState(() => Math.min(420, window.innerWidth - 64));

  useEffect(() => {
    const on = () => setPreviewPx(Math.max(220, Math.min(420, window.innerWidth - 64)));
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);

  useEffect(
    () => () => {
      if (bgPreview) URL.revokeObjectURL(bgPreview);
    },
    [bgPreview],
  );

  useEffect(() => {
    if (!id) return;
    let off = false;
    listDesigns()
      .then((all) => {
        if (off) return;
        const d = all.find((x) => x.id === id);
        if (!d) {
          setLoadError(c.dsNotFound);
          return;
        }
        setName(d.name);
        setW(String(d.widthMm));
        setH(String(d.heightMm));
        const match = PRESETS.find((p) => p.w === d.widthMm && p.h === d.heightMm);
        setPreset(match ? match.id : 'custom');
        setBgColor(d.bgColor);
        setLayout(d.layout);
        setExisting({ has: d.hasBackground, v: d.updatedAt });
      })
      .catch(() => {
        if (!off) setLoadError(c.loadFail);
      })
      .finally(() => {
        if (!off) setLoading(false);
      });
    return () => {
      off = true;
    };
    // The texts only matter for error messages, so the design is not reloaded when the language changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const patch = (k: ElementKey, p: Record<string, unknown>) =>
    setLayout((prev) => ({ ...prev, [k]: { ...prev[k], ...p } }) as Layout);

  function onPreset(e: ChangeEvent<HTMLSelectElement>) {
    const v = e.target.value;
    setPreset(v);
    const p = PRESETS.find((x) => x.id === v);
    if (p) {
      setW(String(p.w));
      setH(String(p.h));
    }
  }

  function pickImage(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErr(c.dsImgFail);
      return;
    }
    setErr('');
    setBgFile(file);
    setBgPreview(URL.createObjectURL(file));
    setRemoveBg(false);
  }

  function dropImage() {
    setBgFile(null);
    setBgPreview(null);
    setRemoveBg(true);
  }

  async function save() {
    setErr('');
    const width = Number(w);
    const height = Number(h);
    if (name.trim().length < 2) return setErr(c.dsErrName);
    if (!Number.isFinite(width) || !Number.isFinite(height) || width < 30 || width > 300 || height < 20 || height > 300) {
      return setErr(c.dsErrSize);
    }
    setSaving(true);
    try {
      const input = { name: name.trim(), widthMm: width, heightMm: height, bgColor, layout };
      const saved = id ? await updateDesign(id, input) : await createDesign(input);
      if (removeBg && !bgFile && saved.hasBackground) await removeBackground(saved.id);
      if (bgFile) {
        try {
          await uploadBackground(saved.id, await shrinkImage(bgFile));
        } catch {
          setErr(c.dsImgFail);
          setSaving(false);
          if (!id) navigate(`/cards/designs/${saved.id}`, { replace: true });
          return;
        }
      }
      navigate('/cards/designs');
    } catch (e) {
      setErr(cardsError(e, c));
      setSaving(false);
    }
  }

  if (loading) return <section className="panel"><div className="skel" aria-hidden="true"><i /><i /><i /></div></section>;

  if (loadError) {
    return (
      <section className="panel empty">
        <Icon name="palette" size={48} />
        <b>{loadError}</b>
        <Link to="/cards/designs" className="xbtn green">{c.dsBack}</Link>
      </section>
    );
  }

  const bgUrl = bgPreview ?? (existing?.has && !removeBg && id ? backgroundUrl(id, existing.v) : null);
  const widthMm = Number(w) >= 30 ? Number(w) : 85.6;
  const heightMm = Number(h) >= 20 ? Number(h) : 54;
  const labels: Record<ElementKey, string> = { title: c.elTitle, username: c.elUsername, password: c.elPassword, price: c.elPrice };
  const el = layout[active];

  return (
    <section className="panel">
      <div className="pg-head">
        <div>
          <h3>{id ? c.dsEditTitle : c.dsNewTitle}</h3>
          <p className="sub2">{c.dsDragHint}</p>
        </div>
        <Link to="/cards/designs" className="xbtn ghost">{c.dsBack}</Link>
      </div>

      <div className="designer">
        <div className="designer-form">
          <div className="fieldset">
            <div className="f">
              <label htmlFor="d-name">{c.dsName}</label>
              <input id="d-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
              <p className="hint">{c.dsNameHint}</p>
            </div>
            <div className="grid2">
              <div className="f">
                <label htmlFor="d-preset">{c.dsPreset}</label>
                <select id="d-preset" value={preset} onChange={onPreset}>
                  {PRESETS.map((p) => <option key={p.id} value={p.id}>{p.w} × {p.h} {c.dsMm}</option>)}
                  <option value="custom">{c.dsCustom}</option>
                </select>
              </div>
              <div className="f">
                <label htmlFor="d-bgc">{c.dsBgColor}</label>
                <div className="colorrow">
                  <input id="d-bgc" type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} />
                  <code className="chip" dir="ltr">{bgColor}</code>
                </div>
              </div>
            </div>
            {preset === 'custom' && (
              <div className="grid2">
                <div className="f">
                  <label htmlFor="d-w">{c.dsWidth}</label>
                  <input id="d-w" dir="ltr" inputMode="decimal" value={w} onChange={(e) => setW(e.target.value)} />
                </div>
                <div className="f">
                  <label htmlFor="d-h">{c.dsHeight}</label>
                  <input id="d-h" dir="ltr" inputMode="decimal" value={h} onChange={(e) => setH(e.target.value)} />
                </div>
              </div>
            )}
            <div className="f">
              <label htmlFor="d-img">{c.dsBgImage}</label>
              <input id="d-img" type="file" accept="image/*" hidden onChange={pickImage} />
              <div className="actions">
                <button type="button" className="xbtn plum" onClick={() => document.getElementById('d-img')?.click()}>
                  <Icon name="image" size={16} />
                  {c.dsBgPick}
                </button>
                {bgUrl && (
                  <button type="button" className="xbtn ghost" onClick={dropImage}>
                    <Icon name="trash" size={16} />
                    {c.dsBgRemove}
                  </button>
                )}
              </div>
              <p className="hint">{c.dsBgHint}</p>
            </div>
          </div>

          <div className="fieldset">
            <h4>{c.dsElements}</h4>
            <div className="elchips" role="group">
              {KEYS.map((k) => (
                <button key={k} type="button" className={`mchip${active === k ? ' on' : ''}`} aria-pressed={active === k} onClick={() => setActive(k)}>
                  {labels[k]}
                </button>
              ))}
            </div>

            <label className="check">
              <input type="checkbox" checked={el.visible} onChange={(e) => patch(active, { visible: e.target.checked })} />
              {c.dsVisible}
            </label>

            {active === 'title' && (
              <div className="f">
                <label htmlFor="d-title">{c.dsTitleText}</label>
                <input
                  id="d-title"
                  maxLength={60}
                  value={layout.title.text}
                  onChange={(e) => setLayout((p) => ({ ...p, title: { ...p.title, text: e.target.value } }))}
                />
              </div>
            )}
            {active === 'price' && (
              <div className="f">
                <label htmlFor="d-suffix">{c.dsSuffix}</label>
                <input
                  id="d-suffix"
                  maxLength={12}
                  value={layout.price.suffix}
                  onChange={(e) => setLayout((p) => ({ ...p, price: { ...p.price, suffix: e.target.value } }))}
                />
              </div>
            )}

            <div className="grid2">
              <div className="f">
                <label htmlFor="d-x">{c.dsX}: {el.x}</label>
                <input id="d-x" type="range" min={0} max={100} step={0.5} value={el.x} onChange={(e) => patch(active, { x: Number(e.target.value) })} />
              </div>
              <div className="f">
                <label htmlFor="d-y">{c.dsY}: {el.y}</label>
                <input id="d-y" type="range" min={0} max={100} step={0.5} value={el.y} onChange={(e) => patch(active, { y: Number(e.target.value) })} />
              </div>
            </div>
            <div className="grid2">
              <div className="f">
                <label htmlFor="d-size">{c.dsFontSize}: {el.size}</label>
                <input id="d-size" type="range" min={4} max={40} step={0.5} value={el.size} onChange={(e) => patch(active, { size: Number(e.target.value) })} />
              </div>
              <div className="f">
                <label htmlFor="d-color">{c.dsColor}</label>
                <div className="colorrow">
                  <input id="d-color" type="color" value={el.color} onChange={(e) => patch(active, { color: e.target.value })} />
                  <code className="chip" dir="ltr">{el.color}</code>
                </div>
              </div>
            </div>
            <div className="grid2">
              <div className="f">
                <label htmlFor="d-font">{c.dsFont}</label>
                <select id="d-font" value={el.font} onChange={(e) => patch(active, { font: e.target.value })}>
                  {FONTS.map((f) => <option key={f} value={f}>{f}</option>)}
                </select>
              </div>
              <div className="f">
                <label htmlFor="d-weight">{c.dsWeight}</label>
                <select id="d-weight" value={el.weight} onChange={(e) => patch(active, { weight: e.target.value })}>
                  <option value="normal">{c.dsNormal}</option>
                  <option value="bold">{c.dsBold}</option>
                </select>
              </div>
            </div>
          </div>

          {err && <p className="banner" role="alert">{err}</p>}
          <div className="actions">
            <button type="button" className="cta" disabled={saving} onClick={() => void save()}>
              {saving ? c.saving : c.dsSave}
            </button>
            <Link to="/cards/designs" className="cta-ghost">{c.cancel}</Link>
          </div>
        </div>

        <div className="designer-view">
          <CardPreview
            widthMm={widthMm}
            heightMm={heightMm}
            bgColor={bgColor}
            bgUrl={bgUrl}
            layout={layout}
            sample={{ username: '48392716', password: '5927', price: '10' }}
            widthPx={previewPx}
            activeKey={active}
            onPick={setActive}
            onMove={(k, x, y) => patch(k, { x, y })}
          />
          <small className="sub-line">{c.dsSample}</small>
        </div>
      </div>
    </section>
  );
}