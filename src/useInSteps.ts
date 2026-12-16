import {startTransition, useEffect, useState} from 'react';

/** About a screen of covers. */
const STEP = 48;

/** A long list, a part at a time: the first records show at once, and no step is long enough to freeze the page. */
export function useInSteps<T>(records: T[]) {
  const [count, setCount] = useState(STEP);
  const more = count < records.length;
  useEffect(() => {
    if (more) startTransition(() => setCount(count + STEP));
  }, [more, count]);
  return more ? records.slice(0, count) : records;
}
