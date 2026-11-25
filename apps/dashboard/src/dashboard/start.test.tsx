import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { start } from './start.js';

describe('start', () => {
  const stops: Array<() => void> = [];
  beforeEach(() => {
    window.matchMedia = (media) => Object.assign(new EventTarget(), { matches: false, media, onchange: null, addListener() {}, removeListener() {} });
  });
  afterEach(() => {
    act(() => stops.splice(0).forEach((stop) => stop()));
    document.body.replaceChildren();
  });

  test('opens on Jobs, which is empty', () => {
    const root = document.body.appendChild(document.createElement('div'));
    act(() => void stops.push(start({ root })));
    expect(screen.getByRole('button', { name: 'Jobs' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('No jobs yet');
  });

  test('carries the logo in the sidebar', () => {
    const root = document.body.appendChild(document.createElement('div'));
    act(() => void stops.push(start({ root })));
    expect(screen.getByRole('navigation').contains(screen.getByRole('img', { name: '0dayjobs' }))).toBe(true);
  });
});
