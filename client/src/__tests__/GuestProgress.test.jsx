import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import dayjs from 'dayjs';
import Calendar from '../pages/Calendar';
import { checkTokens, getPublicReleases } from '../api';

vi.mock('../api', () => ({ checkTokens: vi.fn(), getPublicReleases: vi.fn() }));

const artists = Array.from({ length: 5 }, (_, i) => ({
  id: String(i).padStart(22, '0'), name: 'Artist ' + i, images: [], genres: [],
}));
const ids = artists.map(a => a.id);
const album = {
  albumId: 'a', titre: 'First album', artiste: artists[0].name,
  date: dayjs().add(1, 'day').format('YYYY-MM-DD'), type: 'album', groupe: 'album',
};

beforeEach(() => {
  const values = {
    'spotcal:guestMode': '1',
    'spotcal:guestArtists': JSON.stringify({ v: 1, artists }),
  };
  vi.stubGlobal('localStorage', { getItem: key => values[key] ?? null });
  checkTokens.mockRejectedValue(new Error('no session'));
  getPublicReleases.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

it('shows the first releases before later batches finish and keeps them after the merge', async () => {
  let finish;
  getPublicReleases.mockResolvedValueOnce({ releases: [album] })
    .mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  render(<MemoryRouter><Calendar /></MemoryRouter>);
  await screen.findAllByText(/First album/);
  expect(getPublicReleases.mock.calls.map(([batch]) => batch)).toEqual([ids.slice(0, 2), ids.slice(2)]);
  finish({ releases: [{ ...album, albumId: 'b', artiste: artists[3].name, titre: 'Second album' }] });
  await screen.findAllByText(/Second album/);
  expect(screen.getAllByText(/First album/).length).toBeGreaterThan(0);
});

it('warns on a partial response and allows recovery without a reload', async () => {
  getPublicReleases.mockResolvedValueOnce({ releases: [album], failed: 1 })
    .mockResolvedValue({ releases: [] });
  render(<MemoryRouter><Calendar /></MemoryRouter>);
  await screen.findByText(/Calendrier incomplet/i);
  await userEvent.click(screen.getByRole('button', { name: /réessayer/i }));
  await waitFor(() => expect(screen.queryByText(/Calendrier incomplet/i)).toBeNull());
  expect(getPublicReleases.mock.calls.length).toBeGreaterThan(2);
});

it('loads 200 distinct artists in at most five requests', async () => {
  const full = Array.from({ length: 200 }, (_, i) => ({
    ...artists[0], id: String(i).padStart(22, '0'), name: 'Artist ' + i,
  }));
  localStorage.getItem = key => ({
    'spotcal:guestMode': '1',
    'spotcal:guestArtists': JSON.stringify({ v: 1, artists: full }),
  })[key] ?? null;
  getPublicReleases.mockResolvedValue({ releases: [] });
  render(<MemoryRouter><Calendar /></MemoryRouter>);
  await waitFor(() => expect(getPublicReleases.mock.calls.flatMap(([batch]) => batch))
    .toEqual(full.map(a => a.id)));
  expect(getPublicReleases.mock.calls.length).toBeLessThanOrEqual(5);
});

it('automatically retries a partial batch after a short cooldown before advancing', async () => {
  getPublicReleases.mockResolvedValueOnce({ releases: [], failed: 1, retryAfterSeconds: 0.05 })
    .mockResolvedValueOnce({ releases: [album] })
    .mockResolvedValue({ releases: [] });
  render(<MemoryRouter><Calendar /></MemoryRouter>);
  await screen.findAllByText(/First album/);
  expect(getPublicReleases.mock.calls.map(([batch]) => batch))
    .toEqual([ids.slice(0, 2), ids.slice(0, 2), ids.slice(2)]);
  expect(screen.queryByText(/Calendrier incomplet/i)).toBeNull();
});
