import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { batchCode, getBatchCards } from './batchesApi';
import type { BatchCards } from './batchesApi';
import { DEFAULT_LAYOUT, backgroundUrl, listDesigns } from './cardsApi';
import type { Design } from './cardsApi';
import CardPreview from './CardPreview';
import Icon from './Icons';
import { useLang } from './lang';
import { PR } from './printText';
import './cards.css';
import './print.css';

const PX_MM = 96 / 25.4;
const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n));

export default function PrintBatch() {
  const { id = '' } = useParams();
  const { lang } = useLang();
  const p = PR[lang];

  const [data, setData] = useState<BatchCards | null>(null);
  const [designs, setDesigns] = useState<Design[]>([]);
  const [designId, setDesignId] = useState('');
  const [orient, setOrient] = useState<'portrait' | 'landscape'>('portrait');
  const [margin, setMargin] = useState('8');
  const [gap, setGap] = useState('2');
  const [state, setState] = useState<'loading' | 'ok' | 'error'>('loading');

  useEffect(() => {
    let off = false;
    Promise.all([getBatchCards(id), listDesigns()])
      .then(([d, ds]) => {
        if (off) return;
        setData(d);
        setDesigns(ds);
        setDesignId(d.designId && ds.some((x) => x.id === d.designId) ? d.designId : '');
        setState('ok');
      })
      .catch(() => {
        if (!off) setState('error');
      });
    return () => {
      off = true;
    };
  }, [id]);

  if (state === 'loading') {
    return <section className="panel"><div className="skel" aria-hidden="true"><i /><i /><i /></div></section>;
  }
  if (state === 'error' || !data) {
    return (
      <section className="panel empty">
        <Icon name="ticket" size={48} />
        <b>{p.loadFail}</b>
        <Link to="/cards/batches" className="xbtn green">{p.back}</Link>
      </section>
    );
  }

  const design = designs.find((d) => d.id === designId) ?? null;
  const cw = design?.widthMm ?? 85.6;
  const ch = design?.heightMm ?? 54;
  const layout = design?.layout ?? DEFAULT_LAYOUT;
  const bgColor = design?.bgColor ?? '#ffffff';
  const bgUrl = design?.hasBackground ? backgroundUrl(design.id, design.updatedAt) : null;

  const W = orient === 'portrait' ? 210 : 297;
  const H = orient === 'portrait' ? 297 : 210;
  const m = clamp(Number(margin) || 0, 0, 30);
  const g = clamp(Number(gap) || 0, 0, 20);
  const fits = cw <= W - 2 * m && ch <= H - 2 * m;
  const cols = Math.max(1, Math.floor((W - 2 * m + g) / (cw + g)));
  const rows = Math.max(1, Math.floor((H - 2 * m + g) / (ch + g)));
  const perPage = cols * rows;

  const pages: Array<BatchCards['cards']> = [];
  for (let i = 0; i < data.cards.length; i += perPage) pages.push(data.cards.slice(i, i + perPage));

  return (
    <>
      <style>{`@page { size: A4 ${orient}; margin: 0 }`}</style>

      <section className="panel noprint">
        <div className="pg-head">
          <div>
            <h3>{p.title} · <span dir="ltr">{batchCode(data.number)}</span></h3>
            <p className="sub2">{data.cards.length} {p.cards} · {perPage} {p.perPage} · {pages.length} {p.pages}</p>
          </div>
          <Link to="/cards/batches" className="xbtn ghost">{p.back}</Link>
        </div>

        <div className="print-bar">
          <div className="grid2">
            <div className="f">
              <label htmlFor="pr-design">{p.design}</label>
              <select id="pr-design" value={designId} onChange={(e) => setDesignId(e.target.value)}>
                <option value="">{p.noDesign}</option>
                {designs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div className="f">
              <label htmlFor="pr-paper">{p.paper}</label>
              <select id="pr-paper" value={orient} onChange={(e) => setOrient(e.target.value as 'portrait' | 'landscape')}>
                <option value="portrait">{p.portrait}</option>
                <option value="landscape">{p.landscape}</option>
              </select>
            </div>
          </div>
          <div className="grid2">
            <div className="f">
              <label htmlFor="pr-margin">{p.margin}</label>
              <input id="pr-margin" dir="ltr" inputMode="decimal" value={margin} onChange={(e) => setMargin(e.target.value)} />
            </div>
            <div className="f">
              <label htmlFor="pr-gap">{p.gap}</label>
              <input id="pr-gap" dir="ltr" inputMode="decimal" value={gap} onChange={(e) => setGap(e.target.value)} />
            </div>
          </div>
          {!fits && <p className="banner" role="alert">{p.tooBig}</p>}
          <p className="note">{p.tip}</p>
          <div className="actions">
            <button type="button" className="cta" disabled={!fits || data.cards.length === 0} onClick={() => window.print()}>
              <Icon name="ticket" size={16} /> {p.print}
            </button>
          </div>
        </div>
      </section>

      <div className="sheets">
        {pages.map((list, i) => (
          <div
            key={i}
            className="sheet"
            style={{
              width: `${W}mm`,
              height: `${H}mm`,
              padding: `${m}mm`,
              gap: `${g}mm`,
              gridTemplateColumns: `repeat(${cols}, ${cw}mm)`,
              gridAutoRows: `${ch}mm`,
              justifyContent: 'start',
              alignContent: 'start',
            }}
          >
            {list.map((c) => (
              <CardPreview
                key={c.serial}
                widthMm={cw}
                heightMm={ch}
                bgColor={bgColor}
                bgUrl={bgUrl}
                layout={layout}
                sample={{ username: c.username, password: c.password ?? '', price: String(data.price) }}
                widthPx={cw * PX_MM}
              />
            ))}
          </div>
        ))}
      </div>
    </>
  );
}