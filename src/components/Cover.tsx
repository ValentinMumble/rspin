import {useState} from 'react';

/** The cover, or the title when there is none (the Cover Art Archive may not have it either). */
export function Cover({src, title}: {src: string | null; title: string}) {
  const [failed, setFailed] = useState(false);
  return src && !failed ? (
    <img src={src} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />
  ) : (
    <span className="wish-blank" aria-hidden="true">
      {title}
    </span>
  );
}
