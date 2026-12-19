import { describe, it, expect, vi, beforeAll } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import dayjs from 'dayjs';
import 'dayjs/locale/fr';
import HomeTab from '../components/calendar/home/HomeTab';
import ArtistesTab from '../components/calendar/ArtistesTab';
import Sidebar from '../components/calendar/Sidebar';
import { SideNav, BottomNav } from '../components/calendar/Tabs';

let today;
beforeAll(() => {
  dayjs.locale('fr');
  today = dayjs('2026-12-17T15:00:00');
});

const mk = (id, offset, over = {}) => ({
  albumId: `a${id}`, date: today.add(offset, 'day').startOf('day').add(8, 'hour'),
  titre: `Titre ${id}`, artiste: `Artiste ${id}`, type: 'album', groupe: 'album',
  lienSpotify: `https://open.spotify.com/album/${id}`, image: null, ...over,
});

const homeProps = (over = {}) => ({
  releases: [], topArtists: [], today, lastVisit: null, loading: false, isMobile: false,
  userName: '', onOpenCalendar: vi.fn(), onListen: vi.fn(), ...over,
});

describe('HomeTab', () => {
  it('renders the skeleton while loading', () => {
    const { container } = render(<HomeTab {...homeProps({ loading: true, releases: [mk(1, 0)] })} />);
    expect(container.querySelector('[aria-busy="true"]')).toBeInTheDocument();
    expect(screen.queryByText('Écouter sur Spotify')).not.toBeInTheDocument();
  });

  it('renders an empty state when there are no releases', () => {
    render(<HomeTab {...homeProps()} />);
    expect(screen.getByText(/Rien à l'horizon/)).toBeInTheDocument();
  });

  it('shows the weekly count in the headline (plural)', () => {
    // Today is Thursday: Fri/Sat are in the same Mon-Sun week
    render(<HomeTab {...homeProps({ releases: [mk(1, 0), mk(2, 1), mk(3, 2)] })} />);
    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1).toHaveTextContent('3 sorties cette semaine');
  });

  it('uses the singular for one release this week', () => {
    render(<HomeTab {...homeProps({ releases: [mk(1, 0)] })} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^1 sortie cette semaine$/);
  });

  it('shows the quiet-week headline and next release when nothing this week', () => {
    render(<HomeTab {...homeProps({ releases: [mk(1, 10)] })} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Semaine calme');
    expect(screen.getByText(/Prochaine sortie : Titre 1/)).toBeInTheDocument();
  });

  it('shows the user name in the headline when provided', () => {
    render(<HomeTab {...homeProps({ releases: [mk(1, 0)], userName: 'Camille' })} />);
    expect(screen.getByText('Camille')).toBeInTheDocument();
  });

  it('hero shows the focus release with a safe Spotify link', () => {
    render(<HomeTab {...homeProps({ releases: [mk(1, 0), mk(2, 3)] })} />);
    const hero = screen.getByRole('region', { name: 'Titre 1' });
    const link = within(hero).getByRole('link', { name: /Écouter sur Spotify/ });
    expect(link).toHaveAttribute('href', 'https://open.spotify.com/album/1');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
  });

  it('calls onListen with the title when the hero link is clicked', async () => {
    const props = homeProps({ releases: [mk(1, 0)] });
    render(<HomeTab {...props} />);
    // prevent jsdom navigation noise
    const link = screen.getByRole('link', { name: /Écouter sur Spotify/ });
    link.addEventListener('click', (e) => e.preventDefault());
    await userEvent.click(link);
    expect(props.onListen).toHaveBeenCalledWith('Titre 1');
  });

  it('does not duplicate the focus release in "Vient de sortir"', () => {
    // only one past release, and it is the focus (status recent)
    render(<HomeTab {...homeProps({ releases: [mk(1, -2)] })} />);
    expect(screen.getAllByText('Titre 1')).toHaveLength(1);
    expect(screen.queryByText('Vient de sortir')).not.toBeInTheDocument();
  });

  it('lists non-focus past releases in "Vient de sortir"', () => {
    render(<HomeTab {...homeProps({ releases: [mk(1, 0), mk(2, -3)] })} />);
    const section = screen.getByRole('heading', { name: 'Vient de sortir' }).closest('section');
    expect(within(section).getByText('Titre 2')).toBeInTheDocument();
    expect(within(section).queryByText('Titre 1')).not.toBeInTheDocument();
  });

  it('shows NOUVEAU only for releases after lastVisit', () => {
    const releases = [mk(1, 0), mk(2, -2), mk(3, -10)];
    render(<HomeTab {...homeProps({ releases, lastVisit: today.subtract(5, 'day') })} />);
    const section = screen.getByRole('heading', { name: 'Vient de sortir' }).closest('section');
    const cardNew = within(section).getByText('Titre 2').closest('a');
    const cardOld = within(section).getByText('Titre 3').closest('a');
    expect(within(cardNew).getByText('NOUVEAU')).toBeInTheDocument();
    expect(within(cardOld).queryByText('NOUVEAU')).not.toBeInTheDocument();
  });

  it('shows no NOUVEAU badge when lastVisit is null', () => {
    render(<HomeTab {...homeProps({ releases: [mk(1, 0), mk(2, -2)] })} />);
    expect(screen.queryByText('NOUVEAU')).not.toBeInTheDocument();
  });

  it('renders upcoming groups', () => {
    render(<HomeTab {...homeProps({ releases: [mk(1, 0), mk(2, 1), mk(3, 3), mk(4, 20)] })} />);
    expect(screen.getByRole('heading', { name: 'Demain' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Cette semaine' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Plus tard' })).toBeInTheDocument();
  });

  it('shows the no-upcoming message when nothing is announced', () => {
    render(<HomeTab {...homeProps({ releases: [mk(1, -2)] })} />);
    expect(screen.getByText(/Aucune sortie annoncée/)).toBeInTheDocument();
  });

  it('calls onOpenCalendar from the full calendar link', async () => {
    const props = homeProps({ releases: [mk(1, 0)] });
    render(<HomeTab {...props} />);
    await userEvent.click(screen.getByRole('button', { name: /Voir le calendrier complet/ }));
    expect(props.onOpenCalendar).toHaveBeenCalledTimes(1);
  });
});

const artistes = [
  { id: 'x1', name: 'Alpha', genres: ['rock', 'indie'], images: [] },
  { id: 'x2', name: 'Bravo', genres: ['rap'], images: [] },
  { id: 'x3', name: 'Charlie', genres: ['rock'], images: [] },
];

const artistesProps = (over = {}) => ({
  artistes, artisteChoisi: null, chargement: false, sortiesFiltreesEtTriees: [],
  filtreType: 'tous', setFiltreType: vi.fn(), filtrePeriode: 6, setFiltrePeriode: vi.fn(),
  triHistorique: 'date-desc', setTriHistorique: vi.fn(), onBack: vi.fn(), onSelectArtiste: vi.fn(),
  handleSpotifyLinkClick: vi.fn(),
  donneesGenres: { labels: ['rock', 'rap'], datasets: [] }, artistReleaseTagMap: {}, ...over,
});

describe('ArtistesTab', () => {
  it('lists followed artists with a count', () => {
    render(<ArtistesTab {...artistesProps()} />);
    expect(screen.getByText('3 artistes suivis')).toBeInTheDocument();
    ['Alpha', 'Bravo', 'Charlie'].forEach((n) => expect(screen.getByText(n)).toBeInTheDocument());
  });

  it('filters the grid by genre chip and resets with "Tous"', async () => {
    render(<ArtistesTab {...artistesProps()} />);
    await userEvent.click(screen.getByRole('button', { name: 'rock' }));
    expect(screen.getByText('Alpha')).toBeInTheDocument();
    expect(screen.getByText('Charlie')).toBeInTheDocument();
    expect(screen.queryByText('Bravo')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Tous' }));
    expect(screen.getByText('Bravo')).toBeInTheDocument();
  });

  it('renders no genre chips when there are no genres', () => {
    render(<ArtistesTab {...artistesProps({ donneesGenres: { labels: [], datasets: [] } })} />);
    expect(screen.queryByRole('button', { name: 'Tous' })).not.toBeInTheDocument();
  });

  it('calls onSelectArtiste with the artist when clicked', async () => {
    const props = artistesProps();
    render(<ArtistesTab {...props} />);
    await userEvent.click(screen.getByText('Bravo'));
    expect(props.onSelectArtiste).toHaveBeenCalledWith(artistes[1]);
  });

  it('shows a release tag on an artist with an upcoming release', () => {
    render(<ArtistesTab {...artistesProps({ artistReleaseTagMap: { Alpha: { diff: 0, date: today } } })} />);
    expect(screen.getByText("Aujourd'hui")).toBeInTheDocument();
  });

  it('detail mode: back button calls onBack', async () => {
    const props = artistesProps({ artisteChoisi: artistes[0] });
    render(<ArtistesTab {...props} />);
    expect(screen.getByRole('heading', { name: 'Alpha' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Retour aux artistes' }));
    expect(props.onBack).toHaveBeenCalledTimes(1);
  });

  it('detail mode: renders release cards', () => {
    const sorties = [mk(1, -5, { titre: 'Album Un' }), mk(2, -9, { titre: 'Single Deux', type: 'single' })];
    render(<ArtistesTab {...artistesProps({ artisteChoisi: artistes[0], sortiesFiltreesEtTriees: sorties })} />);
    expect(screen.getByText('Album Un')).toBeInTheDocument();
    expect(screen.getByText('Single Deux').closest('a')).toHaveAttribute('href', 'https://open.spotify.com/album/2');
  });

  it('detail mode: shows empty state without releases', () => {
    render(<ArtistesTab {...artistesProps({ artisteChoisi: artistes[0] })} />);
    expect(screen.getByText('Aucune sortie pour ces filtres.')).toBeInTheDocument();
  });

  it('detail mode: forwards filter changes', async () => {
    const props = artistesProps({ artisteChoisi: artistes[0] });
    render(<ArtistesTab {...props} />);
    await userEvent.selectOptions(screen.getByLabelText('Période'), '12');
    expect(props.setFiltrePeriode).toHaveBeenCalledWith(12);
  });
});

describe.each([['SideNav', SideNav], ['BottomNav', BottomNav]])('%s', (_name, Nav) => {
  it('renders the 4 tabs and marks the active one with aria-current', () => {
    render(<Nav ongletActif="discover" setOngletActif={vi.fn()} />);
    const labels = ['Pour toi', 'Calendrier', 'Découvertes', 'Artistes'];
    labels.forEach((l) => expect(screen.getByRole('button', { name: l })).toBeInTheDocument());
    expect(screen.getAllByRole('button')).toHaveLength(4);
    expect(screen.getByRole('button', { name: 'Découvertes' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: 'Pour toi' })).not.toHaveAttribute('aria-current');
  });

  it('calls setOngletActif with the tab id', async () => {
    const set = vi.fn();
    render(<Nav ongletActif="home" setOngletActif={set} />);
    for (const [label, id] of [['Pour toi', 'home'], ['Calendrier', 'calendar'], ['Découvertes', 'discover'], ['Artistes', 'artists']]) {
      await userEvent.click(screen.getByRole('button', { name: label }));
      expect(set).toHaveBeenLastCalledWith(id);
    }
  });
});

const sidebarProps = (over = {}) => ({
  sidebarOuverte: false, setSidebarOuverte: vi.fn(), navigate: vi.fn(), deconnexion: vi.fn(),
  rechercheArtiste: '', setRechercheArtiste: vi.fn(), ongletActif: 'home', setOngletActif: vi.fn(),
  onOpenArtist: vi.fn(), chargement: false, artistesFiltres: artistes, artistesCount: artistes.length,
  artistReleaseTagMap: {}, artisteChoisi: null, isDemo: false, emailEnabled: false,
  onToggleEmail: vi.fn(), utilisateur: { display_name: 'Camille' }, ...over,
});

describe('Sidebar', () => {
  it('calls onOpenArtist with the artist and closes the drawer', async () => {
    const props = sidebarProps();
    render(<Sidebar {...props} />);
    await userEvent.click(screen.getByRole('button', { name: /Bravo/ }));
    expect(props.onOpenArtist).toHaveBeenCalledWith(artistes[1]);
    expect(props.setSidebarOuverte).toHaveBeenCalledWith(false);
  });

  it('email switch reflects emailEnabled and toggles on click', async () => {
    const props = sidebarProps({ emailEnabled: true });
    render(<Sidebar {...props} />);
    const sw = screen.getByRole('switch');
    expect(sw).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(sw);
    expect(props.onToggleEmail).toHaveBeenCalledTimes(1);
  });

  it('email switch is unchecked when disabled', () => {
    render(<Sidebar {...sidebarProps({ emailEnabled: false })} />);
    expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'false');
  });

  it('hides the email switch in demo mode', () => {
    render(<Sidebar {...sidebarProps({ isDemo: true })} />);
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  it('marks the open artist as pressed', () => {
    render(<Sidebar {...sidebarProps({ artisteChoisi: artistes[0] })} />);
    expect(screen.getByRole('button', { name: /Alpha/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Bravo/ })).toHaveAttribute('aria-pressed', 'false');
  });
});
