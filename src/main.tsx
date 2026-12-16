import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {initExtensionRuntimeSync, seedExtensionPresetsOnce} from './utils/extRuntime';

const renderApp = () => {
  createRoot(document.getElementById('root')!).render(<App />);
};

if (initExtensionRuntimeSync()) {
  void seedExtensionPresetsOnce().finally(renderApp);
} else {
  renderApp();
}
