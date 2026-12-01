/* BidMyRide – helpers shared by the home page and the vehicle page.
   Exposes window.BMR. Load after vehicles.js and before the page script. */
(function () {
  "use strict";

  // Missing image -> neutral placeholder on its .ph box instead of a broken icon.
  document.addEventListener(
    "error",
    function (e) {
      var t = e.target;
      if (t && t.tagName === "IMG") {
        var box = t.closest(".ph");
        if (box) box.classList.add("is-missing");
      }
    },
    true
  );

  /* Build an element: h("p", { class: "x", text: "hi" }, [children]) */
  function h(tag, props, children) {
    var el = document.createElement(tag);
    if (props) {
      Object.keys(props).forEach(function (k) {
        var val = props[k];
        if (val == null || val === false) return;
        if (k === "class") el.className = val;
        else if (k === "text") el.textContent = val;
        else el.setAttribute(k, val === true ? "" : val);
      });
    }
    [].concat(children == null ? [] : children).forEach(function (c) {
      if (c == null || c === false || c === 0 || c === "") return;
      el.append(c.nodeType ? c : String(c));
    });
    return el;
  }

  function clockIcon() {
    var ns = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "clock");
    svg.setAttribute("viewBox", "0 0 16 16");
    svg.setAttribute("aria-hidden", "true");
    var c = document.createElementNS(ns, "circle");
    c.setAttribute("cx", "8");
    c.setAttribute("cy", "8");
    c.setAttribute("r", "6.5");
    var p = document.createElementNS(ns, "path");
    p.setAttribute("d", "M8 4.5V8l2.5 1.5");
    svg.append(c, p);
    return svg;
  }

  var moneyFmt = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  function money(n) {
    return moneyFmt.format(n || 0);
  }

  function pad(n) {
    return String(n).padStart(2, "0");
  }

  /* "3 Days 4h", "05:12:09" under a day, "Ended" when over */
  function timeLeft(iso) {
    var ms = new Date(iso).getTime() - Date.now();
    if (!(ms > 0)) return { text: "Ended", ended: true };
    var s = Math.floor(ms / 1000);
    var d = Math.floor(s / 86400);
    var hrs = Math.floor((s % 86400) / 3600);
    if (d >= 1) return { text: d + (d === 1 ? " Day " : " Days ") + hrs + "h" };
    var m = Math.floor((s % 3600) / 60);
    return { text: [hrs, m, s % 60].map(pad).join(":"), urgent: s < 3600 };
  }

  /* Refresh every [data-ends] countdown inside root */
  function updateCountdowns(root) {
    (root || document).querySelectorAll("[data-ends]").forEach(function (el) {
      var t = timeLeft(el.getAttribute("data-ends"));
      if (el.textContent !== t.text) el.textContent = t.text;
      el.classList.toggle("is-urgent", !!t.urgent);
    });
  }

  /* Soonest-ending first, finished auctions last */
  function byEndingSoon(a, b) {
    var now = Date.now();
    var ta = new Date(a.endsAt).getTime() || 0;
    var tb = new Date(b.endsAt).getTime() || 0;
    var ea = ta <= now, eb = tb <= now;
    if (ea !== eb) return ea ? 1 : -1;
    return ta - tb;
  }

  /* ---------------- Bids & comments ("activity") ----------------
     A vehicle's activity = the seed entries in vehicles.js (v.activity)
     + whatever this browser has posted (saved in localStorage).
     NOTE: localStorage is per browser. To let every visitor see each
     other's bids/comments, replace loadLocalActivity/addLocalActivity
     with calls to your server. */
  var ACT_KEY = "bmr-activity:";

  function validEntry(a) {
    if (!a || typeof a.user !== "string" || !a.user) return false;
    if (a.type === "bid") return typeof a.amount === "number" && a.amount > 0;
    return a.type === "comment" && typeof a.text === "string";
  }

  function loadLocalActivity(id) {
    try {
      var arr = JSON.parse(localStorage.getItem(ACT_KEY + id) || "[]");
      return Array.isArray(arr) ? arr.filter(validEntry) : [];
    } catch (e) {
      return [];
    }
  }

  /* Returns false if the browser refused to save (private mode etc.) */
  function addLocalActivity(id, entry) {
    try {
      var list = loadLocalActivity(id);
      list.push(entry);
      localStorage.setItem(ACT_KEY + id, JSON.stringify(list));
      return true;
    } catch (e) {
      return false;
    }
  }

  /* Extra fees (US dollars). They're not paid upfront – they're deducted from the
     sale amount after the auction ends. Change the numbers here and they update
     everywhere (Sell Your Car form, car pages, admin page). */
  var FEES = {
    featured: 50, // shown in the slider at the top of the home page
    urgent: 30    // seller chooses when bidding closes; also shown at the top
  };

  /* Where bidding starts. Must match place_bid() in supabase/schema.sql:
     No Reserve -> $100 (the owner has no starting price)
     Reserve    -> the owner's starting price (v.currentBid), at least $100 */
  var MIN_BID = 100;
  function startingBid(v) {
    return v.noReserve ? MIN_BID : Math.max(Number(v.currentBid) || 0, MIN_BID);
  }

  /* Counts + highest bid from a list of activity entries */
  function summarize(v, activity) {
    var top = null, bids = 0, comments = 0;
    activity.forEach(function (a) {
      if (a.type === "bid") {
        bids++;
        if (!top || a.amount > top.amount) top = a;
      } else {
        comments++;
      }
    });
    return {
      bidCount: bids,
      commentCount: comments,
      hasBids: !!top,
      topBid: top,
      // Before any bids: where bidding starts. After that the top bid wins.
      currentBid: top ? Math.max(top.amount, startingBid(v)) : startingBid(v),
      highBidder: top ? top.user : null
    };
  }

  function activityFor(v) {
    return (v.activity || []).filter(validEntry).concat(loadLocalActivity(v.id));
  }

  /* Round avatar: profile photo if there is one, otherwise coloured initials */
  function avatar(name, photo) {
    name = String(name || "?");
    var parts = name.split(/[\s_.\-]+/).filter(Boolean);
    var initials = (parts.length > 1 ? parts[0][0] + parts[1][0] : name.slice(0, 2)).toUpperCase();
    var hue = 0;
    for (var i = 0; i < name.length; i++) hue = (hue * 31 + name.charCodeAt(i)) % 360;
    var el = h("span", { class: "cm-avatar", style: "--hue:" + hue, "aria-hidden": "true" });
    if (photo) {
      var img = h("img", { src: photo, alt: "", referrerpolicy: "no-referrer" });
      img.addEventListener("error", function () { el.textContent = initials; });
      el.append(img);
    } else {
      el.textContent = initials;
    }
    return el;
  }

  /* Profile names: 2–24 chars of letters, numbers, space, _ . - */
  function cleanName(name) {
    var n = String(name || "").trim().replace(/\s+/g, " ");
    return /^[A-Za-z0-9_.\- ]{2,24}$/.test(n) ? n : "";
  }

  /* A listing card; the whole card links to vehicle.html?id=... */
  function card(v, opts) {
    opts = opts || {};
    // With Supabase connected the real top bid is filled in by BMRDB.applyBids()
    var live = window.BMRDB && window.BMRDB.configured;
    var bid = live ? startingBid(v) : summarize(v, activityFor(v)).currentBid;
    return h("article", { class: "card" + (opts.small ? " card-sm" : "") }, [
      h("div", { class: "card-media ph" }, [
        h("img", { src: (v.photos || [])[0] || "", alt: "", loading: opts.eager ? null : "lazy" }),
        v.featured && h("span", { class: "tag tag-featured", text: "FEATURED" }),
        h("span", { class: "bid-badge" }, [
          clockIcon(),
          h("span", { "data-ends": v.endsAt }),
          h("strong", { "data-bid-for": v.id, text: "Bid " + money(bid) })
        ])
      ]),
      h("h3", { class: "card-title" }, [
        h("a", { class: "card-link", href: "vehicle.html?id=" + encodeURIComponent(v.id), text: v.title })
      ]),
      h("p", { class: "card-meta" }, [
        v.urgent && h("span", { class: "tag tag-urgent", text: "URGENT" }),
        // Always there so BMRDB.applyBids() can show/hide it from the database
        h("span", { class: "tag tag-reserve", "data-reserve-for": v.id, hidden: !v.noReserve, text: "NO RESERVE" }),
        v.subtitle
      ]),
      v.location && h("p", { class: "card-location", text: v.location })
    ]);
  }

  function initMenu() {
    var toggle = document.querySelector(".menu-toggle");
    var menu = document.getElementById("site-nav");
    if (!toggle || !menu) return;
    function set(open) {
      menu.classList.toggle("is-open", open);
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    }
    toggle.addEventListener("click", function () {
      set(!menu.classList.contains("is-open"));
    });
    menu.addEventListener("click", function (e) {
      if (e.target.closest("a")) set(false);
    });
  }

  initMenu();

  window.BMR = {
    h: h,
    money: money,
    timeLeft: timeLeft,
    updateCountdowns: updateCountdowns,
    byEndingSoon: byEndingSoon,
    card: card,
    clockIcon: clockIcon,
    activityFor: activityFor,
    addLocalActivity: addLocalActivity,
    summarize: summarize,
    startingBid: startingBid,
    FEES: FEES,
    avatar: avatar,
    cleanName: cleanName
  };
})();
