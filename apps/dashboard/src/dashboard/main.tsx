import 'pane-ui/styles.css';
import '../shared/logo.css';
import './dashboard.css';
import { start } from './start.js';

const root = document.getElementById('root');
if (root === null) throw new Error('The page has no #root element.');

start({ root });
