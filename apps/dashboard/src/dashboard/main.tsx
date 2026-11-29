import './styles.css';
import { createRoot } from 'react-dom/client';
import { DashboardGate } from './dashboard-gate.js';

const root = document.getElementById('root');
if (root === null) throw new Error('The page has no #root element.');

createRoot(root).render(<DashboardGate />);
