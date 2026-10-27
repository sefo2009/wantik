import { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import type { SessionUser } from './api';
import { useLang } from './lang';
import Icon from './Icons';
import { visibleNav } from './navConfig';
import type { NavItem } from './navConfig';
import { N } from './navText';

interface Props {
  user: SessionUser;
  roleLabel: string;
  collapsed: boolean;
  onNavigate: () => void;
}

const linkClass = ({ isActive }: { isActive: boolean }) => `sb-link${isActive ? ' active' : ''}`;

export default function Sidebar({ user, roleLabel, collapsed, onNavigate }: Props) {
  const { lang } = useLang();
  const n = N[lang];
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const items = visibleNav(user.role);

  const inGroup = (i: NavItem) => pathname === i.to || pathname.startsWith(`${i.to}/`);
  const isOpen = (i: NavItem) => open[i.to] ?? inGroup(i);

  function clickGroup(i: NavItem) {
    if (collapsed) {
      navigate(i.to);
      onNavigate();
      return;
    }
    setOpen((o) => ({ ...o, [i.to]: !isOpen(i) }));
  }

  return (
    <aside className="sb" id="sidebar">
      <div className="sb-brand">
        <svg className="wm" viewBox="0 0 694 110" role="img" aria-label="WANTIK"><use href="#wm" /></svg>
        <svg className="sb-mark" viewBox="0 0 120 120" fill="none" stroke="currentColor" strokeLinecap="round" aria-hidden="true">
          <circle cx="60" cy="60" r="52" strokeWidth="7" />
          <path d="M40 48a10 10 0 0 1 0 24" strokeWidth="8" />
          <path d="M52 40a22 22 0 0 1 0 40M64 32a34 34 0 0 1 0 56M76 24a46 46 0 0 1 0 72" strokeWidth="8" />
        </svg>
      </div>

      <nav aria-label={n.mainNav}>
        <ul className="sb-nav">
          {items.map((i) => {
            const kids = i.children ?? [];
            const label = n[i.label];

            if (kids.length <= 1) {
              return (
                <li key={i.to}>
                  <NavLink
                    to={i.to}
                    end={i.end}
                    className={linkClass}
                    aria-label={label}
                    title={collapsed ? label : undefined}
                    onClick={onNavigate}
                  >
                    <Icon name={i.icon} />
                    <span className="lbl">{label}</span>
                  </NavLink>
                </li>
              );
            }

            const expanded = isOpen(i) && !collapsed;
            const subId = `sub-${i.label}`;
            return (
              <li key={i.to}>
                <button
                  type="button"
                  className={`sb-link${inGroup(i) ? ' grp-active' : ''}`}
                  aria-expanded={expanded}
                  aria-controls={expanded ? subId : undefined}
                  aria-label={label}
                  title={collapsed ? label : undefined}
                  onClick={() => clickGroup(i)}
                >
                  <Icon name={i.icon} />
                  <span className="lbl">{label}</span>
                  <span className="sb-chev"><Icon name="chevron" size={16} /></span>
                </button>
                {expanded && (
                  <ul className="sb-sub" id={subId}>
                    {kids.map((c) => (
                      <li key={c.to}>
                        <NavLink to={c.to} end className={linkClass} onClick={onNavigate}>
                          <Icon name={c.icon} size={17} />
                          <span className="lbl">{n[c.label]}</span>
                        </NavLink>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="usercard">
        <span className="avatar" aria-hidden="true">{[...user.username][0]?.toUpperCase() ?? '?'}</span>
        <div>
          <b dir="ltr">{user.username}</b>
          <small>{roleLabel}</small>
        </div>
      </div>
    </aside>
  );
}