import {useEffect} from 'react';

/** Puts a cover behind the page, for the looks that show one. With none, the last one stays. */
export function useBackdrop(cover: string | null | undefined) {
  useEffect(() => {
    if (cover) document.documentElement.style.setProperty('--backdrop', `url("${cover}")`);
  }, [cover]);
}
