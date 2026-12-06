import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { SessionUser } from './api';
import { listAreaOverview } from './areasOverviewApi';
import type { AreaOverview } from './areasOverviewApi';
import { listServerRows } from './serversOpsApi';
import { listClients } from './clientsApi';
import { listEvents } from './monitorApi';
import type { EventItem } from './monitorApi';
import { listDeviceRows } from './devicesTableApi';
import type { DeviceRow } from './devicesTableApi';
import StatTile from './StatTile';
import Icon from './Icons';
import { useLang } from './lang';
import { S } from './appText';
import { DT } from './devicesTableText';
import './monitor.css';
import './areas.css';
import './support.css';

const X = {
  en: {
    tOnline: 'Devices connected',
    tOffline: 'Devices not connected',
    tServers: 'Servers connected',
    tClients: 'Connected clients',
    tUnchecked: 'Not checked',
    tDrafts: 'Drafts',
    ofWord: 'of',
    clientsHint: 'on the hotspot now',
    events: 'Latest changes',
    noEvents: 'No changes yet. Press "Check all" in Devices to start.',
    areasDown: 'Areas with devices down',
    allGood: 'No area has devices down.',
    open: 'Open',
    mineDown: 'Devices down in your area',
    mineGood: 'All checked devices in your area are connected.',
  },
  ar: {
    tOnline: 'أجهزة متصلة',
    tOffline: 'أجهزة مقطوعة',
    tServers: 'سيرفرات متصلة',
    tClients: 'العملاء المتصلون',
    tUnchecked: 'لم تُفحص',
    tDrafts: 'مسودات',
    ofWord: 'من',
    clientsHint: 'على الهوتسبوت الآن',
    events: 'آخر التغيرات',
    noEvents: 'لا توجد تغيرات بعد. اضغط "فحص الكل" في الأجهزة للبدء.',
    areasDown: 'بلاد فيها أجهزة مقطوعة',
    allGood: 'لا توجد بلاد فيها أجهزة مقطوعة.',
    open: 'فتح',
    mineDown: 'الأجهزة المقطوعة في بلدك',
    mineGood: 'كل الأجهزة المفحوصة في بلدك متصلة.',
  },
} as const;

interface Counts {
  online: number;
  offline: number;
  unchecked: number;
  drafts: number;
}

const ZERO: Counts = { online: 0, offline: 0, unchecked: 0, drafts: 0 };

export default function HomePage({ user }: { user: SessionUser }) {
  const { lang } = useLang();
  const s = S[lang];
  const x = X[lang];
  const t = DT[lang];
  const admin = user.role === 'admin';

  const [counts, setCounts] = useState<Counts>(ZERO);
  const [areas, setAreas] = useState<AreaOverview[]>([]);
  const [servers, setServers] = useState<{ total: number; online: number }>({ total: 0, online: 0 });
  const [clients, setClients] = useState<number | null>(null);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [downList, setDownList] = useState<DeviceRow[]>([]);

  useEffect(() => {
    let off = false;
    const run = () => {
      if (document.visibilityState !== 'visible') return;
      if (admin) {
        listAreaOverview()
          .then((a) => {
            if (off) return;
            setAreas(a);
            setCounts({
              online: a.reduce((n, r) => n + r.online, 0),
              offline: a.reduce((n, r) => n + r.offline, 0),
              unchecked: a.reduce((n, r) => n + r.unchecked, 0),
              drafts: a.reduce((n, r) => n + r.draft, 0),
            });
          })
          .catch(() => undefined);
        listServerRows()
          .then((r) => {
            if (!off) setServers({ total: r.length, online: r.filter((x1) => x1.status === 'online').length });
          })
          .catch(() => undefined);
        listEvents({ sort: 'time', dir: 'desc', page: 1, pageSize: 6 })
          .then((r) => {
            if (!off) setEvents(r.items);
          })
          .catch(() => undefined);
      } else {
        const total = (status?: string) =>
          listDeviceRows({ status, sort: 'name', dir: 'asc', page: 1, pageSize: 1 }).then((r) => r.total);
        Promise.all([total('online'), total('offline'), total('unchecked'), total('draft')])
          .then(([online, offline, unchecked, drafts]) => {
            if (!off) setCounts({ online, offline, unchecked, drafts });
          })
          .catch(() => undefined);
        listDeviceRows({ status: 'offline', sort: 'name', dir: 'asc', page: 1, pageSize: 8 })
          .then((r) => {
            if (!off) setDownList(r.items);
          })
          .catch(() => undefined);
      }
    };
    run();
    const id = setInterval(run, 30_000);
    return () => {
      off = true;
      clearInterval(id);
    };
  }, [admin]);

  // Reading the routers is slower, so the client count has its own, slower cycle.
  useEffect(() => {
    if (!admin) return;
    let off = false;
    const run = () => {
      if (document.visibilityState !== 'visible') return;
      listClients()
        .then((r) => {
          if (!off) setClients(r.items.length);
        })
        .catch(() => undefined);
    };
    run();
    const id = setInterval(run, 60_000);
    return () => {
      off = true;
      clearInterval(id);
    };
  }, [admin]);

  const now = new Date();
  const h = now.getHours();
  const greet = h < 12 ? s.morning : h < 18 ? s.afternoon : s.evening;
  const date = now.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  const fmt = (iso: string) =>
    new Date(iso).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const areasDown = areas.filter((a) => a.offline > 0);

  return (
    <>
      <section className="hero">
        <span className="datechip">{date}</span>
        <h1>{greet}{lang === 'ar' ? '،' : ','} <bdi dir="ltr">{user.username}</bdi></h1>
        <p>{s.heroSub}</p>
      </section>

      <div className="tiles">
        <StatTile tone="ok" icon="online" label={x.tOnline} value={counts.online} />
        <StatTile tone="bad" icon="offline" label={x.tOffline} value={counts.offline} />
        {admin ? (
          <>
            <StatTile tone="plum" icon="server" label={x.tServers} value={servers.online} hint={`${x.ofWord} ${servers.total}`} />
            <StatTile tone="warn" icon="users" label={x.tClients} value={clients ?? 0} hint={clients === null ? '…' : x.clientsHint} />
          </>
        ) : (
          <>
            <StatTile tone="warn" icon="pulse" label={x.tUnchecked} value={counts.unchecked} />
            <StatTile tone="plum" icon="edit" label={x.tDrafts} value={counts.drafts} />
          </>
        )}
      </div>

      {admin ? (
        <>
          <section className="panel">
            <h3 className="section-title"><Icon name="history" size={20} />{x.events}</h3>
            {events.length === 0 ? (
              <p className="note">{x.noEvents}</p>
            ) : (
              <ul className="off-list">
                {events.map((e) => (
                  <li key={e.id}>
                    <span>
                      <b>{e.name}</b> <small className="sub-line">{e.areaName}</small>
                    </span>
                    <span className="st-row">
                      {e.status === 'online' ? <span className="tag2 ok">{t.stOnline}</span> : <span className="tag2 bad">{t.stOffline}</span>}
                      <small className="sub-line">{fmt(e.at)}</small>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="panel">
            <h3 className="section-title"><Icon name="offline" size={20} />{x.areasDown}</h3>
            {areasDown.length === 0 ? (
              <p className="note">{x.allGood}</p>
            ) : (
              <ul className="off-list">
                {areasDown.map((a) => (
                  <li key={a.id}>
                    <b>{a.name}</b>
                    <span className="st-row">
                      <span className="tag2 bad">{a.offline}</span>
                      <Link className="xbtn teal mini" to={`/areas/${a.id}`}>{x.open}</Link>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : (
        <section className="panel">
          <h3 className="section-title"><Icon name="offline" size={20} />{x.mineDown}</h3>
          {downList.length === 0 ? (
            <p className="note">{x.mineGood}</p>
          ) : (
            <ul className="off-list">
              {downList.map((d) => (
                <li key={d.id}>
                  <b>{d.name}</b>
                  <Link className="xbtn teal mini" to="/map">{t.colLocation}</Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  );
}