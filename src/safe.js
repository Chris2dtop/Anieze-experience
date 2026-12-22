// Shared safety helpers for anything that comes from the database, the URL or a brand owner.
// Agreed by claude, gemini and antigravity on 7 Dec 2026 (desk: COORDINATION/ATELIER_PLAN/PROPOSAL.md).
// Use these instead of writing your own escaping, so the whole app behaves the same way.

const HTML_ESCAPES = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '`': '&#96;',
};

// Text placed inside innerHTML (titles, prices, names, emails). Also safe inside quoted attributes.
export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[&<>"'`]/g, (ch) => HTML_ESCAPES[ch]);
}

// Clean a URL the way browsers do before reading it: tabs and line breaks are removed anywhere
// ("java\tscript:" is read as "javascript:"); control characters and spaces are trimmed only at
// the ends, so a space inside a path is kept and cannot silently point at a different file.
function cleanUrl(value) {
  return value.replace(/[\t\n\r]/g, '').replace(/^[\u0000- ]+|[\u0000- ]+$/g, '');
}

function absoluteHttpUrl(raw) {
  try {
    const url = new URL(raw);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

// Links that leave the showroom (shop, CTA, Instagram). Only http and https are allowed.
export function safeExternalUrl(value, fallback = '') {
  if (typeof value !== 'string') return fallback;
  const cleaned = cleanUrl(value);
  if (!cleaned) return fallback;
  return absoluteHttpUrl(cleaned) || fallback;
}

// Images, videos and logos. http and https, or a plain relative path inside assets/
// ("assets/..." or "./assets/..."). Rejects protocol-relative "//host", schemes such as
// javascript: and data:, backslashes and "..".
const RELATIVE_ASSET = /^(?:\.\/)?assets\/[A-Za-z0-9._~\-\/%]+(?:\?[A-Za-z0-9._~\-=&%]*)?$/;

export function safeMediaUrl(value, fallback = '') {
  if (typeof value !== 'string') return fallback;
  const cleaned = cleanUrl(value);
  if (!cleaned) return fallback;
  if (RELATIVE_ASSET.test(cleaned) && !cleaned.includes('..') && !cleaned.includes('//')) return cleaned;
  return absoluteHttpUrl(cleaned) || fallback;
}

// Links to the ANIEZE shop say that the visit came from the Atelier and where it was tapped (a piece's slug, "menu",
// "bag"), so the shop's own reports can count it. Other shops' links, and tags a link already has, stay as they are.
export function tagShopLink(url, where) {
  let link;
  try { link = new URL(url); } catch { return url; }
  if (!/^(www\.)?aniezeshop\.com$/.test(link.hostname)) return url;
  const tags = { utm_source: 'atelier', utm_medium: 'showroom', utm_campaign: 'opening', utm_content: where };
  for (const [name, value] of Object.entries(tags)) if (!link.searchParams.has(name)) link.searchParams.set(name, value);
  return link.href;
}
