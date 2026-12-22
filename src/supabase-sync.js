// Live Multi-Tenant Supabase Sync Client for ANIEZE & White-Label 3D Showrooms
// Zero external dependencies — works natively on local preview, GitHub Pages, and Vercel.
import { safeMediaUrl } from './safe.js';

const PROJECT_REF = 'sfzehgqxnrzwjumzespa';
const SUPABASE_KEY = 'sb_publishable_IhAJUAhMQVQ8nCyCH0pZOw_Wj6ZYhR-'; // gitleaks:allow (publishable key, safe in browsers by design)
const BASE_URL = ['https:', '', `${PROJECT_REF}.supabase.co`].join('/');
// ANIEZE's brand row id (public: every showroom request carries it). Used only when the brands request
// itself fails on the ANIEZE page, so ANIEZE's saved looks still load (see fetchBrandContext).
const ANIEZE_BRAND_ID = '44a011c0-05d3-4ec9-922d-e4e11a390d81';

function readStore(key) {
  try { return sessionStorage.getItem(key); } catch { return null; }
}
function writeStore(key, value) {
  try {
    if (value === null || value === undefined) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
  } catch {}
}

// Only tokens that Supabase has confirmed are ever written to storage (see setSession).
let adminToken = readStore('anieze_admin_jwt') || null;
let adminEmail = readStore('anieze_admin_email') || null;

// Local copies, agent tests and video renders must never write to the live analytics table.
// Covers this Mac's own network address too, so a phone test over Wi-Fi is not counted.
function isTestOrLocalPage() {
  try {
    const { protocol, hostname, search } = window.location;
    if (protocol === 'file:') return true;
    const host = (hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
    if (!host || host === 'localhost' || host === '::1') return true;
    if (/\.(localhost|local|test)$/.test(host)) return true;
    if (/^(127|10)\.|^192\.168\.|^169\.254\.|^172\.(1[6-9]|2\d|3[01])\./.test(host)) return true;
    if (/^(fc|fd|fe80)[0-9a-f]*:/.test(host)) return true;
    if (navigator.webdriver) return true;
    const params = new URLSearchParams(search);
    if (params.get('render') === '1' || params.get('notrack') === '1') return true;
    return false;
  } catch {
    return true;
  }
}
const ANALYTICS_OFF = isTestOrLocalPage();

// True once the showroom asked fetchBrandContext to load saved decor (so the admin panel can say whether
// shoppers will actually see a saved change).
let decorLoadWired = false;

const SESSION_ID = (() => {
  try {
    let sid = sessionStorage.getItem('atelier_session_id');
    if (!sid) {
      sid = `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      sessionStorage.setItem('atelier_session_id', sid);
    }
    return sid;
  } catch {
    return `s_${Date.now().toString(36)}`;
  }
})();

// --- Our own test visits (A10) ---------------------------------------------------------------
// Opening the showroom once with ?atelier_test=<label> (for example ?atelier_test=chris-iphone) marks
// this browser as ours: every event it sends afterwards carries meta.test = <label>, so the admin
// counts and the monthly report leave it out, and one test visit can be found by its label.
// ?atelier_test=0 removes the mark. The parameter is taken out of the address bar at once, so a
// link copied from the address bar can't tag a real shopper. Nothing is sent from this; it only
// labels events that the showroom already records.
const TEST_TAG_KEY = 'atelier_test_tag';
function cleanTestTag(value) {
  const tag = String(value || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32);
  return tag || null;
}
const TEST_TAG = (() => {
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has('atelier_test')) {
      const raw = (url.searchParams.get('atelier_test') || '').trim().toLowerCase();
      const off = ['0', 'off', 'no', 'false'].includes(raw);
      const tag = off ? null : (raw === '' || raw === '1' ? 'yes' : (cleanTestTag(raw) || 'yes'));
      // Each store is tried on its own: with storage blocked, this page load is still tagged.
      for (const name of ['localStorage', 'sessionStorage']) {
        try {
          const store = window[name];
          if (tag) store.setItem(TEST_TAG_KEY, tag); else store.removeItem(TEST_TAG_KEY);
        } catch {}
      }
      url.searchParams.delete('atelier_test');
      try { window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash); } catch {}
      return tag;
    }
    let saved = null;
    try { saved = window.localStorage.getItem(TEST_TAG_KEY); } catch {}
    if (!saved) { try { saved = window.sessionStorage.getItem(TEST_TAG_KEY); } catch {} }
    return cleanTestTag(saved);
  } catch {
    return null;
  }
})();

// Which app's built-in browser the visit came from (Instagram first: most shoppers arrive from there).
// Only the app's name is kept, never the full browser string.
const IN_APP_BROWSER = (() => {
  try {
    const ua = navigator.userAgent || '';
    if (/Instagram/i.test(ua)) return 'instagram';
    if (/FBAN|FBAV|FB_IAB|FBIOS/i.test(ua)) return 'facebook';
    if (/musical_ly|BytedanceWebview|TikTok/i.test(ua)) return 'tiktok';
    return null;
  } catch {
    return null;
  }
})();

function setSession(token, email) {
  adminToken = token;
  adminEmail = email;
  writeStore('anieze_admin_jwt', token);
  writeStore('anieze_admin_email', email);
}

// --- Sign-in links (email confirmation / magic link: #access_token=...) ---------------------
// A token in the link is NOT trusted: anyone can craft one. It is kept out of storage until
// Supabase confirms it (GET /auth/v1/user), and the email always comes from Supabase's reply,
// never from the token itself. When a session is confirmed, `whenSessionChecked()` resolves
// with it and an 'atelier:session' event fires on window.
let sessionCheck = null;
let lastAuthError = null;

// Password reset (M1.11). A reset link is a sign-in link with type=recovery. The page asks for a new
// password only when that link arrived on this page load AND Supabase confirmed its token; the
// type=recovery text alone (which anyone can write into a link) never triggers anything.
let linkIsRecovery = false;
let recoveryPending = readStore('anieze_admin_recovery') === '1';
let forwardingRecoveryLink = false;

function clearRecovery() {
  recoveryPending = false;
  writeStore('anieze_admin_recovery', null);
}

// Supabase sends a reset link to its Site URL when this page's address is not on its allowed list,
// so a reset link can land on the showroom. Only the onboarding page has the new-password form, so
// send it there with the same hash. The target is fixed; nothing from the link picks where it goes.
(function forwardRecoveryLink() {
  if (typeof window === 'undefined' || !window.location) return;
  const hash = window.location.hash || '';
  if (!/(^#|&)type=recovery(&|$)/.test(hash) || !/(^#|&)access_token=/.test(hash)) return;
  if (/\/onboarding\.html$/.test(window.location.pathname)) return;
  const target = new URL('./onboarding.html', window.location.href);
  target.search = '';
  target.hash = hash;
  forwardingRecoveryLink = true;
  window.location.replace(target.href);
})();

function takeTokenFromLink() {
  const hash = window.location.hash || '';
  if (!/(^#|&)(access_token|error|error_description)=/.test(hash)) return null;
  const params = new URLSearchParams(hash.slice(1));
  // Remove the token from the address bar and history straight away.
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
  if (params.get('error') || params.get('error_description')) {
    lastAuthError = params.get('error_description') || params.get('error');
    return null;
  }
  linkIsRecovery = params.get('type') === 'recovery';
  return params.get('access_token') || null;
}

// Returns { email } when Supabase confirms the token, { rejected: true } when Supabase says the
// token is not valid (401/403), and throws on anything else (network, rate limit, server error),
// so a temporary problem never signs a real admin out.
async function confirmToken(token) {
  const res = await fetch(`${BASE_URL}/auth/v1/user`, {
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` }
  });
  if (res.status === 401 || res.status === 403) return { rejected: true };
  if (!res.ok) throw new Error(`Session check failed (${res.status})`);
  const user = await res.json().catch(() => null);
  const email = user && typeof user.email === 'string' && user.email ? user.email : null;
  return email ? { email } : { rejected: true };
}

function startSessionCheck() {
  if (sessionCheck) return sessionCheck;
  if (forwardingRecoveryLink) {
    sessionCheck = Promise.resolve(null);
    return sessionCheck;
  }
  const linkToken = takeTokenFromLink();
  const storedToken = adminToken;
  sessionCheck = (async () => {
    for (const candidate of [linkToken, storedToken]) {
      if (!candidate) continue;
      let result;
      try {
        result = await confirmToken(candidate);
      } catch {
        // Temporary failure: keep any stored session as it is, but confirm nothing new.
        if (candidate === storedToken) return getAdminSession();
        continue;
      }
      const email = result.email;
      if (email) {
        setSession(candidate, email);
        if (candidate === linkToken) {
          // A confirmed link decides the flag: a reset link sets it, any other sign-in link clears an
          // older one, so a later confirmation link never shows a stale new-password form.
          if (linkIsRecovery) {
            recoveryPending = true;
            writeStore('anieze_admin_recovery', '1');
          } else {
            clearRecovery();
          }
        }
        window.dispatchEvent(new CustomEvent('atelier:session', { detail: { email } }));
        return getAdminSession();
      }
      if (candidate === storedToken) adminSignOut();
    }
    return null;
  })();
  return sessionCheck;
}

// Kept for existing callers. It never trusts the link synchronously and always returns false;
// the confirmed session arrives through whenSessionChecked() or the 'atelier:session' event.
export function hydrateSessionFromHash() {
  startSessionCheck();
  return false;
}

// Resolves with { token, email } once Supabase has confirmed a session, or null.
export function whenSessionChecked() {
  return startSessionCheck();
}

// The error from a sign-in link (expired or already used), if there was one.
export function getLastAuthError() {
  return lastAuthError;
}

export function getAdminSession() {
  return { token: adminToken, email: adminEmail };
}

// True while a confirmed reset link has signed someone in and no new password is saved yet.
export function needsNewPassword() {
  return recoveryPending && Boolean(adminToken);
}

// Ask Supabase to email a reset link that comes back to this page. Supabase gives the same answer
// whether or not the account exists, so the page must not say which.
export async function requestPasswordReset(email) {
  const back = new URL(window.location.href);
  back.search = '';
  back.hash = '';
  const res = await fetch(`${BASE_URL}/auth/v1/recover?redirect_to=${encodeURIComponent(back.href)}`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email })
  });
  if (res.ok) return true;
  const data = await res.json().catch(() => ({}));
  if (res.status === 429) {
    throw new Error(data.msg || 'Too many reset emails were asked for. Wait a few minutes and try again.');
  }
  throw new Error(data.error_description || data.msg || data.message || 'Could not send the reset email.');
}

// Save a new password for the account the confirmed reset link signed in.
export async function setNewPassword(password) {
  if (!adminToken) throw new Error('Your reset link has expired. Ask for a new one.');
  const res = await fetch(`${BASE_URL}/auth/v1/user`, {
    method: 'PUT',
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ password })
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 || res.status === 403) {
    adminSignOut();
    throw new Error('Your reset link has expired. Ask for a new one.');
  }
  if (!res.ok) {
    throw new Error(data.error_description || data.msg || data.message || 'Could not save the new password.');
  }
  clearRecovery();
  return true;
}

export function adminSignOut() {
  adminToken = null;
  adminEmail = null;
  writeStore('anieze_admin_jwt', null);
  writeStore('anieze_admin_email', null);
  clearRecovery();
}

export async function adminSignUp(email, password) {
  const res = await fetch(`${BASE_URL}/auth/v1/signup`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error_description || data.msg || data.message || 'Sign-up failed');
  }
  if (data.access_token && data.user?.email) {
    clearRecovery();
    setSession(data.access_token, data.user.email);
    return { token: adminToken, email: adminEmail, needsConfirm: false };
  }
  return { token: null, email, needsConfirm: true };
}

export async function adminSignIn(email, password) {
  const res = await fetch(`${BASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || data.msg || 'Sign-in failed');
  }
  clearRecovery();
  setSession(data.access_token, data.user?.email || email);
  return { token: adminToken, email: adminEmail };
}

function getHeaders(preferAuth = true) {
  const bearer = (preferAuth && adminToken) ? adminToken : SUPABASE_KEY;
  return { apikey: SUPABASE_KEY, Authorization: `Bearer ${bearer}` };
}

async function fetchWithAutoFallback(url) {
  let res = await fetch(url, { headers: getHeaders(true) });
  if (res.status === 401 && adminToken) {
    adminSignOut();
    res = await fetch(url, { headers: getHeaders(false) });
  }
  return res;
}

// Fetch multi-tenant brand profile + set items.
// `editions` stays in the result as an empty list for callers; the showroom never used it, and the
// table belongs to the separate ANIEZE Editions app (removed 7 Dec 2026, TASKS.md M1.7).
// v1.2: pass { decor: activeSet.decor, walkers: walkerSystem } as the third argument and the brand's
// saved decor for this set is loaded and applied before this resolves. Without it, nothing extra is
// fetched. An older copy of this file simply ignores the third argument, so the page and this file can
// be updated in either order.
export async function fetchBrandContext(brandSlug = 'anieze', setSlug = 'courtyard', opts = {}) {
  try {
    let brand = null;
    let brandRequestFailed = false;
    try {
      const brandRes = await fetchWithAutoFallback(
        `${BASE_URL}/rest/v1/brands?slug=eq.${encodeURIComponent(brandSlug)}&limit=1`
      );
      if (brandRes.ok) {
        const rows = await brandRes.json();
        brand = rows[0] || null;
      } else {
        brandRequestFailed = true;
      }
    } catch {
      brandRequestFailed = true;
    }

    // No brand row (unknown or unpublished slug): load no items at all. A query without the brand filter
    // would return every brand's items for this set (v1.2 audit H1), and the showroom would show them, or
    // let them replace the built-in ANIEZE looks. One exception: on the ANIEZE page, when only the brands
    // request failed (a network or server error, not "no such brand"), ANIEZE's saved looks still load,
    // filtered to ANIEZE's own brand id.
    const brandId = brand?.id || (brandRequestFailed && brandSlug === 'anieze' ? ANIEZE_BRAND_ID : null);
    if (!brandId) return { brand: null, items: [], editions: [], connected: false, decor: null };

    const itemsQuery = `${BASE_URL}/rest/v1/atelier_items?brand_id=eq.${encodeURIComponent(brandId)}&set_slug=eq.${encodeURIComponent(setSlug)}&order=sort_order.asc`;

    const wantsDecor = Boolean(opts && (opts.decor || opts.walkers));
    if (wantsDecor) decorLoadWired = true;
    const [itemsRes, decor] = await Promise.all([
      fetchWithAutoFallback(itemsQuery),
      wantsDecor ? fetchDecorState(brandId, setSlug) : Promise.resolve(null)
    ]);
    // A second check: keep only this brand's rows, whatever the database rules return.
    const items = itemsRes.ok ? (await itemsRes.json()).filter((r) => !r?.brand_id || r.brand_id === brandId) : [];
    if (decor) {
      try { applyDecorState({ decor: opts.decor, walkers: opts.walkers }, decor); } catch { /* keep the set's own decor */ }
    }
    return { brand, items, editions: [], connected: itemsRes.ok, decor };
  } catch {
    return { brand: null, items: [], editions: [], connected: false, decor: null };
  }
}

export async function fetchSetLayout(setSlug, brandSlug = 'anieze') {
  return fetchBrandContext(brandSlug, setSlug);
}

export async function saveItemTransform(setSlug, slug, patch, brandId = null) {
  if (!adminToken) throw new Error('Sign in as Brand Admin first to save layout.');
  // Look names are unique per brand and room (20261208 SQL), so two brands may share one. Without the
  // brand, an admin's save would move every look with that name, so refuse before sending anything.
  // Kept under 30 characters: the editor's status line shows no more.
  if (!brandId) throw new Error('Brand not loaded; not saved.');
  const body = {
    pos_x: Number(patch.pos_x.toFixed(3)),
    pos_y: Number(patch.pos_y.toFixed(3)),
    pos_z: Number(patch.pos_z.toFixed(3)),
    rot_y: Number(patch.rot_y.toFixed(3)),
    scale: Number((patch.scale ?? 1).toFixed(3)),
    updated_at: new Date().toISOString()
  };
  if (typeof patch.is_visible === 'boolean') body.is_visible = patch.is_visible;
  if (typeof patch.cta_type === 'string') body.cta_type = patch.cta_type;
  if (typeof patch.cta_url === 'string') body.cta_url = patch.cta_url;

  const res = await fetch(
    `${BASE_URL}/rest/v1/atelier_items?brand_id=eq.${encodeURIComponent(brandId)}&set_slug=eq.${encodeURIComponent(setSlug)}&slug=eq.${encodeURIComponent(slug)}`,
    {
      method: 'PATCH',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation'
      },
      body: JSON.stringify(body)
    }
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Save failed (${res.status}): ${errText.slice(0, 120)}`);
  }
  return await res.json();
}

// Self-serve Brand Onboarding RPC
export async function createBrandWorkspace(payload) {
  if (!adminToken) throw new Error('Please sign in or create an account first.');
  const res = await fetch(`${BASE_URL}/rest/v1/rpc/create_brand_workspace`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      p_slug: payload.slug,
      p_name: payload.name,
      p_tagline: payload.tagline || 'Interactive 3D Showroom',
      p_shop_url: payload.shopUrl || '',
      p_instagram: payload.instagram || '',
      p_accent_hex: payload.accent || '#cf8c52',
      p_default_set: payload.defaultSet || 'courtyard',
      p_logo_url: payload.logoUrl || '',
      p_items: payload.items || []
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || data.hint || `Workspace creation failed (${res.status})`);
  }
  // v1.2: the onboarding function stores the accent only, so the full palette (accent, bg, ink) is saved
  // right after with a member-only update of the new brand row. Never fatal: the workspace exists.
  const palette = cleanPalette(payload.palette || { accent: payload.accent, bg: payload.bg, ink: payload.ink });
  data.paletteSaved = false;
  if (palette && data.brand_id) {
    try {
      data.paletteSaved = await updateBrandPalette(data.brand_id, palette);
    } catch {
      data.paletteSaved = false;
    }
  }
  return data;
}

// Six-digit only: the showroom appends an alpha pair to the accent ('#rrggbb' + '44'), which turns a
// three-digit colour into an invalid one and stops a brand's showroom from building (v1.2 audit L1).
const HEX_COLOUR = /^#[0-9a-fA-F]{6}$/;

// The three brand colours, each a #rrggbb string, or null if any is missing or malformed
// (the same rule the database applies in 20261207_v1_2_decor_palette_audio.sql, Part 2).
export function cleanPalette(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {};
  for (const key of ['accent', 'bg', 'ink']) {
    const val = typeof raw[key] === 'string' ? raw[key].trim() : '';
    if (!HEX_COLOUR.test(val)) return null;
    out[key] = val;
  }
  return out;
}

// Save a brand's full palette. Only a member of that brand's team can change the row; Supabase answers
// an outsider's update with no rows, which is reported here as not saved.
export async function updateBrandPalette(brandId, rawPalette) {
  if (!adminToken) throw new Error('Sign in as Brand Admin first to save colours.');
  const palette = cleanPalette(rawPalette);
  if (!brandId || !palette) throw new Error('Colours must be hex values such as #c8a97e.');
  const res = await fetch(`${BASE_URL}/rest/v1/brands?id=eq.${encodeURIComponent(brandId)}`, {
    method: 'PATCH',
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation'
    },
    body: JSON.stringify({ palette, updated_at: new Date().toISOString() })
  });
  if (!res.ok) return false;
  const rows = await res.json().catch(() => []);
  return Array.isArray(rows) && rows.length === 1;
}

// Lightweight Showroom Analytics (non-blocking)
// The visitor steps (A10) use the names the live table accepts (its event_type check allows only
// view, embed_view, look_click, collect, cta_click, film_start; any other name is refused):
//   arrive = view (embed_view inside another site), open a look = look_click,
//   add to the Atelier bag = collect, checkout click (shop link) = cta_click.
// Every row carries the visit's session_id, so steps can be joined into one visit.
export function trackShowroomEvent({ brandId, setSlug, itemSlug = null, eventType, meta = {} }) {
  if (ANALYTICS_OFF || !brandId || !eventType) return;
  const tags = {};
  if (TEST_TAG) tags.test = TEST_TAG;
  if (IN_APP_BROWSER) tags.inapp = IN_APP_BROWSER;
  const callerMeta = meta && typeof meta === 'object' && !Array.isArray(meta) ? meta : {};
  const body = JSON.stringify({
    brand_id: brandId,
    set_slug: setSlug,
    item_slug: itemSlug,
    event_type: eventType,
    session_id: SESSION_ID,
    meta: { ...callerMeta, ...tags }
  });
  fetch(`${BASE_URL}/rest/v1/showroom_events`, {
    method: 'POST',
    // keepalive lets the checkout click still arrive when the shop link replaces the page, which is
    // what happens inside Instagram's browser. Only that step needs it, so a browser that refuses
    // keepalive can lose at most that one row, never the others. No retry: a retry could count twice.
    keepalive: eventType === 'cta_click',
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal'
    },
    body
  }).catch(() => {});
}

export async function fetchBrandAnalytics(brandId) {
  if (!brandId || !adminToken) return null;
  try {
    const res = await fetch(
      `${BASE_URL}/rest/v1/showroom_events?brand_id=eq.${encodeURIComponent(brandId)}&select=event_type,item_slug,created_at,meta&order=created_at.desc&limit=500`,
      { headers: getHeaders(true) }
    );
    if (!res.ok) return null;
    const rows = await res.json();
    const counts = { views: 0, lookClicks: 0, collects: 0, ctaClicks: 0, films: 0, testEventsSkipped: 0 };
    rows.forEach((r) => {
      // Our own tagged test visits never count (A10).
      if (r && r.meta && typeof r.meta === 'object' && r.meta.test) { counts.testEventsSkipped++; return; }
      if (r.event_type === 'view' || r.event_type === 'embed_view') counts.views++;
      else if (r.event_type === 'look_click') counts.lookClicks++;
      else if (r.event_type === 'collect') counts.collects++;
      else if (r.event_type === 'cta_click') counts.ctaClicks++;
      else if (r.event_type === 'film_start') counts.films++;
    });
    return counts;
  } catch {
    return null;
  }
}

// Built-In Marketing Export Engine — Queue & Check Render Jobs
export async function queueRenderJob({ brandId, setSlug, format = 'all_formats' }) {
  if (!adminToken) throw new Error('Sign in as Brand Admin to export videos.');
  if (!brandId) throw new Error('Apply the Phase 2 SQL migration in Supabase to enable render jobs.');
  const res = await fetch(`${BASE_URL}/rest/v1/render_jobs`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation'
    },
    body: JSON.stringify({
      brand_id: brandId,
      set_slug: setSlug,
      format,
      status: 'queued',
      requested_by: adminEmail || 'admin'
    })
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Export queue failed (${res.status}): ${errText.slice(0, 100)}`);
  }
  const rows = await res.json();
  return rows[0] || null;
}

export async function fetchRenderJobs(brandId) {
  if (!brandId || !adminToken) return [];
  try {
    const res = await fetch(
      `${BASE_URL}/rest/v1/render_jobs?brand_id=eq.${encodeURIComponent(brandId)}&order=created_at.desc&limit=5`,
      { headers: getHeaders(true) }
    );
    return res.ok ? await res.json() : [];
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------------------------------
// v1.2 merchant decor: wall gallery, scene collections and walkers, saved per brand and set
// (table atelier_set_decor, 20261207_v1_2_decor_palette_audio.sql Part 1). Shoppers may read the decor
// of published brands; only the brand's team may save it. Every value is checked here on the way in
// and on the way out, because a set applies what it is given.
// ---------------------------------------------------------------------------------------------------
const DECOR_TABLE = 'atelier_set_decor';
const DECOR_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,47}$/;
const DECOR_MAX_SLOTS = 64;

export function decorLoadIsWired() {
  return decorLoadWired;
}

// A clean copy of a decor state, or null. With the set's decor API, only its own presets, wall bays
// and collections are kept; without it, ids must still look like ids. Slot links must pass
// safeMediaUrl (http(s) or a local assets/ path); null means "bay hidden". Uploaded photos (data:)
// are dropped and counted in `dropped`, so the caller can say they stay in this browser only.
export function cleanDecorState(raw, api = null) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const presetIds = api?.presets ? new Set(api.presets.map((p) => p.id)) : null;
  const slotIds = api?.slots ? new Set(api.slots.map((s) => s.id)) : null;
  let collectionKeys = null;
  try {
    const st = api?.getState?.();
    if (st?.collections) collectionKeys = new Set(Object.keys(st.collections));
  } catch { /* fall back to the id rule */ }

  const out = { v: 1 };
  const dropped = [];
  if (typeof raw.preset === 'string' && DECOR_ID.test(raw.preset) && (!presetIds || presetIds.has(raw.preset))) {
    out.preset = raw.preset;
  }
  const slotsIn = raw.customSlots && typeof raw.customSlots === 'object' && !Array.isArray(raw.customSlots) ? raw.customSlots : {};
  const slotsOut = {};
  let n = 0;
  for (const [id, value] of Object.entries(slotsIn)) {
    if (n >= DECOR_MAX_SLOTS) break;
    if (!DECOR_ID.test(id) || (slotIds && !slotIds.has(id))) continue;
    if (value === null) { slotsOut[id] = null; n++; continue; }
    const url = typeof value === 'string' ? safeMediaUrl(value.trim(), '') : '';
    if (url && url.length <= 1024) { slotsOut[id] = url; n++; }
    else if (typeof value === 'string' && value.trim()) dropped.push(id);
  }
  out.customSlots = slotsOut;
  const colsIn = raw.collections && typeof raw.collections === 'object' && !Array.isArray(raw.collections) ? raw.collections : {};
  const colsOut = {};
  for (const [key, value] of Object.entries(colsIn)) {
    if (typeof value !== 'boolean' || !DECOR_ID.test(key) || (collectionKeys && !collectionKeys.has(key))) continue;
    colsOut[key] = value;
  }
  out.collections = colsOut;
  if (typeof raw.walkers === 'boolean') out.walkers = raw.walkers;
  Object.defineProperty(out, 'dropped', { value: dropped, enumerable: false, writable: true, configurable: true });
  return out;
}

// Apply a saved state through the set's own decor API: the theme first (it clears single-bay
// changes), then each bay, then the collections, then the walkers.
export function applyDecorState({ decor, walkers } = {}, raw) {
  const state = cleanDecorState(raw, decor || null);
  if (!state) return false;
  if (decor) {
    if (state.preset && typeof decor.applyPreset === 'function') decor.applyPreset(state.preset);
    if (typeof decor.setSlotImage === 'function') {
      for (const [id, url] of Object.entries(state.customSlots)) decor.setSlotImage(id, url);
    }
    if (typeof decor.setCollectionVisible === 'function') {
      for (const [key, visible] of Object.entries(state.collections)) decor.setCollectionVisible(key, visible);
    }
  }
  if (typeof state.walkers === 'boolean' && walkers && typeof walkers.setVisible === 'function') {
    walkers.setVisible(state.walkers);
  }
  return true;
}

// The saved decor for one brand and set, or null (none saved, table not created yet, or offline).
export async function fetchDecorState(brandId, setSlug) {
  if (!brandId || !setSlug) return null;
  try {
    const res = await fetchWithAutoFallback(
      `${BASE_URL}/rest/v1/${DECOR_TABLE}?brand_id=eq.${encodeURIComponent(brandId)}&set_slug=eq.${encodeURIComponent(setSlug)}&select=decor_state&limit=1`
    );
    if (!res.ok) return null;
    const rows = await res.json();
    const raw = Array.isArray(rows) && rows[0] ? rows[0].decor_state : null;
    return raw ? cleanDecorState(raw) : null;
  } catch {
    return null;
  }
}

// Save the decor for one brand and set (insert or update). Resolves to the saved row's state, or
// throws an Error whose message can be shown to the merchant as it is.
export async function saveDecorState(brandId, setSlug, rawState, api = null) {
  if (!adminToken) throw new Error('Sign in as Brand Admin to save decor for shoppers.');
  if (!brandId) throw new Error('Brand not loaded yet; try again in a moment.');
  if (!/^[a-z0-9][a-z0-9-]{1,31}$/.test(String(setSlug || ''))) throw new Error('Unknown set.');
  const state = cleanDecorState(rawState, api);
  if (!state) throw new Error('Nothing to save.');
  const res = await fetch(`${BASE_URL}/rest/v1/${DECOR_TABLE}?on_conflict=brand_id,set_slug`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=representation'
    },
    body: JSON.stringify([{ brand_id: brandId, set_slug: setSlug, decor_state: state }])
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    if (res.status === 404 || body.code === 'PGRST205' || body.code === '42P01') {
      throw new Error('Decor saving is not switched on in the database yet.');
    }
    if (res.status === 401) throw new Error('Your sign-in has expired; sign in again.');
    if (res.status === 403 || body.code === '42501') throw new Error('This account is not on this brand\'s team.');
    if (body.code === '23514') throw new Error('Decor refused: a link is not allowed or the decor is too large.');
    throw new Error(`Decor save failed (${res.status}).`);
  }
  const rows = await res.json().catch(() => []);
  if (!Array.isArray(rows) || rows.length !== 1) throw new Error('Decor was not saved (no row came back).');
  const saved = cleanDecorState(rows[0].decor_state, api) || state;
  saved.dropped = state.dropped;
  return saved;
}
