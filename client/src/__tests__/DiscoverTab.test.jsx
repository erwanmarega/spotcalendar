import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import dayjs from 'dayjs';
import 'dayjs/locale/fr';

vi.mock('../api', () => ({
  getSmartReleases: vi.fn(),
  getMissedReleases: vi.fn(),
}));

import { getSmartReleases, getMissedReleases } from '../api';
import DiscoverTab from '../components/discover/DiscoverTab';

let today;
beforeAll(() => {
  dayjs.locale('fr');
  today = dayjs('2026-12-17T15:00:00');
});

const sm = (id, date, source, over = {}) => ({
  albumId: id, artiste: `Artiste ${id}`, titre: `Titre ${id}`, type: 'album', date, source,
  image: null, lienSpotify: `https://open.spotify.com/album/${id}`, ...over,
});
const ms = (id, date, over = {}) => ({
  artiste: `Manqué ${id}`, titre: `Raté ${id}`, type: 'album', date, image: null,
  lienSpotify: `https://open.spotify.com/album/${id}`, ...over,
});

const smart = () => [
  sm('loopF', '2026-12-20', 'top'),
  sm('loopP', '2026-12-10', 'top'),
  sm('fut', '2026-12-24', 'followed'),
  sm('past', '2026-12-10', 'followed'),
  sm('both', '2026-12-19', 'both'),
];
const missed = () => [ms('old', '2026-11-20'), ms('new', '2026-12-15')];

const renderTab = (over = {}) => {
  const props = { isDemo: false, today, isMobile: false, onListen: vi.fn(), ...over };
  return { props, ...render(<DiscoverTab {...props} />) };
};

const section = (name) => screen.getByRole('region', { name });
const queryAllSection = (name) => screen.queryByRole('region', { name });

beforeEach(() => {
  vi.clearAllMocks();
  getSmartReleases.mockResolvedValue(smart());
  getMissedReleases.mockResolvedValue(missed());
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('DiscoverTab sections', () => {
  it('renders the page title', async () => {
    renderTab();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Découvertes pour toi');
    await screen.findByRole('region', { name: /raté/ });
  });

  it('lists missed releases most recent first with a count', async () => {
    renderTab();
    const s = await screen.findByRole('region', { name: /Tu as peut-être raté/ });
    expect(within(s).getByRole('heading', { level: 2 })).toHaveTextContent('2 sorties');
    const titles = within(s).getAllByRole('link').map((a) => a.textContent);
    expect(titles[0]).toContain('Raté new');
    expect(titles[1]).toContain('Raté old');
    expect(within(s).getByText('sorti il y a 2 j')).toBeInTheDocument();
  });

  it('caps the missed row at 8 items', async () => {
    getMissedReleases.mockResolvedValue(Array.from({ length: 11 }, (_, i) => ms(`m${i}`, `2026-12-${String(1 + i).padStart(2, '0')}`)));
    renderTab();
    const s = await screen.findByRole('region', { name: /Tu as peut-être raté/ });
    expect(within(s).getAllByRole('link')).toHaveLength(8);
    expect(within(s).getByRole('heading', { level: 2 })).toHaveTextContent('8 sorties');
  });

  it('shows only "top" source items in "De tes artistes en boucle"', async () => {
    renderTab();
    const s = await screen.findByRole('region', { name: 'De tes artistes en boucle' });
    expect(within(s).getByText(/Titre loopF/)).toBeInTheDocument();
    expect(within(s).getByText(/Titre loopP/)).toBeInTheDocument();
    ['fut', 'past', 'both'].forEach((id) => expect(within(s).queryByText(new RegExp(`Titre ${id}`))).not.toBeInTheDocument());
    expect(within(s).getAllByText('Top écouté')).toHaveLength(2);
    // future -> countdown chip, past -> Écouter pill
    expect(within(s).getByText('J-3')).toBeInTheDocument();
    expect(within(s).getAllByRole('link', { name: /^Écouter .* sur Spotify$/ })).toHaveLength(1);
  });

  it('puts followed and both items in Nouveautés, split into À venir and Déjà sorti', async () => {
    renderTab();
    const s = await screen.findByRole('region', { name: 'Nouveautés de tes artistes' });
    expect(within(s).queryByText(/Titre loop/)).not.toBeInTheDocument();
    const groups = within(s).getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(groups).toEqual(['À venir', 'Déjà sorti']);
    const links = within(s).getAllByRole('link').map((a) => a.textContent);
    // upcoming ascending: both (19th) then fut (24th), then released: past
    expect(links[0]).toContain('Titre both');
    expect(links[1]).toContain('Titre fut');
    expect(links[2]).toContain('Titre past');
    expect(within(s).getByText('J-2')).toBeInTheDocument();
    expect(within(s).getByText('J-7')).toBeInTheDocument();
  });

  it('flags a "both" item with the "Suivi · Top" badge, and only that one', async () => {
    renderTab();
    const s = await screen.findByRole('region', { name: 'Nouveautés de tes artistes' });
    const badges = within(s).getAllByText('Suivi · Top');
    expect(badges).toHaveLength(1);
    expect(badges[0].closest('a')).toHaveTextContent('Titre both');
  });

  it('treats a release dated today as already released', async () => {
    getSmartReleases.mockResolvedValue([sm('now', '2026-12-17', 'followed')]);
    getMissedReleases.mockResolvedValue([]);
    renderTab();
    const s = await screen.findByRole('region', { name: 'Nouveautés de tes artistes' });
    expect(within(s).getByRole('heading', { level: 3 })).toHaveTextContent('Déjà sorti');
  });

  it('hides the "boucle" section and group when empty', async () => {
    getSmartReleases.mockResolvedValue([sm('fut', '2026-12-24', 'followed')]);
    renderTab();
    const s = await screen.findByRole('region', { name: 'Nouveautés de tes artistes' });
    expect(queryAllSection('De tes artistes en boucle')).not.toBeInTheDocument();
    expect(within(s).queryByText('Déjà sorti')).not.toBeInTheDocument();
    expect(within(s).getByText('À venir')).toBeInTheDocument();
  });

  it('calls onListen and links safely from missed cards and nouveautés', async () => {
    const { props } = renderTab();
    const s = await screen.findByRole('region', { name: /Tu as peut-être raté/ });
    const link = within(s).getAllByRole('link')[0];
    expect(link).toHaveAttribute('href', 'https://open.spotify.com/album/new');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
    await userEvent.click(link);
    expect(props.onListen).toHaveBeenCalledWith('Raté new');
    const nv = section('Nouveautés de tes artistes');
    await userEvent.click(within(nv).getByText('Titre fut'));
    expect(props.onListen).toHaveBeenCalledWith('Titre fut');
  });

  it('shows skeletons (no empty state) while requests are pending', () => {
    getSmartReleases.mockReturnValue(new Promise(() => {}));
    getMissedReleases.mockReturnValue(new Promise(() => {}));
    renderTab();
    expect(screen.getByRole('region', { name: /Tu as peut-être raté/ })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Nouveautés de tes artistes' })).toBeInTheDocument();
    expect(screen.queryByText(/Rien à découvrir/)).not.toBeInTheDocument();
  });

  it('calls each API exactly once on mount', async () => {
    renderTab();
    await screen.findByRole('region', { name: 'Nouveautés de tes artistes' });
    expect(getSmartReleases).toHaveBeenCalledTimes(1);
    expect(getMissedReleases).toHaveBeenCalledTimes(1);
  });
});

describe('DiscoverTab errors and empty state', () => {
  it('shows an inline error only in the smart sections when getSmartReleases fails', async () => {
    getSmartReleases.mockRejectedValue(new Error('boom'));
    renderTab();
    expect(await screen.findByText(/Impossible de charger les recommandations/)).toBeInTheDocument();
    const s = screen.getByRole('region', { name: /Tu as peut-être raté/ });
    expect(within(s).getAllByRole('link')).toHaveLength(2);
    expect(screen.queryByText(/sorties manquées/)).not.toBeInTheDocument();
    expect(queryAllSection('Nouveautés de tes artistes')).not.toBeInTheDocument();
    expect(queryAllSection('De tes artistes en boucle')).not.toBeInTheDocument();
  });

  it('shows an inline error only in the missed section when getMissedReleases fails', async () => {
    getMissedReleases.mockRejectedValue(new Error('boom'));
    renderTab();
    const s = await screen.findByRole('region', { name: /Tu as peut-être raté/ });
    expect(within(s).getByText(/Impossible de charger les sorties manquées/)).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: 'Nouveautés de tes artistes' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'De tes artistes en boucle' })).toBeInTheDocument();
    expect(screen.queryByText(/recommandations/)).not.toBeInTheDocument();
  });

  it('shows both errors and no empty state when both APIs fail', async () => {
    getSmartReleases.mockRejectedValue(new Error('x'));
    getMissedReleases.mockRejectedValue(new Error('y'));
    renderTab();
    expect(await screen.findByText(/Impossible de charger les recommandations/)).toBeInTheDocument();
    expect(await screen.findByText(/Impossible de charger les sorties manquées/)).toBeInTheDocument();
    expect(screen.queryByText(/Rien à découvrir/)).not.toBeInTheDocument();
  });

  it('shows a global empty state when both lists are empty', async () => {
    getSmartReleases.mockResolvedValue([]);
    getMissedReleases.mockResolvedValue([]);
    renderTab();
    expect(await screen.findByText(/Rien à découvrir pour le moment/)).toBeInTheDocument();
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('treats null API payloads as empty', async () => {
    getSmartReleases.mockResolvedValue(null);
    getMissedReleases.mockResolvedValue(null);
    renderTab();
    expect(await screen.findByText(/Rien à découvrir pour le moment/)).toBeInTheDocument();
  });

  it('does not show the global empty state when only one source has data', async () => {
    getSmartReleases.mockResolvedValue([]);
    renderTab();
    await screen.findByRole('region', { name: /Tu as peut-être raté/ });
    expect(screen.queryByText(/Rien à découvrir/)).not.toBeInTheDocument();
  });
});

describe('DiscoverTab demo mode', () => {
  it('does not call the real APIs and renders demo content', async () => {
    const fetchMock = vi.fn(() => Promise.resolve({ json: () => Promise.resolve({}) }));
    vi.stubGlobal('fetch', fetchMock);
    renderTab({ isDemo: true, today: dayjs() });
    expect(await screen.findByRole('region', { name: /Tu as peut-être raté/ })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Nouveautés de tes artistes' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'De tes artistes en boucle' })).toBeInTheDocument();
    expect(getSmartReleases).not.toHaveBeenCalled();
    expect(getMissedReleases).not.toHaveBeenCalled();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/api/demo-data')));
  });

  it('enriches demo releases with artist images from /api/demo-data', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      json: () => Promise.resolve({ artists: [{ name: 'Stromae', image: 'https://img.test/stromae.png' }, { name: 'NoImg' }] }),
    })));
    const { container } = renderTab({ isDemo: true, today: dayjs() });
    await waitFor(() => expect(container.querySelector('img[src="https://img.test/stromae.png"]')).toBeInTheDocument());
  });

  it('survives a failing /api/demo-data request', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))));
    renderTab({ isDemo: true, today: dayjs() });
    expect(await screen.findByRole('region', { name: /Tu as peut-être raté/ })).toBeInTheDocument();
    expect(screen.queryByText(/Impossible de charger/)).not.toBeInTheDocument();
  });
});

describe('DiscoverTab guest mode', () => {
  it('makes no API calls and shows the empty state', async () => {
    renderTab({ isGuest: true, onConnectSpotify: vi.fn() });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Découvertes pour toi');
    expect(screen.getByText('Les découvertes ont besoin de tes écoutes')).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 20));
    expect(getSmartReleases).not.toHaveBeenCalled();
    expect(getMissedReleases).not.toHaveBeenCalled();
    expect(screen.queryByRole('region', { name: /raté/ })).not.toBeInTheDocument();
  });

  it('calls onConnectSpotify from the connect button', async () => {
    const onConnectSpotify = vi.fn();
    renderTab({ isGuest: true, onConnectSpotify });
    await userEvent.click(screen.getByRole('button', { name: /Se connecter avec Spotify/ }));
    expect(onConnectSpotify).toHaveBeenCalledTimes(1);
  });
});
