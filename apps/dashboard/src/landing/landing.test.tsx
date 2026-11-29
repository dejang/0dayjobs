import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'vitest';
import { Landing } from './landing.js';
import { LandingLinksBuilder } from './links.js';

describe('Landing', () => {
  beforeEach(() => {
    window.matchMedia = (media) => Object.assign(new EventTarget(), { matches: false, media, onchange: null, addListener() {}, removeListener() {} });
  });

  test('replaces Log in with the signed-in person’s name and photo linking to the dashboard', async () => {
    render(<Landing who={() => Promise.resolve({ name: 'Ada Lovelace', picture: 'https://cdn.example.com/ada.jpg' })} />);

    const link = await screen.findByRole('link', { name: 'Ada Lovelace, open the dashboard' });
    expect(link.getAttribute('href')).toBe('/dashboard');
    expect(link.textContent).toBe('Ada Lovelace');

    const img = link.querySelector<HTMLImageElement>('img');
    expect(img?.getAttribute('src')).toBe('https://cdn.example.com/ada.jpg');
    expect(img?.getAttribute('referrerpolicy')).toBe('no-referrer');

    fireEvent.error(img as HTMLImageElement);
    expect(link.querySelector('img')).toBeNull();
    expect(screen.getByRole('link', { name: 'Ada Lovelace, open the dashboard' }).textContent).toBe('Ada Lovelace');
  });

  test('sends its outside links to the repository it is given', async () => {
    render(<Landing who={() => Promise.resolve(null)} links={new LandingLinksBuilder('https://git.example.com/fork').build()} />);

    expect((await screen.findByRole('link', { name: 'GitHub' })).getAttribute('href')).toBe('https://git.example.com/fork');
    expect(screen.getByRole('link', { name: 'Open GitHub' }).getAttribute('href')).toBe('https://git.example.com/fork');
    expect(screen.getAllByRole('link', { name: 'Report a problem' }).map((link) => link.getAttribute('href'))).toEqual([
      'https://git.example.com/fork/issues',
      'https://git.example.com/fork/issues',
    ]);
    expect(screen.getByRole('link', { name: 'AGPL-3.0' }).getAttribute('href')).toBe('https://git.example.com/fork/blob/main/LICENSE');
  });

  test('asks what work the person does, in a search that names the dashboard', async () => {
    render(<Landing who={() => Promise.resolve(null)} />);

    await screen.findByRole('link', { name: 'Log in' });
    const work = screen.getByRole('textbox', { name: 'What work do you do?' });
    fireEvent.change(work, { target: { value: 'nurse' } });

    expect((work as HTMLInputElement).value).toBe('nurse');
    expect(work.getAttribute('name')).toBe('q');
    expect(screen.getByRole('search').getAttribute('action')).toBe('/dashboard');
    expect(screen.getByRole('button', { name: 'Find a job' }).getAttribute('type')).toBe('submit');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('See a job the day it’s posted.');
  });

  test('shows only the name when no photo is available', async () => {
    const { container } = render(<Landing who={() => Promise.resolve({ name: 'Grace Hopper', picture: null })} />);

    const link = await screen.findByRole('link', { name: 'Grace Hopper, open the dashboard' });
    expect(link.getAttribute('href')).toBe('/dashboard');
    expect(container.querySelector('img.account__photo')).toBeNull();
  });
});
