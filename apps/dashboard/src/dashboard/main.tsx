import 'pane-ui/styles.css';
import '@/shared/logo.css';
import './dashboard.css';
import { createRoot } from 'react-dom/client';
import { Dashboard } from './dashboard.js';

const root = document.getElementById('root');
if (root === null) throw new Error('The page has no #root element.');

createRoot(root).render(<Dashboard />);
