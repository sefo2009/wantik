import { useRef } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import type { ElementKey, Layout } from './cardsApi';
import './cards.css';

export interface Sample {
  username: string;
  password: string;
  price: string;
}

interface Props {
  widthMm: number;
  heightMm: number;
  bgColor: string;
  bgUrl: string | null;
  layout: Layout;
  sample: Sample;
  widthPx: number;
  activeKey?: ElementKey;
  onPick?: (k: ElementKey) => void;
  onMove?: (k: ElementKey, x: number, y: number) => void;
}

const KEYS: ElementKey[] = ['title', 'username', 'password', 'price'];
const PT_MM = 0.3528;
const clamp = (n: number): number => Math.max(0, Math.min(100, Math.round(n * 10) / 10));

export default function CardPreview({
  widthMm,
  heightMm,
  bgColor,
  bgUrl,
  layout,
  sample,
  widthPx,
  activeKey,
  onPick,
  onMove,
}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<ElementKey | null>(null);
  const pxMm = widthPx / widthMm;

  const text = (k: ElementKey): string => {
    if (k === 'username') return sample.username;
    if (k === 'password') return sample.password;
    if (k === 'price') return `${sample.price}${layout.price.suffix ? ` ${layout.price.suffix}` : ''}`;
    return layout.title.text;
  };

  function move(e: PointerEvent<HTMLElement>) {
    const k = drag.current;
    const el = box.current;
    if (!k || !el || !onMove) return;
    const r = el.getBoundingClientRect();
    onMove(k, clamp(((e.clientX - r.left) / r.width) * 100), clamp(((e.clientY - r.top) / r.height) * 100));
  }

  function key(e: KeyboardEvent<HTMLElement>, k: ElementKey) {
    if (!onMove) return;
    const step = e.shiftKey ? 5 : 0.5;
    let { x, y } = layout[k];
    if (e.key === 'ArrowLeft') x -= step;
    else if (e.key === 'ArrowRight') x += step;
    else if (e.key === 'ArrowUp') y -= step;
    else if (e.key === 'ArrowDown') y += step;
    else return;
    e.preventDefault();
    onMove(k, clamp(x), clamp(y));
  }

  return (
    <div
      ref={box}
      className="card-pv"
      style={{
        width: widthPx,
        height: heightMm * pxMm,
        backgroundColor: bgColor,
        backgroundImage: bgUrl ? `url(${JSON.stringify(bgUrl)})` : undefined,
      }}
    >
      {KEYS.map((k) => {
        const el = layout[k];
        const t = text(k);
        if (!el.visible || !t) return null;
        return (
          <span
            key={k}
            className={`card-pv-el${activeKey === k ? ' active' : ''}${onMove ? ' drag' : ''}`}
            dir={k === 'title' ? 'auto' : 'ltr'}
            tabIndex={onMove ? 0 : undefined}
            style={{
              left: `${el.x}%`,
              top: `${el.y}%`,
              color: el.color,
              fontSize: el.size * PT_MM * pxMm,
              fontWeight: el.weight,
              fontFamily: `"${el.font}", system-ui, sans-serif`,
            }}
            onPointerDown={(e) => {
              onPick?.(k);
              if (!onMove) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = k;
            }}
            onPointerMove={move}
            onPointerUp={() => {
              drag.current = null;
            }}
            onPointerCancel={() => {
              drag.current = null;
            }}
            onFocus={() => onPick?.(k)}
            onKeyDown={(e) => key(e, k)}
          >
            {t}
          </span>
        );
      })}
    </div>
  );
}