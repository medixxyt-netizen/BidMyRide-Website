/* BidMyRide – home page: featured cars slider + auction listings.
   Cars come from vehicles.js plus the ones published in admin.html (database). */
(function () {
  "use strict";

  var grid = document.getElementById("auctions");
  if (!grid || !window.BMR) return;

  var h = BMR.h;

  // How long each featured car stays before the slider moves to the next one
  var ROTATE_MS = 10 * 1000; // 10 seconds

  var load = window.BMRDB && BMRDB.loadListings ? BMRDB.loadListings() : Promise.resolve(window.VEHICLES || []);
  load.then(start);

  function start(cars) {
    var hero = document.querySelector(".hero");
    if (hero) initHero(hero);

    var list = cars.slice().sort(BMR.byEndingSoon);

    grid.replaceChildren.apply(
      grid,
      list.map(function (v, i) {
        return BMR.card(v, { eager: i < 8 });
      })
    );

    // Countdowns in the grid and on the featured slider
    var main = document.getElementById("main");
    BMR.updateCountdowns(main);
    setInterval(function () { BMR.updateCountdowns(main); }, 1000);

    // Current bids from the database (refreshed every minute)
    if (window.BMRDB) {
      BMRDB.applyBids(main);
      setInterval(function () { BMRDB.applyBids(main); }, 60000);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Featured cars slider                                                 */
  /* ------------------------------------------------------------------ */

  // Urgent auctions first (ending soonest first), then featured cars in the
  // order they're listed – only ones whose auction hasn't ended.
  // If there are none, the car ending soonest.
  function featuredCars() {
    var all = window.VEHICLES || [];
    var live = function (v) { return !BMR.timeLeft(v.endsAt).ended; };
    var urgent = all.filter(function (v) { return v.urgent && live(v); }).sort(BMR.byEndingSoon);
    var cars = urgent.concat(all.filter(function (v) { return v.featured && !v.urgent && live(v); }));
    if (!cars.length) cars = all.filter(live).sort(BMR.byEndingSoon).slice(0, 1);
    if (!cars.length) cars = all.slice(0, 1);
    return cars;
  }

  function currentBid(v) {
    var live = window.BMRDB && window.BMRDB.configured;
    return live ? BMR.startingBid(v) : BMR.summarize(v, BMR.activityFor(v)).currentBid;
  }

  function photoBox(cls, src, alt, eager) {
    return h("div", { class: cls + " ph" + (src ? "" : " is-missing") }, [
      src && h("img", { src: src, alt: alt, loading: eager ? null : "lazy", fetchpriority: eager ? "high" : null, draggable: "false" })
    ]);
  }

  function coverBox(v, eager) {
    return h("div", { class: "hero-main ph" }, [
      h("picture", null, [
        v.coverPhone && h("source", { media: "(max-width: 960px)", srcset: v.coverPhone }),
        h("img", { src: v.coverWide, alt: v.title, loading: eager ? null : "lazy", fetchpriority: eager ? "high" : null, draggable: "false" })
      ])
    ]);
  }

  function slide(v, i, n, eager) {
    var photos = v.photos || [];
    var thumbs = [];
    for (var k = 1; k <= 4; k++) thumbs.push(photoBox("hero-thumb", photos[k], "", eager));

    // A cover cropped for the slider in admin.html (wide for computers, 16:9 for phones),
    // otherwise the first photo
    var mainPhoto = v.coverWide ? coverBox(v, eager) : photoBox("hero-main", photos[0], v.title, eager);
    mainPhoto.append(
      v.urgent
        ? h("span", { class: "tag tag-featured tag-urgent", text: "URGENT" })
        : v.featured ? h("span", { class: "tag tag-featured", text: "FEATURED" }) : "",
      h("span", { class: "hero-caption", text: v.title + (v.subtitle ? " · " + v.subtitle : "") }),
      h("span", { class: "bid-badge" }, [
        BMR.clockIcon(),
        h("span", { "data-ends": v.endsAt }),
        h("strong", { "data-bid-for": v.id, text: "Bid " + BMR.money(currentBid(v)) })
      ])
    );

    return h("article", { class: "hero-slide", "aria-roledescription": "slide", "aria-label": (i + 1) + " of " + n + ": " + v.title }, [
      h("a", { class: "hero-link", href: "vehicle.html?id=" + encodeURIComponent(v.id), draggable: "false" }, [
        h("span", { class: "visually-hidden", text: "View featured auction: " + v.title })
      ]),
      mainPhoto,
      h("div", { class: "hero-thumbs" }, thumbs)
    ]);
  }

  function arrowIcon(dir) {
    var ns = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    var p = document.createElementNS(ns, "path");
    p.setAttribute("d", dir < 0 ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7");
    svg.append(p);
    return svg;
  }

  function initHero(hero) {
    var cars = featuredCars();
    var n = cars.length;
    if (!n) return;

    // Every visitor sees the same car at the same time: it changes on the 10-minute clock.
    var index = Math.floor(Date.now() / ROTATE_MS) % n;

    var slides = cars.map(function (v, i) { return slide(v, i, n, i === index); });
    var track = h("div", { class: "hero-track no-anim" }, slides);
    var viewport = h("div", { class: "hero-viewport" }, [track]);
    hero.setAttribute("aria-roledescription", "carousel");
    hero.replaceChildren(viewport);

    var dots = [];
    if (n > 1) {
      dots = cars.map(function (v, i) {
        var d = h("button", { type: "button", class: "hero-dot", "aria-label": "Show featured car " + (i + 1) + " of " + n + ": " + v.title });
        d.addEventListener("click", function () { go(i, true, true); });
        return d;
      });
      var prev = h("button", { type: "button", class: "hero-arrow", "aria-label": "Previous featured car" }, [arrowIcon(-1)]);
      var next = h("button", { type: "button", class: "hero-arrow", "aria-label": "Next featured car" }, [arrowIcon(1)]);
      prev.addEventListener("click", function () { go(index - 1, true, true); });
      next.addEventListener("click", function () { go(index + 1, true, true); });
      hero.append(h("div", { class: "hero-controls" }, [prev, h("div", { class: "hero-dots" }, dots), next]));
    }

    var timer = null;
    function schedule(manual) {
      clearTimeout(timer);
      if (n < 2) return;
      // After a swipe/click wait a full 10 minutes; otherwise change on the clock
      var wait = manual ? ROTATE_MS : ROTATE_MS - (Date.now() % ROTATE_MS);
      timer = setTimeout(function () { go(index + 1, true, false); }, wait);
    }

    function go(i, animate, manual) {
      index = ((i % n) + n) % n;
      track.classList.toggle("no-anim", !animate);
      track.style.transform = "translateX(" + -100 * index + "%)";
      slides.forEach(function (s, k) {
        var active = k === index;
        if (active) s.removeAttribute("inert");
        else s.setAttribute("inert", "");
        s.setAttribute("aria-hidden", String(!active));
        // Load photos of this slide and the next one so they're ready
        if (active || k === (index + 1) % n) {
          s.querySelectorAll('img[loading="lazy"]').forEach(function (img) { img.loading = "eager"; });
        }
      });
      dots.forEach(function (d, k) { d.setAttribute("aria-current", String(k === index)); });
      schedule(manual);
    }

    go(index, false, false);
    if (n < 2) return;

    /* ---- Swipe (touch) and drag (mouse) ---- */
    var startX = null, startY = 0, dx = 0, dragging = false, dragged = false;

    viewport.addEventListener("pointerdown", function (e) {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      startX = e.clientX;
      startY = e.clientY;
      dx = 0;
      dragging = false;
      dragged = false;
    });

    viewport.addEventListener("pointermove", function (e) {
      if (startX == null) return;
      dx = e.clientX - startX;
      if (!dragging) {
        if (Math.abs(dx) < 8) return;
        if (Math.abs(e.clientY - startY) > Math.abs(dx)) { startX = null; return; } // scrolling the page
        dragging = true;
        dragged = true;
        track.classList.add("no-anim");
        try { viewport.setPointerCapture(e.pointerId); } catch (err) {}
      }
      track.style.transform = "translateX(calc(" + -100 * index + "% + " + dx + "px))";
    });

    function endDrag() {
      if (startX == null) return;
      startX = null;
      if (!dragging) return;
      dragging = false;
      var far = Math.abs(dx) > Math.min(60, viewport.offsetWidth * 0.15);
      if (far) go(index + (dx < 0 ? 1 : -1), true, true);
      else go(index, true, false); // not far enough: slide back
    }
    viewport.addEventListener("pointerup", endDrag);
    viewport.addEventListener("pointercancel", endDrag);

    // A swipe shouldn't also open the car
    viewport.addEventListener("click", function (e) {
      if (dragged) {
        e.preventDefault();
        e.stopPropagation();
        dragged = false;
      }
    }, true);
    viewport.addEventListener("dragstart", function (e) { e.preventDefault(); });

    // Arrow keys while the slider has focus
    hero.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") go(index - 1, true, true);
      else if (e.key === "ArrowRight") go(index + 1, true, true);
    });
  }
})();
