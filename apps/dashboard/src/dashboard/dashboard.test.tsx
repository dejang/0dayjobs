import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PaneProvider } from 'pane-ui/provider';
import { beforeEach, describe, expect, test } from 'vitest';
import { Dashboard } from './dashboard.js';

function renderDashboard() {
  return render(
    <PaneProvider>
      <Dashboard />
    </PaneProvider>,
  );
}

describe('Dashboard', () => {
  beforeEach(() => {
    window.matchMedia = (media) => Object.assign(new EventTarget(), { matches: false, media, onchange: null, addListener() {}, removeListener() {} });
  });

  test('opens on New today with the first mock job selected', () => {
    renderDashboard();
    expect(screen.getByRole('button', { name: /New today/ }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Senior Rust Engineer');
  });

  test('carries the logo in the sidebar', () => {
    renderDashboard();
    expect(screen.getByRole('navigation', { name: 'Saved searches' }).contains(screen.getByRole('img', { name: '0dayjobs' }))).toBe(true);
  });

  test('shows the clicked job in the detail pane', async () => {
    renderDashboard();
    await userEvent.click(screen.getByText('Design Engineer'));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Design Engineer');
  });
});
