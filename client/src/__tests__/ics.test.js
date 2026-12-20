import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import dayjs from 'dayjs';
import 'dayjs/locale/fr';
import { buildIcs, downloadIcs } from '../components/calendar/ics';

const now = dayjs('2026-12-17T15:00:00Z');
const rel = (over = {}) => ({
  albumId: 'abc123', date: dayjs('2026-12-24T08:00:00'), titre: 'Titre', artiste: 'Artiste',
  type: 'album', lienSpotify: 'https://open.spotify.com/album/abc123', ...over,
});
const linesOf = (ics) => ics.split('\r\n');
const unfold = (ics) => ics.replace(/\r\n /g, '');

beforeAll(() => { dayjs.locale('fr'); });

describe('buildIcs', () => {
  it('wraps events in a VCALENDAR and ends with CRLF', () => {
    const ics = buildIcs([rel()], { now });
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('X-WR-CALNAME:Sillon');
  });

  it('uses CRLF only, never a bare LF', () => {
    const ics = buildIcs([rel(), rel({ albumId: 'z', titre: 'x\ny' })], { now });
    expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
  });

  it('emits one VEVENT per release with all-day DTSTART and next-day DTEND', () => {
    const ics = buildIcs([rel(), rel({ albumId: 'b', date: dayjs('2026-12-31T10:00:00') })], { now });
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics.match(/END:VEVENT/g)).toHaveLength(2);
    expect(ics).toContain('DTSTART;VALUE=DATE:20261224');
    expect(ics).toContain('DTEND;VALUE=DATE:20261225');
    // year rollover
    expect(ics).toContain('DTSTART;VALUE=DATE:20261231');
    expect(ics).toContain('DTEND;VALUE=DATE:20270101');
  });

  it('writes a UTC DTSTAMP from the injected now', () => {
    expect(buildIcs([rel()], { now })).toContain('DTSTAMP:20261217T150000Z');
  });

  it('builds SUMMARY from artist and title and a typed DESCRIPTION', () => {
    const ics = buildIcs([rel()], { now });
    expect(ics).toContain('SUMMARY:Artiste — Titre');
    expect(ics).toContain('DESCRIPTION:Album · https://open.spotify.com/album/abc123');
    expect(ics).toContain('URL:https://open.spotify.com/album/abc123');
  });

  it('returns a valid empty calendar for no releases / undefined', () => {
    [[], undefined, null].forEach((l) => {
      const ics = buildIcs(l, { now });
      expect(ics).not.toContain('BEGIN:VEVENT');
      expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    });
  });

  it('escapes backslash, semicolon, comma and newline in SUMMARY', () => {
    const ics = buildIcs([rel({ titre: 'a\\b;c,d\ne' })], { now });
    expect(ics).toContain('SUMMARY:Artiste — a\\\\b\\;c\\,d\\ne');
  });

  it('cannot inject a new line or event through a title containing a newline', () => {
    const ics = buildIcs([rel({ titre: 'x\nBEGIN:VEVENT\r\nEND:VCALENDAR' })], { now });
    const lines = linesOf(ics);
    expect(lines.filter((l) => l === 'BEGIN:VEVENT')).toHaveLength(1);
    expect(lines.filter((l) => l === 'END:VCALENDAR')).toHaveLength(1);
    expect(lines.some((l) => l.startsWith('SUMMARY:') && l.includes('\\nBEGIN:VEVENT'))).toBe(true);
  });

  it('cannot inject via the artist name or calName either', () => {
    const ics = buildIcs([rel({ artiste: 'A\r\nBEGIN:VEVENT' })], { now, calName: 'C\nBEGIN:VEVENT' });
    expect(linesOf(ics).filter((l) => l === 'BEGIN:VEVENT')).toHaveLength(1);
  });

  it('only emits URL for http(s) links; a javascript: link appears nowhere', () => {
    const ics = buildIcs([rel({ lienSpotify: 'javascript:alert(1)' })], { now });
    expect(ics).not.toMatch(/javascript/i);
    expect(ics).not.toContain('URL:');
  });

  it.each(['#', '', undefined, 'data:text/html,x', 'ftp://x.y'])('omits URL for %s', (lien) => {
    expect(buildIcs([rel({ lienSpotify: lien })], { now })).not.toContain('URL:');
  });

  it('accepts http:// links', () => {
    expect(buildIcs([rel({ lienSpotify: 'http://example.com/a' })], { now })).toContain('URL:http://example.com/a');
  });

  it('folds long lines at 75 octets with CRLF + space and unfolds losslessly', () => {
    const titre = 'T'.repeat(200);
    const ics = buildIcs([rel({ titre })], { now });
    const enc = new TextEncoder();
    linesOf(ics).forEach((l) => expect(enc.encode(l).length).toBeLessThanOrEqual(75));
    expect(ics).toContain('\r\n ');
    expect(unfold(ics)).toContain(`SUMMARY:Artiste — ${titre}`);
  });

  it('folds by octets, not characters, and never splits a multibyte character', () => {
    const titre = 'é€😀'.repeat(40);
    const ics = buildIcs([rel({ titre })], { now });
    const enc = new TextEncoder();
    linesOf(ics).forEach((l) => expect(enc.encode(l).length).toBeLessThanOrEqual(75));
    expect(ics).not.toContain('\uFFFD');
    expect(unfold(ics)).toContain(`SUMMARY:Artiste — ${titre}`);
  });

  it('skips releases with an invalid date and keeps the valid ones', () => {
    const ics = buildIcs([rel({ date: 'not-a-date' }), rel({ albumId: 'ok' })], { now });
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(ics).toContain('UID:ok@spotcalendar');
  });

  it('sanitizes the UID to safe characters', () => {
    const ics = buildIcs([rel({ albumId: 'a b\r\nX:y;z@!' })], { now });
    const uid = linesOf(ics).find((l) => l.startsWith('UID:'));
    expect(uid).toBe('UID:abXyz@spotcalendar');
  });

  it('falls back to a date-based UID when albumId is missing', () => {
    const ics = buildIcs([rel({ albumId: undefined })], { now });
    expect(ics).toContain('UID:20261224-0@spotcalendar');
  });

  it('labels unknown types as "Sortie"', () => {
    expect(buildIcs([rel({ type: 'ep', lienSpotify: '#' })], { now })).toContain('DESCRIPTION:Sortie');
  });

  // RFC 5545 §3.3.13: URI values are not TEXT, so they must not be backslash-escaped.
  it('does not backslash-escape commas/semicolons in the URL property', () => {
    const ics = buildIcs([rel({ lienSpotify: 'https://example.com/a?x=1,2;y=3' })], { now });
    expect(linesOf(ics)).toContain('URL:https://example.com/a?x=1,2;y=3');
  });

  it('cannot inject lines through a URL containing CR/LF or spaces', () => {
    const ics = buildIcs([rel({ lienSpotify: 'https://example.com/a b\r\nBEGIN:VEVENT' })], { now });
    expect(linesOf(ics).filter((l) => l === 'BEGIN:VEVENT')).toHaveLength(1);
    expect(unfold(ics)).not.toMatch(/\r\nBEGIN:VEVENT\r\nBEGIN:VEVENT/);
  });
});

describe('downloadIcs', () => {
  afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

  const setup = () => {
    URL.createObjectURL = vi.fn(() => 'blob:fake');
    URL.revokeObjectURL = vi.fn();
    const clicked = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click() {
      clicked.push({ download: this.download, href: this.href });
    });
    return clicked;
  };

  it('creates a text/calendar blob and clicks an anchor with a .ics download name', async () => {
    const clicked = setup();
    downloadIcs([rel()], 'Mon fichier');
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    const blob = URL.createObjectURL.mock.calls[0][0];
    expect(blob.type).toContain('text/calendar');
    expect(await blob.text()).toContain('BEGIN:VCALENDAR');
    expect(clicked).toEqual([{ download: 'Mon-fichier.ics', href: 'blob:fake' }]);
  });

  it('sanitizes the file name: accents stripped, no slashes or dots', () => {
    const clicked = setup();
    downloadIcs([rel()], '../Étienne/Daho — Été.2026');
    const name = clicked[0].download;
    expect(name).toMatch(/\.ics$/);
    expect(name).not.toMatch(/[/\\]/);
    expect(name).not.toMatch(/[^\x20-\x7e]/);
    expect(name.slice(0, -4)).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(name).toContain('Etienne');
  });

  it('falls back to "spotcalendar" for an empty or all-symbol name and caps length', () => {
    const clicked = setup();
    downloadIcs([], '');
    downloadIcs([], '///');
    downloadIcs([], 'x'.repeat(200));
    expect(clicked[0].download).toBe('spotcalendar.ics');
    expect(clicked[1].download).toBe('spotcalendar.ics');
    expect(clicked[2].download.length).toBeLessThanOrEqual(64);
  });

  it('removes the anchor from the DOM and revokes the object URL afterwards', () => {
    vi.useFakeTimers();
    setup();
    downloadIcs([rel()], 'x');
    expect(document.querySelector('a[download]')).toBeNull();
    vi.runAllTimers();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:fake');
  });
});
