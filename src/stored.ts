import {useCallback, useState} from 'react';

export function readStored(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStored(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage blocked: the choice just won't be remembered.
  }
}

/** A choice remembered in this browser. `read` gives the one to start with, from what was kept. */
export function useStored<Choice extends string | null>(key: string, read: (kept: string | null) => Choice) {
  const [choice, setChoice] = useState(() => read(readStored(key)));
  const change = useCallback(
    (next: Choice) => {
      setChoice(next);
      writeStored(key, next);
    },
    [key],
  );
  return [choice, change] as const;
}

/** For `useStored`: what was kept when it is one of these choices, or else `start`. */
export const oneOf =
  <Choice extends string>(choices: readonly Choice[], start: Choice) =>
  (kept: string | null): Choice =>
    choices.find(choice => choice === kept) ?? start;
