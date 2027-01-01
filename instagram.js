// ═══════════════════════════════════
//  superlevels: Instagram Unhook
//  The normal Instagram, without posts of accounts you don't follow, ads,
//  suggestions, Reels and Explore. instagram-main.js makes the feed load only followed
//  accounts; this hides the rest. Story ads are blocked by instagram-rules.json.
// ═══════════════════════════════════
(() => {
  const STYLE_ID = "sl-igunhook";
  const HIDDEN = "sl-igunhook-hidden";
  const DEFAULTS = { following: true, ads: true, suggestions: true, reels: true, explore: true, grid: true };

  const FEATURE_CSS = {
    // The "Suggested for you" list beside the feed: the box around its title row
    suggestions: `
      main div:has(> div > a[href="/explore/people/"]) { display: none !important; }`,
    // The nav button, and the way to the next reel. A reel that someone sends you still
    // opens, alone. The other reels keep their place: without it, Instagram loads more.
    reels: `
      a[href="/reels/"] { display: none !important; }
      html[data-sl-ig-reel] main > div:first-child { overflow: hidden !important; }
      html[data-sl-ig-reel] main > div:first-child + div { display: none !important; }`,
    // The nav button. Exact match: /explore/locations/... and the like still work
    explore: `a[href="/explore/"] { display: none !important; }`,
    // The grid keeps its size (visibility, not display). With no height, Instagram
    // would think the end is in view and keep loading more posts forever.
    grid: `
      html[data-sl-ig-page="/explore/"] main :is(a[href*="/p/"], a[href*="/reel/"]) {
        visibility: hidden !important;
        opacity: 0 !important;
      }`,
  };

  const root = document.documentElement;
  let enabled = false;
  let features = DEFAULTS;
  const on = (key) => enabled && features[key] !== false;

  // ── Posts ──
  // Only the few posts that come with the page itself can be ads or suggestions.
  // Labels are Instagram's English ones.
  const AD = /^(ad|sponsored)$/i;
  const SUGGESTED = /^suggested for you$/i;
  // Those first posts come again at their own place in the Following feed
  const firstSeenAt = new Map();
  const FIRST_POSTS = 12;

  // Only the first texts: the header of the post, not its caption and comments
  function label(article) {
    const walker = document.createTreeWalker(article, NodeFilter.SHOW_TEXT);
    for (let i = 0; i < 12 && walker.nextNode(); i++) {
      const text = walker.currentNode.data.trim();
      if (AD.test(text)) return "ads";
      if (SUGGESTED.test(text)) return "following";
    }
    return null;
  }

  function isRepeat(article) {
    if (location.pathname !== "/") return false;
    const link = article.querySelector('a[href*="/p/"]:has(time), a[href*="/reel/"]:has(time)');
    const code = link && /\/(?:p|reel)\/([^/]+)/.exec(link.getAttribute("href"))?.[1];
    if (!code) return false;
    const known = firstSeenAt.has(code);
    if (!known && firstSeenAt.size >= FIRST_POSTS) return false;
    const top = article.getBoundingClientRect().top + scrollY;
    if (!known) firstSeenAt.set(code, top);
    // Instagram removes and re-adds posts while you scroll: the same place is the same post
    return known && top > firstSeenAt.get(code) + 300;
  }

  function check(article) {
    const kind = label(article);
    article.classList.toggle(HIDDEN, kind ? on(kind) : on("following") && isRepeat(article));
  }

  // Runs before the browser paints, so nothing flashes, and looks only at new posts
  function onMutations(mutations) {
    const articles = new Set();
    for (const { target, addedNodes } of mutations) {
      if (!addedNodes.length) continue;
      const inside = target.closest?.("article");
      if (inside) { articles.add(inside); continue; }
      for (const node of addedNodes) {
        if (node.nodeType !== 1) continue;
        if (node.localName === "article") articles.add(node);
        else for (const article of node.getElementsByTagName("article")) articles.add(article);
      }
    }
    for (const article of articles) if (article.closest("main")) check(article);
  }

  const observer = new MutationObserver(onMutations);

  // ── Page ──
  function notePage() {
    if (root.dataset.slIgPage === location.pathname) return;
    root.dataset.slIgPage = location.pathname;
    // One reel. Not /reels/audio/..., a page about a song
    root.toggleAttribute("data-sl-ig-reel", /^\/reels\/(?!audio\/)[^/]+\/?$/.test(location.pathname));
    // A post opens on top of the feed. Otherwise home starts again with new first posts.
    if (location.pathname === "/" && !document.querySelector("main article")) firstSeenAt.clear();
  }

  function leaveReels() {
    if (on("reels") && /^\/reels\/?$/.test(location.pathname)) location.replace("/");
  }

  // The arrow keys also go to the next reel
  window.addEventListener("keydown", (e) => {
    if (!on("reels") || !root.hasAttribute("data-sl-ig-reel")) return;
    if (!["ArrowDown", "ArrowUp", "PageDown", "PageUp"].includes(e.key)) return;
    if (e.target.closest?.('input, textarea, [contenteditable="true"]')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);

  function apply() {
    leaveReels();
    root.dataset.slIgFollowing = on("following") ? "on" : "off";
    notePage();
    let style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement("style");
      style.id = STYLE_ID;
      (document.head || root).appendChild(style);
    }
    style.textContent = `.${HIDDEN} { display: none !important; }\n` +
      Object.keys(FEATURE_CSS).filter(on).map((key) => FEATURE_CSS[key]).join("\n");
    observer.disconnect();
    if (on("following") || on("ads")) observer.observe(root, { childList: true, subtree: true });
    document.querySelectorAll("main article").forEach(check);
  }

  async function load() {
    const data = await chrome.storage.local.get(["ig_enabled", "ig_features"]);
    enabled = data.ig_enabled !== false;
    features = { ...DEFAULTS, ...data.ig_features };
    apply();
  }

  navigation.addEventListener("currententrychange", () => { notePage(); leaveReels(); });
  load();
  chrome.storage.onChanged.addListener(async (changes) => {
    if (!changes.ig_enabled && !changes.ig_features) return;
    const before = on("following");
    await load();
    // The posts already on the page came from the other feed
    if (before !== on("following") && location.pathname === "/") location.reload();
  });
})();
