import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, listAreas } from './api';
import type { Area } from './api';
import { batchCode, createBatch } from './batchesApi';
import type { BatchResult } from './batchesApi';
import { cardsError, listCardServers, listDesigns, listPackages } from './cardsApi';
import type { CardPackage, CardServer, Design } from './cardsApi';
import Icon from './Icons';
import { useLang } from './lang';
import { BT } from './batchesText';
import { CX } from './cardsText';
import './monitor.css';
import './cards.css';

const SAMPLE = '4839271650381726';
const USER_DIGITS = [8, 10, 12, 14, 16];
const PASS_DIGITS = [4, 5, 6, 7, 8];

type Result = BatchResult & { pushDetail?: string | null };

export default function BatchNew() {
  const { lang } = useLang();
  const b = BT[lang];
  const c = CX[lang];

  const [servers, setServers] = useState<CardServer[]>([]);
  const [packages, setPackages] = useState<CardPackage[]>([]);
  const [designs, setDesigns] = useState<Design[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [f, setF] = useState({
    serverId: '',
    areaId: '',
    packageId: '',
    designId: '',
    cardType: 'useronly',
    userDigits: '10',
    passDigits: '4',
    count: '100',
    price: '',
  });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [form, setForm] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    let off = false;
    Promise.all([listCardServers(), listPackages(), listDesigns(), listAreas()])
      .then(([s, p, d, a]) => {
        if (off) return;
        const ready = s.filter((x) => x.writeReady);
        setServers(ready);
        setPackages(p);
        setDesigns(d);
        setAreas(a.filter((x) => x.isActive));
        setF((prev) => ({ ...prev, serverId: ready[0]?.id ?? '' }));
      })
      .catch(() => undefined)
      .finally(() => {
        if (!off) setLoaded(true);
      });
    return () => {
      off = true;
    };
  }, []);

  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));

  function pickPackage(id: string) {
    const p = packages.find((x) => x.id === id);
    setF((prev) => ({ ...prev, packageId: id, price: p ? String(p.price) : prev.price }));
  }

  function message(e: unknown): string {
    if (e instanceof ApiError) {
      if (e.code === 'GENERATE_FAILED') return b.genFailed;
      if (e.code === 'PACKAGE_MISSING') return b.packageMissing;
      if (e.code === 'BATCH_BUSY') return b.busy;
    }
    return cardsError(e, c);
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    const e: Record<string, string> = {};
    const count = Number(f.count);
    const price = f.price.trim() === '' ? null : Number(f.price.trim().replace(',', '.'));
    if (!f.serverId) e.server = b.errServer;
    if (!f.packageId) e.package = b.errPackage;
    if (!Number.isInteger(count) || count < 1 || count > 1000) e.count = b.errCount;
    if (price !== null && (!Number.isFinite(price) || price < 0)) e.price = b.errPrice;
    setErrs(e);
    setForm('');
    if (Object.keys(e).length > 0) return;

    setBusy(true);
    try {
      setResult(
        await createBatch({
          serverId: f.serverId,
          ...(f.areaId ? { areaId: f.areaId } : {}),
          packageId: f.packageId,
          ...(f.designId ? { designId: f.designId } : {}),
          cardType: f.cardType as 'userpass' | 'useronly',
          usernameDigits: Number(f.userDigits),
          ...(f.cardType === 'userpass' ? { passwordDigits: Number(f.passDigits) } : {}),
          count,
          ...(price !== null ? { price: Number(price.toFixed(2)) } : {}),
        }),
      );
    } catch (err) {
      setForm(message(err));
    } finally {
      setBusy(false);
    }
  }

  const userSample = SAMPLE.slice(0, Number(f.userDigits));
  const passSample = SAMPLE.slice(6, 6 + Number(f.passDigits));

  if (result) {
    return (
      <section className="panel">
        <div className="empty">
          <span className="tbadge tone-ok"><Icon name="ticket" size={28} /></span>
          <b>{result.pushError ? b.resultPartial : b.resultOk}</b>
          <p dir="ltr">{batchCode(result.number)} · {result.pushed} / {result.total} {b.total}</p>
          {result.pushError && (
            <p className="banner warn" role="note">
              {cardsError(new ApiError(502, result.pushError, result.pushDetail ?? undefined), c)}
            </p>
          )}
          <Link to="/cards/batches" className="xbtn green">{b.openList}</Link>
        </div>
      </section>
    );
  }

  return (
    <section className="panel">
      <div className="pg-head">
        <div>
          <h3>{b.newTitle}</h3>
          <p className="sub2">{b.newSubtitle}</p>
        </div>
      </div>

      {loaded && servers.length === 0 && <p className="banner warn" role="note">{b.noServers}</p>}
      {loaded && packages.length === 0 && <p className="banner warn" role="note">{b.noPackages}</p>}

      <form className="designer-form" onSubmit={submit} noValidate>
        <div className="fieldset">
          <div className="grid2">
            <div className={`f${errs.server ? ' bad' : ''}`}>
              <label htmlFor="b-server">{b.fServer}</label>
              <select id="b-server" value={f.serverId} onChange={(e) => set('serverId', e.target.value)}>
                {servers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              {errs.server && <p className="err" role="alert">{errs.server}</p>}
            </div>
            <div className="f">
              <label htmlFor="b-area">{b.fArea}</label>
              <select id="b-area" value={f.areaId} onChange={(e) => set('areaId', e.target.value)}>
                <option value="">{b.none}</option>
                {areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </div>
          </div>
          <div className="grid2">
            <div className={`f${errs.package ? ' bad' : ''}`}>
              <label htmlFor="b-pkg">{b.fPackage}</label>
              <select id="b-pkg" value={f.packageId} onChange={(e) => pickPackage(e.target.value)}>
                <option value="">—</option>
                {packages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              {errs.package && <p className="err" role="alert">{errs.package}</p>}
            </div>
            <div className="f">
              <label htmlFor="b-design">{b.fDesign}</label>
              <select id="b-design" value={f.designId} onChange={(e) => set('designId', e.target.value)}>
                <option value="">{b.none}</option>
                {designs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
          </div>
        </div>

        <div className="fieldset">
          <div className="grid2">
            <div className="f">
              <label htmlFor="b-type">{b.fType}</label>
              <select id="b-type" value={f.cardType} onChange={(e) => set('cardType', e.target.value)}>
                <option value="useronly">{b.typeUserOnly}</option>
                <option value="userpass">{b.typeUserPass}</option>
              </select>
            </div>
            <div className="f">
              <label htmlFor="b-ud">{b.fUserDigits}</label>
              <select id="b-ud" value={f.userDigits} onChange={(e) => set('userDigits', e.target.value)}>
                {USER_DIGITS.map((d) => <option key={d} value={d}>{d} {b.digitsWord}</option>)}
              </select>
            </div>
          </div>
          {f.cardType === 'userpass' && (
            <div className="f">
              <label htmlFor="b-pd">{b.fPassDigits}</label>
              <select id="b-pd" value={f.passDigits} onChange={(e) => set('passDigits', e.target.value)}>
                {PASS_DIGITS.map((d) => <option key={d} value={d}>{d} {b.digitsWord}</option>)}
              </select>
            </div>
          )}
          {f.cardType === 'useronly' && <p className="note">{b.userOnlyNote}</p>}
          <div className="grid2">
            <div className={`f${errs.count ? ' bad' : ''}`}>
              <label htmlFor="b-count">{b.fCount}</label>
              <input id="b-count" dir="ltr" inputMode="numeric" value={f.count} onChange={(e) => set('count', e.target.value)} aria-invalid={!!errs.count} />
              <p className="hint">{b.fCountHint}</p>
              {errs.count && <p className="err" role="alert">{errs.count}</p>}
            </div>
            <div className={`f${errs.price ? ' bad' : ''}`}>
              <label htmlFor="b-price">{b.fPrice}</label>
              <input id="b-price" dir="ltr" inputMode="decimal" value={f.price} onChange={(e) => set('price', e.target.value)} aria-invalid={!!errs.price} />
              <p className="hint">{b.fPriceHint}</p>
              {errs.price && <p className="err" role="alert">{errs.price}</p>}
            </div>
          </div>
          <p className="hint">
            {b.example}: <code className="chip" dir="ltr">{userSample}</code>
            {f.cardType === 'userpass' && <> / <code className="chip" dir="ltr">{passSample}</code></>}
          </p>
        </div>

        <div className="fieldset">
          <h4>{b.macTitle}</h4>
          <p className="hint">{b.macBody}</p>
        </div>

        {form && <p className="banner" role="alert">{form}</p>}
        <div className="actions">
          <button type="submit" className="cta" disabled={busy || servers.length === 0}>
            {busy ? b.creating : b.createBtn}
          </button>
          <Link to="/cards/batches" className="cta-ghost">{b.cancel}</Link>
        </div>
      </form>
    </section>
  );
}