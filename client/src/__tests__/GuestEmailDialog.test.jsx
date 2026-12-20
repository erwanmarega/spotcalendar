import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('../api', () => ({ subscribeGuestEmail: vi.fn() }));

import * as api from '../api';
import GuestEmailDialog from '../components/calendar/GuestEmailDialog';

let store;
beforeEach(() => {
  vi.clearAllMocks();
  store = {};
  vi.stubGlobal('localStorage', {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
  });
});
afterEach(() => { vi.unstubAllGlobals(); });

const setup = (over = {}) => {
  const props = { open: true, onClose: vi.fn(), artistIds: ['a1', 'a2'], onSubscribed: vi.fn(), ...over };
  render(<GuestEmailDialog {...props} />);
  return props;
};

describe('GuestEmailDialog', () => {
  it('renders nothing when closed', () => {
    setup({ open: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('is an accessible modal with the input focused, consent text and privacy link', () => {
    setup();
    const dialog = screen.getByRole('dialog', { name: 'Récap du lundi' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByLabelText('Adresse email')).toHaveFocus();
    expect(screen.getByText(/Chaque lundi, un email avec les sorties/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Confidentialité' })).toHaveAttribute('href', '/privacy');
  });

  it('subscribes, saves the credentials and shows the confirmation view', async () => {
    api.subscribeGuestEmail.mockResolvedValue({ id: 'sub-1', secret: 'sec', status: 'pending' });
    const props = setup();
    await userEvent.type(screen.getByLabelText('Adresse email'), 'me@ex.fr');
    await userEvent.click(screen.getByRole('button', { name: 'Recevoir le récap' }));
    expect(await screen.findByText(/Vérifie ta boîte mail/)).toBeInTheDocument();
    expect(api.subscribeGuestEmail).toHaveBeenCalledWith('me@ex.fr', ['a1', 'a2']);
    expect(JSON.parse(store['spotcal:guestSub'])).toEqual({ id: 'sub-1', secret: 'sec' });
    expect(props.onSubscribed).toHaveBeenCalledWith({ id: 'sub-1', secret: 'sec' });
  });

  it('shows the server error and stores nothing', async () => {
    api.subscribeGuestEmail.mockRejectedValue(new Error('Adresse invalide'));
    setup();
    await userEvent.type(screen.getByLabelText('Adresse email'), 'me@ex.fr');
    await userEvent.click(screen.getByRole('button', { name: 'Recevoir le récap' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Adresse invalide');
    expect(store['spotcal:guestSub']).toBeUndefined();
  });

  it('guards against double submit', async () => {
    let resolve;
    api.subscribeGuestEmail.mockReturnValue(new Promise((r) => { resolve = r; }));
    setup();
    await userEvent.type(screen.getByLabelText('Adresse email'), 'me@ex.fr');
    await userEvent.type(screen.getByLabelText('Adresse email'), '{Enter}{Enter}');
    expect(api.subscribeGuestEmail).toHaveBeenCalledTimes(1);
    resolve({ id: 'i', secret: 's' });
    await waitFor(() => expect(screen.getByText(/Vérifie ta boîte mail/)).toBeInTheDocument());
  });

  it('closes on Escape and on backdrop click', async () => {
    const props = setup();
    await userEvent.keyboard('{Escape}');
    expect(props.onClose).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('dialog').parentElement);
    expect(props.onClose).toHaveBeenCalledTimes(2);
  });
});
