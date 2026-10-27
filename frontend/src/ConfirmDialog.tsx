import { useState } from 'react';
import Modal from './Modal';

interface Props {
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  closeLabel: string;
  fail: (e: unknown) => string;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export default function ConfirmDialog({
  title,
  body,
  confirmLabel,
  cancelLabel,
  closeLabel,
  fail,
  onClose,
  onConfirm,
}: Props) {
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  async function go() {
    setSaving(true);
    setErr('');
    try {
      await onConfirm();
    } catch (e) {
      setErr(fail(e));
      setSaving(false);
    }
  }

  return (
    <Modal title={title} closeLabel={closeLabel} onClose={onClose}>
      <div className="mdl-body">
        <p className="lead">{body}</p>
        {err && <p className="banner" role="alert">{err}</p>}
      </div>
      <div className="mdl-foot">
        <button type="button" className="cta-ghost" onClick={onClose}>{cancelLabel}</button>
        <button type="button" className="cta cta-danger" disabled={saving} onClick={() => void go()}>{confirmLabel}</button>
      </div>
    </Modal>
  );
}