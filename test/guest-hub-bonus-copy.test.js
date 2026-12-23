const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");
const guest = read("assets/guest-hub.js");
const account = read("account.html");

function el(init) {
  return Object.assign({
    textContent: "",
    innerHTML: "",
    hidden: false,
    href: "",
    style: {},
    classList: {
      hidden: false,
      add(name) { if (name === "hidden") this.hidden = true; },
      remove(name) { if (name === "hidden") this.hidden = false; },
      toggle(name, on) { if (name === "hidden") this.hidden = !!on; }
    }
  }, init || {});
}

async function bootPassport(options) {
  const opts = options || {};
  const nodes = {
    "entries-line": el(),
    "entries-detail": el(),
    "entries-bar": el(),
    "entries-ways": el(),
    "bonus-card": el({ hidden: true, classList: { hidden: true, add(name) { if (name === "hidden") this.hidden = true; }, remove(name) { if (name === "hidden") this.hidden = false; }, toggle(name, on) { if (name === "hidden") this.hidden = !!on; } } }),
    "bonus-copy": el(),
    "bonus-link": el({ classList: { hidden: true, add(name) { if (name === "hidden") this.hidden = true; }, remove(name) { if (name === "hidden") this.hidden = false; }, toggle(name, on) { if (name === "hidden") this.hidden = !!on; } } })
  };
  const listeners = {};
  const calls = [];
  const sandbox = {
    URLSearchParams,
    console,
    localStorage: {
      getItem() { return null; },
      setItem() {}
    },
    location: { search: opts.search || "", pathname: "/account.html", origin: "https://www.hometowncrawls.com" },
    document: {
      readyState: "loading",
      addEventListener(type, fn) { listeners[type] = fn; },
      getElementById(id) { return nodes[id] || null; },
      body: { addEventListener() {} }
    }
  };
  sandbox.window = sandbox;
  sandbox.HCCrawl = {
    async getSession() {
      if (opts.signedOut) return null;
      return { user: { id: "guest-1", email: "guest@example.com", is_anonymous: false } };
    },
    client() {
      return {
        from(table) {
          calls.push(["from", table]);
          const q = {
            select() { return q; },
            eq() { return q; },
            then(resolve, reject) {
              if (table === "bonus_actions") {
                if (opts.bonusError) return Promise.resolve({ data: null, error: { message: "load failed" } }).then(resolve, reject);
                return Promise.resolve({ data: opts.actions || [], error: null }).then(resolve, reject);
              }
              return Promise.resolve({ data: [], error: null }).then(resolve, reject);
            }
          };
          return q;
        },
        rpc(name, args) {
          calls.push(["rpc", name, args]);
          if (name === "get_public_crawl_shops") {
            return Promise.resolve({ data: opts.shops || [], error: null });
          }
          return Promise.resolve({ data: [], error: null });
        },
        storage: {
          from() {
            return { createSignedUrl: async () => ({ data: {} }) };
          }
        }
      };
    },
    async myStamps() {
      return opts.stamps || [];
    },
    async loadShops() {
      return { shops: opts.shops || [{ id: "shop-1" }] };
    }
  };
  vm.runInNewContext(guest, sandbox, { filename: "assets/guest-hub.js" });
  listeners.DOMContentLoaded();
  for (let i = 0; i < 8; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return { nodes, calls };
}

test("guest hub loads crawl bonus actions before painting shop bonus copy", () => {
  assert.match(guest, /from\("bonus_actions"\)/);
  assert.match(guest, /eq\("active", true\)\.eq\("crawl_id", guestCrawl\(\)\)/);
  assert.match(guest, /1 for joining, 1 for each shop stamped, and " \+ completionBonus\(\) \+ " for finishing\./);
  assert.match(account, /id="bonus-card"/);
  assert.match(account, /assets\/guest-hub\.js\?v=no-shop-bonus-2/);
  assert.doesNotMatch(guest, /—/);
});

function twentyShops() {
  return Array.from({ length: 20 }, (_, index) => ({
    id: "shop-" + (index + 1),
    business_id: "shop-" + (index + 1),
    listing_id: "list-" + (index + 1)
  }));
}

test("passport hides shop bonus copy when the crawl has no bonus actions", async () => {
  const empty = await bootPassport({ actions: [], shops: twentyShops() });
  assert.equal(empty.nodes["entries-line"].textContent, "0 entries, 24 more available");
  assert.equal(empty.nodes["entries-detail"].textContent, "1 for joining, 1 for each shop stamped, and 3 for finishing.");
  assert.doesNotMatch(empty.nodes["entries-detail"].textContent, /shop bonus/i);
  assert.doesNotMatch(empty.nodes["entries-ways"].innerHTML, /shop bonus/i);
  assert.equal(empty.nodes["bonus-card"].hidden, true);
  assert.ok(empty.calls.some((row) => row[0] === "from" && row[1] === "bonus_actions"));

  const failed = await bootPassport({ bonusError: true, shops: twentyShops() });
  assert.equal(failed.nodes["entries-line"].textContent, "0 entries, 24 more available");
  assert.equal(failed.nodes["entries-detail"].textContent, "1 for joining, 1 for each shop stamped, and 3 for finishing.");
  assert.doesNotMatch(failed.nodes["entries-ways"].innerHTML, /shop bonus/i);
  assert.equal(failed.nodes["bonus-card"].hidden, true);
});

test("passport shows shop bonus copy only when the crawl has an active bonus", async () => {
  const action = {
    id: "bonus-1",
    listing_id: "list-1",
    kind: "follow",
    label: "Follow @shop on Instagram",
    url: "https://www.instagram.com/shop",
    entries: 2
  };
  const shops = twentyShops();
  shops[0].instagram = "shop";
  shops[0].listing_id = "list-1";
  const ready = await bootPassport({
    actions: [action],
    stamps: [{ business_id: "shop-1" }],
    shops: shops
  });
  assert.equal(ready.nodes["entries-line"].textContent, "1 entries, 24 more available");
  assert.equal(
    ready.nodes["entries-detail"].textContent,
    "1 entry for each stop, plus 3 for finishing the passport, plus shop bonuses."
  );
  assert.match(ready.nodes["entries-ways"].innerHTML, /2 more for the optional shop bonus/);
  assert.equal(ready.nodes["bonus-card"].hidden, false);

  const noStamp = await bootPassport({
    actions: [action],
    stamps: [],
    shops: shops
  });
  assert.equal(noStamp.nodes["entries-line"].textContent, "0 entries, 25 more available");
  assert.match(noStamp.nodes["entries-detail"].textContent, /plus shop bonuses/);
  assert.match(noStamp.nodes["entries-ways"].innerHTML, /optional shop bonus/);
  assert.equal(noStamp.nodes["bonus-card"].hidden, true);
});
