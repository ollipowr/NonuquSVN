import { App } from '@nonu/app/App';
import { setPanelHost } from '@nonu/stores';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { createElectronAdapter } from './host.js';
import 'uiuiui/tokens.css';
import 'uiuiui/themes/index.css';
import 'uiuiui/style.css';
import '@nonu/app/themes/turtle-svn.css';
import './app.css';

const adapter = createElectronAdapter();
setPanelHost(adapter);

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <React.StrictMode>
      <App adapter={adapter} />
    </React.StrictMode>,
  );
}
