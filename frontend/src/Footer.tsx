import { useLang } from './lang';
import { S } from './appText';

export default function Footer({ fixed = false }: { fixed?: boolean }) {
  const { lang } = useLang();
  const s = S[lang];
  return (
    <footer className={`foot${fixed ? ' fixed' : ''}`}>
      <span>© {new Date().getFullYear()} WANTIK · {s.rights}</span>
      <span>{s.designed} <b>{s.owner}</b></span>
    </footer>
  );
}