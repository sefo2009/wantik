import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import type { SessionUser } from './api';
import { useLang } from './lang';
import { ThemeToggle } from './theme';
import { Sprite } from './Graphics';
import Areas from './Areas';
import Servers from './Servers';
import Footer from './Footer';
import Icon from './Icons';
import type { IconName } from './Icons';
import { S } from './appText';
import { SV } from './serversText';

interface Props {
  user: SessionUser;
  onLogout: () => void;
}

function Tile({ tone, icon, label, hint }: { tone: string; icon: IconName; label: string; hint: string }) {
  return (
    <div className="tile">
      <span className={`tbadge tone-${tone}`}><Icon name={icon} size={24} /></span>
      <div>
        <small>{label}</small>
        <b>—</b>
        <em>{hint}</em>
      </div>
    </div>
  );
}

function Home({ username }: { username: string }) {
  const { lang } = useLang();
  const s = S[lang];
  const now = new Date();
  const h = now.getHours();
  const greet = h < 12 ? s.morning : h < 18 ? s.afternoon : s.evening;
  const date = now.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  return (
    <>
      <section className="hero">
        <span className="datechip">{date}</span>
        <h1>{greet}{lang === 'ar' ? '،' : ','} <bdi dir="ltr">{username}</bdi></h1>
        <p>{s.heroSub}</p>
      </section>
      <div className="tiles">
        <Tile tone="ok" icon="online" label={s.tileOnline} hint={s.noData} />
        <Tile tone="bad" icon="offline" label={s.tileOffline} hint={s.noData} />
        <Tile tone="warn" icon="users" label={s.tileClients} hint={s.noData} />
        <Tile tone="plum" icon="ticket" label={s.tileCards} hint={s.noData} />
      </div>
      <section className="panel empty">
        <span className="tbadge tone-ok"><Icon name="devices" size={28} /></span>
        <b>{s.emptyTitle}</b>
        <p>{s.emptyBody}</p>
      </section>
    </>
  );
}

function Soon({ icon }: { icon: IconName }) {
  const { lang } = useLang();
  const s = S[lang];
  return (
    <section className="panel empty">
      <span className="tbadge tone-warn"><Icon name={icon} size={28} /></span>
      <b>{s.soonTitle}</b>
      <p>{s.soonBody}</p>
    </section>
  );
}

export default function Dashboard({ user, onLogout }: Props) {
  const { t, lang, toggle } = useLang();
  const { pathname } = useLocation();
  const admin = user.role === 'admin';
  const roleLabel =
    ({ admin: t.roleAdmin, technician: t.roleTechnician, viewer: t.roleViewer } as Record<string, string>)[user.role] ??
    user.role;

  const items: Array<{ to: string; label: string; icon: IconName; end: boolean }> = [
    { to: '/', label: t.navHome, icon: 'home', end: true },
    { to: '/map', label: t.navMap, icon: 'map', end: false },
    { to: '/devices', label: t.navDevices, icon: 'devices', end: false },
    ...(admin
      ? [
          { to: '/servers', label: SV[lang].nav, icon: 'server' as IconName, end: false },
          { to: '/areas', label: t.navAreas, icon: 'areas' as IconName, end: false },
        ]
      : []),
  ];
  const current = items.find((i) => (i.end ? pathname === i.to : pathname.startsWith(i.to)));

  return (
    <div className="shell">
      <Sprite />
      <aside className="side">
        <svg className="wm" viewBox="0 0 694 110" role="img" aria-label="WANTIK"><use href="#wm" /></svg>
        <nav className="nav">
          {items.map((i) => (
            <NavLink key={i.to} to={i.to} end={i.end}>
              <Icon name={i.icon} />
              <span>{i.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="usercard">
          <span className="avatar" aria-hidden="true">{[...user.username][0]?.toUpperCase() ?? '?'}</span>
          <div>
            <b dir="ltr">{user.username}</b>
            <small>{roleLabel}</small>
          </div>
        </div>
      </aside>
      <div className="content">
        <header className="top">
          <h2>{current?.label ?? 'WANTIK'}</h2>
          <div className="who">
            <ThemeToggle />
            <button className="pill" type="button" onClick={toggle}><Icon name="globe" />{t.other}</button>
            <button className="pill" type="button" onClick={onLogout}><Icon name="logout" />{t.logout}</button>
          </div>
        </header>
        <Routes>
          <Route path="/" element={<Home username={user.username} />} />
          <Route path="/map" element={<Soon icon="map" />} />
          <Route path="/devices" element={<Soon icon="devices" />} />
          {admin && <Route path="/servers" element={<Servers />} />}
          {admin && <Route path="/areas" element={<Areas />} />}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <Footer />
      </div>
    </div>
  );
}