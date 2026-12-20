import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import Landing from '../pages/Landing';

vi.mock('../api', () => ({
  checkTokens: vi.fn(),
}));

import { checkTokens } from '../api';

function stubBrowser({ reduced = false, mobile = false } = {}) {
  vi.stubGlobal('matchMedia', (query) => ({
    matches: query.includes('prefers-reduced-motion') ? reduced : query.includes('max-width: 760px') ? mobile : false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
  vi.stubGlobal('requestAnimationFrame', (cb) => { cb(0); return 1; });
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  window.scrollTo = vi.fn();
}

function stubStorage(initial = {}) {
  const store = { ...initial };
  vi.stubGlobal('localStorage', {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
  });
  return store;
}

function renderLanding() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<div>Page Login</div>} />
        <Route path="/calendar" element={<div>Page Calendrier</div>} />
        <Route path="/privacy" element={<div>Page Privacy</div>} />
      </Routes>
    </MemoryRouter>
  );
}

const validToken = () => ({ access_token_exists: true, expires_at: String(Date.now() + 3_600_000) });

describe('Landing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    stubBrowser();
    checkTokens.mockResolvedValue({ access_token_exists: false });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  describe('contenu', () => {
    it('affiche le h1 et tous les titres de section', async () => {
      renderLanding();
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/dans ton calendrier/i);
      const h2 = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
      for (const txt of ['retrouvés tout seuls', 'rien que pour ton oreille', 'une notification douce', 'aucune sortie']) {
        expect(h2.some((t) => t.includes(txt))).toBe(true);
      }
    });

    it('contient la section #fonctionnalites et le lien d\'ancre', () => {
      const { container } = renderLanding();
      expect(container.querySelector('section#fonctionnalites')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Fonctionnalités' })).toHaveAttribute('href', '#fonctionnalites');
    });
  });

  describe('CTAs déconnecté', () => {
    it('Continuer avec Spotify mène à /login', async () => {
      const user = userEvent.setup();
      renderLanding();
      const [btn] = screen.getAllByRole('button', { name: /continuer avec spotify/i });
      await user.click(btn);
      expect(await screen.findByText('Page Login')).toBeInTheDocument();
    });

    it('Voir la démo sans compte mène à /calendar', async () => {
      const user = userEvent.setup();
      renderLanding();
      const [btn] = screen.getAllByRole('button', { name: /voir la démo sans compte/i });
      await user.click(btn);
      expect(await screen.findByText('Page Calendrier')).toBeInTheDocument();
    });

    it('Commencer sans compte active le mode invité et mène à /calendar', async () => {
      const store = stubStorage();
      const user = userEvent.setup();
      renderLanding();
      const [btn] = screen.getAllByRole('button', { name: 'Commencer sans compte' });
      await user.click(btn);
      expect(store['spotcal:guestMode']).toBe('1');
      expect(await screen.findByText('Page Calendrier')).toBeInTheDocument();
    });

    it('précise que la connexion Spotify est sur invitation', () => {
      renderLanding();
      expect(screen.getAllByText(/Connexion Spotify sur invitation pendant la bêta/).length).toBeGreaterThan(0);
    });

    it('un invité qui revient voit "Ouvrir mon calendrier" sans le bouton sans compte', async () => {
      stubStorage({ 'spotcal:guestMode': '1' });
      renderLanding();
      expect((await screen.findAllByRole('button', { name: 'Ouvrir mon calendrier' })).length).toBeGreaterThan(0);
      expect(screen.queryByRole('button', { name: 'Commencer sans compte' })).not.toBeInTheDocument();
    });

    it('le bouton du header affiche "Se connecter" et mène à /login', async () => {
      const user = userEvent.setup();
      renderLanding();
      await user.click(screen.getByRole('button', { name: 'Se connecter' }));
      expect(await screen.findByText('Page Login')).toBeInTheDocument();
    });
  });

  describe('CTAs connecté', () => {
    beforeEach(() => {
      checkTokens.mockResolvedValue(validToken());
    });

    it('affiche "Ouvrir mon calendrier", masque la démo et "Mon calendrier" dans le header', async () => {
      renderLanding();
      expect((await screen.findAllByRole('button', { name: 'Ouvrir mon calendrier' })).length).toBeGreaterThan(0);
      expect(screen.queryByRole('button', { name: /continuer avec spotify/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /voir la démo sans compte/i })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Mon calendrier' })).toBeInTheDocument();
    });

    it('Ouvrir mon calendrier mène à /calendar', async () => {
      const user = userEvent.setup();
      renderLanding();
      const [btn] = await screen.findAllByRole('button', { name: 'Ouvrir mon calendrier' });
      await user.click(btn);
      expect(await screen.findByText('Page Calendrier')).toBeInTheDocument();
    });

    it('un token expiré laisse l\'état déconnecté', async () => {
      checkTokens.mockResolvedValue({ access_token_exists: true, expires_at: String(Date.now() - 1000) });
      renderLanding();
      await waitFor(() => expect(checkTokens).toHaveBeenCalled());
      expect(screen.getAllByRole('button', { name: /continuer avec spotify/i }).length).toBeGreaterThan(0);
    });
  });

  it('reste déconnecté si checkTokens échoue', async () => {
    checkTokens.mockRejectedValue(new Error('network'));
    renderLanding();
    await waitFor(() => expect(checkTokens).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: 'Se connecter' })).toBeInTheDocument();
  });

  describe('footer', () => {
    it('Politique de confidentialité mène à /privacy', async () => {
      const user = userEvent.setup();
      renderLanding();
      await user.click(screen.getByRole('button', { name: 'Politique de confidentialité' }));
      expect(await screen.findByText('Page Privacy')).toBeInTheDocument();
    });

    it('le lien Contact est un mailto:', () => {
      renderLanding();
      expect(screen.getByRole('link', { name: 'Contact' }).getAttribute('href')).toMatch(/^mailto:/);
    });
  });

  describe('images', () => {
    it('toutes les images ont un attribut alt', () => {
      const { container } = renderLanding();
      const imgs = [...container.querySelectorAll('img')];
      expect(imgs.length).toBeGreaterThan(0);
      imgs.forEach((img) => expect(img.hasAttribute('alt')).toBe(true));
    });

    it('l\'image du hero a un alt non vide', () => {
      const { container } = renderLanding();
      const img = container.querySelector('.hero__img');
      expect(img).toBeInTheDocument();
      expect(img.getAttribute('alt').trim()).not.toBe('');
    });
  });
});

describe('CalendarShowcase (reduced motion)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    stubBrowser({ reduced: true });
    checkTokens.mockResolvedValue({ access_token_exists: false });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('démarre sur l\'étape Mois', () => {
    renderLanding();
    const group = screen.getByRole('group', { name: 'Vues du calendrier' });
    expect(within(group).getByRole('button', { name: 'Mois' })).toHaveAttribute('aria-current', 'step');
  });

  it.each([
    ['Semaine', /du lundi au dimanche/i],
    ['Agenda', /liste claire, jour par jour/i],
    ['Genres', /Rap, afrobeat, jazz/],
    ['Historique', /retrouve ce qui est sorti/i],
    ['Mois', /toutes les sorties à venir/i],
  ])('cliquer sur %s rend l\'étape active et met à jour la description', async (label, desc) => {
    const user = userEvent.setup();
    renderLanding();
    const group = screen.getByRole('group', { name: 'Vues du calendrier' });
    await user.click(within(group).getByRole('button', { name: label }));
    expect(within(group).getByRole('button', { name: label })).toHaveAttribute('aria-current', 'step');
    expect(within(group).getAllByRole('button').filter((b) => b.hasAttribute('aria-current'))).toHaveLength(1);
    const active = document.querySelector('.cs-text__item.is-active');
    expect(active).toHaveTextContent(desc);
    expect(within(active).getByRole('heading', { level: 3 })).toHaveTextContent(label);
  });
});

describe('CalendarShowcase (mobile)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    stubBrowser({ mobile: true });
    checkTokens.mockResolvedValue({ access_token_exists: false });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('reste en mode scroll (pas de is-click) sur mobile sans reduced motion', () => {
    renderLanding();
    const runway = document.querySelector('.cs-runway');
    expect(runway).not.toBeNull();
    expect(runway).not.toHaveClass('is-click');
  });
});
