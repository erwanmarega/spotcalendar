import { describe, it, expect, vi, beforeEach } from 'vitest';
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
}));

import { checkTokens, getDemoData } from '../api';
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
  });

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

  it('stores the last visit timestamp', async () => {
    render(<MemoryRouter><Calendar /></MemoryRouter>);
    await screen.findByText('Mode démo');
    expect(localStorage.getItem('spotcal:lastVisit')).toBeTruthy();
  });
});
