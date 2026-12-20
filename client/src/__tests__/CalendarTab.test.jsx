import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import dayjs from 'dayjs';
import 'dayjs/locale/fr';

vi.mock('../components/calendar/ics', () => ({ downloadIcs: vi.fn(), buildIcs: vi.fn() }));

import { downloadIcs } from '../components/calendar/ics';
import CalendarTab from '../components/calendar/CalendarTab';

let today;
let releases;
beforeAll(() => {
  dayjs.locale('fr');
  today = dayjs('2026-12-17T15:00:00');
});

const rel = (id, date, over = {}) => ({
  albumId: id, date: dayjs(date), titre: `Titre ${id}`, artiste: `Artiste ${id}`,
  type: 'album', groupe: 'album', lienSpotify: `https://open.spotify.com/album/${id}`, image: null, ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  releases = [
    rel('today-album', '2026-12-17T08:00:00'),
    rel('today-single', '2026-12-17T08:00:00', { type: 'single', groupe: 'single' }),
    rel('xmas', '2026-12-24T08:00:00'),
    rel('past', '2026-12-10T08:00:00', { type: 'single', groupe: 'single' }),
    rel('jan', '2027-01-05T08:00:00'),
  ];
});

const renderTab = (over = {}) => {
  const props = { releases, today, isMobile: false, loading: false, onListen: vi.fn(), ...over };
  return { props, ...render(<CalendarTab {...props} />) };
};

const dayBtn = (re) => screen.getByRole('button', { name: re });
const panel = () => screen.getByRole('complementary', { name: 'Sorties du jour sélectionné' });

describe('CalendarTab month view', () => {
  it('shows the current month and year as title', () => {
    renderTab();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Décembre 2026');
  });

  it('selects the first day with releases from today and shows them in the day panel', () => {
    renderTab();
    expect(within(panel()).getByRole('heading', { level: 2 })).toHaveTextContent('Jeudi 17 décembre');
    expect(within(panel()).getByText('2 sorties')).toBeInTheDocument();
    expect(within(panel()).getByText('Titre today-album')).toBeInTheDocument();
    expect(within(panel()).getByText('Titre today-single')).toBeInTheDocument();
  });

  it('labels each day button with its release count and marks the selection with aria-pressed', () => {
    renderTab();
    expect(dayBtn(/jeudi 17 décembre, 2 sorties/)).toHaveAttribute('aria-pressed', 'true');
    expect(dayBtn(/jeudi 24 décembre, 1 sortie$/)).toHaveAttribute('aria-pressed', 'false');
    expect(dayBtn(/vendredi 18 décembre, aucune sortie/)).toBeInTheDocument();
  });

  it('shows the selected day releases and a J-n chip for future ones when clicking a day', async () => {
    renderTab();
    await userEvent.click(dayBtn(/jeudi 24 décembre/));
    const p = panel();
    expect(within(p).getByRole('heading', { level: 2 })).toHaveTextContent('Jeudi 24 décembre');
    expect(within(p).getByText('Titre xmas')).toBeInTheDocument();
    expect(within(p).getByText('J-7')).toBeInTheDocument();
    expect(within(p).queryByRole('link', { name: /Écouter/ })).not.toBeInTheDocument();
  });

  it('shows an empty message when the selected day has no release', async () => {
    renderTab();
    await userEvent.click(dayBtn(/vendredi 18 décembre/));
    expect(within(panel()).getByText('Aucune sortie ce jour-là')).toBeInTheDocument();
  });

  it('shows a past release with an Écouter link that opens safely and calls onListen', async () => {
    const { props } = renderTab();
    await userEvent.click(dayBtn(/jeudi 10 décembre/));
    const link = within(panel()).getByRole('link', { name: /Écouter/ });
    expect(link).toHaveAttribute('href', 'https://open.spotify.com/album/past');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
    await userEvent.click(link);
    expect(props.onListen).toHaveBeenCalledWith('Titre past');
  });

  it('shows Écouter (no countdown) for a release dropping today', () => {
    renderTab();
    expect(within(panel()).getAllByRole('link', { name: /Écouter/ })).toHaveLength(2);
    expect(within(panel()).queryByText(/^J-/)).not.toBeInTheDocument();
  });

  it('navigates to the next and previous month and back with Aujourd\'hui', async () => {
    renderTab();
    const h1 = screen.getByRole('heading', { level: 1 });
    await userEvent.click(screen.getByRole('button', { name: 'Mois suivant' }));
    expect(h1).toHaveTextContent('Janvier 2027');
    // selection falls back on first release of the new month
    expect(within(panel()).getByRole('heading', { level: 2 })).toHaveTextContent('Mardi 5 janvier');
    expect(within(panel()).getByText('Titre jan')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Mois précédent' }));
    await userEvent.click(screen.getByRole('button', { name: 'Mois précédent' }));
    expect(h1).toHaveTextContent('Novembre 2026');
    await userEvent.click(screen.getByRole('button', { name: "Aujourd'hui" }));
    expect(h1).toHaveTextContent('Décembre 2026');
    expect(within(panel()).getByRole('heading', { level: 2 })).toHaveTextContent('Jeudi 17 décembre');
  });

  it('defaults to the 1st of a month without releases', async () => {
    renderTab();
    await userEvent.click(screen.getByRole('button', { name: 'Mois suivant' }));
    await userEvent.click(screen.getByRole('button', { name: 'Mois suivant' }));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Février 2027');
    expect(within(panel()).getByRole('heading', { level: 2 })).toHaveTextContent('Lundi 1 février');
    expect(within(panel()).getByText('Aucune sortie ce jour-là')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Exporter le mois (.ics)' })).not.toBeInTheDocument();
  });

  it('pads the grid with non-interactive days of adjacent months', () => {
    renderTab();
    const group = screen.getByRole('group', { name: /Calendrier de décembre 2026/ });
    // Dec 2026: 31 buttons, all in the month
    expect(within(group).getAllByRole('button')).toHaveLength(31);
  });
});

describe('CalendarTab filters', () => {
  it('Albums chip hides singles from grid and panel', async () => {
    renderTab();
    await userEvent.click(screen.getByRole('button', { name: 'Albums' }));
    expect(screen.getByRole('button', { name: 'Albums' })).toHaveAttribute('aria-pressed', 'true');
    expect(dayBtn(/jeudi 17 décembre, 1 sortie$/)).toBeInTheDocument();
    expect(within(panel()).getByText('Titre today-album')).toBeInTheDocument();
    expect(within(panel()).queryByText('Titre today-single')).not.toBeInTheDocument();
    expect(dayBtn(/jeudi 10 décembre, aucune sortie/)).toBeInTheDocument();
  });

  it('Singles chip keeps only singles, Tout restores everything', async () => {
    renderTab();
    await userEvent.click(screen.getByRole('button', { name: 'Singles' }));
    expect(within(panel()).queryByText('Titre today-album')).not.toBeInTheDocument();
    expect(within(panel()).getByText('Titre today-single')).toBeInTheDocument();
    expect(dayBtn(/jeudi 24 décembre, aucune sortie/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Tout' }));
    expect(within(panel()).getByText('Titre today-album')).toBeInTheDocument();
    expect(dayBtn(/jeudi 24 décembre, 1 sortie$/)).toBeInTheDocument();
  });
});

describe('CalendarTab list view', () => {
  it('toggles to a list grouped by day (sorted ascending) and back', async () => {
    renderTab();
    const liste = screen.getByRole('button', { name: 'Liste' });
    const mois = screen.getByRole('button', { name: 'Mois' });
    expect(mois).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(liste);
    expect(liste).toHaveAttribute('aria-pressed', 'true');
    expect(mois).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();

    const sections = screen.getAllByRole('region');
    const labels = sections.map((s) => s.getAttribute('aria-label')).filter((l) => /décembre/.test(l) && l !== 'Calendrier des sorties');
    expect(labels).toEqual(['jeudi 10 décembre', 'jeudi 17 décembre', 'jeudi 24 décembre']);
    const day17 = screen.getByRole('region', { name: 'jeudi 17 décembre' });
    expect(within(day17).getByText('Titre today-album')).toBeInTheDocument();
    expect(within(day17).getByText('Titre today-single')).toBeInTheDocument();
    expect(within(day17).getByText("Aujourd'hui")).toBeInTheDocument();

    await userEvent.click(mois);
    expect(screen.getByRole('complementary')).toBeInTheDocument();
  });

  it('only lists releases of the displayed month and honours the type filter', async () => {
    renderTab();
    await userEvent.click(screen.getByRole('button', { name: 'Liste' }));
    expect(screen.queryByText('Titre jan')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Albums' }));
    expect(screen.queryByText('Titre past')).not.toBeInTheDocument();
    expect(screen.getByText('Titre xmas')).toBeInTheDocument();
  });

  it('shows an empty state with a "Voir le mois suivant" action', async () => {
    renderTab();
    await userEvent.click(screen.getByRole('button', { name: 'Liste' }));
    await userEvent.click(screen.getByRole('button', { name: 'Mois suivant' }));
    await userEvent.click(screen.getByRole('button', { name: 'Mois suivant' }));
    expect(screen.getByText('Rien de prévu ce mois-ci')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Voir le mois suivant' }));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Mars 2027');
  });

  it('Écouter works from the list view', async () => {
    const { props } = renderTab();
    await userEvent.click(screen.getByRole('button', { name: 'Liste' }));
    const day10 = screen.getByRole('region', { name: 'jeudi 10 décembre' });
    await userEvent.click(within(day10).getByRole('link', { name: /Écouter/ }));
    expect(props.onListen).toHaveBeenCalledWith('Titre past');
  });
});

describe('CalendarTab calendar export', () => {
  it('"Ajouter à mon agenda" exports only that release', async () => {
    renderTab();
    await userEvent.click(dayBtn(/jeudi 24 décembre/));
    await userEvent.click(within(panel()).getByRole('button', { name: 'Ajouter Titre xmas à mon agenda' }));
    expect(downloadIcs).toHaveBeenCalledTimes(1);
    expect(downloadIcs).toHaveBeenCalledWith([releases[2]], 'Artiste xmas-Titre xmas');
  });

  it('"Exporter le mois (.ics)" exports all releases of the displayed month', async () => {
    renderTab();
    await userEvent.click(screen.getByRole('button', { name: 'Exporter le mois (.ics)' }));
    expect(downloadIcs).toHaveBeenCalledTimes(1);
    const [list, name, opts] = downloadIcs.mock.calls[0];
    expect(list.map((r) => r.albumId).sort()).toEqual(['past', 'today-album', 'today-single', 'xmas']);
    expect(name).toBe('sillon-2026-12');
    expect(opts.calName).toContain('Décembre 2026');
  });

  it('exports the filtered month when a type filter is active', async () => {
    renderTab();
    await userEvent.click(screen.getByRole('button', { name: 'Singles' }));
    await userEvent.click(screen.getByRole('button', { name: 'Exporter le mois (.ics)' }));
    expect(downloadIcs.mock.calls[0][0].map((r) => r.albumId).sort()).toEqual(['past', 'today-single']);
  });

  it('exports the next month after navigating', async () => {
    renderTab();
    await userEvent.click(screen.getByRole('button', { name: 'Mois suivant' }));
    await userEvent.click(screen.getByRole('button', { name: 'Exporter le mois (.ics)' }));
    expect(downloadIcs.mock.calls[0][0].map((r) => r.albumId)).toEqual(['jan']);
    expect(downloadIcs.mock.calls[0][1]).toBe('sillon-2027-01');
  });
});

describe('CalendarTab loading and states', () => {
  it('renders a busy skeleton instead of the grid while loading with no data', () => {
    renderTab({ releases: [], loading: true });
    expect(screen.getByLabelText('Chargement du calendrier')).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  });

  it('keeps showing existing releases while a refresh is loading', () => {
    renderTab({ loading: true });
    expect(screen.queryByLabelText('Chargement du calendrier')).not.toBeInTheDocument();
    expect(screen.getByRole('complementary')).toBeInTheDocument();
  });

  it('renders an empty month without crashing when releases is empty', () => {
    renderTab({ releases: [] });
    expect(within(panel()).getByText('Aucune sortie ce jour-là')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Exporter le mois (.ics)' })).not.toBeInTheDocument();
  });

  it('renders on mobile with the same accessible labels', () => {
    renderTab({ isMobile: true });
    expect(dayBtn(/jeudi 17 décembre, 2 sorties/)).toBeInTheDocument();
    expect(within(panel()).getByRole('button', { name: 'Ajouter Titre today-album à mon agenda' })).toBeInTheDocument();
  });
});

describe('CalendarTab keyboard navigation', () => {
  it('ArrowRight/ArrowLeft/ArrowDown/ArrowUp move the selection', async () => {
    renderTab();
    const start = dayBtn(/jeudi 17 décembre/);
    start.focus();
    await userEvent.keyboard('{ArrowRight}');
    await waitFor(() => expect(dayBtn(/vendredi 18 décembre/)).toHaveAttribute('aria-pressed', 'true'));
    await waitFor(() => expect(dayBtn(/vendredi 18 décembre/)).toHaveFocus());
    expect(within(panel()).getByRole('heading', { level: 2 })).toHaveTextContent('Vendredi 18 décembre');
    await userEvent.keyboard('{ArrowDown}');
    await waitFor(() => expect(dayBtn(/vendredi 25 décembre/)).toHaveAttribute('aria-pressed', 'true'));
    await userEvent.keyboard('{ArrowLeft}');
    await waitFor(() => expect(dayBtn(/jeudi 24 décembre/)).toHaveAttribute('aria-pressed', 'true'));
    await userEvent.keyboard('{ArrowUp}');
    await waitFor(() => expect(dayBtn(/jeudi 17 décembre/)).toHaveAttribute('aria-pressed', 'true'));
  });

  it('does not leave the month at its edges', async () => {
    renderTab();
    await userEvent.click(dayBtn(/jeudi 31 décembre/));
    dayBtn(/jeudi 31 décembre/).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(dayBtn(/jeudi 31 décembre/)).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Décembre 2026');
  });

  it('uses a roving tabindex (only the selected day is tabbable)', () => {
    renderTab();
    expect(dayBtn(/jeudi 17 décembre/)).toHaveAttribute('tabindex', '0');
    expect(dayBtn(/vendredi 18 décembre/)).toHaveAttribute('tabindex', '-1');
  });
});
