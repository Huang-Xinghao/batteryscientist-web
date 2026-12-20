import { useState } from 'react';

export function useRailPreference(name: string, fallback: string) {
  const key = `batteryscientist.rail.${name}`;
  const [value, setValue] = useState(() => {
    try {
      return localStorage.getItem(key) ?? fallback;
    } catch {
      return fallback;
    }
  });
  return [
    value,
    (next: string) => {
      setValue(next);
      try {
        localStorage.setItem(key, next);
      } catch {
        return;
      }
    },
  ] as const;
}
