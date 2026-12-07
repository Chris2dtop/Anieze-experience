// Live Multi-Tenant Supabase Sync Client for ANIEZE & White-Label 3D Showrooms
// Zero external dependencies — works natively on local preview, GitHub Pages, and Vercel.

const PROJECT_REF = 'sfzehgqxnrzwjumzespa';
const SUPABASE_KEY = 'sb_publishable_IhAJUAhMQVQ8nCyCH0pZOw_Wj6ZYhR-'; // gitleaks:allow (publishable key, safe in browsers by design)
const BASE_URL = ['https:', '', `${PROJECT_REF}.supabase.co`].join('/');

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
export async function fetchBrandContext(brandSlug = 'anieze', setSlug = 'courtyard') {
  try {
    let brand = null;
    const brandRes = await fetchWithAutoFallback(
      `${BASE_URL}/rest/v1/brands?slug=eq.${encodeURIComponent(brandSlug)}&limit=1`
    );
    if (brandRes.ok) {
      const rows = await brandRes.json();
      brand = rows[0] || null;
    }

    // No brand row (unknown or unpublished slug, or the request failed): load no items at all. A query
    // without the brand filter would return every brand's items for this set, and the showroom would
    // show them, or let them replace the built-in ANIEZE looks.
    if (!brand?.id) return { brand: null, items: [], editions: [], connected: false };

    const itemsQuery = `${BASE_URL}/rest/v1/atelier_items?brand_id=eq.${encodeURIComponent(brand.id)}&set_slug=eq.${encodeURIComponent(setSlug)}&order=sort_order.asc`;

    const itemsRes = await fetchWithAutoFallback(itemsQuery);
    // A second check: keep only this brand's rows, whatever the database rules return.
    const items = itemsRes.ok ? (await itemsRes.json()).filter((r) => !r?.brand_id || r.brand_id === brand.id) : [];
    return { brand, items, editions: [], connected: itemsRes.ok };
  } catch {
    return { brand: null, items: [], editions: [], connected: false };
  }
}

export async function fetchSetLayout(setSlug, brandSlug = 'anieze') {
  return fetchBrandContext(brandSlug, setSlug);
}

export async function saveItemTransform(setSlug, slug, patch, brandId = null) {
  if (!adminToken) throw new Error('Sign in as Brand Admin first to save layout.');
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

  const brandFilter = brandId ? `&brand_id=eq.${encodeURIComponent(brandId)}` : '';
  const res = await fetch(
    `${BASE_URL}/rest/v1/atelier_items?set_slug=eq.${encodeURIComponent(setSlug)}&slug=eq.${encodeURIComponent(slug)}${brandFilter}`,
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
  return data;
}

// Lightweight Showroom Analytics (non-blocking)
export function trackShowroomEvent({ brandId, setSlug, itemSlug = null, eventType, meta = {} }) {
  if (ANALYTICS_OFF || !brandId || !eventType) return;
  fetch(`${BASE_URL}/rest/v1/showroom_events`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal'
    },
    body: JSON.stringify({
      brand_id: brandId,
      set_slug: setSlug,
      item_slug: itemSlug,
      event_type: eventType,
      session_id: SESSION_ID,
      meta
    })
  }).catch(() => {});
}

export async function fetchBrandAnalytics(brandId) {
  if (!brandId || !adminToken) return null;
  try {
    const res = await fetch(
      `${BASE_URL}/rest/v1/showroom_events?brand_id=eq.${encodeURIComponent(brandId)}&select=event_type,item_slug,created_at&order=created_at.desc&limit=500`,
      { headers: getHeaders(true) }
    );
    if (!res.ok) return null;
    const rows = await res.json();
    const counts = { views: 0, lookClicks: 0, collects: 0, ctaClicks: 0, films: 0 };
    rows.forEach((r) => {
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
