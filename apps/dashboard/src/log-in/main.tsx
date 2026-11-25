import 'pane-ui/styles.css';
import '../shared/logo.css';
import './log-in.css';
import './provider-button.css';
import { start } from './start.js';

const root = document.getElementById('root');
if (root === null) throw new Error('The page has no #root element.');

start({
  root,
  search: window.location.search,
  origin: window.location.origin,
  browser: {
    open: (url) => window.location.assign(url),
    replace: (url) => window.location.replace(url),
  },
  fetcher: (url, init) => fetch(url, init),
});
