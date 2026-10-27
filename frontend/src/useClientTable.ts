import { useState } from 'react';
import type { SortDir } from './DataTable';

type Value = string | number | null;

export function useClientTable<T>(
  rows: T[],
  accessors: Record<string, (row: T) => Value>,
  initialKey: string,
  initialDir: SortDir = 'asc',
) {
  const [sortKey, setSortKey] = useState(initialKey);
  const [sortDir, setSortDir] = useState<SortDir>(initialDir);

  const get = accessors[sortKey];
  const factor = sortDir === 'asc' ? 1 : -1;
  const sorted = get
    ? [...rows].sort((a, b) => {
        const x = get(a);
        const y = get(b);
        if (x === y) return 0;
        if (x === null) return 1;
        if (y === null) return -1;
        if (typeof x === 'number' && typeof y === 'number') return (x - y) * factor;
        return String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: 'base' }) * factor;
      })
    : rows;

  function onSort(key: string) {
    if (key === sortKey) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir('asc');
    }
  }

  return { rows: sorted, sortKey, sortDir, onSort };
}