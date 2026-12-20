import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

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
}));

import { checkTokens, getDemoData, getSmartReleases, getMissedReleases } from '../api';
import Calendar from '../pages/Calendar';

describe('Calendar page (demo mode)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const store = {};
    vi.stubGlobal('localStorage', {
      getItem: (k) => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: (k) => { delete store[k]; },
      clear: () => {},
    });
    checkTokens.mockRejectedValue(new Error('no session'));
    getDemoData.mockResolvedValue({});
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ json: () => Promise.resolve({}) })));
  });

  afterEach(() => { vi.unstubAllGlobals(); });

  it('opens on the "Pour toi" home tab and can navigate to Artistes, Calendrier and back', async () => {
    render(<MemoryRouter><Calendar /></MemoryRouter>);

    expect(await screen.findByText('Mode démo')).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Navigation principale' });
    expect(nav).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(/sortie|Semaine calme/);

    await userEvent.click(screen.getByRole('button', { name: 'Artistes' }));
    expect(await screen.findByRole('heading', { name: 'Tes artistes' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Calendrier' }));
    expect(screen.queryByRole('heading', { name: 'Tes artistes' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Pour toi' }));
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
  });

  it('navigates through the redesigned Calendrier, Découvertes and Artistes tabs in demo mode', async () => {
    render(<MemoryRouter><Calendar /></MemoryRouter>);
    await screen.findByText('Mode démo');

    await userEvent.click(screen.getByRole('button', { name: 'Calendrier' }));
    expect(await screen.findByRole('region', { name: 'Calendrier des sorties' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/\d{4}$/);
    expect(screen.getByRole('button', { name: 'Mois suivant' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Découvertes' }));
    expect(await screen.findByRole('heading', { level: 1, name: /Découvertes/ })).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: /Tu as peut-être raté/ })).toBeInTheDocument();
    expect(getSmartReleases).not.toHaveBeenCalled();
    expect(getMissedReleases).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Artistes' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Tes artistes' })).toBeInTheDocument();
  });

  it('opens an artist profile from the sidebar and returns to the artist list', async () => {
    render(<MemoryRouter><Calendar /></MemoryRouter>);
    await screen.findByText('Mode démo');
    await userEvent.click(screen.getByRole('button', { name: 'Calendrier' }));

    await userEvent.click(await screen.findByRole('button', { name: /Drake/ }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Drake' })).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: 'Discographie' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Tout \d+/ })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /← Tes artistes/ }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Tes artistes' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1, name: 'Drake' })).not.toBeInTheDocument();
  });

  it('stores the last visit timestamp', async () => {
    render(<MemoryRouter><Calendar /></MemoryRouter>);
    await screen.findByText('Mode démo');
    expect(localStorage.getItem('spotcal:lastVisit')).toBeTruthy();
  });
});
