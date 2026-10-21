import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import type { SessionUser } from './api';
import { useLang } from './lang';
import { ThemeToggle } from './theme';
import { Sprite } from './Graphics';

interface Props {
  user: SessionUser;
  onLogout: () => void;
}

function Placeholder({ title }: { title: string }) {
  const { t } = useLang();
  return (
    <section className="panel">
      <h3>{title}</h3>
      <p>{t.soon}</p>
    </section>
  );
}

function Home() {
  const { t } = useLang();
  return (
    <div className="tiles">
      <div className="tile">{t.homeOnline}<b>—</b></div>
      <div className="tile">{t.homeOffline}<b>—</b></div>
      <div className="tile">{t.homeClients}<b>—</b></div>
    </div>
  );
}

export default function Dashboard({ user, onLogout }: Props) {
  const { t, toggle } = useLang();
  const admin = user.role === 'admin';
  const roleLabel =
    ({ admin: t.roleAdmin, technician: t.roleTechnician, viewer: t.roleViewer } as Record<string, string>)[user.role] ??
    user.role;

  const items = [
    { to: '/', label: t.navHome, end: true },
    { to: '/map', label: t.navMap, end: false },
    { to: '/devices', label: t.navDevices, end: false },
    ...(admin ? [{ to: '/areas', label: t.navAreas, end: false }] : []),
  ];

  return (
    <div className="shell">
      <Sprite />
      <aside className="side">
        <svg className="wm" viewBox="0 0 694 110" role="img" aria-label="WANTIK"><use href="#wm" /></svg>
        <nav className="nav">
          {items.map((i) => (
            <NavLink key={i.to} to={i.to} end={i.end}>{i.label}</NavLink>
          ))}
        </nav>
      </aside>
      <div className="content">
        <header className="top">
          <h2>WANTIK</h2>
          <div className="who">
            <span dir="ltr"><b>{user.username}</b> · {roleLabel}</span>
            <ThemeToggle />
            <button className="pill" type="button" onClick={toggle}>{t.other}</button>
            <button className="pill" type="button" onClick={onLogout}>{t.logout}</button>
          </div>
        </header>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/map" element={<Placeholder title={t.navMap} />} />
          <Route path="/devices" element={<Placeholder title={t.navDevices} />} />
          {admin && <Route path="/areas" element={<Placeholder title={t.navAreas} />} />}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </div>
  );
}