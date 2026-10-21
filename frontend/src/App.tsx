import { useEffect, useState } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { logout, me } from './api';
import type { SessionUser } from './api';
import { LangProvider, useLang } from './lang';
import { ThemeProvider, ThemeToggle } from './theme';
import LoginPage from './LoginPage';
import Dashboard from './Dashboard';
import './theme.css';

function Root() {
  const { t } = useLang();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [checking, setChecking] = useState(true);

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

  async function onLogout() {
    await logout();
    setUser(null);
  }

  if (checking) return <p className="boot" role="status">{t.loading}</p>;
  if (!user) {
    return (
      <>
        <LoginPage onLogin={setUser} />
        <ThemeToggle floating />
      </>
    );
  }
  return <Dashboard user={user} onLogout={onLogout} />;
}

export default function App() {
  return (
    <LangProvider>
      <ThemeProvider>
        <BrowserRouter>
          <Root />
        </BrowserRouter>
      </ThemeProvider>
    </LangProvider>
  );
}