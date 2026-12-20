import { describe, it, expect, beforeAll } from 'vitest';
import dayjs from 'dayjs';
import 'dayjs/locale/fr';
import {
  getFocusRelease, getJustReleased, groupUpcoming, countThisWeek,
  isNewSince, getDaysLabel, getReleaseTag, typeLabel, safeSpotifyUrl,
} from '../components/calendar/helpers';

// Thursday 2026-12-17 15:00 (week: Mon 14 -> Sun 20)
let today;
const rel = (id, date, artiste = 'Artist') => ({ albumId: id, date: dayjs(date), titre: `T${id}`, artiste });
const off = (n) => today.add(n, 'day').startOf('day');

beforeAll(() => {
  dayjs.locale('fr');
  today = dayjs('2026-12-17T15:00:00');
});

describe('getFocusRelease', () => {
  it('returns null for empty or undefined input', () => {
    expect(getFocusRelease([], today)).toBeNull();
    expect(getFocusRelease(undefined, today)).toBeNull();
  });

  it('prefers a release today over upcoming and recent', () => {
    const r = getFocusRelease([rel(1, off(2)), rel(2, off(-1)), rel(3, off(0))], today);
    expect(r.status).toBe('today');
    expect(r.release.albumId).toBe(3);
  });

  it('picks the soonest upcoming release', () => {
    const r = getFocusRelease([rel(1, off(10)), rel(2, off(3)), rel(3, off(-1))], today);
    expect(r).toMatchObject({ status: 'upcoming' });
    expect(r.release.albumId).toBe(2);
  });

  it('includes an upcoming release exactly 30 days away but not 31', () => {
    expect(getFocusRelease([rel(1, off(30))], today).status).toBe('upcoming');
    expect(getFocusRelease([rel(1, off(31))], today)).toBeNull();
  });

  it('falls back to the most recent release within 14 days', () => {
    const r = getFocusRelease([rel(1, off(-10)), rel(2, off(-2))], today);
    expect(r.status).toBe('recent');
    expect(r.release.albumId).toBe(2);
  });

  it('includes a recent release exactly 14 days ago but not 15', () => {
    expect(getFocusRelease([rel(1, off(-14))], today).status).toBe('recent');
    expect(getFocusRelease([rel(1, off(-15))], today)).toBeNull();
  });

  it('prefers a top artist on a same-day tie (case-insensitive)', () => {
    const list = [rel(1, off(0), 'Other'), rel(2, off(0), 'DAFT punk')];
    expect(getFocusRelease(list, today, [{ name: 'Daft Punk' }]).release.albumId).toBe(2);
  });

  it('keeps first release on tie when no top artist matches', () => {
    const list = [rel(1, off(2), 'A'), rel(2, off(2), 'B')];
    expect(getFocusRelease(list, today, [{ name: 'Z' }]).release.albumId).toBe(1);
  });

  it('applies top artist tie-break within upcoming and recent too', () => {
    expect(getFocusRelease([rel(1, off(2), 'A'), rel(2, off(2), 'B')], today, [{ name: 'b' }]).release.albumId).toBe(2);
    expect(getFocusRelease([rel(1, off(-2), 'A'), rel(2, off(-2), 'B')], today, [{ name: 'b' }]).release.albumId).toBe(2);
  });

  it('does not let a top artist override a sooner release', () => {
    const list = [rel(1, off(1), 'A'), rel(2, off(5), 'Top')];
    expect(getFocusRelease(list, today, [{ name: 'Top' }]).release.albumId).toBe(1);
  });
});

describe('getJustReleased', () => {
  it('returns releases in [today-days, today], newest first', () => {
    const list = [rel(1, off(-30)), rel(2, off(0)), rel(3, off(-5)), rel(4, off(-31)), rel(5, off(1))];
    expect(getJustReleased(list, today).map((r) => r.albumId)).toEqual([2, 3, 1]);
  });

  it('respects custom days and limit', () => {
    const list = [rel(1, off(-1)), rel(2, off(-2)), rel(3, off(-3)), rel(4, off(-9))];
    expect(getJustReleased(list, today, { days: 5, limit: 2 }).map((r) => r.albumId)).toEqual([1, 2]);
  });

  it('defaults to a limit of 12', () => {
    const list = Array.from({ length: 20 }, (_, i) => rel(i, off(-(i % 10))));
    expect(getJustReleased(list, today)).toHaveLength(12);
  });

  it('handles undefined input', () => {
    expect(getJustReleased(undefined, today)).toEqual([]);
  });
});

describe('groupUpcoming', () => {
  it('groups by tomorrow / week / later with labels and omits empty groups', () => {
    const list = [rel(1, off(20)), rel(2, off(1)), rel(3, off(7)), rel(4, off(2)), rel(5, off(8))];
    const g = groupUpcoming(list, today);
    expect(g.map((x) => x.label)).toEqual(['Demain', 'Cette semaine', 'Plus tard']);
    expect(g[0].items.map((r) => r.albumId)).toEqual([2]);
    expect(g[1].items.map((r) => r.albumId)).toEqual([4, 3]);
    expect(g[2].items.map((r) => r.albumId)).toEqual([5, 1]);
  });

  it('omits empty groups and excludes today and past releases', () => {
    const g = groupUpcoming([rel(1, off(0)), rel(2, off(-3)), rel(3, off(9))], today);
    expect(g).toHaveLength(1);
    expect(g[0].key).toBe('later');
  });

  it('returns [] for empty input', () => {
    expect(groupUpcoming([], today)).toEqual([]);
    expect(groupUpcoming(undefined, today)).toEqual([]);
  });
});

describe('countThisWeek', () => {
  it('counts Monday through Sunday inclusive', () => {
    const list = [
      rel(1, '2026-12-13T23:59:00'), // Sunday before: out
      rel(2, '2026-12-14T00:00:00'), // Monday: in
      rel(3, '2026-12-17T10:00:00'),
      rel(4, '2026-12-20T23:00:00'), // Sunday: in
      rel(5, '2026-12-21T00:00:00'), // next Monday: out
    ];
    expect(countThisWeek(list, today)).toBe(3);
  });

  it('returns 0 for empty input', () => {
    expect(countThisWeek([], today)).toBe(0);
  });
});

describe('isNewSince', () => {
  const lastVisit = dayjs('2026-12-10T12:00:00');
  it('is false when lastVisit is null', () => {
    expect(isNewSince(rel(1, off(-1)), null, today)).toBe(false);
  });
  it('is true for a release after lastVisit and not after today', () => {
    expect(isNewSince(rel(1, off(-1)), lastVisit, today)).toBe(true);
    expect(isNewSince(rel(1, off(0)), lastVisit, today)).toBe(true);
  });
  it('is false for a release before lastVisit', () => {
    expect(isNewSince(rel(1, '2026-12-05'), lastVisit, today)).toBe(false);
  });
  it('is false for a future release', () => {
    expect(isNewSince(rel(1, off(1)), lastVisit, today)).toBe(false);
  });
});

describe('getDaysLabel', () => {
  it.each([
    [0, "Aujourd'hui"], [1, 'Demain'], [5, 'J-5'], [-1, 'Hier'], [-4, 'Il y a 4 j'],
  ])('offset %i -> %s', (n, label) => {
    expect(getDaysLabel(off(n), today)).toBe(label);
  });

  it('is day-granular regardless of time of day', () => {
    expect(getDaysLabel(dayjs('2026-12-17T00:00:00'), today)).toBe("Aujourd'hui");
    expect(getDaysLabel(dayjs('2026-12-17T23:59:00'), today)).toBe("Aujourd'hui");
    expect(getDaysLabel(dayjs('2026-12-18T00:01:00'), today)).toBe('Demain');
    expect(getDaysLabel(dayjs('2026-12-16T23:59:00'), today)).toBe('Hier');
  });
});

describe('legacy helpers', () => {
  it('getReleaseTag', () => {
    expect(getReleaseTag(null)).toBeNull();
    expect(getReleaseTag({ diff: -1, date: today })).toBe('Hier');
    expect(getReleaseTag({ diff: 0, date: today })).toBe("Aujourd'hui");
    expect(getReleaseTag({ diff: 1, date: today })).toBe('Demain');
    expect(getReleaseTag({ diff: 3, date: today })).toBe('J-3');
    expect(getReleaseTag({ diff: 12, date: dayjs('2026-12-29') })).toBe('29 déc.');
  });
  it('typeLabel', () => {
    expect(typeLabel('album')).toBe('Album');
    expect(typeLabel('single')).toBe('Single');
    expect(typeLabel('compilation')).toBe('EP');
  });
});

describe('safeSpotifyUrl', () => {
  it('keeps https Spotify links', () => {
    expect(safeSpotifyUrl('https://open.spotify.com/album/abc')).toBe('https://open.spotify.com/album/abc');
    expect(safeSpotifyUrl('https://spotify.link/xyz')).toBe('https://spotify.link/xyz');
  });
  it('neutralises anything else to "#"', () => {
    ['javascript:alert(1)', 'http://open.spotify.com/a', 'https://evil.com/open.spotify.com',
      'https://open.spotify.com.evil.com/', 'data:text/html,x', '#', '', undefined, null]
      .forEach((u) => expect(safeSpotifyUrl(u)).toBe('#'));
  });
});
