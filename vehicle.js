/* BidMyRide – vehicle detail page.
   Reads ?id=<vehicle id> from the URL, finds the car (vehicles.js or a car
   published in admin.html) and builds the page. */
(function () {
  "use strict";

  var MAX_VIDEOS = 8;
  var GRID_THUMBS = 8; // photos shown to the right of the main photo

  // Countdown sounds, played on this page when the time left passes each mark.
  // The files are in public/audio/.
  var SOUND_DIR = "public/audio/";
  var ALERTS = [
    { at: 3600, file: "01_one_hour_left.mp3", text: "1 hour left in this auction!" },
    { at: 1800, file: "02_thirty_minutes_left.mp3", text: "30 minutes left in this auction!" },
    { at: 900, file: "03_fifteen_minutes_left.mp3", text: "15 minutes left in this auction!" },
    { at: 600, file: "04_ten_minutes_left.mp3", text: "10 minutes left in this auction!" },
    { at: 300, file: "05_five_minutes_left.mp3", text: "5 minutes left in this auction!" },
    { at: 60, file: "06_one_minute_left.mp3", text: "1 minute left – last chance to bid!" }
  ];
  // Played when the auction ends with at least one bid. For the shorter version use "08_sold_short.mp3".
  var SOLD_SOUND = "07_sold_with_bell.mp3";
  var SOUND_KEY = "bmr-sound"; // remembers if the visitor turned sounds off

  var B = window.BMR; // shared helpers from common.js
  var h = B.h;
  var money = B.money;

  var main = document.getElementById("main");
  var id = new URLSearchParams(location.search).get("id");
  var vehicles = [];  // every car (for "Auctions Ending Soon")
  var v = null;       // this car

  var MAX_COMMENT = 1000;
  var DB = window.BMRDB; // database (db.js)
  var activity = [];     // bids + comments, loaded from the database
  var loaded = false;
  var state = null;
  var feedFilter = "all";
  var photos = [];
  var sounds = null;

  // Cars come from vehicles.js plus the ones published in admin.html (database)
  var load = DB && DB.loadListings ? DB.loadListings() : Promise.resolve(window.VEHICLES || []);
  load.then(function (cars) {
    vehicles = cars;
    v = vehicles.find(function (x) { return x.id === id; }) || null;
    if (v) start();
    else notFound();
  });

  function notFound() {
    document.title = "Vehicle not found – BidMyRide";
    main.replaceChildren(
      h("div", { class: "vd-empty" }, [
        h("h1", { text: "Vehicle not found" }),
        h("p", { text: "This listing may have ended or been removed." }),
        h("a", { class: "btn-bid", href: "index.html#auctions", text: "Back to auctions" })
      ])
    );
  }

  function start() {
    state = B.summarize(v, activity);
    photos = v.photos || [];

    document.title = v.title + " – BidMyRide";
    var metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc && v.subtitle) metaDesc.setAttribute("content", v.title + ": " + v.subtitle);

    main.replaceChildren(
      h("div", { class: "vd-head" }, [
        h("h1", { class: "vd-title", text: v.title }),
        v.subtitle && h("p", { class: "vd-subtitle", text: v.subtitle }),
        h("p", { class: "vd-reserve" }, [
          v.urgent && h("span", { class: "tag tag-urgent", text: "URGENT AUCTION" }),
          h("span", { class: "tag tag-reserve", "data-bind": "reserveTag", hidden: !v.noReserve, text: "NO RESERVE" })
        ])
      ]),
      renderGallery(),
      h("div", { class: "vd-layout" }, [
        h("div", { class: "vd-content" }, [
          h("div", { class: "bid-bar-sentinel", "aria-hidden": "true" }),
          renderBidBar(),
          renderDetails(),
          renderVideos(),
          renderStats(),
          h("section", { class: "vd-feature", hidden: true, "aria-live": "polite" }),
          renderComments()
        ]),
        renderAside()
      ])
    );

    refreshBids();
    renderFeed();
    loadActivity();
    DB.subscribe(v, function (entry) {
      // Someone (maybe in another tab) posted – show it without reloading
      if (addEntry(entry) && !main.querySelector(".cm-reply-form")) renderFeed(entry.id);
    });
    DB.applyBids(main); // "Bid $X" on the Ending Soon cards
    setInterval(refreshTimes, 30000);
    sounds = initSounds(); // countdown voice alerts (1 hour … 1 minute, sold)
    tick();
    setInterval(tick, 1000);
    watchStickyBar();
    initLightbox();
    initBidDialog();

    // Someone signed in/out: update "Posting as…" and the "You" badges
    if (window.BMRAuth) {
      window.BMRAuth.onChange(function () {
        main.querySelectorAll(".cm-form > .cm-identity").forEach(function (box) { renderIdentity(box); });
        if (!main.querySelector(".cm-reply-form")) renderFeed();
        renderFeatureBox();
      });
    }
    renderFeatureBox();
  }

  /* "Feature this listing" – only shown to the car's seller while the auction runs */
  function renderFeatureBox() {
    var box = main.querySelector(".vd-feature");
    if (!box || !DB.featureStatus) return;
    var u = window.BMRAuth && window.BMRAuth.current();
    if (!u || B.timeLeft(v.endsAt).ended) {
      box.hidden = true;
      return;
    }
    var fee = money(B.FEES.featured);
    DB.featureStatus(v).then(function (st) {
      if (!st.canRequest) {
        box.hidden = true;
        return;
      }
      var content;
      if (st.featured) {
        content = [
          h("h2", { class: "vd-feature-title", text: "Your listing is featured" }),
          h("p", { text: "It's shown in the slider at the top of the home page. The " + fee + " fee is deducted from your sale amount after the auction ends." })
        ];
      } else if (st.pending) {
        content = [
          h("h2", { class: "vd-feature-title", text: "Feature request sent" }),
          h("p", { text: "We'll check it and feature your listing soon. The " + fee + " fee is deducted from your sale amount after the auction ends." })
        ];
      } else {
        var btn = h("button", { type: "button", class: "btn-bid", text: "Request featured listing" });
        var err = h("p", { class: "cm-error", role: "alert" });
        btn.addEventListener("click", function () {
          btn.disabled = true;
          btn.textContent = "Sending…";
          DB.requestFeature(v)
            .then(function () {
              toast("Request sent – we'll feature your listing soon.");
              renderFeatureBox();
            })
            .catch(function (ex) {
              btn.disabled = false;
              btn.textContent = "Request featured listing";
              err.textContent = DB.message(ex, "Couldn't send the request. Please try again.");
            });
        });
        content = [
          h("h2", { class: "vd-feature-title", text: "Get more bidders – feature your listing" }),
          h("p", { text: "Featured listings are shown in the slider at the top of our home page." }),
          h("p", { class: "vd-feature-fee" }, [
            h("strong", { text: "Additional fee: " + fee }),
            " – nothing to pay now. It's deducted from your sale amount after the auction ends."
          ]),
          st.declined ? h("p", { class: "vd-feature-note", text: "Your last request wasn't approved – you can ask again." }) : null,
          btn,
          err
        ];
      }
      box.replaceChildren.apply(box, content.filter(Boolean));
      box.hidden = false;
    });
  }

  /* ------------------------------------------------------------------ */
  /* Rendering                                                           */
  /* ------------------------------------------------------------------ */

  function renderGallery() {
    if (!photos.length) {
      return h("section", { class: "gallery is-single", "aria-label": "Photos" }, [
        h("div", { class: "g-tile g-main ph is-missing" })
      ]);
    }

    var thumbs = photos.slice(1, 1 + GRID_THUMBS);
    var moreDesktop = photos.length - (1 + GRID_THUMBS); // "+N" on the 8th tile
    var moreMobile = photos.length - 5;                  // "+N" on the 4th tile (phones show 4 thumbs)

    var tiles = [tile(0, "g-main", true)];
    thumbs.forEach(function (_, i) {
      var idx = i + 1;
      var cls = "g-thumb";
      if (thumbs.length % 2 === 1 && i === thumbs.length - 1) cls += " g-wide";
      var t = tile(idx, cls, false);
      if (i === GRID_THUMBS - 1 && moreDesktop > 0) {
        t.classList.add("has-more-lg");
        t.append(h("span", { class: "g-more g-more-lg", "aria-hidden": "true", text: "+" + moreDesktop }));
      }
      if (i === 3 && moreMobile > 0) {
        t.classList.add("has-more-sm");
        t.append(h("span", { class: "g-more g-more-sm", "aria-hidden": "true", text: "+" + moreMobile }));
      }
      tiles.push(t);
    });

    var cls = "gallery" + (thumbs.length ? "" : " is-single");
    var g = h("section", { class: cls, "aria-label": "Photos" }, tiles);
    g.style.setProperty("--rows", String(Math.max(1, Math.ceil(thumbs.length / 2))));
    return g;
  }

  function tile(index, cls, eager) {
    var more = photos.length - 1 - GRID_THUMBS;
    var label = index === GRID_THUMBS && more > 0
      ? "View all " + photos.length + " photos"
      : "View photo " + (index + 1) + " of " + photos.length;
    return h("button", { type: "button", class: "g-tile ph " + cls, "data-index": index, "aria-label": label }, [
      h("img", {
        src: photos[index],
        alt: v.title + " – photo " + (index + 1),
        loading: eager ? null : "lazy",
        fetchpriority: eager ? "high" : null
      })
    ]);
  }

  function renderBidBar() {
    return h("div", { class: "bid-bar", id: "bid-bar" }, [
      h("div", { class: "bb-stat" }, [h("span", { class: "bb-label", text: "Time Left" }), h("strong", { "data-ends": v.endsAt })]),
      h("div", { class: "bb-stat" }, [h("span", { class: "bb-label", "data-bind": "bidLabel" }), h("strong", { "data-bind": "currentBid" })]),
      h("a", { class: "bb-stat bb-optional bb-link", href: "#comments" }, [h("span", { class: "bb-label", text: "Bids" }), h("strong", { "data-bind": "bidCount" })]),
      h("a", { class: "bb-stat bb-optional bb-link", href: "#comments" }, [h("span", { class: "bb-label", text: "Comments" }), h("strong", { "data-bind": "commentCount" })]),
      h("button", { type: "button", class: "bb-sound", "data-action": "sound" }),
      h("button", { type: "button", class: "btn-bid", "data-action": "bid", text: "Place Bid" })
    ]);
  }

  function renderDetails() {
    var blocks = v.details || [];
    if (!blocks.length) return null;
    return h(
      "article",
      { class: "vd-details" },
      blocks.map(function (d, i) {
        var tag = d.sub ? "h4" : i === 0 ? "h2" : "h3";
        return h("section", { class: "vd-block" + (d.sub ? " is-sub" : "") }, [
          d.title && h(tag, { class: "vd-block-title", text: d.title }),
          d.text && h("p", { text: d.text }),
          d.items && d.items.length &&
            h("ul", null, d.items.map(function (it) { return h("li", { text: it }); }))
        ]);
      })
    );
  }

  function renderVideos() {
    var list = v.videos || [];
    if (!list.length) return null;
    if (list.length > MAX_VIDEOS) {
      console.warn("BidMyRide: " + v.id + " has " + list.length + " videos; only the first " + MAX_VIDEOS + " are shown.");
    }
    var section = h("section", { class: "vd-videos", "aria-labelledby": "videos-title" }, [
      h("h2", { class: "vd-section-title", id: "videos-title", text: "Videos" }),
      h(
        "div",
        { class: "video-grid" },
        list.slice(0, MAX_VIDEOS).map(function (vid, i) {
          var title = vid.title || "Video " + (i + 1);
          var yt = youTubeId(vid.src);
          var player = yt
            ? h("iframe", {
                src: "https://www.youtube-nocookie.com/embed/" + yt,
                title: title,
                loading: "lazy",
                allow: "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture",
                allowfullscreen: true
              })
            : h("video", { src: vid.src, poster: vid.poster || null, controls: true, preload: "metadata", playsinline: true });
          var fig = h("figure", { class: "video-item" }, [
            h("div", { class: "video-frame" }, [player]),
            h("figcaption", { text: title })
          ]);
          // Video file missing or unplayable: hide it (and the whole section if none are left)
          if (!yt) {
            player.addEventListener("error", function () {
              var grid = fig.parentNode;
              fig.remove();
              if (grid && !grid.children.length && section.parentNode) section.remove();
            });
          }
          return fig;
        })
      )
    ]);
    // Only one video plays at a time
    section.addEventListener(
      "play",
      function (e) {
        section.querySelectorAll("video").forEach(function (el) {
          if (el !== e.target) el.pause();
        });
      },
      true
    );
    return section;
  }

  function renderStats() {
    var facts = v.facts || [];
    return h("section", { class: "vd-stats", "aria-labelledby": "stats-title" }, [
      h("h2", { class: "vd-section-title", id: "stats-title", text: "Live Auction Stats" }),
      h("div", { class: "stats-card" }, [
        h("div", { class: "stats-top" }, [
          h("div", { class: "stats-price-block" }, [
            h("p", { class: "stats-car", text: v.title }),
            h("p", { class: "stats-label", "data-bind": "bidLabel" }),
            h("p", { class: "stats-price", "data-bind": "currentBid" }),
            h("p", { class: "stats-bidder", "data-bind": "highBidder" }),
            h("p", { class: "stats-reserve", "data-bind": "reserve" })
          ]),
          facts.length &&
            h(
              "dl",
              { class: "stats-facts" },
              facts.map(function (f) {
                return h("div", null, [h("dt", { text: f[0] }), h("dd", { text: f[1] })]);
              })
            )
        ]),
        h("div", { class: "stats-foot" }, [
          h("button", { type: "button", class: "btn-bid", "data-action": "bid", text: "Place Bid" }),
          h("p", null, [h("span", { text: "Time Left" }), h("strong", { "data-ends": v.endsAt })]),
          h("p", null, [h("span", { text: "Bids" }), h("strong", { "data-bind": "bidCount" })]),
          h("a", { class: "bb-link", href: "#comments" }, [h("span", { text: "Comments" }), h("strong", { "data-bind": "commentCount" })])
        ])
      ])
    ]);
  }

  /* ------------------------------------------------------------------ */
  /* Comments & bids                                                      */
  /* ------------------------------------------------------------------ */

  function renderComments() {
    var tabs = [
      ["all", "All"],
      ["comments", "Comments"],
      ["questions", "Questions"],
      ["bids", "Bids"]
    ];

    var form = h("form", { class: "cm-form", novalidate: true }, [
      h("div", { class: "cm-identity" }),
      h("label", { class: "visually-hidden", for: "cm-text", text: "Your comment" }),
      h("textarea", {
        id: "cm-text",
        name: "text",
        rows: "3",
        maxlength: String(MAX_COMMENT),
        placeholder: "Ask a question about this vehicle or leave a comment…"
      }),
      h("div", { class: "cm-form-foot" }, [
        h("label", { class: "cm-check" }, [
          h("input", { type: "checkbox", name: "question" }),
          h("span", { text: "This is a question for the seller" })
        ]),
        h("span", { class: "cm-chars", "aria-live": "polite", text: "0 / " + MAX_COMMENT }),
        h("button", { type: "submit", class: "btn-bid", text: "Post" })
      ]),
      h("p", { class: "cm-error", role: "alert" })
    ]);

    var section = h("section", { class: "vd-comments", id: "comments", "aria-labelledby": "comments-title" }, [
      h("div", { class: "cm-head" }, [
        h("h2", { class: "vd-section-title", id: "comments-title", text: "Comments & Bids" })
      ]),
      form,
      h(
        "div",
        { class: "cm-tabs", role: "group", "aria-label": "Filter" },
        tabs.map(function (t) {
          return h("button", { type: "button", class: "cm-tab", "data-filter": t[0], "aria-pressed": t[0] === feedFilter ? "true" : "false" }, [
            t[1],
            h("span", { class: "cm-tab-count", "data-count": t[0] })
          ]);
        })
      ),
      h("ol", { class: "cm-list" })
    ]);

    renderIdentity(form.querySelector(".cm-identity"));

    var textarea = form.querySelector("textarea");
    textarea.addEventListener("input", function () {
      form.querySelector(".cm-chars").textContent = textarea.value.length + " / " + MAX_COMMENT;
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var err = form.querySelector(".cm-error");
      var btn = form.querySelector('button[type="submit"]');
      var text = textarea.value.trim();
      if (btn.disabled) return;
      if (!text) return showError(err, "Write something first.", textarea);
      var user = requireUser("Sign in to post your comment.", function () { form.requestSubmit(); });
      if (!user) return;

      btn.disabled = true;
      btn.textContent = "Posting…";
      err.textContent = "";
      DB.postComment(v, user, { text: text.slice(0, MAX_COMMENT), question: form.question.checked })
        .then(function (entry) {
          addEntry(entry);
          if (entry.unsaved) toast("Couldn't save in this browser – it will disappear when you reload.");
          form.reset();
          form.querySelector(".cm-chars").textContent = "0 / " + MAX_COMMENT;
          setFilter(feedFilter === "bids" ? "all" : feedFilter, entry.id);
        })
        .catch(function (ex) {
          showError(err, DB.message(ex, "Couldn't post your comment. Please try again."));
        })
        .then(function () {
          btn.disabled = false;
          btn.textContent = "Post";
        });
    });

    section.addEventListener("click", function (e) {
      var tab = e.target.closest(".cm-tab");
      if (tab) return setFilter(tab.getAttribute("data-filter"));

      if (e.target.closest("[data-action='signin']")) {
        requireUser("Sign in to ask questions, comment and bid.");
        return;
      }

      var reply = e.target.closest("[data-reply]");
      if (reply) openReply(reply.closest(".cm-item"), reply.getAttribute("data-reply"));
    });

    return section;
  }

  /* "Posting as X" when signed in, otherwise a sign-in prompt */
  function renderIdentity(box) {
    var u = currentUser();
    if (u) {
      box.replaceChildren(B.avatar(u.name, u.photo), h("span", null, ["Posting as ", h("strong", { text: u.name })]));
    } else {
      box.replaceChildren(
        h("span", { text: "Sign in to ask a question, comment or bid." }),
        h("button", { type: "button", class: "cm-link cm-signin", "data-action": "signin", text: "Sign in" })
      );
    }
  }

  /* Signed-in user with a profile name, or null */
  function currentUser() {
    var u = window.BMRAuth && window.BMRAuth.current();
    return u && u.name ? u : null;
  }

  /* Returns the user, or opens the sign-in popup and returns null.
     `then` runs after they sign in (e.g. finish posting). */
  function requireUser(reason, then) {
    var u = currentUser();
    if (u) return u;
    if (window.BMRAuth) window.BMRAuth.open({ reason: reason, onSignedIn: then });
    return null;
  }

  function isMine(a) {
    var u = window.BMRAuth && window.BMRAuth.current();
    return !!(u && a.uid && a.uid === u.uid);
  }

  function showError(el, msg, focusEl) {
    el.textContent = msg;
    if (focusEl) focusEl.focus();
  }

  function openReply(item, parentId) {
    var existing = main.querySelector(".cm-reply-form");
    if (existing) {
      var same = existing.getAttribute("data-parent") === parentId;
      existing.remove();
      if (same) return; // clicking Reply again closes it
    }
    var form = h("form", { class: "cm-form cm-reply-form", "data-parent": parentId, novalidate: true }, [
      h("textarea", { name: "text", rows: "2", maxlength: String(MAX_COMMENT), placeholder: "Write a reply…", "aria-label": "Your reply" }),
      h("div", { class: "cm-form-foot" }, [
        h("button", { type: "button", class: "btn-ghost", "data-action": "cancel-reply", text: "Cancel" }),
        h("button", { type: "submit", class: "btn-bid", text: "Reply" })
      ]),
      h("p", { class: "cm-error", role: "alert" })
    ]);
    form.querySelector("[data-action='cancel-reply']").addEventListener("click", function () {
      form.remove();
      renderFeed(); // show anything that arrived while the reply box was open
    });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var err = form.querySelector(".cm-error");
      var btn = form.querySelector('button[type="submit"]');
      var text = form.text.value.trim();
      if (btn.disabled) return;
      if (!text) return showError(err, "Write a reply first.", form.text);
      var user = requireUser("Sign in to post your reply.", function () {
        if (form.isConnected) form.requestSubmit();
      });
      if (!user) return;

      btn.disabled = true;
      btn.textContent = "Posting…";
      err.textContent = "";
      DB.postComment(v, user, { text: text.slice(0, MAX_COMMENT), replyTo: parentId })
        .then(function (entry) {
          addEntry(entry);
          if (entry.unsaved) toast("Couldn't save in this browser – it will disappear when you reload.");
          form.remove();
          renderFeed(entry.id);
        })
        .catch(function (ex) {
          showError(err, DB.message(ex, "Couldn't post your reply. Please try again."));
          btn.disabled = false;
          btn.textContent = "Reply";
        });
    });

    item.querySelector(".cm-body").append(form);
    form.text.focus();
  }

  /* Load bids + comments, plus the starting bid and Reserve / No Reserve, from the database */
  function loadActivity() {
    return Promise.all([
      DB.loadActivity(v),
      DB.getAuction(v).catch(function () { return null; }) // if it fails, keep the values from vehicles.js
    ])
      .then(function (res) {
        var list = res[0];
        if (res[1]) {
          v.currentBid = res[1].startingBid;
          v.noReserve = res[1].noReserve;
        }
        // Keep anything that arrived live while we were loading
        var seen = {};
        list.forEach(function (a) { seen[a.id] = true; });
        activity.forEach(function (a) { if (!seen[a.id]) list.push(a); });
        activity = list;
        loaded = true;
        state = B.summarize(v, activity);
        refreshBids();
        if (!main.querySelector(".cm-reply-form")) renderFeed();
      })
      .catch(function (ex) {
        var list = main.querySelector(".cm-list");
        if (list && !loaded) {
          list.replaceChildren(h("li", { class: "cm-empty", text: DB.message(ex, "Couldn't load comments and bids. Please reload the page.") }));
        }
      });
  }

  /* Add a new bid/comment to the page (ignores duplicates). Returns true if it was new. */
  function addEntry(entry) {
    if (activity.some(function (a) { return a.id === entry.id; })) return false;
    activity.push(entry);
    state = B.summarize(v, activity);
    refreshBids();
    return true;
  }

  function setFilter(f, highlightId) {
    feedFilter = f;
    main.querySelectorAll(".cm-tab").forEach(function (t) {
      t.setAttribute("aria-pressed", String(t.getAttribute("data-filter") === f));
    });
    renderFeed(highlightId);
  }

  function matches(a, f) {
    if (f === "bids") return a.type === "bid";
    if (f === "comments") return a.type === "comment";
    if (f === "questions") return a.type === "comment" && a.question;
    return true;
  }

  function renderFeed(highlightId) {
    var list = main.querySelector(".cm-list");
    if (!list) return;
    if (!loaded) {
      list.replaceChildren(h("li", { class: "cm-empty", text: "Loading comments and bids…" }));
      return;
    }

    var ids = {};
    activity.forEach(function (a) { if (a.id) ids[a.id] = true; });
    var replies = {};
    var top = [];
    activity.forEach(function (a) {
      if (a.replyTo && ids[a.replyTo]) (replies[a.replyTo] = replies[a.replyTo] || []).push(a);
      else top.push(a);
    });

    main.querySelectorAll("[data-count]").forEach(function (el) {
      var n = activity.filter(function (a) { return matches(a, el.getAttribute("data-count")); }).length;
      el.textContent = String(n);
    });

    var shown = top
      .filter(function (a) { return matches(a, feedFilter); })
      .sort(function (a, b) { return time(b) - time(a); });

    if (!shown.length) {
      var msg = {
        all: "No comments or bids yet. Be the first to ask a question!",
        comments: "No comments yet. Be the first to ask a question!",
        questions: "No questions yet.",
        bids: "No bids yet."
      }[feedFilter];
      list.replaceChildren(h("li", { class: "cm-empty", text: msg }));
      return;
    }

    list.replaceChildren.apply(
      list,
      shown.map(function (a) {
        var kids = (replies[a.id] || []).sort(function (x, y) { return time(x) - time(y); });
        return item(a, kids, false, highlightId);
      })
    );
  }

  function item(a, kids, isReply, highlightId) {
    var isBid = a.type === "bid";
    var isSeller = v.seller && a.user.toLowerCase() === String(v.seller).toLowerCase();
    var isTop = isBid && state.topBid === a;

    var body = h("div", { class: "cm-body" }, [
      h("div", { class: "cm-meta" }, [
        h("strong", { class: "cm-user", text: a.user }),
        isSeller && h("span", { class: "cm-badge cm-badge-seller", text: "Seller" }),
        isMine(a) && h("span", { class: "cm-badge", text: "You" }),
        h("time", { datetime: a.time, title: new Date(a.time).toLocaleString(), text: ago(a.time) })
      ]),
      isBid
        ? h("p", { class: "cm-bid" }, [
            h("span", { class: "cm-bid-label", text: "Bid" }),
            h("strong", { text: money(a.amount) }),
            isTop && h("span", { class: "cm-badge cm-badge-top", text: "Highest bid" })
          ])
        : h("p", { class: "cm-text" }, [
            a.question && h("span", { class: "cm-badge cm-badge-q", text: "Question" }),
            a.text
          ]),
      !isBid && !isReply && a.id &&
        h("div", { class: "cm-actions" }, [
          h("button", { type: "button", class: "cm-link", "data-reply": a.id, text: "Reply" + (kids.length ? " (" + kids.length + ")" : "") })
        ]),
      kids.length &&
        h("ol", { class: "cm-replies" }, kids.map(function (k) { return item(k, [], true, highlightId); }))
    ]);

    return h("li", { class: "cm-item" + (isBid ? " is-bid" : "") + (a.id && a.id === highlightId ? " is-new" : "") }, [
      B.avatar(a.user),
      body
    ]);
  }

  function time(a) {
    return new Date(a.time).getTime() || 0;
  }

  function ago(iso) {
    var t = new Date(iso).getTime();
    if (!t) return "";
    var s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 60) return "just now";
    if (s < 3600) return Math.floor(s / 60) + "m ago";
    if (s < 86400) return Math.floor(s / 3600) + "h ago";
    if (s < 604800) return Math.floor(s / 86400) + "d ago";
    return new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }

  function refreshTimes() {
    main.querySelectorAll(".cm-meta time").forEach(function (el) {
      el.textContent = ago(el.getAttribute("datetime"));
    });
  }

  function renderAside() {
    var others = vehicles
      .filter(function (x) { return x.id !== v.id; })
      .sort(B.byEndingSoon)
      .slice(0, 10);
    if (!others.length) return null;

    return h("aside", { class: "vd-aside", "aria-labelledby": "ending-title" }, [
      h("h2", { class: "vd-section-title", id: "ending-title", text: "Auctions Ending Soon" }),
      h(
        "div",
        { class: "aside-grid" },
        others.map(function (o) { return B.card(o, { small: true }); })
      )
    ]);
  }

  /* ------------------------------------------------------------------ */
  /* Live values                                                          */
  /* ------------------------------------------------------------------ */

  function refreshBids() {
    bind("currentBid", money(state.currentBid));
    bind("bidCount", String(state.bidCount));
    bind("commentCount", String(state.commentCount));
    bind("bidLabel", state.hasBids ? "Highest Bid" : "Starting Bid");
    bind("highBidder", state.highBidder ? "by " + state.highBidder : "No bids yet");
    bind("reserve", v.noReserve
      ? "No Reserve – sells to the highest bidder, no starting price."
      : "Reserve – bidding starts at the owner's price of " + money(B.startingBid(v)) + ".");
    main.querySelectorAll('[data-bind="reserveTag"]').forEach(function (el) { el.hidden = !v.noReserve; });
  }

  function bind(key, text) {
    main.querySelectorAll('[data-bind="' + key + '"]').forEach(function (el) { el.textContent = text; });
  }

  function tick() {
    B.updateCountdowns(main);
    if (sounds) sounds.check();
    var ended = B.timeLeft(v.endsAt).ended;
    main.querySelectorAll('[data-action="bid"]').forEach(function (b) {
      b.disabled = ended;
      b.textContent = ended ? "Auction Ended" : "Place Bid";
    });
  }

  function watchStickyBar() {
    var sentinel = main.querySelector(".bid-bar-sentinel");
    var bar = document.getElementById("bid-bar");
    if (!sentinel || !bar || !("IntersectionObserver" in window)) return;
    new IntersectionObserver(function (entries) {
      var e = entries[0];
      bar.classList.toggle("is-stuck", !e.isIntersecting && e.boundingClientRect.top < 0);
    }).observe(sentinel);
  }

  /* ------------------------------------------------------------------ */
  /* Photo viewer                                                         */
  /* ------------------------------------------------------------------ */

  function initLightbox() {
    var lb = document.getElementById("lightbox");
    var img = lb.querySelector(".lb-img");
    var count = lb.querySelector(".lb-count");
    var closeBtn = lb.querySelector(".lb-close");
    var current = 0;
    var lastFocus = null;
    var touchX = null;

    main.addEventListener("click", function (e) {
      var t = e.target.closest(".g-tile[data-index]");
      if (t) open(Number(t.getAttribute("data-index")));
    });

    function open(i) {
      if (!photos.length) return;
      lastFocus = document.activeElement;
      lb.hidden = false;
      document.documentElement.classList.add("no-scroll");
      show(i);
      closeBtn.focus();
    }

    function close() {
      lb.hidden = true;
      document.documentElement.classList.remove("no-scroll");
      if (lastFocus) lastFocus.focus();
    }

    function show(i) {
      current = (i + photos.length) % photos.length;
      img.src = photos[current];
      img.alt = v.title + " – photo " + (current + 1);
      count.textContent = current + 1 + " / " + photos.length;
      // Warm up the neighbours so arrowing through feels instant
      [current + 1, current - 1].forEach(function (n) {
        var p = photos[(n + photos.length) % photos.length];
        if (p) new Image().src = p;
      });
    }

    closeBtn.addEventListener("click", close);
    lb.querySelector(".lb-prev").addEventListener("click", function () { show(current - 1); });
    lb.querySelector(".lb-next").addEventListener("click", function () { show(current + 1); });
    lb.addEventListener("click", function (e) {
      if (e.target === lb || e.target.classList.contains("lb-stage")) close();
    });

    document.addEventListener("keydown", function (e) {
      if (lb.hidden) return;
      if (e.key === "Escape") close();
      else if (e.key === "ArrowRight") show(current + 1);
      else if (e.key === "ArrowLeft") show(current - 1);
      else if (e.key === "Tab") {
        // keep focus inside the viewer
        var f = Array.prototype.slice.call(lb.querySelectorAll("button"));
        var i = f.indexOf(document.activeElement);
        e.preventDefault();
        f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
      }
    });

    lb.addEventListener("touchstart", function (e) { touchX = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener("touchend", function (e) {
      if (touchX == null) return;
      var dx = e.changedTouches[0].clientX - touchX;
      if (Math.abs(dx) > 50) show(current + (dx < 0 ? 1 : -1));
      touchX = null;
    });
  }

  /* ------------------------------------------------------------------ */
  /* Place bid                                                            */
  /* ------------------------------------------------------------------ */

  function initBidDialog() {
    var dlg = document.getElementById("bid-dialog");
    var form = dlg.querySelector("form");
    var input = dlg.querySelector("#bid-amount");
    var err = dlg.querySelector(".bid-error");
    var hint = dlg.querySelector(".bid-hint");
    var asLine = dlg.querySelector(".bid-as");

    main.addEventListener("click", function (e) {
      var b = e.target.closest('[data-action="bid"]');
      if (!b || b.disabled) return;
      if (!loaded) return toast("Still loading the latest bids – try again in a moment.");
      var u = requireUser("Sign in to place a bid.", function () { b.click(); });
      if (!u) return;
      dlg.querySelector(".bid-dialog-car").textContent = v.title;
      showCurrent();
      err.textContent = "";
      input.value = String(minNextBid());
      asLine.querySelector("strong").textContent = u.name;
      dlg.showModal();
      input.select();
    });

    // Current/starting bid and the minimum, shown in the dialog
    function showCurrent() {
      var min = minNextBid();
      dlg.querySelector(".bid-dialog-current span").textContent = state.hasBids ? "Current bid" : "Starting bid";
      dlg.querySelector(".bid-dialog-current strong").textContent = money(state.currentBid);
      hint.textContent = "Minimum bid: " + money(min);
      input.min = String(min);
    }

    dlg.querySelector('button[value="cancel"]').addEventListener("click", function () { dlg.close(); });

    var confirmBtn = form.querySelector('button[type="submit"]');

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (confirmBtn.disabled) return;
      var min = minNextBid();
      var amount = Math.floor(Number(input.value));
      if (!amount || amount < min) {
        err.textContent = "Your bid must be at least " + money(min) + ".";
        input.focus();
        return;
      }
      var user = currentUser();
      if (!user) {
        dlg.close();
        requireUser("Sign in to place a bid.");
        return;
      }

      confirmBtn.disabled = true;
      confirmBtn.textContent = "Placing bid…";
      err.textContent = "";
      // The database checks the amount and end time again, so bids can't be faked
      DB.placeBid(v, user, amount)
        .then(function (entry) {
          addEntry(entry);
          renderFeed(entry.id);
          dlg.close();
          toast(entry.unsaved
            ? "Couldn't save in this browser – your bid will disappear when you reload."
            : "Your bid of " + money(amount) + " has been placed as " + user.name + ".");
        })
        .catch(function (ex) {
          err.textContent = DB.message(ex, "Couldn't place your bid. Please try again.");
          // Someone else may have bid meanwhile – fetch the latest and update the minimum
          loadActivity().then(function () {
            if (dlg.open) showCurrent();
          });
        })
        .then(function () {
          confirmBtn.disabled = false;
          confirmBtn.textContent = "Confirm Bid";
        });
    });
  }

  /* First bid can match the starting bid; after that, raise by a step */
  function minNextBid() {
    var cur = state.currentBid;
    if (!state.hasBids) return cur;
    var step = cur < 5000 ? 100 : cur < 50000 ? 250 : 500;
    return cur + step;
  }

  /* ------------------------------------------------------------------ */
  /* Countdown sound alerts (settings are at the top of this file)        */
  /* ------------------------------------------------------------------ */

  function initSounds() {
    var btn = main.querySelector('[data-action="sound"]');
    var player = new Audio();
    var on = true;
    try { on = localStorage.getItem(SOUND_KEY) !== "off"; } catch (e) {}
    var unlocked = false;
    var prevLeft = null; // seconds left at the previous check
    var warm = {};       // clips already downloaded

    // Browsers only allow sound after the visitor has clicked, tapped or typed on
    // the page once. Playing (muted) inside that first tap unlocks it, also on iPhones.
    function unlock() {
      if (unlocked) return;
      unlocked = true;
      document.removeEventListener("pointerdown", unlock, true);
      document.removeEventListener("keydown", unlock, true);
      if (!player.paused) return;
      player.muted = true;
      player.src = SOUND_DIR + ALERTS[ALERTS.length - 1].file;
      var p = player.play();
      if (p && p.then) {
        p.then(function () {
          if (player.muted) { player.pause(); player.muted = false; }
        }).catch(function () { player.muted = false; });
      } else {
        player.muted = false;
      }
    }
    document.addEventListener("pointerdown", unlock, true);
    document.addEventListener("keydown", unlock, true);

    function preload(file) {
      if (warm[file]) return;
      warm[file] = new Audio();
      warm[file].preload = "auto";
      warm[file].src = SOUND_DIR + file;
    }

    function play(file, text) {
      toast(text); // always shown, even with sound off
      if (!on) return;
      player.pause();
      player.muted = false;
      player.src = SOUND_DIR + file;
      var p = player.play();
      if (p && p.catch) p.catch(function () { /* blocked: visitor hasn't tapped the page yet */ });
    }

    function sold() {
      // Wait a moment so a last-second bid is counted
      setTimeout(function () {
        if (state.hasBids) {
          play(SOLD_SOUND, "Sold! " + (state.highBidder ? "Won by " + state.highBidder + " for " : "Final bid: ") + money(state.currentBid) + ".");
        } else {
          toast("This auction has ended with no bids.");
        }
      }, 2000);
    }

    function check() {
      var left = (new Date(v.endsAt).getTime() - Date.now()) / 1000;
      if (prevLeft != null) {
        // Background tabs only tick about once a minute, so several marks can pass
        // at once – then only the latest one is played.
        var hit = null;
        ALERTS.forEach(function (a) {
          if (prevLeft > a.at && left <= a.at && left > 0) hit = a;
        });
        if (hit) play(hit.file, hit.text);
        if (prevLeft > 0 && left <= 0) sold();
      }
      prevLeft = left;
      // Download the next clip shortly before it's needed
      ALERTS.forEach(function (a) {
        if (left > a.at && left - a.at < 120) preload(a.file);
      });
      if (left > 0 && left < 120) preload(SOLD_SOUND);
      if (btn) btn.hidden = left <= -15; // nothing left to play
    }

    function render() {
      btn.setAttribute("aria-pressed", String(on));
      btn.setAttribute("aria-label", on ? "Countdown sounds on" : "Countdown sounds off");
      btn.title = on ? "Countdown sounds are on – click to mute" : "Countdown sounds are off – click to turn on";
      btn.replaceChildren(speakerIcon(on));
    }

    if (btn) {
      render();
      btn.addEventListener("click", function () {
        on = !on;
        try { localStorage.setItem(SOUND_KEY, on ? "on" : "off"); } catch (e) {}
        if (!on) player.pause();
        render();
        toast(on
          ? "Sounds on – you'll hear an alert at 1 hour, 30, 15, 10, 5 and 1 minute left, and when it sells."
          : "Countdown sounds muted.");
      });
    }

    return { check: check };
  }

  function speakerIcon(on) {
    var ns = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    var paths = ["M4 9.5h3.5L12 5.5v13l-4.5-4H4z"].concat(
      on ? ["M15.5 9a4 4 0 0 1 0 6", "M18 6.5a7.5 7.5 0 0 1 0 11"] : ["M16 9.5l5 5", "M21 9.5l-5 5"]
    );
    paths.forEach(function (d) {
      var p = document.createElementNS(ns, "path");
      p.setAttribute("d", d);
      svg.append(p);
    });
    return svg;
  }

  function toast(msg) {
    var t = document.querySelector(".toast") || document.body.appendChild(h("div", { class: "toast", role: "status" }));
    t.textContent = msg;
    t.classList.add("is-visible");
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove("is-visible"); }, 3500);
  }

  /* ------------------------------------------------------------------ */
  /* Helpers                                                              */
  /* ------------------------------------------------------------------ */

  function youTubeId(url) {
    var m = String(url || "").match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/);
    return m ? m[1] : null;
  }
})();
