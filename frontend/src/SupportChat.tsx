import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent, KeyboardEvent, ReactNode } from 'react';
import { ApiError } from './api';
import { attachmentUrl, getMessages, markRead, sendMessage, uploadAttachment } from './supportApi';
import type { ChatMessage, ChatPage, Side } from './supportApi';
import Icon from './Icons';
import { useLang } from './lang';
import { SP } from './supportText';
import type { SupportText } from './supportText';
import './support.css';

const POLL_MS = 5000;
const MAX_REC_SECS = 180;

function mergeById(prev: ChatMessage[], add: ChatMessage[]): ChatMessage[] {
  if (add.length === 0) return prev;
  const seen = new Set(prev.map((m) => m.id));
  const fresh = add.filter((m) => !seen.has(m.id));
  return fresh.length === 0 ? prev : [...prev, ...fresh].sort((a, b) => a.id - b.id);
}

// Photos are shrunk before upload so a phone picture does not cost megabytes of mobile data.
async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * scale));
  const h = Math.max(1, Math.round(bmp.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode'))), 'image/jpeg', 0.82);
  });
}

function uploadMessage(err: unknown, p: SupportText): string {
  if (err instanceof ApiError) {
    if (err.status === 413) return p.tooLarge;
    if (err.status === 415) return p.badFile;
    if (err.status === 0) return p.network;
  }
  return p.uploadFail;
}

interface Rec {
  rec: MediaRecorder;
  stream: MediaStream;
  chunks: Blob[];
  started: number;
  cancelled: boolean;
  timer: ReturnType<typeof setInterval>;
}

interface Props {
  areaId: string;
  side: Side;
  title: string;
}

export default function SupportChat({ areaId, side, title }: Props) {
  const { lang } = useLang();
  const p = SP[lang];
  const locale = lang === 'ar' ? 'ar-EG' : 'en-GB';

  const [items, setItems] = useState<ChatMessage[]>([]);
  const [peerRead, setPeerRead] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [recSecs, setRecSecs] = useState<number | null>(null);

  const listRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const stick = useRef(true);
  const lastId = useRef(0);
  const recRef = useRef<Rec | null>(null);

  const take = useCallback(
    (page: ChatPage) => {
      setPeerRead(page.peerReadId);
      if (page.items.length === 0) return;
      setItems((prev) => mergeById(prev, page.items));
      lastId.current = Math.max(lastId.current, ...page.items.map((m) => m.id));
      if (page.items.some((m) => m.from !== side) && document.visibilityState === 'visible') {
        markRead(areaId).catch(() => undefined);
      }
    },
    [areaId, side],
  );

  const load = useCallback(() => {
    let off = false;
    setItems([]);
    lastId.current = 0;
    stick.current = true;
    setLoading(true);
    setLoadError(false);
    getMessages(areaId)
      .then((page) => {
        if (off) return;
        take(page);
        markRead(areaId).catch(() => undefined);
      })
      .catch(() => {
        if (!off) setLoadError(true);
      })
      .finally(() => {
        if (!off) setLoading(false);
      });
    const id = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      getMessages(areaId, lastId.current)
        .then((page) => {
          if (!off) take(page);
        })
        .catch(() => undefined);
    }, POLL_MS);
    return () => {
      off = true;
      clearInterval(id);
    };
  }, [areaId, take]);

  useEffect(() => load(), [load]);

  useEffect(() => {
    const el = listRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [items, loading]);

  useEffect(
    () => () => {
      const r = recRef.current;
      if (!r) return;
      r.cancelled = true;
      clearInterval(r.timer);
      if (r.rec.state !== 'inactive') r.rec.stop();
    },
    [],
  );

  function append(m: ChatMessage) {
    setItems((prev) => mergeById(prev, [m]));
    lastId.current = Math.max(lastId.current, m.id);
    stick.current = true;
  }

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true);
    setNotice('');
    try {
      append(await sendMessage(areaId, { text: t }));
      setText('');
    } catch {
      setNotice(p.sendFail);
    } finally {
      setBusy(false);
    }
  }

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void submit();
    }
  }

  async function sendBlob(blob: Blob, durationMs?: number) {
    setBusy(true);
    setNotice('');
    try {
      const a = await uploadAttachment(areaId, blob, durationMs);
      append(await sendMessage(areaId, { attachmentId: a.id }));
    } catch (err) {
      setNotice(uploadMessage(err, p));
    } finally {
      setBusy(false);
    }
  }

  async function pickImage(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setNotice(p.badFile);
      return;
    }
    try {
      await sendBlob(await shrink(file));
    } catch {
      setNotice(p.badFile);
    }
  }

  function stopRec(cancel: boolean) {
    const r = recRef.current;
    if (!r) return;
    r.cancelled = cancel;
    clearInterval(r.timer);
    if (r.rec.state !== 'inactive') r.rec.stop();
    recRef.current = null;
    setRecSecs(null);
  }

  async function startRec() {
    setNotice('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setNotice(p.micUnsupported);
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setNotice(p.micDenied);
      return;
    }
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((t) =>
      MediaRecorder.isTypeSupported(t),
    );
    const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    const chunks: Blob[] = [];
    const started = Date.now();
    rec.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      const state = recRef.current;
      if (state?.cancelled) return;
      const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
      if (blob.size > 500) void sendBlob(blob, Date.now() - started);
    };
    const timer = setInterval(() => {
      const secs = Math.floor((Date.now() - started) / 1000);
      setRecSecs(secs);
      if (secs >= MAX_REC_SECS) stopRec(false);
    }, 500);
    recRef.current = { rec, stream, chunks, started, cancelled: false, timer };
    rec.start();
    setRecSecs(0);
  }

  const nodes: ReactNode[] = [];
  let prevDay = '';
  items.forEach((m) => {
    const d = new Date(m.at);
    const day = d.toDateString();
    if (day !== prevDay) {
      nodes.push(
        <div key={`d${m.id}`} className="day">
          {d.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })}
        </div>,
      );
      prevDay = day;
    }
    const mine = m.from === side;
    const url = m.attachment ? attachmentUrl(m.attachment.id) : '';
    nodes.push(
      <div key={m.id} className={`msg ${mine ? 'mine' : 'theirs'}`}>
        {m.attachment?.kind === 'image' && (
          <a href={url} target="_blank" rel="noopener noreferrer">
            <img src={url} alt={p.image} loading="lazy" />
          </a>
        )}
        {m.attachment?.kind === 'audio' && <audio controls preload="none" src={url} />}
        {m.text && <span>{m.text}</span>}
        <time>
          {d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}
          {mine && <span title={m.id <= peerRead ? p.seen : p.sentLabel}>{m.id <= peerRead ? '✓✓' : '✓'}</span>}
        </time>
      </div>,
    );
  });

  return (
    <section className="chat" aria-label={title}>
      <header className="chat-head">
        <span className="av" aria-hidden="true"><Icon name="chat" size={18} /></span>
        <div>
          <b>{title}</b>
        </div>
      </header>

      <div
        className="chat-list"
        ref={listRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
      >
        {loading ? (
          <div className="skel" aria-hidden="true"><i /><i /></div>
        ) : loadError ? (
          <p className="banner" role="alert">
            {p.loadFail} <button type="button" className="link" onClick={load}>{p.retry}</button>
          </p>
        ) : items.length === 0 ? (
          <div className="chat-empty">
            <Icon name="chat" size={40} />
            <b>{p.empty}</b>
            <span>{p.emptyBody}</span>
          </div>
        ) : (
          nodes
        )}
      </div>

      {notice && <p className="banner" role="alert" style={{ margin: '0 .7rem' }}>{notice}</p>}

      <form className="chat-input" onSubmit={(e) => void submit(e)}>
        {recSecs !== null ? (
          <>
            <button type="button" className="round plain" aria-label={p.cancel} onClick={() => stopRec(true)}>
              <Icon name="close" size={18} />
            </button>
            <div className="rec-bar" role="status">
              <span className="rec-dot" aria-hidden="true" />
              {p.recording} {Math.floor(recSecs / 60)}:{String(recSecs % 60).padStart(2, '0')}
            </div>
            <button type="button" className="round red" aria-label={p.stop} onClick={() => stopRec(false)}>
              <Icon name="stop" size={18} />
            </button>
          </>
        ) : (
          <>
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => void pickImage(e)} />
            <button type="button" className="round plain" aria-label={p.attach} disabled={busy} onClick={() => fileRef.current?.click()}>
              <Icon name="image" size={18} />
            </button>
            <textarea
              rows={1}
              value={text}
              maxLength={2000}
              placeholder={p.write}
              aria-label={p.write}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={onKey}
            />
            {text.trim() ? (
              <button type="submit" className="round" aria-label={p.send} disabled={busy}>
                <Icon name="send" size={18} />
              </button>
            ) : (
              <button type="button" className="round" aria-label={p.record} disabled={busy} onClick={() => void startRec()}>
                <Icon name="mic" size={18} />
              </button>
            )}
          </>
        )}
      </form>
    </section>
  );
}