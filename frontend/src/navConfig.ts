import type { IconName } from './Icons';
import type { NavText } from './navText';

export type Role = 'admin' | 'technician' | 'viewer';

const ALL: Role[] = ['admin', 'technician', 'viewer'];
const ADMIN: Role[] = ['admin'];
const FIELD: Role[] = ['admin', 'technician'];

export interface NavLeaf {
  to: string;
  label: keyof NavText;
  icon: IconName;
  roles: Role[];
}

export interface NavItem {
  to: string;
  label: keyof NavText;
  icon: IconName;
  roles: Role[];
  end?: boolean;
  children?: NavLeaf[];
}

export const NAV: NavItem[] = [
  { to: '/', label: 'home', icon: 'home', roles: ALL, end: true },
  { to: '/notifications', label: 'notifications', icon: 'bell', roles: ALL },
  { to: '/support', label: 'support', icon: 'chat', roles: FIELD },
    {
    to: '/cards',
    label: 'cards',
    icon: 'ticket',
    roles: ADMIN,
    children: [
      { to: '/cards/batches', label: 'cardsBatches', icon: 'list', roles: ADMIN },
      { to: '/cards/batches/new', label: 'cardsNewBatch', icon: 'plus', roles: ADMIN },
      { to: '/cards/packages', label: 'cardsPackages', icon: 'bolt', roles: ADMIN },
      { to: '/cards/designs', label: 'cardsDesigns', icon: 'palette', roles: ADMIN },
      { to: '/cards/designs/new', label: 'cardsNewDesign', icon: 'plus', roles: ADMIN },
    ],
  },
  {
    to: '/devices',
    label: 'devices',
    icon: 'devices',
    roles: ALL,
    children: [
      { to: '/devices/new', label: 'devicesAdd', icon: 'plus', roles: ADMIN },
      { to: '/devices/log', label: 'devicesLog', icon: 'history', roles: ADMIN },
      { to: '/devices', label: 'devicesAll', icon: 'list', roles: ALL },
    ],
  },
  {
    to: '/groups',
    label: 'groups',
    icon: 'tag',
    roles: ADMIN,
    children: [
      { to: '/groups/new', label: 'groupsAdd', icon: 'plus', roles: ADMIN },
      { to: '/groups', label: 'groupsAll', icon: 'list', roles: ADMIN },
    ],
  },
  { to: '/map', label: 'map', icon: 'map', roles: ALL },
  { to: '/clients', label: 'clients', icon: 'users', roles: ADMIN },
  {
    to: '/dishes',
    label: 'dishes',
    icon: 'dish',
    roles: ADMIN,
    children: [
      { to: '/dishes/send', label: 'dishesSend', icon: 'upload', roles: ADMIN },
      { to: '/dishes/receive', label: 'dishesReceive', icon: 'download', roles: ADMIN },
    ],
  },
  {
    to: '/servers',
    label: 'servers',
    icon: 'server',
    roles: ADMIN,
    children: [
      { to: '/servers/new', label: 'serversAdd', icon: 'plus', roles: ADMIN },
      { to: '/servers', label: 'serversAll', icon: 'list', roles: ADMIN },
      { to: '/servers/backup', label: 'serversBackup', icon: 'backup', roles: ADMIN },
    ],
  },
  { to: '/areas', label: 'areas', icon: 'areas', roles: ADMIN },
  {
    to: '/settings',
    label: 'settings',
    icon: 'sliders',
    roles: ADMIN,
    children: [
      { to: '/settings/profile', label: 'settingsProfile', icon: 'user', roles: ADMIN },
      { to: '/settings/password', label: 'settingsPassword', icon: 'key', roles: ADMIN },
            { to: '/settings/telegram', label: 'settingsTelegram', icon: 'send', roles: ADMIN },
                  { to: '/settings/health', label: 'settingsHealth', icon: 'pulse', roles: ADMIN },
    ],
  },
];

export function visibleNav(role: string): NavItem[] {
  const r = role as Role;
  return NAV.filter((i) => i.roles.includes(r)).map((i) => ({
    ...i,
    children: i.children?.filter((c) => c.roles.includes(r)),
  }));
}

export function titleKey(pathname: string, role: string): keyof NavText | null {
  const items = visibleNav(role);
  for (const i of items) {
    const kids = i.children ?? [];
    if (kids.length > 1) {
      const hit = kids.find((c) => c.to === pathname);
      if (hit) return hit.label;
    }
  }
  const byLength = [...items].sort((a, b) => b.to.length - a.to.length);
  const found = byLength.find((i) =>
    i.end ? pathname === i.to : pathname === i.to || pathname.startsWith(`${i.to}/`),
  );
  return found ? found.label : null;
}