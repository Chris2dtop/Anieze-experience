// Shared video budget for the showroom (A2 / M2.1).
// One place decides which videos load and play, across screens, walkers and the courtyard wall:
//   - nothing downloads on arrival: a video gets its file only when the visitor comes near it (load on approach);
//   - at most `maxPlaying` play at once (2 on phones, 3 on desktop), nearest first;
//   - the rest keep their still (the product photo, or their last frame once paused);
//   - a video that is pinned (the look a link opened, the next screen in the guided film) goes first;
//   - then by priority (lower first: screens 0, the walking model 1), then nearest;
//   - a playing video keeps its place until another is clearly nearer (`hysteresis`), so two screens at
//     similar distances don't swap every frame.
// The module is the only code that calls play() and pause() on the videos it owns.
// With `enabled: false` (video exports, ?render=1) every video loads and plays as before.

// lowPriorityReady(): false while the screens are still being handed over on arrival, so a lower-priority video
// does not grab a slot, and download, in the moment before the screens arrive.
// Arrival hold: nothing (except a pinned video) starts until the videos have been handed over, so a far video never
// downloads and is then pushed out by a nearer one that arrived a moment later. The budget waits until no new video
// has been handed over for `settleMs`, and until every hold() is released (the walking models hold while their list
// loads), but never longer than `maxSettleMs` after the first video was handed over. After the first start it no
// longer waits for settling; an active hold() still keeps new videos from starting.
const DEFAULTS = {
  maxPlaying: 3, loadRadius: 14, hysteresis: 1.5, enabled: true, lowPriorityReady: () => true,
  settleMs: 700, maxSettleMs: 4000, now: () => Date.now()
};

export function createVideoBudget(options = {}) {
  const cfg = { ...DEFAULTS, ...options };
  const entries = new Map(); // id -> entry
  const pinned = new Set();
  let unlocked = false; // true after the first touch/click (browsers may refuse play() before it)
  const holds = new Map(); // id -> time the hold lapses on its own
  let firstRegisterAt = null;
  let lastRegisterAt = null;
  let arrivalDone = false; // true after the first video started on its own (not pinned)

  // getPosition(cam) may use the camera: the walking models answer with the nearest point of their route,
  // so their place in line does not swing as they walk away and back.
  function distanceTo(entry, cam) {
    let p;
    try { p = entry.getPosition(cam); } catch { p = null; }
    if (!p || !cam) return Infinity;
    const dx = p.x - cam.x, dy = (p.y || 0) - (cam.y || 0), dz = p.z - cam.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  function isVisible(entry) {
    try { return entry.isVisible ? entry.isVisible() !== false : true; } catch { return false; }
  }

  function giveFile(entry) {
    if (entry.loaded || !entry.src) return;
    entry.loaded = true;
    const v = entry.video;
    v.preload = 'auto';
    v.src = entry.src;
    try { v.load(); } catch {}
  }

  function startPlaying(entry) {
    giveFile(entry);
    entry.wanted = true;
    const v = entry.video;
    if (v.paused) {
      const p = v.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
  }

  function stopPlaying(entry) {
    entry.wanted = false;
    const v = entry.video;
    if (!v.paused) { try { v.pause(); } catch {} }
  }

  const api = {
    get enabled() { return cfg.enabled; },
    get maxPlaying() { return cfg.maxPlaying; },

    // Hand a video to the budget. Create the <video> WITHOUT src and WITHOUT autoplay; the budget sets them.
    // getPosition(): the video's place in the room ({x, y, z}); isVisible(): false when hidden (optional).
    // priority: lower goes first among videos in reach (screens 0; 1 only takes a spare slot).
    // getPriority(): optional, read each update after getPosition(); overrides priority (a walker whose nearest
    // copy is a placeholder asks for a spare slot only on phones).
    register(id, { video, src, getPosition, getPriority = null, isVisible: visibleFn = null, kind = 'screen', priority = 0 }) {
      if (!video || !src || typeof getPosition !== 'function') return null;
      api.unregister(id);
      video.autoplay = false;
      const entry = { id, video, src, getPosition, getPriority: typeof getPriority === 'function' ? getPriority : null, isVisible: visibleFn, kind, priority: Number(priority) || 0, loaded: false, wanted: false, lastDist: Infinity };
      entries.set(id, entry);
      const t = cfg.now();
      if (firstRegisterAt === null) firstRegisterAt = t;
      lastRegisterAt = t;
      if (!cfg.enabled) { giveFile(entry); startPlaying(entry); }
      return entry;
    },

    unregister(id) {
      const entry = entries.get(id);
      if (!entry) return;
      stopPlaying(entry);
      entries.delete(id);
      pinned.delete(id);
    },

    has(id) { return entries.has(id); },

    // Pinned videos go first (a deep-linked look, the next screen of the guided film).
    pin(id) { pinned.add(id); },
    unpin(id) { pinned.delete(id); },
    clearPins() { pinned.clear(); },

    // Hold new starts while something is still being handed over (released by release(id), or on its own after ms).
    hold(id, ms = cfg.maxSettleMs) { holds.set(id, cfg.now() + Math.max(0, Number(ms) || 0)); },
    release(id) { holds.delete(id); },

    // True while new (not pinned) videos are kept from starting: arrival settling, or an active hold.
    isHolding() {
      const t = cfg.now();
      for (const [id, until] of holds) { if (until <= t) holds.delete(id); }
      if (holds.size > 0) return true;
      if (arrivalDone || firstRegisterAt === null) return false;
      if (t - firstRegisterAt >= cfg.maxSettleMs) return false;
      return t - lastRegisterAt < cfg.settleMs;
    },

    // Call from the first touch / click: browsers that refused play() before a gesture accept it now.
    unlock() {
      unlocked = true;
      entries.forEach((e) => { if (e.wanted && e.video.paused) startPlaying(e); });
    },

    // Decide who plays. Call it every few frames with the camera position.
    update(cam) {
      if (!cfg.enabled) {
        // Exports: everything plays, as before the budget existed.
        entries.forEach((e) => { if (e.video.paused && unlocked) startPlaying(e); });
        return api.activeIds();
      }
      const ranked = [];
      let lowReady = true;
      try { lowReady = cfg.lowPriorityReady() !== false; } catch { lowReady = true; }
      entries.forEach((e) => {
        if (!isVisible(e)) { stopPlaying(e); e.lastDist = Infinity; return; }
        const d = distanceTo(e, cam);
        e.lastDist = d;
        if (e.getPriority) { try { e.priority = Number(e.getPriority()) || 0; } catch { /* keep the last priority */ } }
        const isPinned = pinned.has(e.id);
        if (!isPinned && d > cfg.loadRadius) { stopPlaying(e); return; }
        if (!isPinned && e.priority > 0 && !lowReady) { stopPlaying(e); return; }
        // A playing video keeps its place unless another is clearly nearer.
        const score = isPinned ? -Infinity : (e.wanted ? d - cfg.hysteresis : d);
        ranked.push({ e, score, tier: isPinned ? -Infinity : e.priority });
      });
      ranked.sort((a, b) => (a.tier - b.tier) || (a.score - b.score));
      const keep = new Set(ranked.slice(0, cfg.maxPlaying).map((r) => r.e.id));
      const holding = api.isHolding();
      ranked.forEach(({ e }) => {
        if (!keep.has(e.id)) { stopPlaying(e); return; }
        const isPinned = pinned.has(e.id);
        if (holding && !isPinned && !e.wanted) return; // waits for the hand-over to finish
        if (!isPinned) arrivalDone = true;
        startPlaying(e);
      });
      return api.activeIds();
    },

    // Ids the budget wants playing now.
    activeIds() {
      const ids = [];
      entries.forEach((e) => { if (e.wanted) ids.push(e.id); });
      return ids;
    },

    // Videos actually playing right now (what the phone gate counts).
    playingCount() {
      let n = 0;
      entries.forEach((e) => { if (!e.video.paused) n++; });
      return n;
    },

    loadedCount() {
      let n = 0;
      entries.forEach((e) => { if (e.loaded) n++; });
      return n;
    },

    // For tests and the phone gate script.
    snapshot() {
      const rows = [];
      entries.forEach((e) => rows.push({
        id: e.id, kind: e.kind, priority: e.priority, loaded: e.loaded, wanted: e.wanted, playing: !e.video.paused,
        pinned: pinned.has(e.id), dist: Number.isFinite(e.lastDist) ? Math.round(e.lastDist * 10) / 10 : null
      }));
      return rows;
    }
  };
  return api;
}

// 2 on phones, 3 on desktop.
export function defaultMaxPlaying(win = (typeof window !== 'undefined' ? window : null)) {
  try {
    const small = Math.min(win.innerWidth, win.innerHeight) < 768;
    const touch = (win.navigator && win.navigator.maxTouchPoints > 0) || /Android|iPhone|iPad|iPod|Mobile/i.test(win.navigator.userAgent || '');
    return small || touch ? 2 : 3;
  } catch {
    return 2;
  }
}
