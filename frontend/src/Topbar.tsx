import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLang } from './lang';
import { useTheme } from './theme';
import Icon from './Icons';
import { N } from './navText';

function Bell({ unread }: { unread: number }) {
  const { lang } = useLang();
  const n = N[lang];
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="tb-wrap" ref={ref}>
      <button
        type="button"
        className="tb-btn"
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={unread > 0 ? `${n.bell} (${unread})` : n.bell}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="bell" />
        {unread > 0 && <span className="tb-badge" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}
      </button>
      {open && (
        <div className="tb-pop" role="region" aria-label={n.bell}>
          <b>{n.bell}</b>
          <div className="tb-empty">
            <Icon name="bell" size={28} />
            <p>{unread > 0 ? `${unread} ${lang === 'ar' ? 'رسالة دعم غير مقروءة' : 'unread support messages'}` : n.noNotifTitle}</p>
            <small>{n.noNotifBody}</small>
          </div>
          <Link className="link"to="/support" onClick={() => setOpen(false)}>{n.viewAll}</Link>
        </div>
      )}
    </div>
  );
}

interface Props {
  title: string;
  unread: number;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  onLogout: () => void;
}

export default function Topbar({ title, unread, sidebarOpen, onToggleSidebar, onLogout }: Props) {
  const { lang, t, toggle } = useLang();
  const n = N[lang];
  const { theme, toggle: toggleTheme } = useTheme();
  const [full, setFull] = useState(false);
  const dark = theme === 'dark';

  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);

  async function toggleFull() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      /* the browser refused full screen; nothing to do */
    }
  }

  return (
    <header className="tb">
      <button
        type="button"
        className="tb-btn"
        aria-label={sidebarOpen ? n.collapseMenu : n.expandMenu}
        aria-expanded={sidebarOpen}
        aria-controls="sidebar"
        onClick={onToggleSidebar}
      >
        <Icon name="menu" />
      </button>
      <h2 className="tb-title">{title}</h2>
      <div className="tb-actions">
        <Bell unread={unread} />
        {document.fullscreenEnabled && (
          <button
            type="button"
            className="tb-btn"
            aria-label={full ? n.exitFullscreen : n.fullscreen}
            aria-pressed={full}
            onClick={() => void toggleFull()}
          >
            <Icon name={full ? 'shrink' : 'expand'} />
          </button>
        )}
        <button type="button" className="tb-btn" onClick={toggle}>
          <Icon name="globe" size={18} />
          <span className="tb-txt">{t.other}</span>
        </button>
        <button
          type="button"
          className="tb-btn"
          aria-label={dark ? n.lightMode : n.darkMode}
          aria-pressed={dark}
          onClick={toggleTheme}
        >
          <Icon name={dark ? 'sun' : 'moon'} />
        </button>
        <button type="button" className="tb-btn" onClick={onLogout}>
          <Icon name="logout" size={18} />
          <span className="tb-txt">{t.logout}</span>
        </button>
      </div>
    </header>
  );
}