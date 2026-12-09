import { useEffect, useState } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { logout, me } from './api';
import type { SessionUser } from './api';
import { LangProvider, useLang } from './lang';
import { ThemeProvider, ThemeToggle } from './theme';
import LoginPage from './LoginPage';
import Dashboard from './Dashboard';
import Footer from './Footer';
import ErrorBoundary from './ErrorBoundary';
import './theme.css';
// import "./app.css";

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

  useEffect(() => {
    document.documentElement.dataset.view = user ? 'app' : 'auth';
  }, [user]);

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
        <Footer fixed />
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
          <ErrorBoundary>
            <Root />
          </ErrorBoundary>
        </BrowserRouter>
      </ThemeProvider>
    </LangProvider>
  );
}