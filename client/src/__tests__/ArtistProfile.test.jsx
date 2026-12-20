import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import dayjs from 'dayjs';
import 'dayjs/locale/fr';

vi.mock('../components/calendar/ics', () => ({ downloadIcs: vi.fn(), buildIcs: vi.fn() }));

import { downloadIcs } from '../components/calendar/ics';
import ArtistProfile from '../components/calendar/ArtistProfile';

let today;
beforeAll(() => {
  dayjs.locale('fr');
  today = dayjs('2026-12-17T15:00:00');
});

const r = (id, date, over = {}) => ({
  albumId: id, date: dayjs(date), titre: `Titre ${id}`, artiste: 'Alpha', type: 'album', groupe: 'album',
  lienSpotify: `https://open.spotify.com/album/${id}`, image: null, ...over,
});
const artist = { id: 'x1', name: 'Alpha', genres: ['rock'], images: [], external_urls: { spotify: 'https://open.spotify.com/artist/x1' } };

const mkReleases = () => [
  r('up2', '2027-01-15', { type: 'single', groupe: 'single' }),
  r('up1', '2026-12-30'),
  r('p1', '2026-12-01'),
  r('p1dup', '2026-12-01', { titre: 'Titre p1' }), // duplicate of p1 (same titre + date)
  r('p2', '2025-06-01', { type: 'single', groupe: 'single' }),
  r('feat', '2025-03-01', { type: 'single', groupe: 'appears_on' }),
  r('comp', '2024-01-01', { type: 'album', groupe: 'compilation' }),
];

const renderProfile = (over = {}) => {
  const props = { artist, releases: mkReleases(), loading: false, today, isMobile: false, onBack: vi.fn(), onListen: vi.fn(), ...over };
  return { props, ...render(<ArtistProfile {...props} />) };
};
const disco = () => screen.getByRole('region', { name: 'Discographie' });

beforeEach(() => vi.clearAllMocks());

describe('ArtistProfile hero', () => {
  it('shows the artist name as h1 and a meta line with genre and release count', () => {
    renderProfile();
    expect(screen.getByRole('heading', { level: 1, name: 'Alpha' })).toBeInTheDocument();
    expect(screen.getByText('Rock · 6 sorties depuis 2024')).toBeInTheDocument();
  });

  it('uses the singular form for one release and omits meta without data', () => {
    renderProfile({ releases: [r('a', '2026-01-01')] });
    expect(screen.getByText('Rock · 1 sortie depuis 2026')).toBeInTheDocument();
  });

  it('shows "Ouvrir Spotify" for an https link, safely', () => {
    renderProfile();
    const a = screen.getByRole('link', { name: 'Ouvrir Spotify' });
    expect(a).toHaveAttribute('href', 'https://open.spotify.com/artist/x1');
    expect(a).toHaveAttribute('target', '_blank');
    expect(a).toHaveAttribute('rel', expect.stringContaining('noopener'));
  });

  it.each([
    ['javascript: URL', { spotify: 'javascript:alert(1)' }],
    ['http: URL', { spotify: 'http://open.spotify.com/artist/x' }],
    ['empty URL', { spotify: '' }],
    ['non-string', { spotify: { a: 1 } }],
    ['missing spotify key', {}],
    ['missing external_urls', undefined],
  ])('hides "Ouvrir Spotify" for %s', (_n, external_urls) => {
    renderProfile({ artist: { ...artist, external_urls } });
    expect(screen.queryByRole('link', { name: 'Ouvrir Spotify' })).not.toBeInTheDocument();
    expect(document.querySelector('a[href^="javascript"]')).toBeNull();
  });

  it('back button calls onBack', async () => {
    const { props } = renderProfile();
    await userEvent.click(screen.getByRole('button', { name: /Tes artistes/ }));
    expect(props.onBack).toHaveBeenCalledTimes(1);
  });

  it('renders the blurred hero image when the artist has one', () => {
    const { container } = renderProfile({ artist: { ...artist, images: [{ url: 'https://img.test/a.jpg' }] } });
    expect(container.querySelector('img[src="https://img.test/a.jpg"]')).toBeInTheDocument();
  });
});

describe('ArtistProfile highlights', () => {
  it('"Prochaine sortie" shows the soonest future release with its J-n chip', () => {
    renderProfile();
    const s = screen.getByRole('region', { name: 'Prochaine sortie' });
    expect(within(s).getByText('Titre up1')).toBeInTheDocument();
    expect(within(s).queryByText('Titre up2')).not.toBeInTheDocument();
    expect(within(s).getByText('J-13')).toBeInTheDocument();
  });

  it('"Ajouter à mon agenda" calls downloadIcs with the release attributed to the artist', async () => {
    renderProfile();
    await userEvent.click(screen.getByRole('button', { name: 'Ajouter à mon agenda' }));
    expect(downloadIcs).toHaveBeenCalledTimes(1);
    const [list, fileName] = downloadIcs.mock.calls[0];
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ titre: 'Titre up1', artiste: 'Alpha' });
    expect(list[0].albumId).toBeUndefined();
    expect(fileName).toBe('Alpha-Titre up1');
  });

  it('"Dernière sortie" shows the most recent past release with an Écouter link calling onListen', async () => {
    const { props } = renderProfile();
    const s = screen.getByRole('region', { name: 'Dernière sortie' });
    expect(within(s).getByText('Titre p1')).toBeInTheDocument();
    expect(within(s).getByText('Il y a 16 j')).toBeInTheDocument();
    const link = within(s).getByRole('link', { name: 'Écouter Titre p1 sur Spotify' });
    expect(link).toHaveAttribute('href', 'https://open.spotify.com/album/p1');
    expect(link).toHaveAttribute('target', '_blank');
    await userEvent.click(link);
    expect(props.onListen).toHaveBeenCalledWith('Titre p1');
  });

  it('treats a release dated today as the last release, not upcoming', () => {
    renderProfile({ releases: [r('now', '2026-12-17')] });
    expect(within(screen.getByRole('region', { name: 'Dernière sortie' })).getByText('Titre now')).toBeInTheDocument();
    expect(screen.getByText(/Pas de sortie annoncée/)).toBeInTheDocument();
  });

  it('shows a fallback card when nothing is upcoming', () => {
    renderProfile({ releases: [r('p', '2026-01-01')] });
    expect(screen.getByText(/Pas de sortie annoncée/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ajouter à mon agenda' })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Dernière sortie' })).toBeInTheDocument();
  });

  it('omits "Dernière sortie" when there are only upcoming releases', () => {
    renderProfile({ releases: [r('u', '2027-02-01')] });
    expect(screen.queryByRole('region', { name: 'Dernière sortie' })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Prochaine sortie' })).toBeInTheDocument();
  });
});

describe('ArtistProfile discography', () => {
  it('shows filter chips with counts', () => {
    renderProfile();
    expect(screen.getByRole('button', { name: 'Tout 6' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Albums 3' })).toBeInTheDocument(); // album + compilation
    expect(screen.getByRole('button', { name: 'Singles 2' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Featurings 1' })).toBeInTheDocument();
  });

  it('dedupes releases with the same title and date', () => {
    renderProfile();
    expect(within(disco()).getAllByText('Titre p1')).toHaveLength(1);
    expect(within(disco()).getAllByRole('link')).toHaveLength(6);
  });

  it('groups by year in descending order', () => {
    renderProfile();
    const years = within(disco()).getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(years).toEqual(['2027', '2026', '2025', '2024']);
  });

  it('flags only upcoming releases with "À venir"', () => {
    renderProfile();
    const flagged = within(disco()).getAllByText('À venir');
    expect(flagged).toHaveLength(2);
    flagged.forEach((el) => expect(el.closest('a')).toHaveTextContent(/Titre up[12]/));
  });

  it('Albums filter keeps albums and compilations', async () => {
    renderProfile();
    await userEvent.click(screen.getByRole('button', { name: /^Albums/ }));
    const titles = within(disco()).getAllByRole('link').map((a) => a.textContent);
    expect(titles).toHaveLength(3);
    expect(titles.join(' ')).toMatch(/Titre up1.*Titre p1.*Titre comp/);
    expect(screen.getByRole('button', { name: /^Albums/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('Singles filter excludes featurings, Featurings filter keeps only appears_on', async () => {
    renderProfile();
    await userEvent.click(screen.getByRole('button', { name: /^Singles/ }));
    expect(within(disco()).queryByText('Titre feat')).not.toBeInTheDocument();
    expect(within(disco()).getAllByRole('link')).toHaveLength(2);
    await userEvent.click(screen.getByRole('button', { name: /^Featurings/ }));
    const links = within(disco()).getAllByRole('link');
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveTextContent('Featuring');
  });

  it('shows an empty message when a filter matches nothing', async () => {
    renderProfile({ releases: [r('only', '2026-01-01')] });
    await userEvent.click(screen.getByRole('button', { name: /^Featurings/ }));
    expect(screen.getByText('Aucune sortie de ce type pour cet artiste.')).toBeInTheDocument();
  });

  it('shows an empty message without any release (also with undefined releases)', () => {
    renderProfile({ releases: undefined });
    expect(screen.getByText('Aucune sortie trouvée pour cet artiste.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tout 0' })).toBeInTheDocument();
  });

  it('release cards link safely and call onListen', async () => {
    const { props } = renderProfile();
    const card = within(disco()).getByText('Titre comp').closest('a');
    expect(card).toHaveAttribute('href', 'https://open.spotify.com/album/comp');
    expect(card).toHaveAttribute('target', '_blank');
    expect(card).toHaveAttribute('rel', expect.stringContaining('noopener'));
    await userEvent.click(card);
    expect(props.onListen).toHaveBeenCalledWith('Titre comp');
  });
});

describe('ArtistProfile loading', () => {
  it('shows a busy skeleton but keeps the h1 when loading with no data', () => {
    const { container } = renderProfile({ releases: [], loading: true });
    expect(container.querySelectorAll('[aria-busy="true"]').length).toBeGreaterThan(0);
    expect(screen.getByRole('heading', { level: 1, name: 'Alpha' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Discographie' })).not.toBeInTheDocument();
  });

  it('renders on mobile', () => {
    renderProfile({ isMobile: true });
    expect(screen.getByRole('heading', { level: 1, name: 'Alpha' })).toBeInTheDocument();
  });
});
