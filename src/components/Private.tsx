import {useState, useSyncExternalStore, type ReactNode} from 'react';
import {onOwnerKey, ownerKey, setOwnerKey, wasRefused} from '../owner';

/** The site, for its owner only: any other browser gets a lock screen. */
export function Private({children}: {children: ReactNode}) {
  const key = useSyncExternalStore(onOwnerKey, ownerKey);
  return key ? children : <Locked />;
}

function Locked() {
  const [text, setText] = useState('');
  return (
    <main className="locked">
      <h1>Rspin</h1>
      <p role="status">{wasRefused() ? 'That key does not open this site.' : 'This site is private.'}</p>
      <form
        onSubmit={event => {
          event.preventDefault();
          setOwnerKey(text.trim() || null);
        }}
      >
        <label className="field">
          Owner key
          <input type="password" autoComplete="off" value={text} onChange={event => setText(event.target.value)} />
        </label>
        <button type="submit" className="go">
          Open
        </button>
      </form>
    </main>
  );
}
