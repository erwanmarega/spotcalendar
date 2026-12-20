import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

vi.mock('../api', () => ({
  checkTokens: vi.fn(), refreshToken: vi.fn(), logout: vi.fn(), fetchSpotifyData: vi.fn(),
  getEmailPreferences: vi.fn(), setEmailPreferences: vi.fn(), getDemoData: vi.fn(),
  getPublicReleases: vi.fn(), getPublicArtistAlbums: vi.fn(), searchArtists: vi.fn(), importPlaylist: vi.fn(),
  subscribeGuestEmail: vi.fn(), getGuestSubscription: vi.fn(),
  updateGuestSubscriptionArtists: vi.fn(), deleteGuestSubscription: vi.fn(),
}));

import * as api from '../api';
import Calendar from '../pages/Calendar';

const id = (n) => String(n).padStart(22, '0');
const stored = (n, name) => ({
  id: id(n), name, images: [], genres: ['rock'],
  external_urls: { spotify: `https://open.spotify.com/artist/${id(n)}` },
});
const SUB = { id: 'sub-1', secret: 'sec' };

let store;
const seedGuest = (sub = true) => {
  store['spotcal:guestMode'] = '1';
  store['spotcal:guestArtists'] = JSON.stringify({ v: 1, artists: [stored(1, 'Zed Alpha'), stored(2, 'Yan Beta')] });
  if (sub) store['spotcal:guestSub'] = JSON.stringify(SUB);
};
const renderCalendar = () => render(
  <MemoryRouter initialEntries={['/calendar']}>
    <Routes>
      <Route path="/calendar" element={<Calendar />} />
      <Route path="/" element={<div>Page Accueil</div>} />
    </Routes>
  </MemoryRouter>,
);
const subApi = ['getGuestSubscription', 'updateGuestSubscriptionArtists', 'deleteGuestSubscription', 'subscribeGuestEmail'];
const switchEl = () => screen.getByRole('switch', { name: 'Récap du lundi par email' });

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
  api.getEmailPreferences.mockResolvedValue({ enabled: false });
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('Calendar guest email recap', () => {
  it('reflects an active subscription in the sidebar', async () => {
    seedGuest();
    api.getGuestSubscription.mockResolvedValue({ status: 'active' });
    renderCalendar();
    expect(await screen.findByText('Chaque lundi par email')).toBeInTheDocument();
    expect(api.getGuestSubscription).toHaveBeenCalledWith(SUB);
    expect(switchEl()).toHaveAttribute('aria-checked', 'true');
  });

  it('reflects a pending subscription', async () => {
    seedGuest();
    api.getGuestSubscription.mockResolvedValue({ status: 'pending' });
    renderCalendar();
    expect(await screen.findByText(/En attente de confirmation/)).toBeInTheDocument();
  });

  it.each([404, 401])('clears the local subscription on %i', async (status) => {
    seedGuest();
    api.getGuestSubscription.mockRejectedValue(Object.assign(new Error('x'), { status }));
    renderCalendar();
    await waitFor(() => expect(store['spotcal:guestSub']).toBeUndefined());
    expect(switchEl()).toHaveAttribute('aria-checked', 'false');
  });

  it('keeps the local subscription on other errors', async () => {
    seedGuest();
    api.getGuestSubscription.mockRejectedValue(Object.assign(new Error('x'), { status: 500 }));
    renderCalendar();
    await waitFor(() => expect(api.getGuestSubscription).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(store['spotcal:guestSub']).toBeDefined();
    expect(switchEl()).toHaveAttribute('aria-checked', 'false');
  });

  it('toggling off deletes the subscription and clears it locally', async () => {
    seedGuest();
    api.getGuestSubscription.mockResolvedValue({ status: 'active' });
    api.deleteGuestSubscription.mockResolvedValue(null);
    renderCalendar();
    await screen.findByText('Chaque lundi par email');
    await userEvent.click(switchEl());
    await waitFor(() => expect(api.deleteGuestSubscription).toHaveBeenCalledWith(SUB));
    await waitFor(() => expect(store['spotcal:guestSub']).toBeUndefined());
    expect(switchEl()).toHaveAttribute('aria-checked', 'false');
  });

  it('keeps the state when the delete fails with a non-404 error', async () => {
    seedGuest();
    api.getGuestSubscription.mockResolvedValue({ status: 'active' });
    api.deleteGuestSubscription.mockRejectedValue(Object.assign(new Error('x'), { status: 500 }));
    renderCalendar();
    await screen.findByText('Chaque lundi par email');
    await userEvent.click(switchEl());
    await waitFor(() => expect(api.deleteGuestSubscription).toHaveBeenCalled());
    expect(store['spotcal:guestSub']).toBeDefined();
    expect(switchEl()).toHaveAttribute('aria-checked', 'true');
  });

  it('toggling on opens the email dialog and a successful subscription sets pending', async () => {
    seedGuest(false);
    api.subscribeGuestEmail.mockResolvedValue({ id: 'n', secret: 'ns', status: 'pending' });
    renderCalendar();
    await waitFor(() => expect(api.getPublicReleases).toHaveBeenCalled());
    expect(api.getGuestSubscription).not.toHaveBeenCalled();
    await userEvent.click(switchEl());
    const dialog = await screen.findByRole('dialog', { name: 'Récap du lundi' });
    await userEvent.type(within(dialog).getByLabelText('Adresse email'), 'me@ex.fr');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Recevoir le récap' }));
    await waitFor(() => expect(api.subscribeGuestEmail).toHaveBeenCalledWith('me@ex.fr', [id(1), id(2)]));
    expect(await screen.findByText(/En attente de confirmation/)).toBeInTheDocument();
  });

  it('pushes the new list when the panel closes after a change and a subscription exists', async () => {
    seedGuest();
    api.getGuestSubscription.mockResolvedValue({ status: 'active' });
    api.updateGuestSubscriptionArtists.mockResolvedValue(null);
    renderCalendar();
    await screen.findByText('Chaque lundi par email');
    await userEvent.click(screen.getAllByRole('button', { name: 'Gérer mes artistes' })[0]);
    const panel = await screen.findByRole('dialog', { name: 'Mes artistes' });
    await userEvent.click(within(panel).getByRole('button', { name: 'Retirer Zed Alpha' }));
    await userEvent.click(within(panel).getByRole('button', { name: 'Fermer' }));
    await waitFor(() => expect(api.updateGuestSubscriptionArtists).toHaveBeenCalledWith(SUB, [id(2)]));
  });

  it('clears the local subscription when the update answers 404', async () => {
    seedGuest();
    api.getGuestSubscription.mockResolvedValue({ status: 'active' });
    api.updateGuestSubscriptionArtists.mockRejectedValue(Object.assign(new Error('x'), { status: 404 }));
    renderCalendar();
    await screen.findByText('Chaque lundi par email');
    await userEvent.click(screen.getAllByRole('button', { name: 'Gérer mes artistes' })[0]);
    const panel = await screen.findByRole('dialog', { name: 'Mes artistes' });
    await userEvent.click(within(panel).getByRole('button', { name: 'Retirer Zed Alpha' }));
    await userEvent.click(within(panel).getByRole('button', { name: 'Fermer' }));
    await waitFor(() => expect(store['spotcal:guestSub']).toBeUndefined());
    expect(switchEl()).toHaveAttribute('aria-checked', 'false');
  });

  it('does not push artists without a subscription or without changes', async () => {
    seedGuest(false);
    renderCalendar();
    await waitFor(() => expect(api.getPublicReleases).toHaveBeenCalled());
    await userEvent.click(screen.getAllByRole('button', { name: 'Gérer mes artistes' })[0]);
    const panel = await screen.findByRole('dialog', { name: 'Mes artistes' });
    await userEvent.click(within(panel).getByRole('button', { name: 'Retirer Zed Alpha' }));
    await userEvent.click(within(panel).getByRole('button', { name: 'Fermer' }));
    await new Promise((r) => setTimeout(r, 30));
    expect(api.updateGuestSubscriptionArtists).not.toHaveBeenCalled();
  });

  it('never calls subscription endpoints in demo mode', async () => {
    store['spotcal:guestSub'] = JSON.stringify(SUB);
    renderCalendar();
    await waitFor(() => expect(api.getDemoData).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    subApi.forEach((n) => expect(api[n], n).not.toHaveBeenCalled());
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  it('never calls subscription endpoints in Spotify mode', async () => {
    store['spotcal:guestSub'] = JSON.stringify(SUB);
    api.checkTokens.mockResolvedValue({ access_token_exists: true, expires_at: String(Date.now() + 3600000) });
    api.fetchSpotifyData.mockResolvedValue({ artists: { items: [] }, items: [] });
    renderCalendar();
    await waitFor(() => expect(api.getEmailPreferences).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    subApi.forEach((n) => expect(api[n], n).not.toHaveBeenCalled());
  });
});
