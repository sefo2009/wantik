import { useCallback, useEffect, useId, useState } from 'react';
import type { ChangeEvent, FormEvent, ReactNode } from 'react';
import { ApiError, listAreas } from './api';
import type { Area } from './api';
import { createDish, deleteDish, listDishes, updateDish } from './dishesApi';
import type { Dish, DishInput, DishKind } from './dishesApi';
import ConfirmDialog from './ConfirmDialog';
import Modal from './Modal';
import StatTile from './StatTile';
import Icon from './Icons';
import DataTable from './DataTable';
import type { Col, MenuItem } from './DataTable';
import { useClientTable } from './useClientTable';
import { useLang } from './lang';
import { DS } from './dishesText';
import type { DishesText } from './dishesText';
import { DT } from './devicesTableText';
import './monitor.css';

type Dialog = { kind: 'form'; dish: Dish | null } | { kind: 'delete'; dish: Dish };

const toNum = (s: string): number | null => {
  const t = s.trim().replace(',', '.');
  return t === '' ? null : Number(t);
};

const usagePct = (d: Dish): number | null =>
  d.packageGb && d.packageGb > 0 ? Math.min(100, Math.round((d.usedGb / d.packageGb) * 100)) : null;

function dishError(err: unknown, x: DishesText): { name?: string; form?: string } {
  if (err instanceof ApiError) {
    if (err.code === 'DISH_NAME_TAKEN') return { name: x.nameTaken };
    if (err.code === 'DATE_INVALID') return { form: x.errDate };
    if (err.status === 400) return { form: x.badInput };
    if (err.status === 403) return { form: x.forbidden };
    if (err.status === 422) return { form: x.invalidRef };
    if (err.status === 0) return { form: x.network };
  }
  return { form: x.generic };
}

function FormDialog({
  x,
  kind,
  dish,
  areas,
  onClose,
  onSaved,
}: {
  x: DishesText;
  kind: DishKind;
  dish: Dish | null;
  areas: Area[];
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const id = useId();
  const [f, setF] = useState({
    name: dish?.name ?? '',
    account: dish?.accountName ?? '',
    line: dish?.lineNumber ?? '',
    pkg: dish?.packageGb != null ? String(dish.packageGb) : '',
    used: dish ? String(dish.usedGb) : '0',
    renewal: dish?.renewalDate ?? '',
    areaId: dish?.areaId ?? '',
    notes: dish?.notes ?? '',
  });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [form, setForm] = useState('');
  const [saving, setSaving] = useState(false);

  const on = (k: keyof typeof f) => (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF((p) => ({ ...p, [k]: e.target.value }));

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    const e: Record<string, string> = {};
    const pkg = toNum(f.pkg);
    const used = toNum(f.used) ?? 0;
    if (f.name.trim().length < 2) e.name = x.errName;
    if (pkg !== null && (!Number.isFinite(pkg) || pkg < 0)) e.pkg = x.errNumber;
    if (!Number.isFinite(used) || used < 0) e.used = x.errNumber;
    if (f.renewal && !/^\d{4}-\d{2}-\d{2}$/.test(f.renewal)) e.renewal = x.errDate;
    setErrs(e);
    setForm('');
    if (Object.keys(e).length > 0) return;

    const body: DishInput = {
      kind,
      name: f.name.trim(),
      areaId: f.areaId || null,
      accountName: f.account.trim() || null,
      lineNumber: f.line.trim() || null,
      packageGb: pkg,
      usedGb: used,
      renewalDate: f.renewal || null,
      notes: f.notes.trim() || null,
    };
    setSaving(true);
    try {
      if (dish) await updateDish(dish.id, body);
      else await createDish(body);
      onSaved(dish ? x.updated : x.created);
    } catch (err) {
      const r = dishError(err, x);
      if (r.name) setErrs({ name: r.name });
      else setForm(r.form ?? x.generic);
      setSaving(false);
    }
  }

  return (
    <Modal title={dish ? x.editTitle : x.createTitle} closeLabel={x.close} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="mdl-body">
          <div className={`f${errs.name ? ' bad' : ''}`}>
            <label htmlFor={`${id}n`}>{x.fName}</label>
            <input id={`${id}n`} value={f.name} maxLength={120} autoFocus onChange={on('name')} aria-invalid={!!errs.name} />
            <p className="hint">{x.fNameHint}</p>
            {errs.name && <p className="err" role="alert">{errs.name}</p>}
          </div>
          <div className="grid2">
            <div className="f">
              <label htmlFor={`${id}a`}>{x.fAccount}</label>
              <input id={`${id}a`} dir="ltr" maxLength={120} value={f.account} onChange={on('account')} />
            </div>
            <div className="f">
              <label htmlFor={`${id}l`}>{x.fLine}</label>
              <input id={`${id}l`} dir="ltr" maxLength={40} value={f.line} onChange={on('line')} />
            </div>
          </div>
          <div className="grid2">
            <div className={`f${errs.pkg ? ' bad' : ''}`}>
              <label htmlFor={`${id}p`}>{x.fPackage}</label>
              <input id={`${id}p`} dir="ltr" inputMode="decimal" value={f.pkg} onChange={on('pkg')} aria-invalid={!!errs.pkg} />
              {errs.pkg && <p className="err" role="alert">{errs.pkg}</p>}
            </div>
            <div className={`f${errs.used ? ' bad' : ''}`}>
              <label htmlFor={`${id}u`}>{x.fUsed}</label>
              <input id={`${id}u`} dir="ltr" inputMode="decimal" value={f.used} onChange={on('used')} aria-invalid={!!errs.used} />
              {errs.used && <p className="err" role="alert">{errs.used}</p>}
            </div>
          </div>
          <div className="grid2">
            <div className={`f${errs.renewal ? ' bad' : ''}`}>
              <label htmlFor={`${id}r`}>{x.fRenewal}</label>
              <input id={`${id}r`} type="date" dir="ltr" value={f.renewal} onChange={on('renewal')} aria-invalid={!!errs.renewal} />
              {errs.renewal && <p className="err" role="alert">{errs.renewal}</p>}
            </div>
            <div className="f">
              <label htmlFor={`${id}ar`}>{x.fArea}</label>
              <select id={`${id}ar`} value={f.areaId} onChange={on('areaId')}>
                <option value="">{x.none}</option>
                {areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </div>
          </div>
          <div className="f">
            <label htmlFor={`${id}nt`}>{x.fNotes}</label>
            <input id={`${id}nt`} maxLength={1000} value={f.notes} onChange={on('notes')} />
          </div>
          {form && <p className="banner" role="alert">{form}</p>}
        </div>
        <div className="mdl-foot">
          <button type="button" className="cta-ghost" onClick={onClose}>{x.cancel}</button>
          <button type="submit" className="cta" disabled={saving}>
            {dish ? (saving ? x.saving : x.save) : saving ? x.creating : x.create}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function DishesPage({ kind }: { kind: DishKind }) {
  const { lang } = useLang();
  const x = DS[lang];
  const t = DT[lang];
  const [rows, setRows] = useState<Dish[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const [d, a] = await Promise.all([listDishes(kind), listAreas()]);
      setRows(d);
      setAreas(a.filter((i) => i.isActive));
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [kind]);

  useEffect(() => {
    setRows([]);
    setNotice('');
    void load();
  }, [load]);

  const table = useClientTable<Dish>(
    rows,
    {
      name: (r) => r.name,
      line: (r) => r.accountName ?? r.lineNumber,
      pkg: (r) => r.packageGb,
      usage: (r) => usagePct(r),
      remaining: (r) => (r.packageGb === null ? null : r.packageGb - r.usedGb),
      renewal: (r) => r.renewalDate,
      area: (r) => r.areaName,
    },
    'name',
  );

  const soon = rows.filter((r) => r.daysLeft !== null && r.daysLeft >= 0 && r.daysLeft <= 7).length;
  const expired = rows.filter((r) => r.daysLeft !== null && r.daysLeft < 0).length;
  const full = rows.filter((r) => (usagePct(r) ?? 0) >= 90).length;

  const gb = (n: number): string => `${Number(n.toFixed(2))} ${x.gb}`;

  const renewalCell = (r: Dish): ReactNode => {
    if (!r.renewalDate || r.daysLeft === null) return '—';
    const tag =
      r.daysLeft < 0 ? (
        <span className="tag2 bad">{x.expired}</span>
      ) : r.daysLeft === 0 ? (
        <span className="tag2 warn">{x.today}</span>
      ) : r.daysLeft <= 7 ? (
        <span className="tag2 warn">{r.daysLeft} {r.daysLeft === 1 ? x.day : x.daysLeft}</span>
      ) : (
        <span className="tag2 ok">{r.daysLeft} {x.daysLeft}</span>
      );
    return (
      <div className="st-col">
        <span dir="ltr">{r.renewalDate}</span>
        {tag}
      </div>
    );
  };

  const columns: Col<Dish>[] = [
    {
      key: 'name',
      label: x.cName,
      sortable: true,
      cell: (r) => (
        <div className="cell-main">
          <span className="av" aria-hidden="true"><Icon name="dish" size={18} /></span>
          <b>{r.name}</b>
        </div>
      ),
    },
    {
      key: 'line',
      label: x.cLine,
      sortable: true,
      cell: (r) =>
        r.accountName || r.lineNumber ? (
          <div className="st-col">
            {r.accountName && <span dir="ltr">{r.accountName}</span>}
            {r.lineNumber && <code className="chip" dir="ltr">{r.lineNumber}</code>}
          </div>
        ) : (
          '—'
        ),
    },
    { key: 'pkg', label: x.cPackage, sortable: true, cell: (r) => (r.packageGb === null ? x.unlimited : gb(r.packageGb)) },
    {
      key: 'usage',
      label: x.cUsage,
      sortable: true,
      cell: (r) => {
        const pct = usagePct(r);
        return (
          <div className="ratio">
            {pct !== null && <div className="bar"><i style={{ width: `${pct}%`, background: pct >= 90 ? 'linear-gradient(90deg,#e5566f,#bf3553)' : undefined }} /></div>}
            <small>{gb(r.usedGb)}{pct !== null ? ` · ${pct}%` : ''}</small>
          </div>
        );
      },
    },
    {
      key: 'remaining',
      label: x.cRemaining,
      sortable: true,
      cell: (r) => (r.packageGb === null ? '—' : <b dir="ltr">{gb(Math.max(0, r.packageGb - r.usedGb))}</b>),
    },
    { key: 'renewal', label: x.cRenewal, sortable: true, cell: renewalCell },
    { key: 'area', label: x.cArea, sortable: true, cell: (r) => (r.areaName ? <span className="tag2 srv">{r.areaName}</span> : '—') },
  ];

  const menu = (r: Dish): MenuItem[] => [
    { label: x.edit, icon: 'edit', onClick: () => { setNotice(''); setDialog({ kind: 'form', dish: r }); } },
    { label: x.remove, icon: 'trash', danger: true, onClick: () => { setNotice(''); setDialog({ kind: 'delete', dish: r }); } },
  ];

  function finish(message: string) {
    setDialog(null);
    setNotice(message);
    void load();
  }

  return (
    <section className="panel">
      <div className="pg-head">
        <div>
          <h3>{kind === 'send' ? x.sendTitle : x.receiveTitle}</h3>
          <p className="sub2">{x.subtitle}</p>
        </div>
      </div>

      <div className="tiles">
        <StatTile tone="plum" icon="dish" label={x.tileTotal} value={rows.length} />
        <StatTile tone="warn" icon="history" label={x.tileSoon} value={soon} />
        <StatTile tone="bad" icon="offline" label={x.tileExpired} value={expired} />
        <StatTile tone="ok" icon="pulse" label={x.tileFull} value={full} />
      </div>

      <div className="actbar" style={{ marginTop: '1rem' }}>
        <button type="button" className="xbtn green" onClick={() => { setNotice(''); setDialog({ kind: 'form', dish: null }); }}>
          <Icon name="plus" size={16} />
          {x.add}
        </button>
      </div>

      {notice && <p className="banner okb" role="status">{notice}</p>}

      {loading && rows.length === 0 ? (
        <div className="skel" aria-hidden="true"><i /><i /><i /></div>
      ) : error ? (
        <p className="banner" role="alert">
          {x.loadFail} <button type="button" className="link" onClick={() => void load()}>{x.retry}</button>
        </p>
      ) : rows.length === 0 ? (
        <div className="empty">
          <Icon name="dish" size={48} />
          <b>{x.emptyTitle}</b>
          <p>{x.emptyBody}</p>
        </div>
      ) : (
        <DataTable
          columns={columns}
          rows={table.rows}
          rowKey={(r) => r.id}
          sortKey={table.sortKey}
          sortDir={table.sortDir}
          onSort={table.onSort}
          menu={menu}
          labels={{ ops: t.colOps, select: t.selectRow, selectPage: t.selectPage, sort: t.sortBy }}
        />
      )}

      <p className="note" style={{ marginTop: '1rem' }}>{x.soonNote}</p>

      {dialog?.kind === 'form' && (
        <FormDialog x={x} kind={kind} dish={dialog.dish} areas={areas} onClose={() => setDialog(null)} onSaved={finish} />
      )}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          title={`${x.delTitle} · ${dialog.dish.name}`}
          body={x.delBody}
          confirmLabel={x.delBtn}
          cancelLabel={x.cancel}
          closeLabel={x.close}
          fail={(e) => dishError(e, x).form ?? x.generic}
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            await deleteDish(dialog.dish.id);
            finish(x.deleted);
          }}
        />
      )}
    </section>
  );
}