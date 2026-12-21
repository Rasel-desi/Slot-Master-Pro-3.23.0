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

if (initExtensionRuntimeSync()) {
  void seedExtensionPresetsOnce().finally(renderApp);
} else {
  renderApp();
}
