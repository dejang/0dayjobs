import { defineConfig } from 'vite';
import { oneBundle } from './vite/one-bundle.js';

export default defineConfig(oneBundle(import.meta.dirname, 'dashboard'));
