import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'vitest';
import { Landing } from './landing.js';

describe('Landing', () => {
  beforeEach(() => {
    window.matchMedia = (media) => Object.assign(new EventTarget(), { matches: false, media, onchange: null, addListener() {}, removeListener() {} });
  });

  test('replaces Log in with the signed-in person’s name and photo linking to the dashboard', async () => {
    const { container } = render(
      <Landing who={() => Promise.resolve({ name: 'Ada Lovelace', picture: 'https://cdn.example.com/ada.jpg' })} />,
    );

    const link = await screen.findByRole('link', { name: 'Ada Lovelace, open the dashboard' });
    expect(link.getAttribute('href')).toBe('/dashboard');
    expect(link.textContent).toBe('Ada Lovelace');

    const img = container.querySelector<HTMLImageElement>('img.account__photo');
    expect(img?.getAttribute('src')).toBe('https://cdn.example.com/ada.jpg');
    expect(img?.getAttribute('referrerpolicy')).toBe('no-referrer');

    fireEvent.error(img as HTMLImageElement);
    expect(container.querySelector('img.account__photo')).toBeNull();
    expect(screen.getByRole('link', { name: 'Ada Lovelace, open the dashboard' }).textContent).toBe('Ada Lovelace');
  });

  test('shows only the name when no photo is available', async () => {
    const { container } = render(<Landing who={() => Promise.resolve({ name: 'Grace Hopper', picture: null })} />);

    const link = await screen.findByRole('link', { name: 'Grace Hopper, open the dashboard' });
    expect(link.getAttribute('href')).toBe('/dashboard');
    expect(container.querySelector('img.account__photo')).toBeNull();
  });
});
