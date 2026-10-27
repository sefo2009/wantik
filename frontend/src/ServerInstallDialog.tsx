import { useState } from 'react';
import { ApiError } from './api';
import { getInstallCode } from './serversOpsApi';
import type { InstallResult, ServerRow } from './serversOpsApi';
import Modal from './Modal';
import Icon from './Icons';
import type { ServersText } from './serversText';
import type { ServersTableText } from './serversTableText';
import './servers.css';

const IPV4 = /^((25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(25[0-5]|2[0-4]\d|1?\d?\d)$/;
const KEY = 'wt-system-ip';

function savedIp(): string {
  try {
    return localStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
}

interface Props {
  x: ServersText;
  m: ServersTableText;
  server: ServerRow;
  onClose: () => void;
  onGenerated: () => void;
}

export default function ServerInstallDialog({ x, m, server, onClose, onGenerated }: Props) {
  const [systemIp, setSystemIp] = useState(savedIp);
  const [result, setResult] = useState<InstallResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);

  async function generate() {
    setErr('');
    const ip = systemIp.trim();
    if (!IPV4.test(ip)) {
      setErr(m.instErrIp);
      return;
    }
    setBusy(true);
    try {
      setResult(await getInstallCode(server.id, ip));
      try {
        localStorage.setItem(KEY, ip);
      } catch {
        /* storage unavailable */
      }
      onGenerated();
    } catch (e) {
      if (e instanceof ApiError && e.code === 'SERVER_IP_MISSING') setErr(m.instNoServerIp);
      else if (e instanceof ApiError && e.status === 403) setErr(x.forbidden);
      else if (e instanceof ApiError && e.status === 0) setErr(x.network);
      else setErr(x.generic);
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.script);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setErr(x.generic);
    }
  }

  return (
    <Modal title={`${m.instTitle} · ${server.name}`} closeLabel={x.close} onClose={onClose}>
      <div className="mdl-body">
        {!result ? (
          <>
            <p className="lead">{m.instIntro}</p>
            <div className={`f${err ? ' bad' : ''}`}>
              <label htmlFor="sys-ip">{m.instIpLabel}</label>
              <input
                id="sys-ip"
                dir="ltr"
                inputMode="decimal"
                autoFocus
                maxLength={15}
                value={systemIp}
                onChange={(e) => setSystemIp(e.target.value)}
                aria-invalid={!!err}
              />
              <p className="hint">{m.instIpHint}</p>
            </div>
          </>
        ) : (
          <>
            <p className="banner warn" role="note">{m.instWarn}</p>
            <pre className="script" aria-label={m.instScript}>{result.script}</pre>
            <div className="actions">
              <button type="button" className="xbtn amber" onClick={() => void copy()}>
                <Icon name="check" size={16} />
                {copied ? m.copied : m.instCopy}
              </button>
            </div>
            <b>{m.instStepsTitle}</b>
            <ol className="steps">
              <li>{m.instStep1}</li>
              <li>{m.instStep2}</li>
              <li>{m.instStep3}</li>
              <li>{m.instStep4}</li>
            </ol>
          </>
        )}
        {err && <p className="banner" role="alert">{err}</p>}
      </div>
      <div className="mdl-foot">
        {!result ? (
          <>
            <button type="button" className="cta-ghost" onClick={onClose}>{x.cancel}</button>
            <button type="button" className="cta" disabled={busy} onClick={() => void generate()}>
              {busy ? m.instGenerating : m.instGenerate}
            </button>
          </>
        ) : (
          <button type="button" className="cta" onClick={onClose}>{m.instDone}</button>
        )}
      </div>
    </Modal>
  );
}