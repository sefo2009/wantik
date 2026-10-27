import Icon from './Icons';
import type { IconName } from './Icons';

interface Props {
  tone: 'ok' | 'bad' | 'warn' | 'plum';
  icon: IconName;
  label: string;
  value: number;
  hint?: string;
}

export default function StatTile({ tone, icon, label, value, hint }: Props) {
  return (
    <div className="tile">
      <div>
        <small>{label}</small>
        <b>{value}</b>
        {hint && <em>{hint}</em>}
      </div>
      <span className={`tbadge tone-${tone}`}><Icon name={icon} size={24} /></span>
    </div>
  );
}