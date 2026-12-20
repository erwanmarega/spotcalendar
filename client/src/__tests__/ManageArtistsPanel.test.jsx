import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';

vi.mock('../api', () => ({
  searchArtists: vi.fn(),
  importLastfm: vi.fn(),
  importPlaylist: vi.fn(),
}));

import { searchArtists, importLastfm, importPlaylist } from '../api';
import ManageArtistsPanel from '../components/calendar/ManageArtistsPanel';
import { GUEST_ARTISTS_MAX } from '../components/calendar/guestArtists';

const id = (n) => String(n).padStart(22, '0');
const art = (n, over = {}) => ({
  id: id(n), name: `Artist ${n}`, images: [], genres: ['rock'],
  external_urls: { spotify: `https://open.spotify.com/artist/${id(n)}` }, ...over,
});

const setup = (over = {}) => {
  const props = { open: true, onClose: vi.fn(), artists: [], onChange: vi.fn(), ...over };
  return { props, ...render(<ManageArtistsPanel {...props} />) };
};

const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const flush = (ms = 300) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  searchArtists.mockResolvedValue({ artists: [art(1)] });
});
afterEach(() => { vi.useRealTimers(); });

describe('ManageArtistsPanel', () => {
  it('shows help tooltips on hover, focus and tap', () => {
    setup();
    const btn = screen.getByRole('button', { name: 'Aide : Importer depuis Last.fm' });
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    fireEvent.mouseEnter(btn.parentElement);
    expect(screen.getByRole('tooltip')).toHaveTextContent('last.fm/user/');
    expect(btn).toHaveAttribute('aria-describedby', screen.getByRole('tooltip').id);
    fireEvent.mouseLeave(btn.parentElement);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    fireEvent.focus(screen.getByRole('button', { name: 'Aide : Importer une playlist publique' }));
    expect(screen.getByRole('tooltip')).toHaveTextContent('Copier le lien');
    fireEvent.blur(screen.getByRole('button', { name: 'Aide : Importer une playlist publique' }));
    fireEvent.click(screen.getByRole('button', { name: 'Aide : Rechercher un artiste' }));
    expect(screen.getByRole('tooltip')).toHaveTextContent('2 lettres minimum');
  });

  it('renders nothing when closed', () => {
    setup({ open: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('renders an accessible dialog with the counter', () => {
    setup({ artists: [art(1), art(2)] });
    expect(screen.getByRole('dialog', { name: 'Mes artistes' })).toBeInTheDocument();
    expect(screen.getByText(`2 / ${GUEST_ARTISTS_MAX}`)).toBeInTheDocument();
  });

  it('shows an empty-list message', () => {
    setup();
    expect(screen.getByText(/Ta liste est vide/)).toBeInTheDocument();
  });

  describe('search', () => {
    it('debounces: no call before 300ms, a single call after', async () => {
      setup();
      type('Rechercher un artiste', 'dr');
      type('Rechercher un artiste', 'dra');
      await flush(299);
      expect(searchArtists).not.toHaveBeenCalled();
      await flush(1);
      expect(searchArtists).toHaveBeenCalledTimes(1);
      expect(searchArtists).toHaveBeenCalledWith('dra');
    });

    it('does not search below 2 characters (after trim)', async () => {
      setup();
      type('Rechercher un artiste', 'a');
      await flush(500);
      type('Rechercher un artiste', ' b ');
      await flush(500);
      expect(searchArtists).not.toHaveBeenCalled();
    });

    it('shows results and adds one through onChange with the merged list', async () => {
      const existing = [art(9)];
      const { props } = setup({ artists: existing });
      type('Rechercher un artiste', 'artist');
      await flush();
      fireEvent.click(screen.getByRole('button', { name: 'Ajouter Artist 1' }));
      expect(props.onChange).toHaveBeenCalledTimes(1);
      expect(props.onChange.mock.calls[0][0].map((a) => a.id)).toEqual([id(9), id(1)]);
    });

    it('shows "Ajouté" instead of the button for artists already in the list', async () => {
      setup({ artists: [art(1)] });
      type('Rechercher un artiste', 'artist');
      await flush();
      expect(screen.getByText('Ajouté')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Ajouter Artist 1' })).not.toBeInTheDocument();
    });

    it('shows "Aucun résultat." for an empty response', async () => {
      searchArtists.mockResolvedValue({ artists: [] });
      setup();
      type('Rechercher un artiste', 'zzzz');
      await flush();
      expect(screen.getByText('Aucun résultat.')).toBeInTheDocument();
    });

    it('displays the error message when the search fails', async () => {
      searchArtists.mockRejectedValue(new Error('Trop de requêtes'));
      setup();
      type('Rechercher un artiste', 'drake');
      await flush();
      expect(screen.getByRole('alert')).toHaveTextContent('Trop de requêtes');
    });

    it('ignores an out-of-order (stale) response', async () => {
      let resolveFirst;
      searchArtists
        .mockImplementationOnce(() => new Promise((r) => { resolveFirst = r; }))
        .mockResolvedValueOnce({ artists: [art(2)] });
      setup();
      type('Rechercher un artiste', 'first');
      await flush();
      type('Rechercher un artiste', 'second');
      await flush();
      expect(screen.getByText('Artist 2')).toBeInTheDocument();
      await act(async () => { resolveFirst({ artists: [art(1)] }); });
      expect(screen.queryByText('Artist 1')).not.toBeInTheDocument();
      expect(screen.getByText('Artist 2')).toBeInTheDocument();
    });

    it('clears results when the query goes back under 2 chars', async () => {
      setup();
      type('Rechercher un artiste', 'artist');
      await flush();
      expect(screen.getByText('Artist 1')).toBeInTheDocument();
      type('Rechercher un artiste', 'a');
      expect(screen.queryByText('Artist 1')).not.toBeInTheDocument();
    });
  });

  describe('list', () => {
    it('removes an artist via its labelled button', () => {
      const { props } = setup({ artists: [art(1), art(2)] });
      fireEvent.click(screen.getByRole('button', { name: 'Retirer Artist 1' }));
      expect(props.onChange).toHaveBeenCalledWith([expect.objectContaining({ id: id(2) })]);
    });

    it('shows the limit message and disables adding when full', async () => {
      const full = Array.from({ length: GUEST_ARTISTS_MAX }, (_, i) => art(i + 1));
      searchArtists.mockResolvedValue({ artists: [art(5000)] });
      setup({ artists: full });
      expect(screen.getByText(/atteint la limite de 200 artistes/)).toBeInTheDocument();
      expect(screen.getByText(`${GUEST_ARTISTS_MAX} / ${GUEST_ARTISTS_MAX}`)).toBeInTheDocument();
      type('Rechercher un artiste', 'artist');
      await flush();
      expect(screen.getByRole('button', { name: 'Ajouter Artist 5000' })).toBeDisabled();
    });
  });

  describe('imports', () => {
    it('Last.fm success reports added and unmatched counts and merges artists', async () => {
      importLastfm.mockResolvedValue({ artists: [art(1), art(2)], unmatched: ['x', 'y', 'z'] });
      const { props } = setup();
      type('Importer depuis Last.fm', '  bob ');
      fireEvent.submit(screen.getByLabelText('Importer depuis Last.fm').closest('form'));
      await flush(0);
      expect(importLastfm).toHaveBeenCalledWith('bob');
      expect(screen.getByRole('status')).toHaveTextContent('2 artistes ajoutés · 3 non trouvés');
      expect(props.onChange.mock.calls[0][0]).toHaveLength(2);
    });

    it('uses singular wording for one artist', async () => {
      importLastfm.mockResolvedValue({ artists: [art(1)], unmatched: ['x'] });
      setup();
      type('Importer depuis Last.fm', 'bob');
      fireEvent.submit(screen.getByLabelText('Importer depuis Last.fm').closest('form'));
      await flush(0);
      expect(screen.getByRole('status')).toHaveTextContent('1 artiste ajouté · 1 non trouvé');
    });

    it('Last.fm error shows the server message', async () => {
      importLastfm.mockRejectedValue(new Error('Utilisateur Last.fm introuvable'));
      const { props } = setup();
      type('Importer depuis Last.fm', 'ghost');
      fireEvent.submit(screen.getByLabelText('Importer depuis Last.fm').closest('form'));
      await flush(0);
      expect(screen.getByRole('alert')).toHaveTextContent('Utilisateur Last.fm introuvable');
      expect(props.onChange).not.toHaveBeenCalled();
    });

    it('playlist import calls importPlaylist and shows the result', async () => {
      importPlaylist.mockResolvedValue({ artists: [art(3)], unmatched: [] });
      const { props } = setup();
      type('Importer une playlist publique', 'https://open.spotify.com/playlist/abc');
      fireEvent.submit(screen.getByLabelText('Importer une playlist publique').closest('form'));
      await flush(0);
      expect(importPlaylist).toHaveBeenCalledWith('https://open.spotify.com/playlist/abc');
      expect(screen.getByRole('status')).toHaveTextContent('1 artiste ajouté');
      expect(props.onChange).toHaveBeenCalledTimes(1);
    });

    it('explains when everything was already in the list', async () => {
      importPlaylist.mockResolvedValue({ artists: [art(1)], unmatched: [] });
      const { props } = setup({ artists: [art(1)] });
      type('Importer une playlist publique', 'https://open.spotify.com/playlist/abc');
      fireEvent.submit(screen.getByLabelText('Importer une playlist publique').closest('form'));
      await flush(0);
      expect(screen.getByRole('status')).toHaveTextContent('0 artiste ajouté · déjà dans ta liste ou limite atteinte');
      expect(props.onChange).not.toHaveBeenCalled();
    });

    it('ignores blank import input (submit disabled, no call)', async () => {
      setup();
      type('Importer depuis Last.fm', '   ');
      fireEvent.submit(screen.getByLabelText('Importer depuis Last.fm').closest('form'));
      await flush(0);
      expect(importLastfm).not.toHaveBeenCalled();
    });
  });

  describe('closing', () => {
    it('closes on Escape', () => {
      const { props } = setup();
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(props.onClose).toHaveBeenCalledTimes(1);
    });

    it('does not listen for Escape when closed', () => {
      const { props } = setup({ open: false });
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(props.onClose).not.toHaveBeenCalled();
    });

    it('closes on backdrop click but not on dialog click', () => {
      const { props } = setup();
      fireEvent.click(screen.getByRole('dialog'));
      expect(props.onClose).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('dialog').parentElement);
      expect(props.onClose).toHaveBeenCalledTimes(1);
    });

    it('closes with the Fermer button', () => {
      const { props } = setup();
      fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
      expect(props.onClose).toHaveBeenCalledTimes(1);
    });
  });
});
