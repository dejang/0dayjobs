import { createRoot, hydrateRoot } from 'react-dom/client';
import { Landing } from './landing.js';

const root = document.getElementById('root');
if (root === null) throw new Error('The page has no #root element.');

if (root.firstElementChild) hydrateRoot(root, <Landing />);
else createRoot(root).render(<Landing />);
