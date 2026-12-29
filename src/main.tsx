import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {initExtensionRuntimeSync, seedExtensionPresetsOnce} from './utils/extRuntime';
import {FirebaseErrorBoundary} from './components/FirebaseErrorBoundary';

const renderApp = () => {
  createRoot(document.getElementById('root')!).render(
    <FirebaseErrorBoundary>
      <App />
    </FirebaseErrorBoundary>
  );
};

if (
  import.meta.env.DEV &&
  typeof window !== 'undefined' &&
  window.location.protocol !== 'chrome-extension:' &&
  'serviceWorker' in navigator
) {
  navigator.serviceWorker
    .getRegistrations()
    .then((regs) => {
      for (const reg of regs) {
        void reg.unregister();
      }
    })
    .catch(() => {
      // Ignore SW cleanup errors in sandboxed iframes
    });
}

if (initExtensionRuntimeSync()) {
  void seedExtensionPresetsOnce().finally(renderApp);
} else {
  renderApp();
}
