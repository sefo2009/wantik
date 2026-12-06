import { useCallback, useEffect, useState } from 'react';
import { createLinkCode, getTelegramStatus, sendTelegramTest, setTelegramEnabled, unlinkTelegram } from './telegramApi';
import type { LinkCode, TelegramStatus } from './telegramApi';
import ConfirmDialog from './ConfirmDialog';
import Icon from './Icons';
import { useLang } from './lang';
import { TG } from './telegramText';
import './monitor.css';
import './servers.css';

export default function TelegramPage() {
  const { lang } = useLang();
  const g = TG[lang];
  const [status, setStatus] = useState<TelegramStatus | null>(null);
  const [error, setError] = useState(false);
  const [code, setCode] = useState<LinkCode | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [unlinking, setUnlinking] = useState(false);

  const load = useCallback(async () => {
    try {
      setStatus(await getTelegramStatus());
      setError(false);
    } catch {
      setError(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // While a link code is waiting, the status is checked every 3 seconds.
  useEffect(() => {
    if (!code) return;
    const id = setInterval(() => void load(), 3000);
    return () => clearInterval(id);
  }, [code, load]);

  useEffect(() => {
    if (status?.linked) setCode(null);
  }, [status?.linked]);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
    } catch {
      setNotice({ ok: false, text: g.generic });
    } finally {
      setBusy(false);
    }
  }

  const link = () => run(async () => setCode(await createLinkCode()));
  const test = () =>
    run(async () => {
      try {
        await sendTelegramTest();
        setNotice({ ok: true, text: g.testOk });
      } catch {
        setNotice({ ok: false, text: g.testFail });
      }
    });
  const toggle = () =>
    run(async () => {
      await setTelegramEnabled(!(status?.enabled ?? true));
      await load();
    });

  const deepLink = code?.botUsername ? `https://t.me/${code.botUsername}?start=${code.code}` : null;

  return (
    <section className="panel">
      <div className="pg-head">
        <div>
          <h3>{g.title}</h3>
          <p className="sub2">{g.subtitle}</p>
        </div>
      </div>

      {error ? (
        <p className="banner" role="alert">
          {g.loadFail} <button type="button" className="link" onClick={() => void load()}>{g.retry}</button>
        </p>
      ) : !status ? (
        <div className="skel" aria-hidden="true"><i /><i /></div>
      ) : !status.configured ? (
        <div className="empty">
          <Icon name="send" size={48} />
          <b>{g.notConfigured}</b>
          <p>{g.notConfiguredHelp}</p>
        </div>
      ) : (
        <>
          <ul className="srv-list">
            <li>
              <div className="info">
                <span className="av" aria-hidden="true"><Icon name="send" size={18} /></span>
                <b>{g.bot}</b>
                {status.botUsername && <code className="chip" dir="ltr">@{status.botUsername}</code>}
              </div>
              <span className={`tag2 ${status.linked ? 'ok' : 'off'}`}>{status.linked ? g.linked : g.notLinked}</span>
            </li>
            {status.linked && (
              <li>
                <div className="info">
                  <b>{g.chat}</b>
                  <span dir="ltr">{status.chatName ?? '—'}</span>
                </div>
                <span className={`tag2 ${status.enabled ? 'ok' : 'warn'}`}>{status.enabled ? g.receiving : g.paused}</span>
              </li>
            )}
          </ul>

          {status.lastError && <p className="banner" role="alert">{g.lastError}: <span dir="ltr">{status.lastError}</span></p>}
          {notice && <p className={`banner${notice.ok ? ' okb' : ''}`} role={notice.ok ? 'status' : 'alert'}>{notice.text}</p>}

          <div className="actbar" style={{ marginTop: '1rem' }}>
            <button type="button" className="xbtn green" disabled={busy} onClick={() => void link()}>
              <Icon name="send" size={16} />
              {status.linked ? g.relink : g.link}
            </button>
            {status.linked && (
              <>
                <button type="button" className="xbtn teal" disabled={busy} onClick={() => void test()}>{g.testBtn}</button>
                <button type="button" className="xbtn amber" disabled={busy} onClick={() => void toggle()}>
                  {status.enabled ? g.pause : g.resume}
                </button>
                <button type="button" className="xbtn coral" disabled={busy} onClick={() => setUnlinking(true)}>{g.unlink}</button>
              </>
            )}
          </div>

          {code && (
            <div className="fieldset" style={{ marginTop: '1rem' }}>
              <p className="lead">{g.linkIntro}</p>
              {deepLink && (
                <div className="actions">
                  <a className="xbtn plum" href={deepLink} target="_blank" rel="noopener noreferrer">
                    <Icon name="send" size={16} />
                    {g.openTelegram}
                  </a>
                </div>
              )}
              <p className="hint">{g.codeLabel}</p>
              <pre className="script">/start {code.code}</pre>
              <p className="hint">{g.validFor} {code.minutes} {g.minutes}. {g.waiting}</p>
            </div>
          )}

          <div className="fieldset" style={{ marginTop: '1rem' }}>
            <h4>{g.whatTitle}</h4>
            <ul className="steps">
              <li>{g.what1}</li>
              <li>{g.what2}</li>
            </ul>
          </div>
        </>
      )}

      {unlinking && (
        <ConfirmDialog
          title={g.unlinkTitle}
          body={g.unlinkBody}
          confirmLabel={g.confirm}
          cancelLabel={g.cancel}
          closeLabel={g.close}
          fail={() => g.generic}
          onClose={() => setUnlinking(false)}
          onConfirm={async () => {
            await unlinkTelegram();
            setUnlinking(false);
            await load();
          }}
        />
      )}
    </section>
  );
}