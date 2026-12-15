/* Completion celebration for one guest passport.
   A card is complete when every shop on that crawl's card is stamped.
   The card is the paid, approved, visible listings with a business id
   (private.crawl_card_total). Other crawls with no such listing use the
   shops loadShops already shows.
   Drawing entries match private.drawing_entry_count:
   1 for joining, plus 1 per distinct stamped shop, plus 3 when complete.
   Dismissal is stored per crawl id and user id. This file does not stamp
   and does not change the daily stamp limit. */
(function () {
  var OPEN_CRAWL = "";
  var OPEN_USER = "";
  var GEN = {};
  var modalEl = null;
  var onKey = null;
  var lastFocus = null;

  function trimId(value) {
    return String(value == null ? "" : value).trim();
  }

  function crawlToken(value) {
    var id = trimId(value);
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(id)) return "";
    return id;
  }

  function shopId(shop) {
    if (!shop) return "";
    var id = trimId(shop.id);
    if (!id) id = trimId(shop.business_id);
    return id;
  }

  function progress(shops, stamps) {
    var seenCard = {};
    var card = [];
    (shops || []).forEach(function (shop) {
      var id = shopId(shop);
      if (!id || seenCard[id]) return;
      seenCard[id] = true;
      card.push(id);
    });
    var seenStamp = {};
    var shopEntries = 0;
    (stamps || []).forEach(function (row) {
      var id = trimId(row && row.business_id);
      if (!id || seenStamp[id]) return;
      seenStamp[id] = true;
      shopEntries += 1;
    });
    var onCard = 0;
    card.forEach(function (id) {
      if (seenStamp[id]) onCard += 1;
    });
    var total = card.length;
    var complete = total > 0 && onCard === total;
    return {
      total: total,
      onCard: onCard,
      shopEntries: shopEntries,
      entries: 1 + shopEntries + (complete ? 3 : 0),
      complete: complete
    };
  }

  function storageKey(crawlId, userId) {
    return "hc-passport-complete:" + trimId(crawlId) + ":" + trimId(userId);
  }

  function dismissed(crawlId, userId) {
    if (!trimId(crawlId) || !trimId(userId)) return false;
    try {
      return localStorage.getItem(storageKey(crawlId, userId)) === "1";
    } catch (e) {
      return false;
    }
  }

  function rememberDismissal(crawlId, userId) {
    if (!trimId(crawlId) || !trimId(userId)) return;
    try {
      localStorage.setItem(storageKey(crawlId, userId), "1");
    } catch (e) {}
  }

  function shopBit(count) {
    return count === 1 ? "1 for the shop" : String(count) + " for shops";
  }

  function entryWords(count) {
    return count === 1 ? "1 drawing entry" : String(count) + " drawing entries";
  }

  function passportPhrase(name) {
    var clean = String(name || "").replace(/\s+/g, " ").trim();
    if (!clean) return "this passport";
    return "the " + clean + " passport";
  }

  function copyFor(name, state) {
    var breakdown = "1 for joining, " + shopBit(state.shopEntries) + ", and 3 bonus for finishing.";
    return {
      headline: "You did it!",
      body: "You collected every stamp on " + passportPhrase(name) + ". There is nothing to turn in or submit. Your passport is complete and you are automatically entered in the drawing.",
      entries: "You have " + entryWords(state.entries) + ": " + breakdown,
      contact: "We will contact you by email if you win.",
      badge: "Passport complete",
      count: entryWords(state.entries),
      detail: breakdown
    };
  }

  function esc(value) {
    if (window.HCCrawl && typeof HCCrawl.escapeHtml === "function") return HCCrawl.escapeHtml(value);
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function reducedMotion() {
    try {
      return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch (e) {
      return false;
    }
  }

  function setHidden(el, hide) {
    if (!el) return;
    el.hidden = !!hide;
    if (hide) el.setAttribute("hidden", "");
    else el.removeAttribute("hidden");
  }

  function paintBanner(el, text, show) {
    if (!el) return;
    if (!show) {
      setHidden(el, true);
      el.innerHTML = "";
      return;
    }
    el.innerHTML = '<p class="passport-complete-badge">' + esc(text.badge) + "</p>"
      + '<p class="passport-complete-count">' + esc(text.count) + "</p>"
      + '<p class="passport-complete-detail">' + esc(text.detail) + "</p>";
    setHidden(el, false);
  }

  function burst() {
    if (reducedMotion() || !document.body || typeof document.createElement !== "function") return;
    var canvas = document.createElement("canvas");
    if (!canvas || typeof canvas.getContext !== "function") return;
    var ctx = canvas.getContext("2d");
    if (!ctx) return;
    canvas.className = "passport-confetti";
    canvas.setAttribute("aria-hidden", "true");
    document.body.appendChild(canvas);
    var width = 0;
    var height = 0;
    function resize() {
      width = canvas.width = window.innerWidth || 360;
      height = canvas.height = window.innerHeight || 640;
    }
    resize();
    var colors = ["#1f3a24", "#2f5a38", "#dce8d8", "#f7f2e8", "#f3ead4", "#c4a35a", "#fffdf8"];
    var pieces = [];
    function spray(originX, originY, count) {
      for (var i = 0; i < count; i += 1) {
        var angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.7;
        var speed = 4 + Math.random() * 7;
        pieces.push({
          x: originX,
          y: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          g: 0.16 + Math.random() * 0.08,
          w: 5 + Math.random() * 6,
          h: 3 + Math.random() * 3,
          color: colors[i % colors.length],
          rot: Math.random() * Math.PI,
          vr: (Math.random() - 0.5) * 0.28,
          life: 70 + Math.random() * 30
        });
      }
    }
    spray(width * 0.22, height * 0.42, 36);
    spray(width * 0.78, height * 0.42, 36);
    spray(width * 0.5, height * 0.28, 24);
    var started = Date.now();
    function frame() {
      var alive = false;
      ctx.clearRect(0, 0, width, height);
      pieces.forEach(function (piece) {
        piece.life -= 1;
        if (piece.life <= 0) return;
        alive = true;
        piece.vy += piece.g;
        piece.x += piece.vx;
        piece.y += piece.vy;
        piece.rot += piece.vr;
        ctx.save();
        ctx.translate(piece.x, piece.y);
        ctx.rotate(piece.rot);
        ctx.globalAlpha = Math.max(0, Math.min(1, piece.life / 28));
        ctx.fillStyle = piece.color;
        ctx.fillRect(-piece.w / 2, -piece.h / 2, piece.w, piece.h);
        ctx.restore();
      });
      if (alive && Date.now() - started < 2400 && typeof requestAnimationFrame === "function") {
        requestAnimationFrame(frame);
      } else if (canvas.parentNode) {
        canvas.parentNode.removeChild(canvas);
      }
    }
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(frame);
    else if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
  }

  function concealModal(crawlId) {
    if (OPEN_CRAWL !== crawlId) return;
    OPEN_CRAWL = "";
    OPEN_USER = "";
    if (modalEl) setHidden(modalEl, true);
    if (document.body && document.body.style) document.body.style.overflow = "";
    if (onKey && document.removeEventListener) {
      document.removeEventListener("keydown", onKey);
      onKey = null;
    }
  }

  function closeModal() {
    var crawlId = OPEN_CRAWL;
    var userId = OPEN_USER;
    rememberDismissal(crawlId, userId);
    concealModal(crawlId);
    if (lastFocus && typeof lastFocus.focus === "function") {
      try { lastFocus.focus(); } catch (e) {}
    }
    lastFocus = null;
  }

  function ensureModal() {
    if (modalEl) return modalEl;
    modalEl = document.createElement("div");
    modalEl.className = "passport-modal-backdrop";
    setHidden(modalEl, true);
    modalEl.addEventListener("click", function (ev) {
      if (ev.target === modalEl) ev.preventDefault();
    });
    document.body.appendChild(modalEl);
    return modalEl;
  }

  function openModal(crawlId, userId, text) {
    if (OPEN_CRAWL === crawlId) return;
    if (!document.body) return;
    if (OPEN_CRAWL) concealModal(OPEN_CRAWL);
    OPEN_CRAWL = crawlId;
    OPEN_USER = userId;
    lastFocus = document.activeElement || null;
    var root = ensureModal();
    root.innerHTML = '<div class="passport-modal" role="dialog" aria-modal="true" aria-labelledby="passport-complete-title">'
      + '<p class="eyebrow">Passport complete</p>'
      + '<h2 id="passport-complete-title">' + esc(text.headline) + "</h2>"
      + "<p>" + esc(text.body) + "</p>"
      + '<p class="passport-entries">' + esc(text.entries) + "</p>"
      + "<p>" + esc(text.contact) + "</p>"
      + '<button class="btn btn-primary" type="button" id="passport-complete-close">Close</button>'
      + "</div>";
    setHidden(root, false);
    if (document.body.style) document.body.style.overflow = "hidden";
    var button = root.querySelector ? root.querySelector("#passport-complete-close") : null;
    if (button && button.addEventListener) {
      button.addEventListener("click", function () { closeModal(); });
    }
    onKey = function (ev) {
      if (!ev) return;
      if (ev.key === "Escape") {
        if (ev.preventDefault) ev.preventDefault();
        closeModal();
      } else if (ev.key === "Tab") {
        if (ev.preventDefault) ev.preventDefault();
        if (button && button.focus) button.focus();
      }
    };
    if (document.addEventListener) document.addEventListener("keydown", onKey);
    if (button && button.focus) {
      try { button.focus(); } catch (e) {}
    }
    burst();
  }

  async function currentUserId(given) {
    var passed = trimId(given);
    if (passed) return passed;
    try {
      var session = await window.HCCrawl.getSession();
      return session && session.user && session.user.id ? trimId(session.user.id) : "";
    } catch (e) {
      return "";
    }
  }

  async function crawlName(crawlId, given) {
    var passed = String(given || "").replace(/\s+/g, " ").trim();
    if (passed) return passed;
    try {
      var row = await window.HCCrawl.loadCrawl(crawlId);
      if (row && row.name) return String(row.name).replace(/\s+/g, " ").trim();
    } catch (e) {}
    return "";
  }

  async function cardShops(crawlId) {
    try {
      var client = window.HCCrawl.client();
      if (client) {
        var rpc = await client.rpc("get_public_crawl_shops", { p_crawl: crawlId });
        if (rpc && !rpc.error && Array.isArray(rpc.data)) {
          if (rpc.data.length || crawlId === "puy-coffee" || crawlId === "arl-coffee") {
            return rpc.data.map(function (row) {
              return { id: trimId(row && row.business_id) };
            }).filter(function (row) { return row.id; });
          }
        }
      }
    } catch (e) {}
    try {
      var loaded = await window.HCCrawl.loadShops(crawlId);
      return (loaded && loaded.shops) || [];
    } catch (e2) {
      return [];
    }
  }

  async function sync(options) {
    var opts = options || {};
    var crawlId = crawlToken(opts.crawlId);
    if (!crawlId || !window.HCCrawl) return null;
    var gen = (GEN[crawlId] || 0) + 1;
    GEN[crawlId] = gen;
    var userId = await currentUserId(opts.userId);
    if (GEN[crawlId] !== gen) return null;
    var shops = Array.isArray(opts.shops) ? opts.shops : await cardShops(crawlId);
    if (GEN[crawlId] !== gen) return null;
    var stamps = Array.isArray(opts.stamps) ? opts.stamps : await window.HCCrawl.myStamps(crawlId);
    if (GEN[crawlId] !== gen) return null;
    var state = progress(shops, stamps || []);
    var name = await crawlName(crawlId, opts.crawlName);
    if (GEN[crawlId] !== gen) return null;
    var text = copyFor(name, state);
    if (opts.banner) paintBanner(opts.banner, text, state.complete);
    if (!state.complete) {
      concealModal(crawlId);
      return state;
    }
    if (userId && !dismissed(crawlId, userId)) openModal(crawlId, userId, text);
    return state;
  }

  window.HCPassport = {
    progress: progress,
    storageKey: storageKey,
    copyFor: copyFor,
    sync: sync
  };
})();
