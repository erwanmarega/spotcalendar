import HeroSection from "../components/landing/HeroSection";
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render } from '@testing-library/react';
import { useRef } from 'react';
import { segment, useReducedMotion, useScrollProgress } from '../components/landing/hooks';
import PropTypes from 'prop-types';

function stubMatchMedia(reduced) {
  vi.stubGlobal('matchMedia', (query) => ({
    matches: query.includes('prefers-reduced-motion') ? reduced : false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

let reducedResult;
function ReducedProbe() {
  reducedResult = useReducedMotion();
  return null;
}

let progressSpy;
function ScrollProbe({ mode = 'runway' }) {
  const ref = useRef(null);
  useScrollProgress(ref, { mode, onProgress: progressSpy });
  return <div ref={ref} data-testid="el" />;
}
ScrollProbe.propTypes = { mode: PropTypes.oneOf(['runway', 'view']) };

describe('segment', () => {
  it('mappe p dans [start, end] vers 0..1', () => {
    expect(segment(0.5, 0.25, 0.75)).toBeCloseTo(0.5);
  });
  it('borne à 0 sous start et à 1 au-dessus de end', () => {
    expect(segment(0, 0.25, 0.75)).toBe(0);
    expect(segment(1, 0.25, 0.75)).toBe(1);
  });
  it('ne divise pas par zéro quand start === end', () => {
    expect(segment(0.6, 0.5, 0.5)).toBe(1);
    expect(segment(0.4, 0.5, 0.5)).toBe(0);
  });
});

describe('useReducedMotion', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('retourne true quand matchMedia est reduce', () => {
    stubMatchMedia(true);
    render(<ReducedProbe />);
    expect(reducedResult).toBe(true);
  });
  it('retourne false sinon', () => {
    stubMatchMedia(false);
    render(<ReducedProbe />);
    expect(reducedResult).toBe(false);
  });
  it('retourne false si matchMedia est absent', () => {
    vi.stubGlobal('matchMedia', undefined);
    render(<ReducedProbe />);
    expect(reducedResult).toBe(false);
  });
});

describe('useScrollProgress', () => {
  beforeEach(() => {
    progressSpy = vi.fn();
    vi.stubGlobal('requestAnimationFrame', (cb) => { cb(0); return 1; });
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('avec reduced motion, fixe --p à 1 et appelle onProgress(1)', () => {
    stubMatchMedia(true);
    const { getByTestId } = render(<ScrollProbe />);
    expect(getByTestId('el').style.getPropertyValue('--p')).toBe('1');
    expect(progressSpy).toHaveBeenCalledWith(1);
  });

  it('en mode runway, calcule --p = 0.5 à partir du rect', () => {
    stubMatchMedia(false);
    vi.stubGlobal('innerHeight', 1000);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      top: -250, height: 1500, bottom: 1250, left: 0, right: 0, width: 0, x: 0, y: -250,
    });
    const { getByTestId } = render(<ScrollProbe />);
    expect(getByTestId('el').style.getPropertyValue('--p')).toBe('0.5');
    expect(progressSpy).toHaveBeenCalledWith(0.5);
  });

  it('en mode view, calcule --p à partir de la fenêtre', () => {
    stubMatchMedia(false);
    vi.stubGlobal('innerHeight', 1000);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      top: 500, height: 1000, bottom: 1500, left: 0, right: 0, width: 0, x: 0, y: 500,
    });
    const { getByTestId } = render(<ScrollProbe mode="view" />);
    // (1000 - 500) / (1000 + 1000) = 0.25
    expect(getByTestId('el').style.getPropertyValue('--p')).toBe('0.25');
  });

  it('borne --p à 0 quand l\'élément est encore sous le haut du viewport', () => {
    stubMatchMedia(false);
    vi.stubGlobal('innerHeight', 1000);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      top: 300, height: 1500, bottom: 1800, left: 0, right: 0, width: 0, x: 0, y: 300,
    });
    const { getByTestId } = render(<ScrollProbe />);
    expect(getByTestId('el').style.getPropertyValue('--p')).toBe('0');
  });

  it('retire ses écouteurs scroll au démontage', () => {
    stubMatchMedia(false);
    const removeSpy = vi.spyOn(window, 'removeEventListener');
    const { unmount } = render(<ScrollProbe />);
    unmount();
    const removed = removeSpy.mock.calls.map((c) => c[0]);
    expect(removed).toContain('scroll');
    expect(removed).toContain('resize');
  });
});

describe('responsive hero', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('restores access to hero actions on mobile and resumes scroll animation on desktop', () => {
    const phone = Object.assign(new EventTarget(), { matches: false });
    vi.stubGlobal('matchMedia', query => query.includes('max-width') ? phone : { matches: false });
    vi.stubGlobal('innerHeight', 800);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ top: -400, height: 1600 });
    const { container } = render(
      <HeroSection isLoggedIn={false} onGuest={vi.fn()} onSpotify={vi.fn()} onDemo={vi.fn()} />
    );
    const copy = container.querySelector('.hero__copy');
    expect(copy.inert).toBe(true);
    phone.matches = true;
    act(() => phone.dispatchEvent(new Event('change')));
    expect(copy.inert).toBe(false);
    phone.matches = false;
    act(() => phone.dispatchEvent(new Event('change')));
    expect(copy.inert).toBe(true);
  });
});
