import { renderToString } from 'react-dom/server';
import { Landing } from './landing.js';

/** The page as it is before anything is known about the visit. The browser's first render has to match. */
export default function draw(): string {
  return renderToString(<Landing />);
}
