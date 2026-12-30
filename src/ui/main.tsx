import { StrictMode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './App.tsx';
import { intro } from './intro.ts';
import { playIntro } from './introPlayer.ts';
import { PrefsProvider } from './prefs.tsx';

const root = createRoot(document.getElementById('root')!);
// at once, so that the start animation finds the logo in the sidebar
flushSync(() =>
  root.render(
    <StrictMode>
      <PrefsProvider>
        <App />
      </PrefsProvider>
    </StrictMode>,
  ),
);
playIntro(intro);
