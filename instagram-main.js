// ═══════════════════════════════════
//  superlevels: Instagram Unhook — page-world part
//  The home feed and Instagram's own Following feed are one query with a
//  different `variant`. This asks for the Following posts when the normal home
//  page loads more, so the page, the stories and the navigation stay Instagram's.
//  It changes only the request. Responses are read, never edited.
//  Do not patch JSON.parse to filter posts: Instagram checks for that.
// ═══════════════════════════════════
(() => {
  if (window.__slInstagram) return;
  window.__slInstagram = true;

  const QUERY = "PolarisFeedRootPaginationCachedQuery";
  // instagram.js writes the setting here
  const isOff = () => document.documentElement.dataset.slIgFollowing === "off";
  // Cursors of Following pages. A cursor of the home feed means: start at the newest post.
  const cursors = new Set();
  let broken = false;

  // Returns the new body, or null to leave the request alone
  function toFollowing(body) {
    if (broken || isOff() || typeof body !== "string" || !body.includes(QUERY)) return null;
    const params = new URLSearchParams(body);
    if (!(params.get("fb_api_req_friendly_name") || "").startsWith(QUERY)) return null;
    const variables = JSON.parse(params.get("variables"));
    // Leave Instagram's own Following and Favorites pages alone
    if (variables.variant !== "home") return null;
    variables.variant = "following";
    if (variables.data) variables.data.pagination_source = "following";
    if (!cursors.has(variables.after)) variables.after = null;
    params.set("variables", JSON.stringify(variables));
    return params.toString();
  }

  function noteCursor(xhr) {
    const match = /"end_cursor":("(?:[^"\\]|\\.)*"|null)/.exec(xhr.responseText);
    // Without the cursor every page would start at the top again: go back to the normal feed
    if (!match) broken = true;
    else cursors.add(JSON.parse(match[1]));
  }

  const { send } = XMLHttpRequest.prototype;
  XMLHttpRequest.prototype.send = function (body) {
    let next = null;
    try { next = toFollowing(body); } catch (_) {}
    if (next === null) return send.apply(this, arguments);
    // readystatechange comes before load, so the cursor is known before the page asks for more
    this.addEventListener("readystatechange", () => {
      if (this.readyState !== 4 || this.status !== 200) return;
      try { noteCursor(this); } catch (_) { broken = true; }
    });
    return send.call(this, next);
  };
})();
