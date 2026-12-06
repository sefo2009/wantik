import { useEffect, useState, useSyncExternalStore } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import type { SessionUser } from './api';
import { useLang } from './lang';
import { Sprite } from './Graphics';
import AreasPage from './AreasPage';
import AreaDetail from './AreaDetail';
import ServersPage from './ServersPage';
import ServerNew from './ServerNew';
import ServerPage from './ServerPage';
import Devices from './Devices';
import DeviceNew from './DeviceNew';
import Groups from './Groups';
import MonitorLog from './MonitorLog';
import Clients from './Clients';
import MapPage from './MapPage';
import SupportPage from './SupportPage';
import DishesPage from './DishesPage';
import PackagesPage from './PackagesPage';
import BatchesPage from './BatchesPage';
import BatchNew from './BatchNew';
import PrintBatch from './PrintBatch';
import DesignsPage from './DesignsPage';
import DesignEditor from './DesignEditor';
import HomePage from './HomePage';
import { useAlerts } from './useAlerts';
import NotificationsPage from './NotificationsPage';
import TelegramPage from './TelegramPage';
import BackupsPage from './BackupsPage';
import HealthPage from './HealthPage';
import Footer from './Footer';
import Icon from './Icons';
import type { IconName } from './Icons';
import Sidebar from './Sidebar';
import Topbar from './Topbar';
import { titleKey } from './navConfig';
import { N } from './navText';
import { S } from './appText';

interface Props {
  user: SessionUser;
  onLogout: () => void;
}

const DESKTOP = '(min-width: 901px)';

function useDesktop(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(DESKTOP);
      m.addEventListener('change', cb);
      return () => m.removeEventListener('change', cb);
    },
    () => window.matchMedia(DESKTOP).matches,
    () => true,
  );
}

function readCollapsed(): boolean {
  try {
    return localStorage.getItem('wt-sidebar') === 'collapsed';
  } catch {
    return false;
  }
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
  const { t, lang } = useLang();
  const n = N[lang];
  const { pathname } = useLocation();
  const desktop = useDesktop();
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [drawer, setDrawer] = useState(false);
  const admin = user.role === 'admin';
  const field = admin || user.role === 'technician';
    const unread = useAlerts(user.role);
  const iconOnly = collapsed && desktop;
  const sidebarOpen = desktop ? !collapsed : drawer;

  const roleLabel =
    ({ admin: t.roleAdmin, technician: t.roleTechnician, viewer: t.roleViewer } as Record<string, string>)[user.role] ??
    user.role;
  const key = titleKey(pathname, user.role);
  const title = key ? n[key] : 'WANTIK';

  function toggleSidebar() {
    if (desktop) {
      const next = !collapsed;
      setCollapsed(next);
      try {
        localStorage.setItem('wt-sidebar', next ? 'collapsed' : 'open');
      } catch {
        /* storage unavailable */
      }
    } else {
      setDrawer((d) => !d);
    }
  }

  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawer(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [drawer]);

  return (
    <div className={`app${iconOnly ? ' collapsed' : ''}${drawer ? ' drawer-open' : ''}`}>
      <Sprite />
      <Sidebar user={user} roleLabel={roleLabel} collapsed={iconOnly} onNavigate={() => setDrawer(false)} />
      {drawer && <button type="button" className="sb-scrim" aria-label={n.closeMenu} tabIndex={-1} onClick={() => setDrawer(false)} />}
      <div className="app-main">
        <Topbar
          title={title}
          unread={unread}
          sidebarOpen={sidebarOpen}
          onToggleSidebar={toggleSidebar}
          onLogout={onLogout}
        />
        <main className="app-content">
          <Routes>
            <Route path="/" element={<HomePage user={user} />} />
            <Route path="/notifications" element={admin ? <NotificationsPage /> : <Navigate to={field ? '/support' : '/'} replace />} />
            <Route path="/devices" element={<Devices user={user} />} />
<Route path="/map" element={<MapPage user={user} />} />
            {field && <Route path="/support" element={<SupportPage user={user} />} />}
            {admin && <Route path="/devices/new" element={<DeviceNew user={user} />} />}
            {admin && <Route path="/devices/log" element={<MonitorLog />} />}
            {admin && <Route path="/groups" element={<Groups key="list" />} />}
            {admin && <Route path="/groups/new" element={<Groups key="new" startCreate />} />}
            {admin && <Route path="/clients" element={<Clients />} />}
            {admin && <Route path="/dishes" element={<Navigate to="/dishes/send" replace />} />}
            {admin && <Route path="/dishes/send" element={<DishesPage kind="send" />} />}
            {admin && <Route path="/dishes/receive" element={<DishesPage kind="receive" />} />}
            {admin && <Route path="/cards" element={<Navigate to="/cards/batches" replace />} />}
            {admin && <Route path="/cards/batches" element={<Soon icon="ticket" />} />}{admin && <Route path="/cards/batches" element={<BatchesPage />} />}
{admin && <Route path="/cards/batches/new" element={<BatchNew />} />}
            {admin && <Route path="/cards/batches/:id/print" element={<PrintBatch />} />}
            {admin && <Route path="/cards/packages" element={<PackagesPage />} />}
            {admin && <Route path="/cards/designs" element={<DesignsPage />} />}
            {admin && <Route path="/cards/designs/new" element={<DesignEditor />} />}
            {admin && <Route path="/cards/designs/:id" element={<DesignEditor />} />}
            {admin && <Route path="/servers" element={<ServersPage />} />}
            {admin && <Route path="/servers/new" element={<ServerNew />} />}
            {admin && <Route path="/servers/backup" element={<BackupsPage />} />}
                        {admin && <Route path="/servers/:id" element={<ServerPage />} />}
            {admin && <Route path="/areas" element={<AreasPage />} />}
            {admin && <Route path="/areas/:id" element={<AreaDetail user={user} />} />}
            {admin && <Route path="/settings" element={<Navigate to="/settings/profile" replace />} />}
            {admin && <Route path="/settings/profile" element={<Soon icon="user" />} />}
            {admin && <Route path="/settings/password" element={<Soon icon="key" />} />}
                        {admin && <Route path="/settings/telegram" element={<TelegramPage />} />}
                                    {admin && <Route path="/settings/health" element={<HealthPage />} />}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <Footer />
        </main>
      </div>
    </div>
  );
}