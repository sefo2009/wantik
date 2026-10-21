import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ApiError, login, logout, me } from './api';
import type { SessionUser } from './api';
import { T } from './i18n';
import type { Lang } from './i18n';
import { Sprite } from './Graphics';
import NetworkCanvas from './NetworkCanvas';

function initialLang(): Lang {
  try {
    const s = localStorage.getItem('wt-lang');
    if (s === 'ar' || s === 'en') return s;
  } catch {
    /* storage unavailable */
  }
  return 'en';
}

const ico = { fill: 'none', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export default function LoginPage() {
  const [lang, setLang] = useState<Lang>(initialLang);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(false);
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [user, setUser] = useState<SessionUser | null>(null);
  const t = T[lang];

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    try {
      localStorage.setItem('wt-lang', lang);
    } catch {
      /* storage unavailable */
    }
  }, [lang]);

  useEffect(() => {
    let cancelled = false;
    me().then((u) => {
      if (cancelled) return;
      setUser(u);
      setChecking(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  function messageFor(err: unknown): string {
    if (err instanceof ApiError) {
      if (err.status === 401 || err.status === 400) return t.invalid;
      if (err.status === 429) return t.locked;
      if (err.status === 0) return t.network;
    }
    return t.generic;
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setInfo('');
    if (!username.trim() || !password) {
      setError(t.req);
      return;
    }
    setLoading(true);
    try {
      setUser(await login(username.trim(), password, remember));
      setPassword('');
    } catch (err) {
      setError(messageFor(err));
    } finally {
      setLoading(false);
    }
  }

  async function onLogout() {
    await logout();
    setUser(null);
    setUsername('');
    setPassword('');
  }

  return (
    <>
      <Sprite />
      <NetworkCanvas />
      <button className="lang" type="button" onClick={() => { setLang(lang === 'ar' ? 'en' : 'ar'); setError(''); setInfo(''); }}>
        {t.other}
      </button>
      <main className="page">
        <section className="brand" aria-label="WANTIK">
          <svg className="wm" viewBox="0 0 694 110" role="img" aria-label="WANTIK"><use href="#wm" /></svg>
          <svg className="sig" viewBox="0 0 120 120" fill="none" stroke="currentColor" strokeLinecap="round" aria-hidden="true">
            <circle cx="60" cy="60" r="52" strokeWidth="6" />
            <path d="M40 48a10 10 0 0 1 0 24" strokeWidth="7" />
            <path d="M52 40a22 22 0 0 1 0 40M64 32a34 34 0 0 1 0 56M76 24a46 46 0 0 1 0 72" strokeWidth="7" />
          </svg>
          <p className="tag">{t.tag}</p>
          <p className="feat">{t.feat}</p>
          <div className="badges">
            <div className="badge">
              <svg viewBox="0 0 24 24" {...ico}><path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z" /><path d="M8.5 12l2.5 2.5 4.5-5" /></svg>
              <span>{t.b1}</span>
            </div>
            <div className="badge">
              <svg viewBox="0 0 24 24" {...ico}><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
              <span>{t.b2}</span>
            </div>
            <div className="badge">
              <svg viewBox="0 0 24 24" {...ico}><circle cx="6" cy="12" r="2" /><circle cx="18" cy="6" r="2" /><circle cx="18" cy="18" r="2" /><path d="M8 12h4l4-5M12 12l4 5" /></svg>
              <span>{t.b3}</span>
            </div>
          </div>
        </section>

        <section className="card">
          <svg className="mwm" viewBox="0 0 694 110" role="img" aria-label="WANTIK"><use href="#wm" /></svg>
          {checking ? (
            <p className="sub" role="status">{t.loading}</p>
          ) : user ? (
            <>
              <h1>{t.title}</h1>
              <p className="sub">{t.welcome}: <b dir="ltr">{user.username}</b> ({user.role})</p>
              <p className="msg info" role="status">{t.next}</p>
              <div style={{ height: '1.2rem' }} />
              <button className="btn" type="button" onClick={onLogout}>{t.logout}</button>
            </>
          ) : (
            <>
              <h1>{t.title}</h1>
              <p className="sub">{t.sub}</p>
              <form onSubmit={onSubmit} noValidate>
                <label htmlFor="u">{t.user}</label>
                <div className="fld">
                  <svg viewBox="0 0 24 24" {...ico} aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6" /></svg>
                  <input id="u" name="username" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false} dir="ltr"
                    placeholder={t.userPh} value={username} onChange={(e) => setUsername(e.target.value)} aria-invalid={!!error && !username.trim()} />
                </div>
                <label htmlFor="p">{t.pass}</label>
                <div className="fld">
                  <svg viewBox="0 0 24 24" {...ico} aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
                  <input id="p" name="password" type={show ? 'text' : 'password'} autoComplete="current-password" dir="ltr"
                    placeholder="••••••••••••" value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={!!error && !password} />
                  <button className="eye" type="button" onClick={() => setShow(!show)} aria-label={show ? t.hide : t.show} aria-pressed={show}>
                    <svg viewBox="0 0 24 24" {...ico}><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>
                  </button>
                </div>
                <div className="row">
                  <label className="chk">
                    <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                    <span>{t.remember}</span>
                  </label>
                  <button className="link" type="button" onClick={() => { setError(''); setInfo(t.forgotMsg); }}>{t.forgot}</button>
                </div>
                <button className="btn" type="submit" disabled={loading}>{loading ? t.wait : t.login}</button>
                {error && <p className="msg err" role="alert">{error}</p>}
                {info && <p className="msg info" role="status">{info}</p>}
              </form>
            </>
          )}
        </section>
      </main>
    </>
  );
}