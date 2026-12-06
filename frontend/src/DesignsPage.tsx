import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { backgroundUrl, cardsError, deleteDesign, listDesigns } from './cardsApi';
import type { Design } from './cardsApi';
import CardPreview from './CardPreview';
import ConfirmDialog from './ConfirmDialog';
import Icon from './Icons';
import { useLang } from './lang';
import { CX } from './cardsText';
import './monitor.css';
import './cards.css';

export default function DesignsPage() {
  const { lang } = useLang();
  const c = CX[lang];
  const [designs, setDesigns] = useState<Design[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [del, setDel] = useState<Design | null>(null);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      setDesigns(await listDesigns());
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section className="panel">
      <div className="pg-head">
        <div>
          <h3>{c.dsTitle}</h3>
          <p className="sub2">{c.dsSubtitle}</p>
        </div>
      </div>

      <div className="actbar">
        <Link to="/cards/designs/new" className="xbtn green">
          <Icon name="plus" size={16} />
          {c.dsAdd}
        </Link>
      </div>

      {notice && <p className="banner okb" role="status">{notice}</p>}

      {loading && designs.length === 0 ? (
        <div className="skel" aria-hidden="true"><i /><i /><i /></div>
      ) : error ? (
        <p className="banner" role="alert">
          {c.loadFail} <button type="button" className="link" onClick={() => void load()}>{c.retry}</button>
        </p>
      ) : designs.length === 0 ? (
        <div className="empty">
          <Icon name="palette" size={48} />
          <b>{c.dsEmptyTitle}</b>
          <p>{c.dsEmptyBody}</p>
        </div>
      ) : (
        <div className="design-grid">
          {designs.map((d) => (
            <article key={d.id} className="design-card">
              <CardPreview
                widthMm={d.widthMm}
                heightMm={d.heightMm}
                bgColor={d.bgColor}
                bgUrl={d.hasBackground ? backgroundUrl(d.id, d.updatedAt) : null}
                layout={d.layout}
                sample={{ username: '48392716', password: '5927', price: '10' }}
                widthPx={240}
              />
              <div className="meta">
                <div>
                  <b>{d.name}</b>
                  <br />
                  <small dir="ltr">{d.widthMm} × {d.heightMm} {c.dsMm}</small>
                </div>
                <div className="actions">
                  <Link to={`/cards/designs/${d.id}`} className="cta-ghost sm">
                    <Icon name="edit" size={16} /> {c.edit}
                  </Link>
                  <button type="button" className="cta-ghost sm danger" onClick={() => { setNotice(''); setDel(d); }}>
                    <Icon name="trash" size={16} /> {c.remove}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {del && (
        <ConfirmDialog
          title={`${c.dsDelTitle} · ${del.name}`}
          body={c.dsDelBody}
          confirmLabel={c.delBtn}
          cancelLabel={c.cancel}
          closeLabel={c.close}
          fail={(e) => cardsError(e, c)}
          onClose={() => setDel(null)}
          onConfirm={async () => {
            await deleteDesign(del.id);
            setDel(null);
            setNotice(c.dsDeleted);
            await load();
          }}
        />
      )}
    </section>
  );
}