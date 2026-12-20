import { describe, it, expect } from 'vitest';
import dayjs from 'dayjs';
import { getDemoDiscography, DEMO_ARTISTES, DEMO_SORTIES_GLOBALES } from '../components/calendar/demoData';

const today = dayjs('2026-12-17T15:00:00');
const GROUPS = ['album', 'single', 'compilation', 'appears_on'];

describe('getDemoDiscography', () => {
  it("includes the artist's global demo releases", () => {
    const own = DEMO_SORTIES_GLOBALES.filter((r) => r.artiste === 'Drake');
    expect(own.length).toBeGreaterThan(0);
    const disco = getDemoDiscography('Drake', today);
    own.forEach((r) => expect(disco).toContainEqual(r));
  });

  it("does not include other artists' global releases", () => {
    const disco = getDemoDiscography('Drake', today);
    expect(disco.filter((r) => r.artiste && r.artiste !== 'Drake')).toEqual([]);
  });

  it('adds generated past releases (strictly before today)', () => {
    const disco = getDemoDiscography('Drake', today);
    const generated = disco.filter((r) => !r.albumId);
    expect(generated.length).toBeGreaterThanOrEqual(4);
    generated.forEach((r) => expect(r.date.isBefore(today.startOf('day'))).toBe(true));
  });

  it.each(DEMO_ARTISTES.map((a) => a.name))('returns valid dayjs dates, titles and groups for %s', (name) => {
    const disco = getDemoDiscography(name, today);
    expect(disco.length).toBeGreaterThan(4);
    disco.forEach((r) => {
      expect(dayjs.isDayjs(r.date)).toBe(true);
      expect(r.date.isValid()).toBe(true);
      expect(typeof r.titre).toBe('string');
      expect(r.titre.length).toBeGreaterThan(0);
      expect(GROUPS).toContain(r.groupe);
      expect(typeof r.lienSpotify).toBe('string');
    });
  });

  it('has no duplicate title+date pair (so the profile does not drop anything)', () => {
    const disco = getDemoDiscography('Taylor Swift', today);
    const keys = disco.map((r) => `${r.titre}|${r.date.format('YYYY-MM-DD')}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('includes a featuring release that names another demo artist', () => {
    const disco = getDemoDiscography('Drake', today);
    const feat = disco.find((r) => r.groupe === 'appears_on');
    expect(feat).toBeDefined();
    expect(feat.titre).toMatch(/feat\. (.+)\)/);
    const guest = feat.titre.match(/feat\. (.+)\)/)[1];
    expect(guest).not.toBe('Drake');
    expect(DEMO_ARTISTES.map((a) => a.name)).toContain(guest);
  });

  it('works for an unknown artist (generated entries only) and defaults today', () => {
    const disco = getDemoDiscography('Inconnu');
    expect(disco.length).toBeGreaterThan(0);
    disco.forEach((r) => expect(r.date.isValid()).toBe(true));
  });

  it('generated dates are relative to the injected today', () => {
    const a = getDemoDiscography('Inconnu', today);
    const b = getDemoDiscography('Inconnu', today.add(10, 'day'));
    expect(b[0].date.diff(a[0].date, 'day')).toBe(10);
  });
});
