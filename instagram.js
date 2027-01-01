// ═══════════════════════════════════
//  superlevels: Instagram Unhook
//  Feed of only the accounts you follow, and no Explore
// ═══════════════════════════════════
(() => {
  const STYLE_ID = "sl-igunhook";
  const HIDDEN = "sl-igunhook-hidden";
  const GUARD_KEY = "sl-igunhook-redirect";
  const STORIES_ID = "sl-igstories";
  const STORY_KEY = "sl-igstories-open";
  const DEFAULTS = { following: true, stories: true, ads: true, suggestions: true, explore: true, grid: true };

  const FEATURE_CSS = {
    stories: `
      #${STORIES_ID} { position: relative; width: 100%; margin-bottom: 20px; }
      #${STORIES_ID} .row {
        display: flex; gap: 14px; overflow-x: auto;
        scrollbar-width: none; scroll-behavior: smooth;
      }
      #${STORIES_ID} a {
        flex: 0 0 66px; width: 66px; text-align: center;
        color: inherit; text-decoration: none; font-size: 12px; line-height: 16px;
      }
      #${STORIES_ID} .ring {
        display: block; width: 66px; height: 66px; padding: 2px; margin-bottom: 4px;
        border-radius: 50%; box-sizing: border-box;
        background: linear-gradient(45deg, #f9ce34, #ee2a7b, #6228d7);
      }
      #${STORIES_ID} .close-friends .ring { background: #1cd14f; }
      #${STORIES_ID} .seen .ring { background: rgba(128, 128, 128, 0.4); }
      #${STORIES_ID} .seen .name { opacity: 0.6; }
      #${STORIES_ID} img {
        display: block; width: 100%; height: 100%; box-sizing: border-box;
        border: 3px solid rgb(var(--ig-primary-background, 0, 0, 0));
        border-radius: 50%; object-fit: cover;
      }
      #${STORIES_ID} .name {
        display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
      }
      #${STORIES_ID} button {
        position: absolute; top: 21px; z-index: 1; width: 24px; height: 24px; padding: 0;
        border: 0; border-radius: 50%; background: #fff; color: #000;
        font-size: 16px; line-height: 22px; cursor: pointer;
        box-shadow: 0 1px 4px rgba(0, 0, 0, 0.5);
      }
      #${STORIES_ID} button[hidden] { display: none; }
      #${STORIES_ID} .prev { left: 4px; }
      #${STORIES_ID} .next { right: 4px; }`,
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

  // ── Stories ──
  // The Following feed has no stories row, so build one from Instagram's own list.
  // A click opens Instagram's normal story viewer.
  let storiesBar = null;
  let storiesRequested = false;

  async function fetchStories() {
    const res = await fetch("/api/v1/feed/reels_tray/", {
      headers: { "X-IG-App-ID": "936619743392459", "X-Requested-With": "XMLHttpRequest" },
    });
    if (!res.ok) throw new Error("stories: " + res.status);
    const { tray = [] } = await res.json();
    const isSeen = (t) => t.seen >= t.latest_reel_media;
    return tray
      .filter((t) => t.reel_type === "user_reel" && t.user?.username && t.user.friendship_status?.following && !t.muted)
      .map((t) => ({
        name: t.user.username,
        pic: t.user.profile_pic_url,
        seen: isSeen(t),
        closeFriends: !!t.has_besties_media,
      }))
      .sort((a, b) => a.seen - b.seen);
  }

  function buildStories(stories) {
    const make = (tag, className, parent) => {
      const el = document.createElement(tag);
      if (className) el.className = className;
      parent?.append(el);
      return el;
    };
    const bar = make("div");
    bar.id = STORIES_ID;
    const row = make("div", "row", bar);
    for (const story of stories) {
      const link = make("a", [story.seen && "seen", story.closeFriends && "close-friends"].filter(Boolean).join(" "), row);
      link.href = `/stories/${encodeURIComponent(story.name)}/`;
      link.title = story.name;
      link.addEventListener("click", (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return; // a new tab asks as usual
        sessionStorage.setItem(STORY_KEY, JSON.stringify({ path: link.pathname, at: Date.now() }));
      });
      const img = make("img", "", make("span", "ring", link));
      img.loading = "lazy";
      img.alt = "";
      img.src = story.pic;
      make("span", "name", link).textContent = story.name;
    }
    const arrow = (className, text, label, direction) => {
      const button = make("button", className, bar);
      button.type = "button";
      button.textContent = text;
      button.setAttribute("aria-label", label);
      button.addEventListener("click", () => row.scrollBy({ left: direction * row.clientWidth * 0.8 }));
      return button;
    };
    const prev = arrow("prev", "‹", "Previous stories", -1);
    const next = arrow("next", "›", "More stories", 1);
    const updateArrows = () => {
      prev.hidden = row.scrollLeft < 5;
      next.hidden = row.scrollLeft + row.clientWidth > row.scrollWidth - 5;
    };
    row.addEventListener("scroll", updateArrows);
    new ResizeObserver(updateArrows).observe(row);
    return bar;
  }

  // A story opened by its address first asks "View as you?". The click on the row
  // was the answer, so confirm it, once, for that story only.
  function confirmStory() {
    if (!on("stories") || !location.pathname.startsWith("/stories/")) return;
    const opened = JSON.parse(sessionStorage.getItem(STORY_KEY) || "null");
    if (!opened) return;
    if (Date.now() - opened.at > 15000 || !location.pathname.startsWith(opened.path)) {
      sessionStorage.removeItem(STORY_KEY);
      return;
    }
    for (const el of document.querySelectorAll('[role="button"], button')) {
      if (el.textContent.trim() !== "View story") continue;
      sessionStorage.removeItem(STORY_KEY);
      el.click();
      return;
    }
  }

  function showStories() {
    const url = new URL(location.href);
    // The normal home feed has its own stories row
    if (!on("stories") || url.pathname !== "/" || isPlainHome(url)) {
      storiesBar?.remove();
      return;
    }
    if (!storiesRequested) {
      storiesRequested = true; // once per page load, also if it fails
      fetchStories().then((stories) => {
        if (stories.length) storiesBar = buildStories(stories);
        sweep();
      }, (err) => console.warn("superlevels:", err));
    }
    if (!storiesBar || storiesBar.isConnected) return;
    // Go up from the posts to the column that also holds the "Following" title
    let feed = document.querySelector("main article")?.parentElement;
    while (feed && !feed.previousElementSibling && feed.parentElement?.tagName !== "MAIN") feed = feed.parentElement;
    feed?.parentElement?.prepend(storiesBar);
  }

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
    showStories();
    confirmStory();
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
      storiesBar?.remove();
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
