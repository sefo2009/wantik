import { useId, useState } from 'react';
import type { AreasText } from './areasText';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

export function generatePassword(length = 16): string {
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
}

interface Props {
  label: string;
  value: string;
  onChange: (value: string) => void;
  x: AreasText;
  error?: string;
  autoFocus?: boolean;
}

export default function PasswordField({ label, value, onChange, x, error, autoFocus }: Props) {
  const id = useId();
  const [show, setShow] = useState(false);
  const ok = value.length >= 12;

  return (
    <div className={`f${error ? ' bad' : ''}`}>
      <label htmlFor={id}>{label}</label>
      <div className="pw-row">
        <div className="pw-in">
          <input
            id={id}
            type={show ? 'text' : 'password'}
            dir="ltr"
            autoComplete="new-password"
            autoFocus={autoFocus}
            maxLength={128}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            aria-invalid={!!error}
            aria-describedby={`${id}-d`}
          />
          <button type="button" className="pw-eye" onClick={() => setShow((s) => !s)} aria-pressed={show}>
            {show ? x.hide : x.show}
          </button>
        </div>
        <button
          type="button"
          className="cta-ghost"
          onClick={() => {
            onChange(generatePassword());
            setShow(true);
          }}
        >
          {x.generate}
        </button>
      </div>
      <p id={`${id}-d`} className={`req${ok ? ' met' : ''}`}>
        {ok ? '✓' : '○'} {x.reqLen}
      </p>
      {error && <p className="err" role="alert">{error}</p>}
    </div>
  );
}