// ═══════════════════════════════════
//  superlevels: Instagram Unhook
//  Feed of only the accounts you follow, and no Explore
// ═══════════════════════════════════
(() => {
  const STYLE_ID = "sl-igunhook";
  const HIDDEN = "sl-igunhook-hidden";
  const GUARD_KEY = "sl-igunhook-redirect";
  const DEFAULTS = { following: true, ads: true, suggestions: true, explore: true, grid: true };

  const FEATURE_CSS = {
    // The nav button. Exact match: /explore/locations/... and the like still work
    explore: `a[href="/explore/"] { display: none !important; }`,
    // The grid keeps its size (visibility, not display). With no height, Instagram
    // would think the end is in view and keep loading more posts forever.
    grid: `
      html[data-sl-ig-explore] main a[href*="/p/"],
      html[data-sl-ig-explore] main a[href*="/reel/"] {
        visibility: hidden !important;
        opacity: 0 !important;
      }`,
  };

  let enabled = false;
  let features = DEFAULTS;
  const on = (key) => enabled && features[key] !== false;

  // ── Following feed ──
  // Instagram has its own feed of only the accounts you follow, newest first.
  const isPlainHome = (url) => url.pathname === "/" && url.searchParams.get("variant") !== "following";

  function followingUrl(url) {
    const next = new URL(url);
    next.searchParams.set("variant", "following");
    return next.href;
  }

  function redirectHome() {
    if (!on("following") || !isPlainHome(new URL(location.href))) return;
    // If Instagram ever drops the parameter, do not reload in a loop
    const last = Number(sessionStorage.getItem(GUARD_KEY) || 0);
    if (Date.now() - last < 5000) return;
    sessionStorage.setItem(GUARD_KEY, String(Date.now()));
    location.replace(followingUrl(location.href));
  }

  // Home and the logo switch to the normal feed without a page load
  window.addEventListener("click", (e) => {
    if (!on("following") || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const link = e.target instanceof Element && e.target.closest("a[href]");
    if (!link) return;
    const url = new URL(link.href, location.href);
    if (url.origin !== location.origin || !isPlainHome(url)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    location.assign(followingUrl(url));
  }, true);

  // ── Ads and suggested posts ──
  // Labels are English. "Follow" only shows on posts of accounts you don't follow.
  const AD_LABEL = /^(ad|sponsored|suggested for you|follow)$/i;

  function isUnwanted(article) {
    for (const el of article.querySelectorAll("span, a, div, button")) {
      if (!el.childElementCount && AD_LABEL.test(el.textContent.trim())) return true;
    }
    return false;
  }

  // The "Suggested for you" list beside the feed: its title row, then the accounts
  function suggestionsPanel() {
    if (location.pathname !== "/") return null;
    const row = document.querySelector('a[href="/explore/people/"]')?.parentElement;
    const panel = row?.parentElement;
    return panel && !panel.querySelector("article, main, nav") ? panel : null;
  }

  function sweep() {
    redirectHome();
    document.documentElement.toggleAttribute("data-sl-ig-explore", location.pathname === "/explore/");
    if (location.pathname === "/") {
      for (const article of document.querySelectorAll("article")) {
        article.classList.toggle(HIDDEN, on("ads") && isUnwanted(article));
      }
    }
    if (on("suggestions")) suggestionsPanel()?.classList.add(HIDDEN);
  }

  let observer = null;
  let frame = 0;

  function apply() {
    for (const el of document.querySelectorAll("." + HIDDEN)) el.classList.remove(HIDDEN);
    let style = document.getElementById(STYLE_ID);
    if (!enabled) {
      observer?.disconnect();
      observer = null;
      style?.remove();
      return;
    }
    if (!style) {
      style = document.createElement("style");
      style.id = STYLE_ID;
      (document.head || document.documentElement).appendChild(style);
    }
    style.textContent = `.${HIDDEN} { display: none !important; }\n` +
      Object.keys(FEATURE_CSS).filter(on).map((key) => FEATURE_CSS[key]).join("\n");
    if (!observer) {
      observer = new MutationObserver(() => {
        if (!frame) frame = requestAnimationFrame(() => { frame = 0; if (enabled) sweep(); });
      });
      observer.observe(document.documentElement, { childList: true, subtree: true });
    }
    sweep();
  }

  function load() {
    chrome.storage.local.get(["ig_enabled", "ig_features"], (data) => {
      enabled = data.ig_enabled !== false;
      features = { ...DEFAULTS, ...(data.ig_features || {}) };
      apply();
    });
  }

  load();
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.ig_enabled || changes.ig_features) load();
  });
})();
