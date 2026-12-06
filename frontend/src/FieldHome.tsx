import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getFieldDevices, getFieldSummary } from './fieldApi';
import type { FieldDevice, FieldSummary } from './fieldApi';
import StatTile from './StatTile';
import Icon from './Icons';
import { useLang } from './lang';
import './monitor.css';
import './field.css';

type Filter = 'all' | 'online' | 'offline';

const TEXT = {
  ar: {
    title: 'أجهزة بلدك',
    total: 'إجمالي الأجهزة',
    online: 'شغّال',
    offline: 'فاصل',
    faults: 'أعطال',
    faultsHint: 'فاصل من أكتر من ساعة',
    all: 'الكل',
    search: 'بحث باسم الجهاز',
    stOnline: 'شغّال',
    stOffline: 'فاصل',
    stUnchecked: 'لم يُفحص',
    stDraft: 'مسودة',
    onMap: 'على الخريطة',
    empty: 'لا توجد أجهزة في بلدك بعد.',
    noMatch: 'لا توجد أجهزة تطابق البحث.',
    loadFail: 'تعذّر تحميل الأجهزة.',
    retry: 'إعادة المحاولة',
  },
  en: {
    title: 'Your village devices',
    total: 'All devices',
    online: 'Working',
    offline: 'Down',
    faults: 'Faults',
    faultsHint: 'Down for over an hour',
    all: 'All',
    search: 'Search by device name',
    stOnline: 'Working',
    stOffline: 'Down',
    stUnchecked: 'Not checked',
    stDraft: 'Draft',
    onMap: 'On the map',
    empty: 'There are no devices in your village yet.',
    noMatch: 'No devices match your search.',
    loadFail: 'Could not load the devices.',
    retry: 'Retry',
  },
} as const;

export default function FieldHome() {
  const { lang } = useLang();
  const t = TEXT[lang];
  const navigate = useNavigate();
  const [sum, setSum] = useState<FieldSummary | null>(null);
  const [list, setList] = useState<FieldDevice[] | null>(null);
  const [error, setError] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    let off = false;
    Promise.all([getFieldSummary(), getFieldDevices()])
      .then(([s, d]) => {
        if (off) return;
        setSum(s);
        setList(d);
        setError(false);
      })
      .catch(() => {
        if (!off) setError(true);
      });
    return () => {
      off = true;
    };
  }, [tick]);

  const needle = q.trim().toLowerCase();
  const shown = (list ?? []).filter(
    (d) => (filter === 'all' || d.status === filter) && (!needle || d.name.toLowerCase().includes(needle)),
  );

  const statusTag = (d: FieldDevice) =>
    d.status === 'online' ? (
      <span className="tag2 ok">{t.stOnline}</span>
    ) : d.status === 'offline' ? (
      <span className="tag2 bad">{t.stOffline}</span>
    ) : d.status === 'draft' ? (
      <span className="tag2 warn">{t.stDraft}</span>
    ) : (
      <span className="tag2 off">{t.stUnchecked}</span>
    );

  return (
    <section className="panel">
      <div className="pg-head">
        <div>
          <h3>{sum?.areaName ? `${t.title} · ${sum.areaName}` : t.title}</h3>
        </div>
      </div>

      <div className="tiles">
        <StatTile tone="plum" icon="devices" label={t.total} value={sum?.total ?? 0} />
        <StatTile tone="ok" icon="online" label={t.online} value={sum?.online ?? 0} />
        <StatTile tone="bad" icon="offline" label={t.offline} value={sum?.offline ?? 0} />
        <StatTile tone="warn" icon="pulse" label={t.faults} value={sum?.faults ?? 0} hint={t.faultsHint} />
      </div>

      <div className="tools" style={{ marginTop: '1rem' }}>
        <div className="mchips" role="group">
          {(['all', 'online', 'offline'] as Filter[]).map((f) => (
            <button key={f} type="button" className={`mchip${filter === f ? ' on' : ''}`} aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {f === 'all' ? t.all : f === 'online' ? t.online : t.offline}
            </button>
          ))}
        </div>
        <input type="search" value={q} placeholder={t.search} aria-label={t.search} onChange={(e) => setQ(e.target.value)} />
      </div>

      {error && !list ? (
        <p className="banner" role="alert">
          {t.loadFail} <button type="button" className="link" onClick={() => setTick((n) => n + 1)}>{t.retry}</button>
        </p>
      ) : !list ? (
        <div className="skel" aria-hidden="true"><i /><i /><i /></div>
      ) : shown.length === 0 ? (
        <div className="empty">
          <Icon name="devices" size={48} />
          <b>{list.length === 0 ? t.empty : t.noMatch}</b>
        </div>
      ) : (
        <div className="fd-grid">
          {shown.map((d) => (
            <article key={d.id} className={`fd-card${d.status === 'offline' ? ' off' : ''}`}>
              <div className="fd-top">
                <b>{d.name}</b>
                <span className={`fd-dot${d.status === 'online' ? ' on' : d.status === 'offline' ? ' bad' : d.status === 'draft' ? ' draft' : ''}`} aria-hidden="true" />
              </div>
              <div className="fd-row">
                {statusTag(d)}
                {d.status === 'online' && d.latencyMs !== null && <span className="tag2 ok" dir="ltr">{d.latencyMs} ms</span>}
              </div>
              <button type="button" className="xbtn teal mini" onClick={() => navigate(`/map?device=${d.id}`)}>
                <Icon name="map" size={14} />
                {t.onMap}
              </button>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}