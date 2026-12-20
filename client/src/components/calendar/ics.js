import dayjs from "dayjs";

// Minimal RFC 5545 builder for all-day release events.

const escapeText = (value = "") =>
  String(value)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u0085\u2028\u2029]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");

// Fold content lines longer than 75 octets (RFC 5545 §3.1).
const foldLine = (line) => {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;
  const parts = [];
  let current = "";
  let currentBytes = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    const limit = parts.length === 0 ? 75 : 74; // continuation lines start with a space
    if (currentBytes + bytes > limit) {
      parts.push(current);
      current = "";
      currentBytes = 0;
    }
    current += char;
    currentBytes += bytes;
  }
  parts.push(current);
  return parts.join("\r\n ");
};

const safeUid = (value) => String(value || "").replace(/[^A-Za-z0-9._-]/g, "");

// Normalised absolute http(s) URL (percent-encodes whitespace/control chars), or null.
const toHttpUrl = (url) => {
  try {
    const u = new URL(String(url || ""));
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : null;
  } catch { return null; }
};

const typeLabel = (type) =>
  type === "album" ? "Album" : type === "single" ? "Single" : type === "compilation" ? "Compilation" : "Sortie";

export const buildIcs = (releases, { calName = "Sillon", now = dayjs() } = {}) => {
  const stamp = now.toDate().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Sillon//Releases//FR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(calName)}`,
  ];
  (releases || []).forEach((r, i) => {
    if (!r?.date) return;
    const day = dayjs(r.date);
    if (!day.isValid()) return;
    const uidBase = safeUid(r.albumId) || `${day.format("YYYYMMDD")}-${i}`;
    const link = toHttpUrl(r.lienSpotify);
    const description = [typeLabel(r.type), link].filter(Boolean).join(" · ");
    lines.push(
      "BEGIN:VEVENT",
      `UID:${uidBase}@spotcalendar`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${day.format("YYYYMMDD")}`,
      `DTEND;VALUE=DATE:${day.add(1, "day").format("YYYYMMDD")}`,
      `SUMMARY:${escapeText(`${r.artiste} — ${r.titre}`)}`,
      `DESCRIPTION:${escapeText(description)}`,
      ...(link ? [`URL:${link}`] : []),
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    );
  });
  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
};

const safeFileName = (name) =>
  String(name || "spotcalendar")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "spotcalendar";

export const downloadIcs = (releases, fileName, options) => {
  const blob = new Blob([buildIcs(releases, options)], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${safeFileName(fileName)}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
