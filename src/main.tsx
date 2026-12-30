import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {Private} from './components/Private';
import {followDeploys} from './deploys';
import './fonts/poster.css';
import './index.css';
import {captureOwnerKey} from './owner';
import {applyTheme, storedTheme} from './themes';

// Spotify only sends logins back to 127.0.0.1, so the dev server is used under that name.
if (import.meta.env.DEV && window.location.hostname === 'localhost') {
  window.location.replace(window.location.href.replace('//localhost', '//127.0.0.1'));
}

// Before the app reads the address: #owner=... is a key to keep.
captureOwnerKey();
applyTheme(storedTheme());
followDeploys();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Private>
      <App />
    </Private>
  </StrictMode>,
);
