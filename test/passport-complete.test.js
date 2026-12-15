const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");
const source = read("assets/passport-complete.js");

function makeEl(tag) {
  const el = {
    tag: tag,
    hidden: false,
    className: "",
    attrs: {},
    children: [],
    style: {},
    parentNode: null,
    listeners: {},
    _html: "",
    _button: null,
    setAttribute(name, value) {
      this.attrs[name] = value;
      if (name === "hidden") this.hidden = true;
    },
    removeAttribute(name) {
      delete this.attrs[name];
      if (name === "hidden") this.hidden = false;
    },
    appendChild(child) {
      this.children.push(child);
      child.parentNode = this;
      return child;
    },
    removeChild(child) {
      this.children = this.children.filter((item) => item !== child);
      child.parentNode = null;
    },
    addEventListener(type, fn) {
      this.listeners[type] = fn;
    },
    removeEventListener(type, fn) {
      if (this.listeners[type] === fn) delete this.listeners[type];
    },
    querySelector(sel) {
      return sel === "#passport-complete-close" ? this._button : null;
    },
    focus() {
      this.focused = true;
    },
    getContext() {
      return {
        clearRect() {},
        save() {},
        restore() {},
        translate() {},
        rotate() {},
        fillRect() {}
      };
    }
  };
  Object.defineProperty(el, "innerHTML", {
    get() { return el._html; },
    set(value) {
      el._html = String(value);
      el._button = el._html.includes("passport-complete-close") ? makeEl("button") : null;
    }
  });
  return el;
}

function load(options) {
  const opts = options || {};
  const store = {};
  const calls = [];
  const body = makeEl("body");
  const sandbox = {
    localStorage: {
      getItem(key) { return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null; },
      setItem(key, value) { store[key] = String(value); }
    },
    document: {
      body: body,
      activeElement: null,
      listeners: {},
      createElement(tag) { return makeEl(tag); },
      addEventListener(type, fn) { this.listeners[type] = fn; },
      removeEventListener(type, fn) {
        if (this.listeners[type] === fn) delete this.listeners[type];
      }
    },
    matchMedia() {
      return { matches: opts.reduce === true };
    },
    requestAnimationFrame(fn) {
      sandbox.frames.push(fn);
      return sandbox.frames.length;
    },
    innerWidth: 390,
    innerHeight: 844,
    frames: [],
    Math: Math,
    Date: Date,
    Number: Number,
    String: String,
    Array: Array
  };
  sandbox.window = sandbox;
  sandbox.HCCrawl = {
    async getSession() {
      return { user: { id: opts.userId || "user-1", email: "ada@example.com" } };
    },
    async loadCrawl(id) {
      calls.push(["loadCrawl", id]);
      if (id === "arl-coffee") return { id: id, name: "Arlington Holiday Coffee Crawl" };
      if (id === "puy-coffee") return { id: id, name: "Puyallup Holiday Coffee Crawl" };
      return { id: id, name: "Pub Crawl" };
    },
    async myStamps(id) {
      calls.push(["myStamps", id]);
      return opts.stampsByCrawl && opts.stampsByCrawl[id] ? opts.stampsByCrawl[id] : [];
    },
    async loadShops(id) {
      calls.push(["loadShops", id]);
      return { shops: opts.shopsByCrawl && opts.shopsByCrawl[id] ? opts.shopsByCrawl[id] : [] };
    },
    client() {
      return {
        rpc(name, args) {
          calls.push([name, args.p_crawl]);
          const rows = opts.rpcByCrawl && opts.rpcByCrawl[args.p_crawl] ? opts.rpcByCrawl[args.p_crawl] : [];
          return Promise.resolve({ data: rows, error: null });
        }
      };
    },
    escapeHtml(value) {
      return String(value == null ? "" : value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }
  };
  vm.runInNewContext(source, sandbox, { filename: "assets/passport-complete.js" });
  return { passport: sandbox.HCPassport, store: store, calls: calls, body: body, document: sandbox.document };
}

function modal(body) {
  return body.children.find((el) => el.className === "passport-modal-backdrop") || null;
}

const shops = [{ id: "anthem" }, { id: "woods" }];
const full = [{ business_id: "anthem" }, { business_id: "woods" }];

test("completion copy matches the drawing count and has no dash characters", () => {
  assert.doesNotMatch(source, /\u2014|\u2013/);
  const { passport } = load();
  const state = passport.progress(shops, full);
  assert.equal(state.complete, true);
  assert.equal(state.shopEntries, 2);
  assert.equal(state.entries, 6);
  const text = passport.copyFor("Puyallup Holiday Coffee Crawl", state);
  assert.equal(text.headline, "You did it!");
  assert.equal(text.badge, "Passport complete");
  assert.match(text.body, /every stamp on the Puyallup Holiday Coffee Crawl passport/);
  assert.match(text.body, /There is nothing to turn in or submit/);
  assert.match(text.body, /automatically entered in the drawing/);
  assert.match(text.entries, /You have 6 drawing entries: 1 for joining, 2 for shops, and 3 bonus for finishing/);
  assert.equal(text.contact, "We will contact you by email if you win.");
  assert.equal(text.count, "6 drawing entries");
  assert.doesNotMatch(JSON.stringify(text), /\u2014|\u2013/);
});

test("a missing card shop is not complete, and duplicate stamps count once", () => {
  const { passport } = load();
  const missed = passport.progress(shops, [
    { business_id: "anthem" },
    { business_id: "anthem" },
    { business_id: "somewhere-else" }
  ]);
  assert.equal(missed.complete, false);
  assert.equal(missed.onCard, 1);
  assert.equal(missed.shopEntries, 2);
  assert.equal(missed.entries, 3);

  const once = passport.progress([{ id: "anthem" }, { business_id: "anthem" }], [
    { business_id: " anthem " },
    { business_id: "anthem" },
    { business_id: "  " }
  ]);
  assert.equal(once.total, 1);
  assert.equal(once.complete, true);
  assert.equal(once.shopEntries, 1);
  assert.equal(once.entries, 5);
  assert.equal(passport.progress([], [{ business_id: "anthem" }]).complete, false);
});

test("the modal shows once per crawl and user, and crawls stay separate", async () => {
  const page = load({ reduce: true });
  const banner = makeEl("div");
  banner.hidden = true;
  const first = await page.passport.sync({
    crawlId: "puy-coffee",
    userId: "guest-a",
    crawlName: "Puyallup Holiday Coffee Crawl",
    shops: shops,
    stamps: full,
    banner: banner
  });
  assert.equal(first.entries, 6);
  assert.equal(banner.hidden, false);
  assert.match(banner.innerHTML, /Passport complete/);
  assert.match(banner.innerHTML, /6 drawing entries/);
  const open = modal(page.body);
  assert.ok(open);
  assert.equal(open.hidden, false);
  assert.equal((open.innerHTML.match(/passport-complete-close/g) || []).length, 1);
  assert.match(open.innerHTML, /You did it!/);
  assert.equal(page.body.children.some((el) => el.className === "passport-confetti"), false);
  open._button.listeners.click();
  assert.equal(page.store[page.passport.storageKey("puy-coffee", "guest-a")], "1");
  assert.equal(open.hidden, true);

  const again = makeEl("div");
  await page.passport.sync({
    crawlId: "puy-coffee",
    userId: "guest-a",
    crawlName: "Puyallup Holiday Coffee Crawl",
    shops: shops,
    stamps: full,
    banner: again
  });
  assert.equal(again.hidden, false);
  assert.equal(modal(page.body).hidden, true);

  const other = makeEl("div");
  await page.passport.sync({
    crawlId: "arl-coffee",
    userId: "guest-a",
    shops: [{ id: "cafe" }],
    stamps: [{ business_id: "cafe" }],
    banner: other
  });
  assert.equal(other.hidden, false);
  assert.match(other.innerHTML, /5 drawing entries/);
  assert.equal(modal(page.body).hidden, false);
  assert.match(modal(page.body).innerHTML, /Arlington Holiday Coffee Crawl passport/);
  assert.equal(page.store[page.passport.storageKey("arl-coffee", "guest-a")], undefined);
  assert.equal(page.calls.some((row) => row[0] === "myStamps"), false);
});

test("an unfinished crawl does not clear another crawl's celebration", async () => {
  const page = load({ reduce: true });
  await page.passport.sync({
    crawlId: "puy-coffee",
    userId: "guest-a",
    crawlName: "Puyallup Holiday Coffee Crawl",
    shops: shops,
    stamps: full
  });
  assert.equal(modal(page.body).hidden, false);
  await page.passport.sync({
    crawlId: "arl-coffee",
    userId: "guest-a",
    shops: [{ id: "cafe" }, { id: "other" }],
    stamps: [{ business_id: "cafe" }]
  });
  assert.equal(modal(page.body).hidden, false);
  assert.match(modal(page.body).innerHTML, /Puyallup Holiday Coffee Crawl/);
});

test("passport load reads that crawl's card only", async () => {
  const page = load({
    reduce: true,
    rpcByCrawl: {
      "arl-coffee": [{ business_id: "cafe" }, { business_id: "" }, { business_id: "cafe" }]
    },
    stampsByCrawl: {
      "arl-coffee": [{ business_id: "cafe" }, { business_id: "cafe" }]
    },
    shopsByCrawl: {
      "puy-pub": [{ id: "bar" }]
    }
  });
  const banner = makeEl("div");
  const state = await page.passport.sync({
    crawlId: "arl-coffee",
    userId: "guest-b",
    banner: banner
  });
  assert.equal(state.complete, true);
  assert.equal(state.entries, 5);
  assert.deepEqual(page.calls.filter((row) => row[0] === "get_public_crawl_shops"), [["get_public_crawl_shops", "arl-coffee"]]);
  assert.deepEqual(page.calls.filter((row) => row[0] === "myStamps"), [["myStamps", "arl-coffee"]]);
  assert.equal(page.calls.some((row) => row[0] === "loadShops"), false);
  assert.match(modal(page.body).innerHTML, /Arlington Holiday Coffee Crawl passport/);

  const pub = await page.passport.sync({ crawlId: "puy-pub", userId: "guest-b" });
  assert.equal(pub.complete, false);
  assert.deepEqual(page.calls.filter((row) => row[0] === "loadShops"), [["loadShops", "puy-pub"]]);
  assert.match(modal(page.body).innerHTML, /Arlington Holiday Coffee Crawl passport/);
});

test("confetti runs only when motion is allowed", async () => {
  const moving = load({ reduce: false });
  await moving.passport.sync({
    crawlId: "puy-coffee",
    userId: "guest-a",
    crawlName: "Puyallup Holiday Coffee Crawl",
    shops: [{ id: "anthem" }],
    stamps: [{ business_id: "anthem" }]
  });
  assert.equal(moving.body.children.some((el) => el.className === "passport-confetti"), true);
  const still = load({ reduce: true });
  await still.passport.sync({
    crawlId: "puy-coffee",
    userId: "guest-a",
    crawlName: "Puyallup Holiday Coffee Crawl",
    shops: [{ id: "anthem" }],
    stamps: [{ business_id: "anthem" }]
  });
  assert.equal(still.body.children.some((el) => el.className === "passport-confetti"), false);
  assert.equal(modal(still.body).hidden, false);
});

test("guest passport pages mount the banner for their own crawl", () => {
  const puy = read("puyallup/holiday-coffee-crawl/index.html");
  const arl = read("arlington/holiday-coffee-crawl/index.html");
  const account = read("account.html");
  for (const html of [puy, arl]) {
    assert.match(html, /passport-complete\.js\?v=passport-complete-1/);
    assert.match(html, /id="passport-complete"/);
    const section = html.slice(html.indexOf('id="passport"'), html.indexOf('id="stamp-grid"'));
    assert.match(section, /id="passport-complete"/);
    assert.ok(section.indexOf('id="passport-complete"') < section.indexOf("Your passport"));
    assert.match(html, /HCPassport\.sync\(\{[\s\S]*crawlId: CRAWL/);
  }
  assert.match(account, /id="passport-complete"/);
  assert.match(account, /crawlId: "puy-coffee"/);
  assert.match(account, /stampedCrawl !== "puy-coffee"/);
  assert.match(read("puyallupwa/pub/index.html"), /crawlId: CRAWL/);
  assert.match(read("puyallupwa/coffee/index.html"), /crawlId: "puy-coffee"/);
  assert.doesNotMatch(arl, /puy-coffee|Puyallup|prize drawing|prize entry/i);
  assert.match(read("assets/site.css"), /prefers-reduced-motion: reduce/);
  assert.match(read("assets/site.css"), /\.passport-confetti \{ display: none !important; \}/);
});
