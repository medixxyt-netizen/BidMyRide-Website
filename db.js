/* BidMyRide – connection to Supabase (database, live updates, photo storage).

   Uses the keys in supabase-config.js. Without keys everything still works
   in "demo mode": bids/comments are saved in this browser only.

   Exposes window.BMRDB:
     configured                 true when Supabase keys are set
     client                     the Supabase client (or null)
     loadActivity(v)            -> Promise<[entries]>   bids + comments for a vehicle
     postComment(v, user, c)    -> Promise<entry>        c = { text, question, replyTo }
     placeBid(v, user, amount)  -> Promise<entry>
     subscribe(v, onEntry)      live: calls onEntry(entry) for every new bid/comment
     applyBids(root)            updates every [data-bid-for] "Bid $X" label and
                                [data-reserve-for] NO RESERVE tag
     getAuction(v)              -> Promise<{ startingBid, noReserve } | null>  from the auctions table
     loadListings()             -> Promise<[cars]>  vehicles.js + cars published from admin.html
     featureStatus(v)           -> Promise<{ canRequest, featured, pending }>  for the car's seller
     requestFeature(v)          -> Promise   seller asks for their live car to be featured
     submitListing(data, photos, onProgress, videos) -> Promise   Sell Your Car form
     message(err, fallback)     friendly error text
   Load after common.js, the Supabase library and supabase-config.js. */
(function () {
  "use strict";

  var B = window.BMR;
  var cfg = window.BMR_SUPABASE || {};
  // Accept the URL with or without a trailing /rest/v1/ etc.
  var url = String(cfg.url || "").trim().replace(/\/+$/, "").replace(/\/(rest|auth|storage)\/v1$/, "");
  var key = String(cfg.key || "").trim();
  var CONFIGURED = !!(url && key);
  var client = null;

  if (CONFIGURED) {
    if (window.supabase && window.supabase.createClient) {
      client = window.supabase.createClient(url, key, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce" }
      });
    } else {
      console.error("BidMyRide: the Supabase library didn't load (offline or blocked).");
    }
  }

  var PHOTO_BUCKET = "sell-photos";
  var VIDEO_BUCKET = "sell-videos";
  var MAX_PHOTO_SIDE = 1920; // photos are resized to this before upload to save storage

  function unavailable() {
    return Promise.reject({ code: "db/unavailable" });
  }

  function check(res) {
    if (res.error) throw res.error;
    return res.data;
  }

  /* ---------------- Row -> feed entry ---------------- */
  function fromBid(r) {
    return { id: "b" + r.id, type: "bid", user: r.user_name, uid: r.user_id, amount: Number(r.amount), time: r.created_at };
  }

  function fromComment(r) {
    return {
      id: "c" + r.id,
      type: "comment",
      user: r.user_name,
      uid: r.user_id,
      text: r.body,
      question: !!r.is_question,
      replyTo: r.reply_to ? "c" + r.reply_to : null,
      time: r.created_at
    };
  }

  var BID_COLS = "id,user_id,user_name,amount,created_at";
  var COMMENT_COLS = "id,user_id,user_name,body,is_question,reply_to,created_at";

  /* ---------------- Bids & comments ---------------- */
  function loadActivity(v) {
    if (!CONFIGURED) return Promise.resolve(B.activityFor(v));
    if (!client) return unavailable();
    return Promise.all([
      client.from("bids").select(BID_COLS).eq("auction_id", v.id).order("created_at", { ascending: false }).limit(500),
      client.from("comments").select(COMMENT_COLS).eq("auction_id", v.id).order("created_at", { ascending: true }).limit(1000)
    ]).then(function (res) {
      return check(res[0]).map(fromBid).concat(check(res[1]).map(fromComment));
    });
  }

  function localEntry(fields) {
    fields.id = "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    fields.time = new Date().toISOString();
    return fields;
  }

  function postComment(v, user, c) {
    if (!CONFIGURED) {
      var e = localEntry({ type: "comment", user: user.name, uid: user.uid, text: c.text, question: !!c.question, replyTo: c.replyTo || null });
      if (!B.addLocalActivity(v.id, e)) e.unsaved = true;
      return Promise.resolve(e);
    }
    if (!client) return unavailable();
    var row = { auction_id: v.id, body: c.text, is_question: !!c.question };
    if (c.replyTo) row.reply_to = Number(String(c.replyTo).replace(/^c/, ""));
    return client.from("comments").insert(row).select(COMMENT_COLS).single().then(function (res) {
      return fromComment(check(res));
    });
  }

  function placeBid(v, user, amount) {
    if (!CONFIGURED) {
      var e = localEntry({ type: "bid", user: user.name, uid: user.uid, amount: amount });
      if (!B.addLocalActivity(v.id, e)) e.unsaved = true;
      return Promise.resolve(e);
    }
    if (!client) return unavailable();
    return client.rpc("place_bid", { p_auction_id: v.id, p_amount: amount }).then(function (res) {
      return fromBid(check(res));
    });
  }

  /* Live updates: new bids/comments from anyone appear straight away */
  function subscribe(v, onEntry) {
    if (!client) return function () {};
    var filter = "auction_id=eq." + v.id;
    var channel = client
      .channel("auction-" + v.id)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "bids", filter: filter }, function (p) {
        onEntry(fromBid(p.new));
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "comments", filter: filter }, function (p) {
        onEntry(fromComment(p.new));
      })
      .subscribe();
    return function () { client.removeChannel(channel); };
  }

  /* ---------------- Listings: vehicles.js + cars published from admin.html ---------------- */
  function list(x) {
    return Array.isArray(x) ? x : [];
  }

  // A database row in the same shape as a car in vehicles.js
  function rowToVehicle(r) {
    return {
      id: r.id,
      title: r.title,
      subtitle: r.subtitle || "",
      location: r.location || "",
      featured: !!r.featured,
      urgent: !!r.urgent,
      noReserve: !!r.no_reserve,
      endsAt: r.ends_at,
      currentBid: Number(r.starting_bid) || 0,
      seller: r.seller || undefined,
      photos: list(r.photos),
      videos: list(r.videos),
      details: list(r.details),
      facts: list(r.facts),
      coverWide: r.cover_wide || null,   // slider photo for computers (set in admin.html)
      coverPhone: r.cover_phone || null, // slider photo for phones
      fromDb: true
    };
  }

  // Resolves with every car to show: the ones in vehicles.js plus the published ones
  // in the database (a database car with the same id replaces the vehicles.js one).
  // Also updates window.VEHICLES so the rest of the site sees them.
  var listingsPromise = null;
  function loadListings() {
    if (listingsPromise) return listingsPromise;
    var base = (window.VEHICLES || []).slice();
    if (!CONFIGURED || !client) return (listingsPromise = Promise.resolve(base));
    // "*" so a column that hasn't been added yet (schema.sql not re-run) can't break the site
    var request = client.from("auctions").select("*").eq("listed", true).then(function (res) {
      var rows = check(res).map(rowToVehicle);
      var ids = {};
      rows.forEach(function (r) { ids[r.id] = true; });
      // A built-in car saved in the database keeps its example bids/comments from vehicles.js
      base.forEach(function (v) {
        if (!ids[v.id] || !v.activity) return;
        rows.forEach(function (r) { if (r.id === v.id && !r.activity) r.activity = v.activity; });
      });
      var all = base.filter(function (v) { return !ids[v.id]; }).concat(rows);
      window.VEHICLES = all;
      return all;
    });
    // Never leave the page blank: after 6 seconds carry on with vehicles.js only
    var timeout = new Promise(function (resolve) { setTimeout(function () { resolve(null); }, 6000); });
    listingsPromise = Promise.race([request, timeout])
      .then(function (all) { return all || base; })
      .catch(function (e) {
        console.warn("BidMyRide: couldn't load published listings", e);
        return base;
      });
    return listingsPromise;
  }

  /* ---------------- "Feature this listing" (sellers of live cars) ---------------- */
  // Resolves { canRequest, featured, pending } for the signed-in user on this car
  function featureStatus(v) {
    if (!CONFIGURED || !client || !v.fromDb) return Promise.resolve({ canRequest: false });
    return Promise.all([
      client.rpc("is_seller_of", { p_auction_id: v.id }),
      client.from("feature_requests").select("status,created_at").eq("auction_id", v.id).order("created_at", { ascending: false }).limit(1),
      client.from("auctions").select("featured").eq("id", v.id).maybeSingle()
    ]).then(function (res) {
      var last = (res[1].data || [])[0];
      return {
        canRequest: res[0].data === true,
        featured: !!(res[2].data && res[2].data.featured),
        pending: !!(last && last.status === "pending"),
        declined: !!(last && last.status === "declined")
      };
    }).catch(function () {
      return { canRequest: false };
    });
  }

  function requestFeature(v) {
    if (!client) return unavailable();
    return client.from("feature_requests").insert({ auction_id: v.id }).then(function (res) {
      if (res.error && res.error.code !== "23505") throw res.error; // 23505 = already requested
    });
  }

  /* ---------------- Starting bid + Reserve / No Reserve for one car ---------------- */
  // The database is the source of truth (Table Editor → auctions).
  // Resolves { startingBid, noReserve }, or null if the car isn't in the database.
  function getAuction(v) {
    if (!CONFIGURED) return Promise.resolve({ startingBid: Number(v.currentBid) || 0, noReserve: !!v.noReserve });
    if (!client) return unavailable();
    return client.from("auctions").select("starting_bid,no_reserve").eq("id", v.id).maybeSingle().then(function (res) {
      var r = check(res);
      return r ? { startingBid: Number(r.starting_bid) || 0, noReserve: !!r.no_reserve } : null;
    });
  }

  /* ---------------- "Bid $X" labels + NO RESERVE tags on listing cards ---------------- */
  function getStats() {
    var map = {};
    if (!CONFIGURED) {
      (window.VEHICLES || []).forEach(function (v) {
        map[v.id] = { bid: B.summarize(v, B.activityFor(v)).currentBid, noReserve: !!v.noReserve };
      });
      return Promise.resolve(map);
    }
    if (!client) return unavailable();
    return client.from("auction_stats").select("auction_id,starting_bid,top_bid,no_reserve").then(function (res) {
      check(res).forEach(function (r) {
        var start = B.startingBid({ currentBid: r.starting_bid, noReserve: r.no_reserve });
        map[r.auction_id] = {
          bid: r.top_bid == null ? start : Math.max(Number(r.top_bid), start),
          noReserve: !!r.no_reserve
        };
      });
      return map;
    });
  }

  function applyBids(root) {
    return getStats()
      .then(function (map) {
        root = root || document;
        root.querySelectorAll("[data-bid-for]").forEach(function (el) {
          var s = map[el.getAttribute("data-bid-for")];
          if (s) el.textContent = "Bid " + B.money(s.bid);
        });
        root.querySelectorAll("[data-reserve-for]").forEach(function (el) {
          var s = map[el.getAttribute("data-reserve-for")];
          if (s) el.hidden = !s.noReserve;
        });
      })
      .catch(function (e) {
        console.warn("BidMyRide: couldn't load current bids", e);
      });
  }

  /* ---------------- Sell Your Car ---------------- */

  // Resize big phone photos (often 4–8 MB) to max 1920px JPEG (~300–600 KB).
  // Falls back to the original file if the browser can't read it (e.g. HEIC).
  function shrinkPhoto(file) {
    if (!window.createImageBitmap || /hei[cf]/i.test(file.type + file.name)) return Promise.resolve(file);
    return createImageBitmap(file)
      .then(function (bmp) {
        var scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(bmp.width, bmp.height));
        var c = document.createElement("canvas");
        c.width = Math.round(bmp.width * scale);
        c.height = Math.round(bmp.height * scale);
        c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
        if (bmp.close) bmp.close();
        return new Promise(function (resolve) {
          c.toBlob(function (blob) {
            resolve(blob && blob.size < file.size ? blob : file);
          }, "image/jpeg", 0.85);
        });
      })
      .catch(function () {
        return file;
      });
  }

  function extFor(type) {
    return { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif" }[type] || "jpg";
  }

  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, function (c) {
      return (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16);
    });
  }

  // Video type from the file (some computers don't report one for .mov files)
  var VIDEO_TYPES = { mp4: "video/mp4", m4v: "video/x-m4v", mov: "video/quicktime", webm: "video/webm", "3gp": "video/3gpp" };
  function videoInfo(file) {
    var ext = (String(file.name).match(/\.([a-z0-9]+)$/i) || [])[1];
    ext = ext ? ext.toLowerCase() : "";
    var type = file.type || VIDEO_TYPES[ext] || "video/mp4";
    if (!VIDEO_TYPES[ext]) {
      ext = Object.keys(VIDEO_TYPES).filter(function (k) { return VIDEO_TYPES[k] === type; })[0] || "mp4";
    }
    return { type: type, ext: ext };
  }

  // onProgress({ kind: "photo" | "video", index, count }) before each upload, then { kind: "save" }
  function submitListing(data, files, onProgress, videoFiles) {
    videoFiles = videoFiles || [];
    var progress = onProgress || function () {};
    if (!CONFIGURED) {
      // Demo mode: nothing is sent anywhere.
      return new Promise(function (resolve) { setTimeout(resolve, 600); });
    }
    if (!client) return unavailable();

    var id = uuid();
    var paths = [];
    var videoPaths = [];
    var biz = data.sellerType === "business";

    // Upload one after another (gentler on slow mobile connections)
    var chain = Promise.resolve();
    files.forEach(function (file, i) {
      chain = chain.then(function () {
        progress({ kind: "photo", index: i + 1, count: files.length });
        return shrinkPhoto(file).then(function (blob) {
          var type = blob.type || file.type || "image/jpeg";
          var path = id + "/" + String(i + 1).padStart(2, "0") + "." + extFor(type);
          return client.storage
            .from(PHOTO_BUCKET)
            .upload(path, blob, { contentType: type, upsert: false })
            .then(function (res) {
              check(res);
              paths.push(path);
            });
        });
      });
    });

    videoFiles.forEach(function (file, i) {
      chain = chain.then(function () {
        progress({ kind: "video", index: i + 1, count: videoFiles.length });
        var info = videoInfo(file);
        var path = id + "/video-" + String(i + 1).padStart(2, "0") + "." + info.ext;
        return client.storage
          .from(VIDEO_BUCKET)
          .upload(path, file, { contentType: info.type, upsert: false })
          .then(function (res) {
            check(res);
            videoPaths.push(path);
          });
      });
    });

    return chain.then(function () {
      progress({ kind: "save" });
      var row = {
        id: id,
        seller_type: data.sellerType,
        contact_name: biz ? data.ownerName : data.fullName,
        contact_number: biz ? data.businessContactNumber : data.contactNumber,
        email: biz ? data.businessEmail : data.email,
        tin: biz ? null : data.tin,
        business_name: biz ? data.businessName : null,
        business_reg_number: biz ? data.businessRegNumber : null,
        vin: data.vin,
        year: Number(data.year),
        make: data.make,
        model: data.model,
        trim_level: data.trim || null,
        body_style: data.bodyStyle,
        transmission: data.transmission,
        mileage_km: data.mileage,
        engine_cc: data.engineCc,
        features: data.features || null,
        modified: data.modified === "yes",
        modifications: data.modified === "yes" ? data.modifications : null,
        location: data.location,
        wants_featured: data.featured === "yes",
        urgent: data.urgent === "yes",
        urgent_ends_at: data.urgent === "yes" && data.urgentEnds ? new Date(data.urgentEnds).toISOString() : null,
        no_reserve: data.reserve === "no",
        reserve_price: data.reserve === "yes" ? data.reservePrice : null,
        photo_paths: paths,
        video_paths: videoPaths,
        video_links: data.videoLinks || null
      };
      return client.from("sell_submissions").insert(row).then(check);
    });
  }

  /* ---------------- Friendly errors ---------------- */
  function message(err, fallback) {
    var code = (err && err.code) || "";
    var msg = (err && err.message) || "";
    if (code === "db/unavailable") return "Couldn't connect to the server. Check your internet connection and reload the page.";
    if (/failed to fetch|networkerror|load failed/i.test(msg)) return "Network error – check your connection and try again.";
    if (code === "P0001" && msg) return msg; // our own checks in the database (e.g. "This auction has ended.")
    if (code === "PGRST202" || code === "42P01" || code === "PGRST205" || /does not exist|schema cache|bucket not found/i.test(msg)) {
      return "The database isn't set up yet – run supabase/schema.sql in the Supabase SQL Editor.";
    }
    if (code === "42501" || /row-level security/i.test(msg)) return "You don't have permission to do that. Try signing in again.";
    if (/jwt|token/i.test(msg)) return "Your session has expired. Please sign out and sign in again.";
    if (/exceeded the maximum allowed size|payload too large|too large/i.test(msg)) {
      return "One of the files is too large (photos max 15 MB, videos max 50 MB).";
    }
    if (/mime type/i.test(msg)) {
      return "One of the files isn't a supported type (photos: JPG, PNG, WEBP or HEIC; videos: MP4, MOV or WEBM).";
    }
    if (msg) console.warn("BidMyRide:", err);
    return fallback || "Something went wrong. Please try again.";
  }

  window.BMRDB = {
    configured: CONFIGURED,
    client: client,
    url: url,
    key: key,
    loadActivity: loadActivity,
    postComment: postComment,
    placeBid: placeBid,
    subscribe: subscribe,
    applyBids: applyBids,
    getAuction: getAuction,
    loadListings: loadListings,
    featureStatus: featureStatus,
    requestFeature: requestFeature,
    submitListing: submitListing,
    shrinkPhoto: shrinkPhoto,
    message: message
  };
})();
