import { useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { ApiError } from './api';
import { importDevices } from './devicesTableApi';
import type { ImportIssue, ImportRow } from './devicesTableApi';
import Modal from './Modal';
import Icon from './Icons';
import { downloadBlob, parseCsv } from './tableTools';
import type { DevicesText } from './devicesText';
import type { TableText } from './devicesTableText';

const MAX_ROWS = 1000;

const HEADER_MAP: Record<string, keyof ImportRow> = {
  name: 'name',
  identifier: 'identifier',
  ip: 'ipAddress',
  ip_address: 'ipAddress',
  area: 'area',
  server: 'server',
  device_type: 'deviceType',
  type: 'deviceType',
  latitude: 'latitude',
  lat: 'latitude',
  longitude: 'longitude',
  lng: 'longitude',
  protocol: 'protocol',
  port: 'port',
  check_method: 'checkMethod',
  notes: 'notes',
};

const REQUIRED: Array<{ key: keyof ImportRow; header: string }> = [
  { key: 'name', header: 'name' },
  { key: 'ipAddress', header: 'ip_address' },
  { key: 'area', header: 'area' },
];

const TEMPLATE =
  'name,identifier,ip_address,area,server,device_type,latitude,longitude,protocol,port,check_method,notes\r\n' +
  'Example pole,,192.168.88.10,AREA NAME,SERVER NAME,MikroTik hAP,30.0444,31.2357,http,80,icmp,\r\n';

function toRows(text: string): { rows: ImportRow[]; missing: string[] } {
  const grid = parseCsv(text);
  if (grid.length === 0) return { rows: [], missing: [] };
  const keys = grid[0].map((h) => HEADER_MAP[h.trim().toLowerCase().replace(/[\s-]+/g, '_')]);
  const missing = REQUIRED.filter((r) => !keys.includes(r.key)).map((r) => r.header);
  const rows = grid.slice(1).map((cells) => {
    const row: ImportRow = {};
    keys.forEach((k, i) => {
      if (!k) return;
      const v = (cells[i] ?? '').trim();
      if (v) row[k] = v;
    });
    return row;
  });
  return { rows, missing };
}

export default function ImportDialog({
  x,
  t,
  onClose,
  onDone,
}: {
  x: DevicesText;
  t: TableText;
  onClose: () => void;
  onDone: (count: number) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [missing, setMissing] = useState<string[]>([]);
  const [problem, setProblem] = useState('');
  const [issues, setIssues] = useState<ImportIssue[]>([]);
  const [issueTotal, setIssueTotal] = useState(0);
  const [busy, setBusy] = useState(false);

  const messages: Record<string, string> = {
    NAME: t.iName,
    IP: t.iIp,
    AREA: t.iArea,
    SERVER: t.iServer,
    LATITUDE: t.iLat,
    LONGITUDE: t.iLng,
    PROTOCOL: t.iProtocol,
    PORT: t.iPort,
    METHOD: t.iMethod,
    IDENTIFIER: t.iId,
    DUP_IDENTIFIER: t.iDup,
  };

  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    setRows([]);
    setMissing([]);
    setIssues([]);
    setProblem('');
    if (!file) return;
    setFileName(file.name);
    if (file.size > 2_000_000) {
      setProblem(t.importBadFile);
      return;
    }
    try {
      const parsed = toRows(await file.text());
      if (parsed.missing.length > 0) {
        setMissing(parsed.missing);
        return;
      }
      if (parsed.rows.length === 0) {
        setProblem(t.importEmpty);
        return;
      }
      if (parsed.rows.length > MAX_ROWS) {
        setProblem(t.importTooMany);
        return;
      }
      setRows(parsed.rows);
    } catch {
      setProblem(t.importBadFile);
    }
  }

  async function submit() {
    setBusy(true);
    setProblem('');
    setIssues([]);
    try {
      const r = await importDevices(rows);
      if (r.ok) {
        onDone(r.created);
        return;
      }
      setIssues(r.errors);
      setIssueTotal(r.total);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'DEVICE_IDENTIFIER_TAKEN') setProblem(t.iIdTaken);
      else if (err instanceof ApiError && err.status === 403) setProblem(x.forbidden);
      else if (err instanceof ApiError && err.status === 0) setProblem(x.network);
      else setProblem(x.generic);
    }
    setBusy(false);
  }

  return (
    <Modal title={t.importTitle} closeLabel={x.close} onClose={onClose}>
      <div className="mdl-body">
        <p className="lead">{t.importHint}</p>
        <div className="imp-file">
          <input ref={input} type="file" accept=".csv,text/csv" hidden onChange={(e) => void pick(e)} />
          <button type="button" className="xbtn plum" onClick={() => input.current?.click()}>
            <Icon name="upload" size={16} />
            {t.importChoose}
          </button>
          <button
            type="button"
            className="xbtn ghost"
            onClick={() => downloadBlob(new Blob([`\uFEFF${TEMPLATE}`], { type: 'text/csv;charset=utf-8' }), 'wantik-devices-template.csv')}
          >
            <Icon name="download" size={16} />
            {t.importTemplate}
          </button>
          {fileName && <small dir="ltr">{fileName}</small>}
        </div>

        {missing.length > 0 && (
          <p className="banner" role="alert">{t.importMissing}: <span dir="ltr">{missing.join(', ')}</span></p>
        )}
        {problem && <p className="banner" role="alert">{problem}</p>}

        {rows.length > 0 && issues.length === 0 && (
          <>
            <p className="banner okb" role="status">{rows.length} {t.importReady}. {t.importAtomic}</p>
            <div className="dtx-wrap">
              <table className="dtx">
                <thead>
                  <tr><th>{t.colName}</th><th>{t.colIp}</th><th>{t.colArea}</th></tr>
                </thead>
                <tbody>
                  {rows.slice(0, 5).map((r, i) => (
                    <tr key={i}>
                      <td data-label={t.colName}>{r.name}</td>
                      <td data-label={t.colIp} dir="ltr">{r.ipAddress}</td>
                      <td data-label={t.colArea}>{r.area}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {issues.length > 0 && (
          <div role="alert">
            <p className="banner">{t.importErrors}</p>
            <ul className="imp-list">
              {issues.map((i, n) => (
                <li key={n}>{t.rowWord} {i.row}: {messages[i.code] ?? i.code}</li>
              ))}
            </ul>
            {issueTotal > issues.length && <p className="hint">+{issueTotal - issues.length} {t.importMore}</p>}
          </div>
        )}
      </div>
      <div className="mdl-foot">
        <button type="button" className="cta-ghost" onClick={onClose}>{x.cancel}</button>
        <button type="button" className="cta" disabled={busy || rows.length === 0 || issues.length > 0} onClick={() => void submit()}>
          {busy ? t.importing : t.importConfirm}
        </button>
      </div>
    </Modal>
  );
}