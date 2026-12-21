import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import dayjs from 'dayjs';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

vi.mock('../api', () => ({
  checkTokens: vi.fn(),
  refreshToken: vi.fn(),
  logout: vi.fn(),
  fetchSpotifyData: vi.fn(),
  getEmailPreferences: vi.fn(),
  setEmailPreferences: vi.fn(),
  getDemoData: vi.fn(),
  getSmartReleases: vi.fn(),
  getMissedReleases: vi.fn(),
  getPublicReleases: vi.fn(),
  getPublicArtistAlbums: vi.fn(),
  searchArtists: vi.fn(),
  importPlaylist: vi.fn(),
}));

import * as api from '../api';
import Calendar from '../pages/Calendar';

const id = (n) => String(n).padStart(22, '0');
const stored = (n, name) => ({
  id: id(n), name, images: [], genres: ['rock'],
  external_urls: { spotify: `https://open.spotify.com/artist/${id(n)}` },
});

let store;
const seedGuest = (artists) => {
  store['spotcal:guestMode'] = '1';
  if (artists) store['spotcal:guestArtists'] = JSON.stringify({ v: 1, artists });
};

const renderCalendar = () => render(
  <MemoryRouter initialEntries={['/calendar']}>
    <Routes>
      <Route path="/calendar" element={<Calendar />} />
      <Route path="/" element={<div>Page Accueil</div>} />
      <Route path="/login" element={<div>Page Login</div>} />
    </Routes>
  </MemoryRouter>,
);

const oauthOnly = ['fetchSpotifyData', 'refreshToken', 'getEmailPreferences', 'logout', 'getSmartReleases', 'getMissedReleases'];
const expectNoOAuthCalls = () => oauthOnly.forEach((n) => expect(api[n], n).not.toHaveBeenCalled());

beforeEach(() => {
  vi.clearAllMocks();
  store = {};
  vi.stubGlobal('localStorage', {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
    clear: () => {},
  });
  api.checkTokens.mockRejectedValue(new Error('no session'));
  api.getDemoData.mockResolvedValue({});
  api.getPublicReleases.mockResolvedValue({ releases: [] });
  api.getPublicArtistAlbums.mockResolvedValue({ releases: [] });
  api.searchArtists.mockResolvedValue({ artists: [] });
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('Calendar page (guest mode)', () => {
  it('loads stored artists, fetches public releases with their ids and renders them', async () => {
    seedGuest([stored(1, 'Zed Alpha'), stored(2, 'Yan Beta')]);
    api.getPublicReleases.mockResolvedValue({
      releases: [{
        albumId: 'alb1', date: dayjs().add(3, 'day').format('YYYY-MM-DD'), titre: 'Titre Futur',
        artiste: 'Zed Alpha', type: 'album', groupe: 'album',
        lienSpotify: 'https://open.spotify.com/album/alb1', image: null,
      }],
    });
    renderCalendar();

    expect(await screen.findByText(/tes artistes sont enregistrés sur cet appareil/)).toBeInTheDocument();
    await waitFor(() => expect(api.getPublicReleases.mock.calls[0]?.[0]).toEqual([id(1), id(2)]));
    expect((await screen.findAllByText(/Titre Futur/)).length).toBeGreaterThan(0);
    expect(screen.queryByText('Mode démo')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('never calls OAuth-only api functions', async () => {
    seedGuest([stored(1, 'Zed Alpha')]);
    renderCalendar();
    await waitFor(() => expect(api.getPublicReleases).toHaveBeenCalled());
    await userEvent.click(screen.getByRole('button', { name: 'Découvertes' }));
    await screen.findByText('Les découvertes ont besoin de tes écoutes');
    await userEvent.click(screen.getByRole('button', { name: 'Artistes' }));
    expectNoOAuthCalls();
    expect(api.getDemoData).not.toHaveBeenCalled();
  });

  it('opens the manage panel automatically when the list is empty and skips the releases call', async () => {
    seedGuest();
    renderCalendar();
    expect(await screen.findByRole('dialog', { name: 'Mes artistes' })).toBeInTheDocument();
    expect(api.getPublicReleases).not.toHaveBeenCalled();
    expectNoOAuthCalls();
  });

  it('treats a corrupted stored list as empty and opens the panel', async () => {
    store['spotcal:guestMode'] = '1';
    store['spotcal:guestArtists'] = '{broken';
    renderCalendar();
    expect(await screen.findByRole('dialog', { name: 'Mes artistes' })).toBeInTheDocument();
  });

  it('fetches the discography through getPublicArtistAlbums when opening an artist', async () => {
    seedGuest([stored(1, 'Zed Alpha')]);
    renderCalendar();
    await waitFor(() => expect(api.getPublicReleases).toHaveBeenCalled());
    await userEvent.click(screen.getByRole('button', { name: 'Artistes' }));
    await userEvent.click((await screen.findAllByText('Zed Alpha'))[0]);
    await waitFor(() => expect(api.getPublicArtistAlbums).toHaveBeenCalledWith(id(1)));
    expect(api.fetchSpotifyData).not.toHaveBeenCalled();
  });

  it('filters only followed artists, ignoring accents, case and surrounding spaces', async () => {
    seedGuest([stored(1, 'Népal'), stored(2, 'Alpha Wann')]);
    renderCalendar();
    const sidebar = within(screen.getByRole('complementary'));
    await sidebar.findByText('Alpha Wann');
    const filter = sidebar.getByLabelText('Filtrer mes artistes');
    await userEvent.type(filter, ' nepal ');
    expect(sidebar.getByText('Népal')).toBeVisible();
    expect(sidebar.queryByText('Alpha Wann')).not.toBeInTheDocument();
    expect(sidebar.getByText('1 / 2')).toBeVisible();
    await userEvent.type(filter, 'xyz');
    expect(sidebar.getByText(/Aucun résultat/)).toBeVisible();
    await userEvent.click(sidebar.getByRole('button', { name: 'Effacer la recherche' }));
    expect(filter).toHaveValue('');
    expect(sidebar.getByText('Alpha Wann')).toBeVisible();
    expect(sidebar.getByText('Népal')).toBeVisible();
    expect(api.searchArtists).not.toHaveBeenCalled();
  });

  it('shows the banner and "Gérer mes artistes" reopens the panel', async () => {
    seedGuest([stored(1, 'Zed Alpha')]);
    renderCalendar();
    await screen.findByText(/tes artistes sont enregistrés sur cet appareil/);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const sidebar = within(screen.getByRole('complementary'));
    await userEvent.click(sidebar.getByRole('button', { name: 'Gérer mes artistes' }));
    expect(await screen.findByRole('dialog', { name: 'Mes artistes' })).toBeInTheDocument();
  });

  it('persists a removal and refetches releases once the panel is closed', async () => {
    seedGuest([stored(1, 'Zed Alpha'), stored(2, 'Yan Beta')]);
    renderCalendar();
    await waitFor(() => expect(api.getPublicReleases).toHaveBeenCalledTimes(1));
    await userEvent.click(screen.getAllByRole('button', { name: 'Gérer mes artistes' })[0]);
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Retirer Zed Alpha' }));

    expect(JSON.parse(store['spotcal:guestArtists']).artists.map((a) => a.id)).toEqual([id(2)]);
    expect(api.getPublicReleases).toHaveBeenCalledTimes(1);

    await userEvent.click(within(dialog).getByRole('button', { name: 'Fermer' }));
    await waitFor(() => expect(api.getPublicReleases).toHaveBeenCalledTimes(2));
    expect(api.getPublicReleases.mock.calls.at(-1)[0]).toEqual([id(2)]);
  });

  it('does not refetch releases when the panel is closed without changes', async () => {
    seedGuest([stored(1, 'Zed Alpha')]);
    renderCalendar();
    await waitFor(() => expect(api.getPublicReleases).toHaveBeenCalledTimes(1));
    await userEvent.click(screen.getAllByRole('button', { name: 'Gérer mes artistes' })[0]);
    await userEvent.click(await screen.findByRole('button', { name: 'Fermer' }));
    await new Promise((r) => setTimeout(r, 50));
    expect(api.getPublicReleases).toHaveBeenCalledTimes(1);
  });

  it('shows the public releases error without crashing', async () => {
    seedGuest([stored(1, 'Zed Alpha')]);
    api.getPublicReleases.mockRejectedValue(new Error('Service indisponible'));
    renderCalendar();
    await waitFor(() => expect(api.getPublicReleases).toHaveBeenCalled());
    expect(await screen.findByText(/tes artistes sont enregistrés sur cet appareil/)).toBeInTheDocument();
  });

  it('"Quitter le mode sans compte" clears the flag, keeps the list and goes home', async () => {
    seedGuest([stored(1, 'Zed Alpha')]);
    renderCalendar();
    await waitFor(() => expect(api.getPublicReleases).toHaveBeenCalled());
    await userEvent.click(within(screen.getByRole('complementary')).getByText('Mode sans compte'));
    await userEvent.click(screen.getByRole('button', { name: 'Quitter le mode sans compte' }));
    expect(await screen.findByText('Page Accueil')).toBeInTheDocument();
    expect(store['spotcal:guestMode']).toBeUndefined();
    expect(store['spotcal:guestArtists']).toBeDefined();
    expect(api.logout).not.toHaveBeenCalled();
  });

  it('sidebar "Se connecter avec Spotify" navigates to /login', async () => {
    seedGuest([stored(1, 'Zed Alpha')]);
    renderCalendar();
    await waitFor(() => expect(api.getPublicReleases).toHaveBeenCalled());
    await userEvent.click(within(screen.getByRole('complementary')).getByText('Mode sans compte'));
    await userEvent.click(screen.getByRole('button', { name: /Se connecter avec Spotify/ }));
    expect(await screen.findByText('Page Login')).toBeInTheDocument();
  });

  it('Discover tab connect button navigates to /login', async () => {
    seedGuest([stored(1, 'Zed Alpha')]);
    renderCalendar();
    await waitFor(() => expect(api.getPublicReleases).toHaveBeenCalled());
    await userEvent.click(screen.getByRole('button', { name: 'Découvertes' }));
    const empty = (await screen.findByText('Les découvertes ont besoin de tes écoutes')).parentElement;
    await userEvent.click(within(empty).getByRole('button', { name: /Se connecter avec Spotify/ }));
    expect(await screen.findByText('Page Login')).toBeInTheDocument();
  });
});

describe('Calendar page mode precedence', () => {
  it('falls back to demo mode when no guest flag is set', async () => {
    renderCalendar();
    expect(await screen.findByText('Mode démo')).toBeInTheDocument();
    expect(api.getPublicReleases).not.toHaveBeenCalled();
    expect(screen.queryByText(/tes artistes sont enregistrés/)).not.toBeInTheDocument();
  });

  it('ignores stored guest artists when the flag is absent', async () => {
    store['spotcal:guestArtists'] = JSON.stringify({ v: 1, artists: [stored(1, 'Zed Alpha')] });
    renderCalendar();
    expect(await screen.findByText('Mode démo')).toBeInTheDocument();
    expect(api.getPublicReleases).not.toHaveBeenCalled();
  });

  it('Spotify mode wins over guest mode when tokens exist', async () => {
    seedGuest([stored(1, 'Zed Alpha')]);
    api.checkTokens.mockResolvedValue({ access_token_exists: true, expires_at: String(Date.now() + 3_600_000) });
    api.fetchSpotifyData.mockResolvedValue(null);
    api.getEmailPreferences.mockResolvedValue({ enabled: false });
    renderCalendar();
    await waitFor(() => expect(api.fetchSpotifyData).toHaveBeenCalled());
    expect(api.getEmailPreferences).toHaveBeenCalled();
    expect(api.getPublicReleases).not.toHaveBeenCalled();
    expect(screen.queryByText(/tes artistes sont enregistrés/)).not.toBeInTheDocument();
    expect(screen.queryByText('Mode démo')).not.toBeInTheDocument();
  });

  it('sends a Spotify account that is not allowlisted (403) back to /login', async () => {
    api.checkTokens.mockResolvedValue({ access_token_exists: true, expires_at: String(Date.now() + 3_600_000) });
    api.fetchSpotifyData.mockRejectedValue(new Error('Erreur HTTP : 403 - Échec de la requête Spotify'));
    api.logout.mockResolvedValue({});
    renderCalendar();
    expect(await screen.findByText('Page Login')).toBeInTheDocument();
    expect(api.logout).toHaveBeenCalled();
    expect(api.fetchSpotifyData).toHaveBeenCalledTimes(1);
    expect(api.fetchSpotifyData).toHaveBeenCalledWith('me');
  });
});
