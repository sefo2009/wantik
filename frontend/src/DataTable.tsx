import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import Icon from './Icons';
import type { IconName } from './Icons';
import './table.css';

export type SortDir = 'asc' | 'desc';

export interface Col<T> {
  key: string;
  label: string;
  sortable?: boolean;
  cell: (row: T) => ReactNode;
}

export interface MenuItem {
  label: string;
  icon: IconName;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
}

interface Labels {
  ops: string;
  select: string;
  selectPage: string;
  sort: string;
}

interface Props<T> {
  columns: Col<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  sortKey: string;
  sortDir: SortDir;
  onSort: (key: string) => void;
  selected?: Set<string>;
  onToggle?: (id: string) => void;
  onTogglePage?: () => void;
  menu?: (row: T) => MenuItem[];
  labels: Labels;
}

export function RowMenu({ label, items }: { label: string; items: MenuItem[] }) {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!pos) return;
    const close = () => setPos(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    const onDown = (e: MouseEvent) => {
      if (!(e.target as Element).closest('.rm-pop, .rm-btn')) close();
    };
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
    };
  }, [pos]);

  function toggle() {
    if (pos) {
      setPos(null);
      return;
    }
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    const rtl = document.documentElement.dir === 'rtl';
    const left = rtl ? r.right - 200 : r.left;
    setPos({ top: r.bottom + 6, left: Math.max(8, Math.min(left, window.innerWidth - 208)) });
  }

  return (
    <>
      <button ref={btn} type="button" className="rm-btn" aria-haspopup="menu" aria-expanded={pos !== null} aria-label={label} onClick={toggle}>
        <Icon name="wrench" size={16} />
        <Icon name="chevron" size={14} />
      </button>
      {pos && (
        <div className="rm-pop" role="menu" style={{ top: pos.top, left: pos.left }}>
          {items.map((it) => (
            <button
              key={it.label}
              type="button"
              role="menuitem"
              className={`rm-item${it.danger ? ' danger' : ''}`}
              disabled={it.disabled}
              onClick={() => {
                setPos(null);
                it.onClick();
              }}
            >
              <Icon name={it.icon} size={16} />
              {it.label}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

export function ColumnMenu({
  label,
  columns,
  visible,
  onChange,
}: {
  label: string;
  columns: Array<{ key: string; label: string }>;
  visible: Set<string>;
  onChange: (next: Set<string>) => void;
}) {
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

  function flip(key: string) {
    const next = new Set(visible);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    onChange(next);
  }

  return (
    <div className="col-wrap" ref={ref}>
      <button type="button" className="xbtn ghost" aria-haspopup="true" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Icon name="columns" size={16} />
        {label}
      </button>
      {open && (
        <div className="col-pop">
          {columns.map((c) => (
            <label key={c.key}>
              <input type="checkbox" checked={visible.has(c.key)} onChange={() => flip(c.key)} />
              {c.label}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

export function Pager({
  page,
  pageSize,
  total,
  onPage,
  text,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (p: number) => void;
  text: { showing: string; to: string; ofTotal: string; results: string; prev: string; next: string };
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const start = Math.max(1, Math.min(page - 2, pages - 4));
  const end = Math.min(pages, start + 4);
  const numbers: number[] = [];
  for (let p = start; p <= end; p++) numbers.push(p);

  return (
    <div className="pg">
      <span>{text.showing} {from} {text.to} {to} {text.ofTotal} {total} {text.results}</span>
      {pages > 1 && (
        <div className="pgs">
          <button type="button" className="pgb prev" aria-label={text.prev} disabled={page <= 1} onClick={() => onPage(page - 1)}>
            <Icon name="chevron" size={16} />
          </button>
          {numbers.map((p) => (
            <button key={p} type="button" className={`pgb${p === page ? ' on' : ''}`} aria-current={p === page ? 'page' : undefined} onClick={() => onPage(p)}>
              {p}
            </button>
          ))}
          <button type="button" className="pgb next" aria-label={text.next} disabled={page >= pages} onClick={() => onPage(page + 1)}>
            <Icon name="chevron" size={16} />
          </button>
        </div>
      )}
    </div>
  );
}

export default function DataTable<T>({
  columns,
  rows,
  rowKey,
  sortKey,
  sortDir,
  onSort,
  selected,
  onToggle,
  onTogglePage,
  menu,
  labels,
}: Props<T>) {
  const sel = selected;
  const selectable = sel !== undefined && onToggle !== undefined && onTogglePage !== undefined;
  const pageAll = sel !== undefined && rows.length > 0 && rows.every((r) => sel.has(rowKey(r)));
  const pageSome = sel !== undefined && rows.some((r) => sel.has(rowKey(r)));

  return (
    <div className="dtx-wrap">
      <table className="dtx">
        <thead>
          <tr>
            {selectable && (
              <th className="c-sel">
                <input
                  type="checkbox"
                  aria-label={labels.selectPage}
                  checked={pageAll}
                  ref={(el) => {
                    if (el) el.indeterminate = pageSome && !pageAll;
                  }}
                  onChange={onTogglePage}
                />
              </th>
            )}
            {menu && <th>{labels.ops}</th>}
            {columns.map((c) => {
              const active = c.key === sortKey;
              return (
                <th key={c.key} aria-sort={c.sortable ? (active ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none') : undefined}>
                  {c.sortable ? (
                    <button type="button" className="th-sort" data-active={active ? sortDir : undefined} aria-label={`${labels.sort}: ${c.label}`} onClick={() => onSort(c.key)}>
                      {c.label}
                      <span className="arrows" aria-hidden="true">
                        <span className="a-up"><Icon name="arrowUp" size={12} /></span>
                        <span className="a-dn"><Icon name="arrowDown" size={12} /></span>
                      </span>
                    </button>
                  ) : (
                    c.label
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const id = rowKey(r);
            const on = sel?.has(id) ?? false;
            return (
              <tr key={id} className={on ? 'is-sel' : undefined}>
                {selectable && (
                  <td className="c-sel" data-label={labels.select}>
                    <input type="checkbox" aria-label={labels.select} checked={on} onChange={() => onToggle(id)} />
                  </td>
                )}
                {menu && (
                  <td data-label={labels.ops}>
                    <RowMenu label={labels.ops} items={menu(r)} />
                  </td>
                )}
                {columns.map((c) => (
                  <td key={c.key} data-label={c.label}>{c.cell(r)}</td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}