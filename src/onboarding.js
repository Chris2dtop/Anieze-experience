import {
  adminSignIn,
  adminSignUp,
  adminSignOut,
  getAdminSession,
  hydrateSessionFromHash,
  whenSessionChecked,
  getLastAuthError,
  needsNewPassword,
  requestPasswordReset,
  setNewPassword,
  createBrandWorkspace
} from './supabase-sync.js';
import { escapeHtml, safeExternalUrl, safeMediaUrl } from './safe.js';

// A sign-in link is only trusted once Supabase confirms it; re-render when it is.
hydrateSessionFromHash();
whenSessionChecked().then(() => renderAuth());

let selectedSet = 'courtyard';
let looks = [
  { title: 'Look 01 — Sculpted Coat', price: '€580', cta_type: 'shopify', cta_url: '' },
  { title: 'Look 02 — Tailored Moto', price: '€490', cta_type: 'shopify', cta_url: '' },
  { title: 'Look 03 — Runway Finale', price: 'Runway Edition', cta_type: 'enquire', cta_url: '' }
];

const elAuthArea = document.getElementById('ob-auth-area');
const elName = document.getElementById('ob-name');
const elSlug = document.getElementById('ob-slug');
const elTagline = document.getElementById('ob-tagline');
const elShop = document.getElementById('ob-shop');
const elIg = document.getElementById('ob-ig');
const elAccent = document.getElementById('ob-accent');
const elBg = document.getElementById('ob-bg');
const elInk = document.getElementById('ob-ink');
const elLogo = document.getElementById('ob-logo');
const elLooksList = document.getElementById('ob-looks-list');
const elStatus = document.getElementById('ob-status');
const elLaunchBox = document.getElementById('ob-launch-box');

const HEX6_RE = /^#[0-9a-fA-F]{6}$/;
const DEFAULT_PALETTE = { accent: '#c8a97e', bg: '#121316', ink: '#f5f5f3' };

function validHex6(val, fallback) {
  const s = typeof val === 'string' ? val.trim() : '';
  return HEX6_RE.test(s) ? s.toLowerCase() : fallback;
}

function getPaletteSelection() {
  return {
    accent: validHex6(elAccent?.value, DEFAULT_PALETTE.accent),
    bg: validHex6(elBg?.value, DEFAULT_PALETTE.bg),
    ink: validHex6(elInk?.value, DEFAULT_PALETTE.ink)
  };
}

function updatePalettePreview() {
  const { accent, bg, ink } = getPaletteSelection();
  const elHexAccent = document.getElementById('ob-accent-hex');
  const elHexBg = document.getElementById('ob-bg-hex');
  const elHexInk = document.getElementById('ob-ink-hex');
  const elPreview = document.getElementById('ob-palette-preview');
  const elEyebrow = document.getElementById('ob-preview-eyebrow');
  const elSwatch = document.getElementById('ob-preview-swatch');
  const elPill = document.getElementById('ob-preview-pill');
  if (elHexAccent) elHexAccent.textContent = accent;
  if (elHexBg) elHexBg.textContent = bg;
  if (elHexInk) elHexInk.textContent = ink;
  if (elPreview) {
    elPreview.style.background = bg;
    elPreview.style.color = ink;
    elPreview.style.borderColor = accent;
  }
  if (elEyebrow) elEyebrow.style.color = accent;
  if (elSwatch) elSwatch.style.background = accent;
  if (elPill) {
    elPill.style.background = ink;
    elPill.style.color = bg;
    elPill.style.borderColor = accent;
  }
}

[elAccent, elBg, elInk].forEach((inp) => {
  if (!inp) return;
  inp.addEventListener('input', updatePalettePreview);
  inp.addEventListener('change', updatePalettePreview);
});
updatePalettePreview();

function slugify(str) {
  return (str || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
}

// Links typed by a brand owner. Accepts "https://shop.com/x" or a bare "shop.com/x" (https is
// added); anything else (javascript:, data:, relative paths) is refused. Returns null if refused.
// This is a convenience for honest users; the showroom escapes and checks again when it shows them.
function normalizeLink(raw) {
  const s = (raw || '').trim();
  if (!s) return '';
  return safeExternalUrl(s, null) || (/^[a-z][a-z0-9+.-]*:/i.test(s) || s.startsWith('/') || s.startsWith('.') ? null : safeExternalUrl(`https://${s}`, null));
}

// Logo: a project asset path ("./assets/...") or a web address; same rules as above otherwise.
function normalizeMedia(raw) {
  const s = (raw || '').trim();
  if (!s) return '';
  return safeMediaUrl(s, null) || (/^[a-z][a-z0-9+.-]*:/i.test(s) || s.startsWith('/') || s.startsWith('.') ? null : safeMediaUrl(`https://${s}`, null));
}

elName.addEventListener('input', () => {
  if (!elSlug.dataset.manual) elSlug.value = slugify(elName.value);
});
elSlug.addEventListener('input', () => { elSlug.dataset.manual = '1'; });

// 'signin' or 'forgot' while signed out; authNotice is a one-time message shown after a re-render.
let authView = 'signin';
let authNotice = '';
let typedEmail = '';
const LINK_BUTTON = 'background:none;border:none;padding:0;color:var(--accent);cursor:pointer;font-size:12.5px;text-decoration:underline;';

function renderAuth() {
  const sess = getAdminSession();
  if (sess.token) {
    const choosePassword = needsNewPassword();
    elAuthArea.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
        <span style="color:#8ee09c;font-weight:600;">● Signed in as ${escapeHtml(sess.email)}</span>
        <button type="button" class="btn secondary" id="ob-logout" style="padding:7px 14px;font-size:12px;">Sign out</button>
      </div>
      ${choosePassword ? `
      <div style="margin-top:14px;">
        <p style="margin:0 0 10px;">Choose a new password to finish resetting it.</p>
        <div class="grid-2" style="margin-bottom:10px;">
          <div><label>New password (6+ chars)</label><input id="ob-newpass" type="password" autocomplete="new-password" placeholder="New password" /></div>
          <div><label>Type it again</label><input id="ob-newpass2" type="password" autocomplete="new-password" placeholder="New password again" /></div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <button type="button" class="btn" id="ob-savepass">Save new password</button>
        </div>
      </div>` : ''}
      <span id="ob-auth-msg" class="status" style="display:block;"></span>
    `;
    const elMsg = elAuthArea.querySelector('#ob-auth-msg');
    if (authNotice) {
      elMsg.textContent = authNotice;
      authNotice = '';
    }
    elAuthArea.querySelector('#ob-logout').addEventListener('click', () => {
      adminSignOut();
      authView = 'signin';
      renderAuth();
    });
    if (choosePassword) {
      const elSave = elAuthArea.querySelector('#ob-savepass');
      elSave.addEventListener('click', async () => {
        const pass = elAuthArea.querySelector('#ob-newpass').value;
        const again = elAuthArea.querySelector('#ob-newpass2').value;
        if (pass.length < 6) { elMsg.textContent = 'The new password must be at least 6 characters.'; elMsg.className = 'status err'; return; }
        if (pass !== again) { elMsg.textContent = 'The two passwords do not match.'; elMsg.className = 'status err'; return; }
        elSave.disabled = true;
        elMsg.textContent = 'Saving...';
        elMsg.className = 'status';
        try {
          await setNewPassword(pass);
          authNotice = 'New password saved ✓. Use it next time you sign in.';
          renderAuth();
        } catch (err) {
          authNotice = '';
          if (!getAdminSession().token) {
            authView = 'forgot';
            authNotice = err.message;
            renderAuth();
            return;
          }
          elSave.disabled = false;
          elMsg.textContent = err.message;
          elMsg.className = 'status err';
        }
      });
    }
  } else if (authView === 'forgot') {
    elAuthArea.innerHTML = `
      <p style="margin:0 0 10px;">Enter your account email and we'll send you a link to choose a new password.</p>
      <div style="margin-bottom:10px;"><label>Work Email</label><input id="ob-reset-email" type="email" autocomplete="username" placeholder="Work email" value="${escapeHtml(typedEmail)}" /></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        <button type="button" class="btn" id="ob-send-reset">Send reset link</button>
        <button type="button" class="btn secondary" id="ob-back-signin">Back to sign in</button>
        <span id="ob-auth-msg" class="status" style="margin-top:0;"></span>
      </div>
    `;
    const elMsg = elAuthArea.querySelector('#ob-auth-msg');
    if (authNotice) {
      elMsg.textContent = authNotice;
      elMsg.className = 'status err';
      authNotice = '';
    }
    elAuthArea.querySelector('#ob-back-signin').addEventListener('click', () => {
      typedEmail = elAuthArea.querySelector('#ob-reset-email').value.trim();
      authView = 'signin';
      renderAuth();
    });
    const elSend = elAuthArea.querySelector('#ob-send-reset');
    elSend.addEventListener('click', async () => {
      const email = elAuthArea.querySelector('#ob-reset-email').value.trim();
      typedEmail = email;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { elMsg.textContent = 'Enter the email address of your account.'; elMsg.className = 'status err'; return; }
      elSend.disabled = true;
      elMsg.textContent = 'Sending...';
      elMsg.className = 'status';
      try {
        await requestPasswordReset(email);
        elMsg.textContent = `If an account exists for ${email}, a reset link is on its way. Open it on this computer; it works once.`;
        elMsg.className = 'status';
        // Supabase allows one reset email a minute per address; keep the button off until then.
        setTimeout(() => { elSend.disabled = false; }, 60000);
      } catch (err) {
        elSend.disabled = false;
        elMsg.textContent = err.message;
        elMsg.className = 'status err';
      }
    });
  } else {
    elAuthArea.innerHTML = `
      <div class="grid-2" style="margin-bottom:10px;">
        <div><label>Work Email</label><input id="ob-email" type="email" autocomplete="username" placeholder="Work email" value="${escapeHtml(typedEmail)}" /></div>
        <div><label>Password (6+ chars)</label><input id="ob-pass" type="password" autocomplete="current-password" placeholder="Password" /></div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        <button type="button" class="btn" id="ob-signin">Sign In</button>
        <button type="button" class="btn secondary" id="ob-signup">Create Brand Account</button>
        <button type="button" id="ob-forgot" style="${LINK_BUTTON}">Forgot password?</button>
        <span id="ob-auth-msg" class="status" style="margin-top:0;"></span>
      </div>
    `;
    elAuthArea.querySelector('#ob-forgot').addEventListener('click', () => {
      typedEmail = elAuthArea.querySelector('#ob-email').value.trim();
      authView = 'forgot';
      renderAuth();
    });
    const elMsg = elAuthArea.querySelector('#ob-auth-msg');
    const linkError = getLastAuthError();
    if (linkError) {
      elMsg.textContent = `That sign-in link did not work (${linkError}). Sign in below.`;
      elMsg.className = 'status err';
    }
    elAuthArea.querySelector('#ob-signin').addEventListener('click', async () => {
      const email = elAuthArea.querySelector('#ob-email').value.trim();
      const pass = elAuthArea.querySelector('#ob-pass').value;
      elMsg.textContent = 'Signing in...';
      elMsg.className = 'status';
      try {
        await adminSignIn(email, pass);
        renderAuth();
      } catch (err) {
        elMsg.textContent = err.message;
        elMsg.className = 'status err';
      }
    });
    elAuthArea.querySelector('#ob-signup').addEventListener('click', async () => {
      const email = elAuthArea.querySelector('#ob-email').value.trim();
      const pass = elAuthArea.querySelector('#ob-pass').value;
      if (pass.length < 6) { elMsg.textContent = 'Password must be at least 6 characters.'; elMsg.className = 'status err'; return; }
      elMsg.textContent = 'Creating account...';
      elMsg.className = 'status';
      try {
        const res = await adminSignUp(email, pass);
        if (res.needsConfirm) {
          elMsg.textContent = `Account created for ${email} ✓ — Check your email to confirm, then click Sign In.`;
          elMsg.className = 'status';
        } else {
          renderAuth();
        }
      } catch (err) {
        elMsg.textContent = err.message;
        elMsg.className = 'status err';
      }
    });
  }
}
renderAuth();

document.querySelectorAll('.set-card').forEach((card) => {
  card.addEventListener('click', () => {
    selectedSet = card.dataset.set;
    document.querySelectorAll('.set-card').forEach(c => c.classList.toggle('active', c === card));
  });
});

function renderLooks() {
  elLooksList.innerHTML = looks.map((item, idx) => `
    <div class="look-row" data-idx="${idx}">
      <div><label>Look ${idx + 1} Title</label><input data-f="title" value="${escapeHtml(item.title)}" /></div>
      <div><label>Price</label><input data-f="price" value="${escapeHtml(item.price)}" /></div>
      <div>
        <label>CTA Type</label>
        <select data-f="cta_type">
          <option value="shopify" ${item.cta_type === 'shopify' ? 'selected' : ''}>Shopify Size</option>
          <option value="edition" ${item.cta_type === 'edition' ? 'selected' : ''}>Edition Drop</option>
          <option value="enquire" ${item.cta_type === 'enquire' ? 'selected' : ''}>Runway Enquire</option>
        </select>
      </div>
      <div><label>Product / Checkout Path</label><input data-f="cta_url" placeholder="Store product link" value="${escapeHtml(item.cta_url || '')}" /></div>
      <button type="button" class="btn secondary ob-del" data-idx="${idx}" style="padding:10px 12px;">✕</button>
    </div>
  `).join('');

  elLooksList.querySelectorAll('.look-row').forEach((row) => {
    const idx = Number(row.dataset.idx);
    row.querySelectorAll('input, select').forEach((inp) => {
      inp.addEventListener('input', () => { looks[idx][inp.dataset.f] = inp.value; });
      inp.addEventListener('change', () => { looks[idx][inp.dataset.f] = inp.value; });
    });
  });
  elLooksList.querySelectorAll('.ob-del').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (looks.length <= 1) return;
      looks.splice(Number(btn.dataset.idx), 1);
      renderLooks();
    });
  });
}
renderLooks();

document.getElementById('ob-add-look').addEventListener('click', () => {
  if (looks.length >= 6) return;
  looks.push({ title: `Look 0${looks.length + 1} — New Piece`, price: '€420', cta_type: 'shopify', cta_url: elShop.value.trim() });
  renderLooks();
});

document.getElementById('ob-load-sample').addEventListener('click', () => {
  if (!elName.value.trim()) {
    elName.value = 'Maison Solaire';
    elSlug.value = 'maison-solaire';
  }
  if (!elShop.value.trim()) elShop.value = 'maisonsolaire.com';
  if (!elIg.value.trim()) elIg.value = '@maisonsolaire';
  looks = [
    { title: 'Solaire Double-Breasted Trench', price: '€640', cta_type: 'shopify', cta_url: '' },
    { title: 'Atelier Sculpted Knit Sweater', price: '€340', cta_type: 'shopify', cta_url: '' },
    { title: 'Edition 01 — Numbered Leather Set', price: '€585', cta_type: 'edition', cta_url: '' },
    { title: 'Paris Runway Look 04', price: 'Runway Edition', cta_type: 'enquire', cta_url: '' }
  ];
  renderLooks();
});

document.getElementById('ob-publish').addEventListener('click', async () => {
  const name = elName.value.trim();
  const slug = slugify(elSlug.value || name);
  if (!name || !slug) {
    elStatus.textContent = 'Enter a Brand Name and URL Slug first.';
    elStatus.className = 'status err';
    return;
  }
  const shopUrl = normalizeLink(elShop.value);
  const logoUrl = normalizeMedia(elLogo.value);
  const lookLinks = looks.map((l) => normalizeLink(l.cta_url));
  const badField = shopUrl === null ? 'Shop link'
    : logoUrl === null ? 'Logo'
    : lookLinks.findIndex((u) => u === null) !== -1 ? `Look ${lookLinks.findIndex((u) => u === null) + 1} link`
    : null;
  if (badField) {
    elStatus.textContent = `${badField} must be a web address starting with https:// (or a plain domain such as yourbrand.com).`;
    elStatus.className = 'status err';
    return;
  }
  const { accent, bg, ink } = getPaletteSelection();
  if (!HEX6_RE.test((elAccent?.value || '').trim()) || !HEX6_RE.test((elBg?.value || '').trim()) || !HEX6_RE.test((elInk?.value || '').trim())) {
    elStatus.textContent = 'Palette colors must be valid 6-digit hex codes (e.g., #c8a97e).';
    elStatus.className = 'status err';
    return;
  }
  elStatus.textContent = 'Creating multi-tenant brand workspace in Supabase...';
  elStatus.className = 'status';
  try {
    const res = await createBrandWorkspace({
      slug,
      name,
      tagline: elTagline.value.trim(),
      shopUrl,
      instagram: elIg.value.trim(),
      accent,
      bg,
      ink,
      palette: { accent, bg, ink },
      defaultSet: selectedSet,
      logoUrl,
      items: looks.map((l, i) => ({
        slug: slugify(l.title) || `look-0${i + 1}`,
        title: l.title,
        price: l.price,
        cta_type: l.cta_type,
        cta_url: lookLinks[i] || shopUrl
      }))
    });

    const resolvedSlug = res?.slug || slug;
    try {
      localStorage.setItem('atelier_palette_' + resolvedSlug, JSON.stringify({ accent, bg, ink }));
    } catch {}

    const base = new URL('./index.html', window.location.href).toString();
    const liveUrl = `${base}?brand=${encodeURIComponent(res.slug)}&set=${encodeURIComponent(res.default_set)}`;
    const adminUrl = `${liveUrl}&admin=1`;

    document.getElementById('ob-live-link').href = liveUrl;
    document.getElementById('ob-admin-link').href = adminUrl;
    document.getElementById('ob-embed-out').textContent =
      `<iframe src="${liveUrl}" width="100%" height="680" style="border:0;border-radius:12px;" allow="autoplay; fullscreen" loading="lazy"></iframe>`;
    document.getElementById('ob-cli-out').textContent =
      `node tools/export_brand_videos.mjs --brand=${res.slug} --set=${res.default_set}`;

    elLaunchBox.classList.add('show');
    elStatus.textContent = `Published "${name}" (?brand=${res.slug}) ✓`;
    elLaunchBox.scrollIntoView({ behavior: 'smooth' });
  } catch (err) {
    elStatus.textContent = err.message;
    elStatus.className = 'status err';
  }
});
