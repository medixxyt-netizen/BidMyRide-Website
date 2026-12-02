/* BidMyRide – admin page (admin.html)
   Only accounts in the "admins" table (supabase/schema.sql) can use it.
   - Submissions: everything sent from "Sell Your Car", with photos and videos
   - Publish: turns a submission into a live auction on the website
     (copies the chosen photos/videos to the public "listing-media" storage and
     saves the listing in the auctions table with listed = true)
   - Published cars: hide / show them on the website, feature them */
(function () {
  "use strict";

  var B = window.BMR;
  var h = B.h;
  var DB = window.BMRDB;
  var sb = DB && DB.client;
  var root = document.getElementById("admin-root");
  if (!root) return;

  var MEDIA_BUCKET = "listing-media";
  // The cars written in vehicles.js (copied before anything adds database cars to the list)
  var BUILTIN = (window.VEHICLES || []).filter(function (v) { return !v.fromDb; });
  var STATUS_LABEL = { new: "New", contacted: "Contacted", listed: "Published", rejected: "Rejected" };
  var YT_RE = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/i;

  var tab = "subs";      // "subs" | "live"
  var filter = "new";    // submissions filter
  var subs = [];         // sell_submissions rows
  var expanded = {};     // submission id -> true when opened
  var checkedUid;        // account we last checked
  var body = null;

  /* ------------------------------------------------------------------ */
  /* Who's allowed in                                                     */
  /* ------------------------------------------------------------------ */

  function gateMessage(text, extra) {
    root.replaceChildren(h("div", { class: "sf-card ad-gate" }, [h("p", { text: text }), extra || null]));
  }

  function gate(user) {
    if (!DB || !DB.configured || !sb) return gateMessage("The admin page needs the Supabase connection – check supabase-config.js.");
    if (!user) {
      checkedUid = null;
      var btn = h("button", { type: "button", class: "sf-submit", text: "Sign in" });
      btn.addEventListener("click", function () {
        window.BMRAuth.open({ mode: "signin", reason: "Sign in with your admin account." });
      });
      return gateMessage("Sign in with your admin account to continue.", btn);
    }
    if (user.uid === checkedUid) return;
    checkedUid = user.uid;
    gateMessage("Checking your account…");
    sb.rpc("is_admin")
      .then(function (res) {
        if (res.error) throw res.error;
        if (!res.data) {
          return gateMessage("This account (" + (user.name || user.email) + ") isn't an admin. Sign in with your admin account, or add this account as an admin in supabase/schema.sql.");
        }
        renderShell();
        showTab(tab);
      })
      .catch(function (e) {
        checkedUid = null;
        gateMessage(DB.message(e, "Couldn't check your account. Reload the page to try again."));
      });
  }

  var gotAuthEvent = false;
  if (window.BMRAuth) {
    window.BMRAuth.onChange(function (u) {
      gotAuthEvent = true;
      gate(u);
    });
    // In case sign-in finished before this script was ready
    setTimeout(function () { if (!gotAuthEvent) gate(window.BMRAuth.current()); }, 2500);
  } else {
    gateMessage("Sign-in isn't available on this page.");
  }

  /* ------------------------------------------------------------------ */
  /* Layout                                                               */
  /* ------------------------------------------------------------------ */

  function renderShell() {
    var tabs = h("div", { class: "ad-tabs" }, [tabButton("subs", "Submissions"), tabButton("live", "Published cars"), tabButton("builtin", "Built-in cars")]);
    body = h("div", { class: "ad-body" });
    root.replaceChildren(tabs, body);
  }

  function tabButton(id, label) {
    var b = h("button", { type: "button", class: "ad-tab", "data-tab": id, "aria-pressed": String(tab === id), text: label });
    b.addEventListener("click", function () { showTab(id); });
    return b;
  }

  function showTab(id) {
    tab = id;
    root.querySelectorAll(".ad-tab").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-tab") === id));
    });
    if (id === "subs") loadSubs();
    else if (id === "builtin") loadBuiltin();
    else loadLive();
  }

  function note(text) {
    return h("p", { class: "ad-note", text: text });
  }

  function errorNote(e, fallback) {
    return h("p", { class: "ad-error", role: "alert", text: DB.message(e, fallback) });
  }

  /* ------------------------------------------------------------------ */
  /* Submissions                                                          */
  /* ------------------------------------------------------------------ */

  function loadSubs() {
    body.replaceChildren(note("Loading submissions…"));
    sb.from("sell_submissions").select("*").order("created_at", { ascending: false }).limit(300)
      .then(function (res) {
        if (res.error) throw res.error;
        subs = res.data || [];
        renderSubs();
      })
      .catch(function (e) {
        body.replaceChildren(errorNote(e, "Couldn't load the submissions."));
      });
  }

  function renderSubs() {
    if (tab !== "subs") return;
    var counts = { all: subs.length };
    subs.forEach(function (s) { counts[s.status] = (counts[s.status] || 0) + 1; });

    var chips = h("div", { class: "ad-filters", role: "group", "aria-label": "Show" },
      ["new", "contacted", "listed", "rejected", "all"].map(function (f) {
        var b = h("button", { type: "button", class: "ad-chip", "aria-pressed": String(filter === f) }, [
          f === "all" ? "All" : STATUS_LABEL[f],
          h("span", { class: "ad-chip-n", text: String(counts[f] || 0) })
        ]);
        b.addEventListener("click", function () {
          filter = f;
          renderSubs();
        });
        return b;
      })
    );

    var shown = subs.filter(function (s) { return filter === "all" || s.status === filter; });
    var empty = filter === "new"
      ? "No new submissions. When someone sends their car from Sell Your Car, it shows up here."
      : "Nothing here.";
    body.replaceChildren(chips, h("div", { class: "ad-list" }, shown.length ? shown.map(subCard) : [note(empty)]));
  }

  // 2998 -> "2,998 cc", 0 -> "Electric", empty (older submissions) -> ""
  function engineText(cc) {
    if (cc == null || cc === "") return "";
    return Number(cc) === 0 ? "Electric" : Number(cc).toLocaleString("en-US") + " cc";
  }

  function carName(s) {
    return [s.year, s.make, s.model, s.trim_level].filter(Boolean).join(" ");
  }

  function sellerName(s) {
    return s.seller_type === "business" ? s.business_name || s.contact_name : s.contact_name;
  }

  function subCard(s) {
    var card = h("article", { class: "sf-card ad-sub" + (expanded[s.id] ? " is-open" : "") });
    var head = h("button", { type: "button", class: "ad-sub-head", "aria-expanded": String(!!expanded[s.id]) }, [
      h("span", { class: "ad-sub-main" }, [
        h("span", { class: "ad-sub-title", text: carName(s) }),
        h("span", { class: "ad-sub-meta", text: [sellerName(s), s.location, ago(s.created_at)].filter(Boolean).join(" · ") })
      ]),
      h("span", { class: "ad-status is-" + s.status, text: STATUS_LABEL[s.status] || s.status }),
      h("span", { class: "ad-chevron", "aria-hidden": "true" })
    ]);
    head.addEventListener("click", function () {
      expanded[s.id] = !expanded[s.id];
      card.replaceWith(subCard(s));
    });
    card.append(head);
    if (expanded[s.id]) card.append(subDetails(s));
    return card;
  }

  function row(label, value) {
    if (value == null || value === "") return null;
    return h("div", { class: "ad-row" }, [h("dt", { text: label }), h("dd", null, [value])]);
  }

  function link(href, text) {
    return h("a", { href: href, text: text, target: href.indexOf("http") === 0 ? "_blank" : null, rel: "noopener noreferrer" });
  }

  function subDetails(s) {
    var biz = s.seller_type === "business";
    var links = String(s.video_links || "").split(/\s+/).filter(Boolean);
    var info = h("dl", { class: "ad-dl" }, [
      row("Seller", biz ? "Business" : "Individual"),
      row(biz ? "Owner name" : "Full name", s.contact_name),
      biz ? row("Business name", s.business_name) : null,
      biz ? row("Registration no.", s.business_reg_number) : null,
      biz ? null : row("TIN", s.tin),
      row("Phone", link("tel:" + String(s.contact_number).replace(/[^\d+]/g, ""), s.contact_number)),
      row("Email", link("mailto:" + s.email, s.email)),
      row("VIN / chassis", s.vin),
      row("Year", String(s.year)),
      row("Make / model", [s.make, s.model, s.trim_level].filter(Boolean).join(" ")),
      row("Body style", s.body_style),
      row("Engine", engineText(s.engine_cc)),
      row("Transmission", s.transmission),
      row("Mileage", Number(s.mileage_km).toLocaleString("en-US") + " km"),
      row("Location", s.location),
      row("Reserve", s.no_reserve ? "No Reserve" : s.reserve_price ? "Reserve – starting price " + B.money(s.reserve_price) : "Reserve (no price given)"),
      row("Featured", s.wants_featured ? "Yes – " + B.money(B.FEES.featured) + " fee after the auction" : "No"),
      row("Urgent auction", s.urgent
        ? "Yes – end " + (s.urgent_ends_at ? new Date(s.urgent_ends_at).toLocaleString() : "(no time given)") + " – " + B.money(B.FEES.urgent) + " fee after the auction"
        : "No"),
      row("Modified", s.modified ? "Yes" : "No"),
      s.modified ? row("Modifications", s.modifications) : null,
      row("Features", s.features),
      links.length ? row("Video links", h("span", { class: "ad-links" }, links.map(function (l) {
        return /^https?:\/\//i.test(l) ? link(l, l) : h("span", { text: l });
      }))) : null,
      row("Submitted", new Date(s.created_at).toLocaleString()),
      row("Submission ID", s.id)
    ]);

    var photoGrid = h("div", { class: "ad-media" }, [note("Loading photos…")]);
    var videoGrid = (s.video_paths || []).length ? h("div", { class: "ad-media ad-media-video" }, [note("Loading videos…")]) : null;
    var actions = h("div", { class: "ad-actions" });
    var panel = h("div", { class: "ad-sub-body" }, [
      info,
      h("h3", { class: "ad-h3", text: "Photos (" + (s.photo_paths || []).length + ")" }),
      photoGrid,
      videoGrid && h("h3", { class: "ad-h3", text: "Videos (" + s.video_paths.length + ")" }),
      videoGrid,
      actions
    ]);

    var media = { photos: [], videos: [] };
    Promise.all([signed("sell-photos", s.photo_paths), signed("sell-videos", s.video_paths)])
      .then(function (res) {
        media.photos = res[0];
        media.videos = res[1];
        photoGrid.replaceChildren.apply(photoGrid, media.photos.map(function (url, i) {
          return url
            ? h("a", { class: "ad-thumb", href: url, target: "_blank", rel: "noopener", title: "Open photo " + (i + 1) }, [h("img", { src: url, alt: "Photo " + (i + 1), loading: "lazy" })])
            : h("span", { class: "ad-thumb is-missing", text: "Missing" });
        }));
        if (videoGrid) {
          videoGrid.replaceChildren.apply(videoGrid, media.videos.map(function (url, i) {
            return url
              ? h("video", { class: "ad-video", src: url, controls: true, preload: "metadata", "aria-label": "Video " + (i + 1) })
              : h("span", { class: "ad-thumb is-missing", text: "Missing" });
          }));
        }
      })
      .catch(function (e) {
        photoGrid.replaceChildren(errorNote(e, "Couldn't load the photos."));
        if (videoGrid) videoGrid.replaceChildren();
      });

    // Action buttons
    var publishBtn = h("button", { type: "button", class: "sf-submit", text: s.status === "listed" ? "Publish again / update" : "Publish to website" });
    publishBtn.addEventListener("click", function () {
      actions.replaceWith(publishForm(s, media));
    });
    actions.append(publishBtn);
    if (s.status !== "contacted" && s.status !== "listed") actions.append(statusButton(s, "contacted", "Mark as contacted"));
    if (s.status !== "rejected") actions.append(statusButton(s, "rejected", "Reject"));
    if (s.status === "rejected") actions.append(statusButton(s, "new", "Move back to New"));
    return panel;
  }

  function statusButton(s, status, label) {
    var b = h("button", { type: "button", class: "sf-btn-secondary ad-btn", text: label });
    b.addEventListener("click", function () {
      if (status === "rejected" && !confirm("Reject this submission? You can move it back to New later.")) return;
      b.disabled = true;
      setStatus(s, status)
        .then(function () { renderSubs(); })
        .catch(function (e) {
          b.disabled = false;
          alert(DB.message(e, "Couldn't change the status."));
        });
    });
    return b;
  }

  function setStatus(s, status) {
    return sb.from("sell_submissions").update({ status: status }).eq("id", s.id).then(function (res) {
      if (res.error) throw res.error;
      s.status = status;
    });
  }

  function signed(bucket, paths) {
    if (!paths || !paths.length) return Promise.resolve([]);
    return sb.storage.from(bucket).createSignedUrls(paths, 3600).then(function (res) {
      if (res.error) throw res.error;
      return paths.map(function (p) {
        var hit = (res.data || []).filter(function (d) { return d.path === p; })[0];
        return hit && hit.signedUrl ? hit.signedUrl : null;
      });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Publish form                                                         */
  /* ------------------------------------------------------------------ */

  var fieldSeq = 0;

  function field(label, control, span, hint) {
    var id = control.id || "ad-f" + ++fieldSeq;
    control.id = id;
    return h("div", { class: "sf-field sf-span-" + (span || 6) }, [
      h("label", { class: "sf-label", for: id, text: label }),
      control,
      hint && h("p", { class: "sf-hint", text: hint })
    ]);
  }

  function input(name, value, attrs) {
    var el = h("input", Object.assign({ class: "sf-input", name: name, type: "text" }, attrs || {}));
    el.value = value == null ? "" : String(value);
    return el;
  }

  function textarea(name, value, rows) {
    var el = h("textarea", { class: "sf-input sf-textarea", name: name, rows: String(rows || 3) });
    el.value = value || "";
    return el;
  }

  function check(name, label, checked) {
    var box = h("input", { type: "checkbox", name: name });
    box.checked = !!checked;
    return h("label", { class: "ad-check" }, [box, h("span", { text: label })]);
  }

  function slugFor(s) {
    var base = [s.year, s.make, s.model].join(" ").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
    return (base || "car") + "-" + String(s.id).slice(0, 4);
  }

  function pad(n) {
    return String(n).padStart(2, "0");
  }

  function toLocalInput(d) {
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes());
  }

  function defaultDescription(s) {
    var who = s.seller_type === "business" ? "a dealer" : "its owner";
    var miles = Number(s.mileage_km).toLocaleString("en-US");
    return "This " + carName(s) + " is offered by " + who + " in " + s.location + ". It has " + miles +
      " km on the odometer and a " + String(s.transmission).toLowerCase() + " transmission." +
      (s.modified ? " The car has been modified – see the list below." : " The car is unmodified.");
  }

  function publishForm(s, media) {
    var form = h("form", { class: "ad-publish", novalidate: true });
    var photoPaths = s.photo_paths || [];
    var videoPaths = s.video_paths || [];
    var ytLinks = String(s.video_links || "").split(/\s+/).filter(function (l) { return YT_RE.test(l); });
    var otherLinks = String(s.video_links || "").split(/\s+/).filter(function (l) { return l && !YT_RE.test(l); });

    var f = {
      id: input("id", slugFor(s), { maxlength: "80", spellcheck: "false" }),
      title: input("title", carName(s), { maxlength: "120" }),
      subtitle: input("subtitle", [s.transmission, Number(s.mileage_km).toLocaleString("en-US") + " km", s.modified ? "Modified" : "Unmodified"].join(", "), { maxlength: "160" }),
      location: input("location", s.location, { maxlength: "100" }),
      price: input("price", s.reserve_price ? Number(s.reserve_price).toLocaleString("en-US") : "", { inputmode: "numeric", maxlength: "12", placeholder: "e.g. 15,000" }),
      ends: input("ends", "", { type: "datetime-local" }),
      seller: input("seller", "", { maxlength: "24", placeholder: "Their profile name (optional)" }),
      description: textarea("description", defaultDescription(s), 4),
      bullets: textarea("bullets", String(s.features || "").split(/\n|,|;/).map(function (x) { return x.trim(); }).filter(Boolean).join("\n"), 4)
    };
    // Urgent: the seller's chosen end time (if it's still in the future); otherwise 7 days at 8 pm
    var end = new Date(Date.now() + 7 * 864e5);
    end.setHours(20, 0, 0, 0);
    var wanted = s.urgent && s.urgent_ends_at ? new Date(s.urgent_ends_at) : null;
    if (wanted && wanted.getTime() > Date.now() + 30 * 60 * 1000) end = wanted;
    f.ends.value = toLocalInput(end);

    // If the seller has an account with a profile name, their comments get a "Seller" badge
    if (s.user_id) {
      sb.from("profiles").select("name").eq("id", s.user_id).maybeSingle().then(function (res) {
        if (res.data && res.data.name && !f.seller.value) f.seller.value = res.data.name;
      });
    }

    var reserve = h("div", { class: "sf-choice" }, [
      h("label", null, [h("input", { type: "radio", name: "reserve", value: "yes", checked: !s.no_reserve }), h("span", { text: "Reserve" })]),
      h("label", null, [h("input", { type: "radio", name: "reserve", value: "no", checked: !!s.no_reserve }), h("span", { text: "No Reserve" })])
    ]);
    var priceField = field("Starting price ($)", f.price, 3, "Bidding starts here.");
    function syncReserve() {
      priceField.hidden = form.elements.reserve.value === "no";
    }
    reserve.addEventListener("change", syncReserve);

    // Photos: tick the ones to show; the cover is the big photo
    var photoList = h("div", { class: "ad-pick" }, photoPaths.map(function (p, i) {
      var url = media.photos[i];
      var tick = h("input", { type: "checkbox", name: "photo", value: String(i), checked: true, "aria-label": "Include photo " + (i + 1) });
      var cover = h("input", { type: "radio", name: "cover", value: String(i), checked: i === 0, "aria-label": "Use photo " + (i + 1) + " as the cover" });
      return h("div", { class: "ad-pick-item" }, [
        url ? h("img", { src: url, alt: "", loading: "lazy" }) : h("span", { class: "ad-thumb is-missing", text: "Missing" }),
        h("label", { class: "ad-pick-tick" }, [tick, h("span", { text: "Show" })]),
        h("label", { class: "ad-pick-cover" }, [cover, h("span", { text: "Cover" })])
      ]);
    }));

    // Slider photo: how the cover fits the wide slider at the top of the home page
    var coverEdit = null; // { index, wide, phone, url }
    var coverPreview = h("div", { class: "ad-cover-preview" });
    var coverBtn = h("button", { type: "button", class: "sf-btn-secondary ad-btn", text: "Adjust slider photo" });
    var coverSection = h("div", { class: "ad-cover" }, [
      h("p", { class: "sf-hint", text: "Featured and urgent cars appear in the big slider at the top of the home page, which shows the cover photo as a wide strip. Adjust it so the whole car shows nicely." }),
      h("div", { class: "ad-cover-row" }, [coverPreview, coverBtn])
    ]);
    function coverIndex() {
      var el = form.querySelector('input[name="cover"]:checked');
      return el ? Number(el.value) : 0;
    }
    function showCover() {
      if (coverEdit) {
        coverPreview.replaceChildren(h("img", { src: coverEdit.url, alt: "Slider photo preview" }));
      } else {
        coverPreview.replaceChildren(h("span", { text: "Not adjusted yet – the cover photo will be cropped automatically." }));
      }
    }
    showCover();
    coverBtn.addEventListener("click", function () {
      var idx = coverIndex();
      coverBtn.disabled = true;
      coverBtn.textContent = "Opening…";
      sb.storage.from("sell-photos").download(photoPaths[idx])
        .then(function (d) {
          if (d.error) throw d.error;
          return editCover(d.data, "photo " + (idx + 1));
        })
        .then(function (res) {
          if (!res) return;
          if (coverEdit) URL.revokeObjectURL(coverEdit.url);
          coverEdit = { index: idx, wide: res.wide, phone: res.phone, url: URL.createObjectURL(res.wide) };
          showCover();
        })
        .catch(function (e) {
          alert(DB.message(e, "Couldn't open the photo."));
        })
        .then(function () {
          coverBtn.disabled = false;
          coverBtn.textContent = "Adjust slider photo";
        });
    });
    // Choosing a different cover photo means the adjustment no longer fits
    photoList.addEventListener("change", function (e) {
      if (e.target.name === "cover" && coverEdit && coverEdit.index !== coverIndex()) {
        URL.revokeObjectURL(coverEdit.url);
        coverEdit = null;
        showCover();
      }
    });

    var videoRows = [];
    videoPaths.forEach(function (p, i) {
      videoRows.push(videoRow("file", i, "Uploaded video " + (i + 1), "Video " + (i + 1)));
    });
    ytLinks.forEach(function (l, i) {
      videoRows.push(videoRow("yt", i, l, "Video " + (videoPaths.length + i + 1)));
    });

    function videoRow(kind, i, label, title) {
      var tick = h("input", { type: "checkbox", name: "video-" + kind, value: String(i), checked: true });
      var name = input("vtitle-" + kind + "-" + i, title, { maxlength: "60", "aria-label": "Title for " + label });
      return h("div", { class: "ad-vrow" }, [h("label", { class: "ad-check" }, [tick, h("span", { text: label })]), name]);
    }

    var status = h("p", { class: "ad-status-line", role: "status", "aria-live": "polite" });
    var submit = h("button", { type: "submit", class: "sf-submit", text: "Publish to website" });
    var cancel = h("button", { type: "button", class: "sf-btn-secondary ad-btn", text: "Cancel" });
    cancel.addEventListener("click", function () {
      var card = form.closest(".ad-sub");
      if (card) card.replaceWith(subCard(s));
    });

    form.append(
      h("h3", { class: "ad-h3", text: "Publish this car" }),
      h("div", { class: "sf-grid" }, [
        field("Title", f.title, 6),
        field("Subtitle (short line under the title)", f.subtitle, 6),
        field("Listing ID (used in the web address)", f.id, 3, "Lowercase letters, numbers and dashes."),
        field("Location", f.location, 3),
        h("fieldset", { class: "sf-field sf-span-3" }, [h("legend", { class: "sf-label", text: "Reserve or No Reserve?" }), reserve]),
        priceField,
        field("Auction ends", f.ends, 3, s.urgent
          ? "Your local time. Urgent: the seller asked for " + (wanted ? wanted.toLocaleString() : "an early end") + "."
          : "Your local time."),
        h("div", { class: "sf-field sf-span-3 ad-checks" }, [
          check("featured", "Featured – shown in the home page slider (" + B.money(B.FEES.featured) + " fee after the auction)", !!s.wants_featured),
          check("urgent", "Urgent auction – URGENT tag, shown at the top (" + B.money(B.FEES.urgent) + " fee after the auction)", !!s.urgent),
          check("showVin", "Show the VIN / chassis number on the listing", true),
          s.modified && s.modifications ? check("mods", "Include the seller's list of modifications", true) : null
        ]),
        field("Seller profile name", f.seller, 3, "Their comments get a \"Seller\" badge."),
        field("Description", f.description, 6),
        field("Highlights (one per line)", f.bullets, 6)
      ]),
      h("h3", { class: "ad-h3", text: "Photos" }),
      photoPaths.length ? photoList : note("No photos."),
      photoPaths.length ? coverSection : null,
      h("h3", { class: "ad-h3", text: "Videos" }),
      videoRows.length ? h("div", { class: "ad-vlist" }, videoRows) : note("No uploaded videos or YouTube links."),
      otherLinks.length ? h("p", { class: "sf-hint" }, [
        "Other links from the seller (not YouTube – download and upload these to YouTube yourself if you want them on the listing): ",
        h("span", { class: "ad-links" }, otherLinks.map(function (l) { return /^https?:\/\//i.test(l) ? link(l, l) : h("span", { text: l }); }))
      ]) : null,
      h("div", { class: "ad-actions" }, [submit, cancel]),
      status
    );
    syncReserve();

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (submit.disabled) return;
      var data;
      try {
        data = readForm();
      } catch (problem) {
        status.className = "ad-status-line is-bad";
        status.textContent = problem.message;
        return;
      }
      submit.disabled = true;
      cancel.disabled = true;
      status.className = "ad-status-line";
      publish(s, data, function (text) { status.textContent = text; })
        .then(function (row) {
          var url = "vehicle.html?id=" + encodeURIComponent(row.id);
          form.replaceWith(h("div", { class: "ad-done", role: "status" }, [
            h("p", null, [h("strong", { text: "Published! " }), row.title + " is now live on the website."]),
            h("div", { class: "ad-actions" }, [
              h("a", { class: "sf-submit", href: url, target: "_blank", rel: "noopener", text: "View listing" }),
              h("a", { class: "sf-btn-secondary ad-btn", href: "index.html", target: "_blank", rel: "noopener", text: "View home page" })
            ])
          ]));
          renderCounts();
        })
        .catch(function (err) {
          submit.disabled = false;
          cancel.disabled = false;
          status.className = "ad-status-line is-bad";
          status.textContent = err && err.friendly ? err.friendly : DB.message(err, "Publishing failed. Please try again.");
        });
    });

    function readForm() {
      var id = f.id.value.trim().toLowerCase();
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) || id.length < 3) throw new Error("The listing ID can only use lowercase letters, numbers and single dashes (at least 3 characters).");
      var title = f.title.value.trim();
      if (!title) throw new Error("Please enter a title.");
      var noReserve = form.elements.reserve.value === "no";
      var price = Number(f.price.value.replace(/[$,\s]/g, ""));
      if (!noReserve && !(price >= 100)) throw new Error("Enter a starting price of at least $100 (or choose No Reserve).");
      var ends = new Date(f.ends.value);
      if (isNaN(ends.getTime())) throw new Error("Please choose when the auction ends.");
      if (ends.getTime() < Date.now() + 10 * 60 * 1000) throw new Error("The auction end time must be in the future.");
      var seller = f.seller.value.trim();
      if (seller && !B.cleanName(seller)) throw new Error("The seller profile name can only use letters, numbers, spaces and _ . -");

      var picked = [].filter.call(form.querySelectorAll('input[name="photo"]'), function (x) { return x.checked; }).map(function (x) { return Number(x.value); });
      if (!picked.length) throw new Error("Choose at least one photo to show.");
      var coverEl = form.querySelector('input[name="cover"]:checked');
      var cover = coverEl ? Number(coverEl.value) : picked[0];
      if (picked.indexOf(cover) === -1) cover = picked[0];
      var order = [cover].concat(picked.filter(function (i) { return i !== cover; }));

      var videos = [];
      form.querySelectorAll('input[name="video-file"]').forEach(function (x) {
        if (!x.checked) return;
        var i = Number(x.value);
        videos.push({ kind: "file", path: videoPaths[i], title: form.elements["vtitle-file-" + i].value.trim() || "Video" });
      });
      form.querySelectorAll('input[name="video-yt"]').forEach(function (x) {
        if (!x.checked) return;
        var i = Number(x.value);
        videos.push({ kind: "yt", src: ytLinks[i], title: form.elements["vtitle-yt-" + i].value.trim() || "Video" });
      });
      if (videos.length > 8) throw new Error("A listing can show up to 8 videos – untick some.");

      var bullets = f.bullets.value.split("\n").map(function (x) { return x.trim(); }).filter(Boolean);
      var details = [{ title: "Highlights", text: f.description.value.trim(), items: bullets }];
      if (form.elements.mods && form.elements.mods.checked) details.push({ title: "Modifications", text: s.modifications });

      var location = f.location.value.trim();
      var facts = [
        ["Location", location],
        ["Mileage", Number(s.mileage_km).toLocaleString("en-US") + " km"],
        ["Engine", engineText(s.engine_cc)],
        ["Transmission", s.transmission],
        ["Body style", s.body_style],
        ["Seller", s.seller_type === "business" ? "Dealer / business" : "Private party"]
      ];
      if (form.elements.showVin.checked) facts.push(["VIN / chassis", s.vin]);

      return {
        id: id,
        title: title,
        subtitle: f.subtitle.value.trim(),
        location: location,
        noReserve: noReserve,
        startingBid: noReserve ? 100 : Math.floor(price),
        endsAt: ends.toISOString(),
        featured: form.elements.featured.checked,
        urgent: form.elements.urgent.checked,
        seller: seller ? B.cleanName(seller) : null,
        photoOrder: order,
        cover: coverEdit && coverEdit.index === cover ? coverEdit : null,
        videos: videos,
        details: details,
        facts: facts.filter(function (x) { return x[1]; })
      };
    }

    return form;
  }

  function extOf(path, fallback) {
    var m = String(path).match(/\.([a-z0-9]+)$/i);
    return m ? m[1].toLowerCase() : fallback;
  }

  // Copy a file from the private seller buckets to the public listing-media bucket
  function copyToMedia(bucket, from, to) {
    return sb.storage.from(bucket).copy(from, to, { destinationBucket: MEDIA_BUCKET }).then(function (res) {
      if (!res.error) return;
      // Already there (published before) – download and upload it again instead
      return sb.storage.from(bucket).download(from).then(function (d) {
        if (d.error) throw d.error;
        return sb.storage.from(MEDIA_BUCKET)
          .upload(to, d.data, { upsert: true, contentType: d.data.type || undefined })
          .then(function (u) { if (u.error) throw u.error; });
      });
    });
  }

  function publicUrl(path, stamp) {
    return sb.storage.from(MEDIA_BUCKET).getPublicUrl(path).data.publicUrl + "?v=" + stamp;
  }

  function publish(s, d, say) {
    var stamp = Date.now().toString(36);
    var photoUrls = [];
    var videoList = [];

    say("Checking the listing ID…");
    return sb.from("auctions").select("id,submission_id").eq("id", d.id).maybeSingle()
      .then(function (res) {
        if (res.error) throw res.error;
        if (res.data && res.data.submission_id !== s.id) {
          throw { friendly: "The listing ID \"" + d.id + "\" is already used by another car – please change it." };
        }
        // Photos, one at a time
        var chain = Promise.resolve();
        d.photoOrder.forEach(function (idx, n) {
          chain = chain.then(function () {
            say("Copying photo " + (n + 1) + " of " + d.photoOrder.length + "…");
            var src = s.photo_paths[idx];
            var dest = d.id + "/" + pad(n + 1) + "." + extOf(src, "jpg");
            return copyToMedia("sell-photos", src, dest).then(function () { photoUrls.push(publicUrl(dest, stamp)); });
          });
        });
        var files = d.videos.filter(function (v) { return v.kind === "file"; });
        var fileNo = 0;
        d.videos.forEach(function (v) {
          chain = chain.then(function () {
            if (v.kind === "yt") {
              videoList.push({ src: v.src, title: v.title });
              return;
            }
            fileNo++;
            say("Copying video " + fileNo + " of " + files.length + " (this can take a minute)…");
            var dest = d.id + "/video-" + pad(fileNo) + "." + extOf(v.path, "mp4");
            return copyToMedia("sell-videos", v.path, dest).then(function () { videoList.push({ src: publicUrl(dest, stamp), title: v.title }); });
          });
        });
        return chain;
      })
      .then(function () {
        if (!d.cover) return null;
        say("Saving the slider photo…");
        return uploadCover(d.id, d.cover);
      })
      .then(function (coverUrls) {
        say("Saving the listing…");
        var row = {
          id: d.id,
          title: d.title,
          subtitle: d.subtitle || null,
          location: d.location || null,
          featured: d.featured,
          urgent: d.urgent,
          // Fees to deduct from the sale after the auction ends
          featured_fee: d.featured ? B.FEES.featured : null,
          urgent_fee: d.urgent ? B.FEES.urgent : null,
          no_reserve: d.noReserve,
          starting_bid: d.startingBid,
          ends_at: d.endsAt,
          seller: d.seller,
          photos: photoUrls,
          videos: videoList,
          details: d.details,
          facts: d.facts,
          listed: true,
          submission_id: s.id
        };
        // Only when adjusted, so publishing again doesn't wipe an earlier adjustment
        if (coverUrls) Object.assign(row, coverUrls);
        return sb.from("auctions").upsert(row, { onConflict: "id" }).then(function (res) {
          if (res.error) throw res.error;
          return row;
        });
      })
      .then(function (row) {
        say("Marking the submission as published…");
        return setStatus(s, "listed").then(function () { return row; });
      });
  }

  // Update the numbers on the filter chips without closing the open card
  function renderCounts() {
    var counts = { all: subs.length };
    subs.forEach(function (s) { counts[s.status] = (counts[s.status] || 0) + 1; });
    var keys = ["new", "contacted", "listed", "rejected", "all"];
    root.querySelectorAll(".ad-chip-n").forEach(function (el, i) { el.textContent = String(counts[keys[i]] || 0); });
  }

  /* ------------------------------------------------------------------ */
  /* Slider photo editor                                                  */
  /* The home page slider shows the cover photo as a wide strip on        */
  /* computers (824 × 272) and 16:9 on phones. Here the admin drags/zooms */
  /* the photo behind a see-through frame of that shape. Empty space is   */
  /* filled with a blurred copy of the photo. Saves two ready-cut JPEGs.  */
  /* ------------------------------------------------------------------ */

  var WIDE = 824 / 272;   // computers – must match .hero-main in index.css
  var PHONE = 16 / 9;     // phones and tablets (max-width: 960px)
  var OUT_WIDE = [1648, 544];
  var OUT_PHONE = [1280, 720];

  // Blurred, slightly darkened copy of the whole photo, covering w × h
  function drawBlurFill(ctx, bmp, w, h) {
    var small = document.createElement("canvas");
    small.width = 24;
    small.height = Math.max(1, Math.round(24 * h / w));
    var sctx = small.getContext("2d");
    var s = Math.max(small.width / bmp.width, small.height / bmp.height);
    sctx.drawImage(bmp, (small.width - bmp.width * s) / 2, (small.height - bmp.height * s) / 2, bmp.width * s, bmp.height * s);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(small, 0, 0, w, h);
    ctx.fillStyle = "rgba(0, 0, 0, 0.3)";
    ctx.fillRect(0, 0, w, h);
  }

  // Draw the part of the photo inside the source rectangle (sx, sy, sw, sh) onto w × h
  function drawCrop(ctx, bmp, sx, sy, sw, sh, w, h) {
    var x0 = Math.max(sx, 0), y0 = Math.max(sy, 0);
    var x1 = Math.min(sx + sw, bmp.width), y1 = Math.min(sy + sh, bmp.height);
    if (x1 <= x0 || y1 <= y0) return;
    ctx.drawImage(bmp, x0, y0, x1 - x0, y1 - y0,
      (x0 - sx) / sw * w, (y0 - sy) / sh * h, (x1 - x0) / sw * w, (y1 - y0) / sh * h);
  }

  function renderCover(bmp, cx, cy, srcW, srcH, out) {
    var c = document.createElement("canvas");
    c.width = out[0];
    c.height = out[1];
    var ctx = c.getContext("2d");
    drawBlurFill(ctx, bmp, c.width, c.height);
    drawCrop(ctx, bmp, cx - srcW / 2, cy - srcH / 2, srcW, srcH, c.width, c.height);
    return new Promise(function (resolve) { c.toBlob(resolve, "image/jpeg", 0.88); });
  }

  // Resolves { wide: Blob, phone: Blob } – or null if the admin cancels
  function editCover(blob, title) {
    return createImageBitmap(blob).then(function (bmp) {
      return new Promise(function (resolve) {
        var canvas = h("canvas", { class: "ad-crop-canvas" });
        var frame = h("div", { class: "ad-crop-frame" }, [h("span", { text: "Computers" })]);
        var phone = h("div", { class: "ad-crop-phone" }, [h("span", { text: "Phones" })]);
        var stage = h("div", { class: "ad-crop-stage", title: "Drag to move the photo" }, [canvas, phone, frame]);
        var zoom = h("input", { type: "range", min: "0", max: "1000", value: "0", "aria-label": "Zoom", autofocus: true });
        var fitBtn = h("button", { type: "button", class: "sf-btn-secondary ad-btn", text: "Show whole photo" });
        var fillBtn = h("button", { type: "button", class: "sf-btn-secondary ad-btn", text: "Fill the frame" });
        var cancelBtn = h("button", { type: "button", class: "sf-btn-secondary ad-btn", text: "Cancel" });
        var okBtn = h("button", { type: "button", class: "sf-submit", text: "Use this" });
        var dlg = h("dialog", { class: "ad-crop", "aria-label": "Adjust the slider photo" }, [
          h("h2", { class: "ad-crop-title", text: "Adjust the slider photo" + (title ? " – " + title : "") }),
          h("p", { class: "sf-hint", text: "Drag the photo to move it and use Zoom to make it bigger or smaller. The clear box is what computers show; the dashed box is what phones show. Any empty space is filled with a blurred copy of the photo." }),
          stage,
          h("label", { class: "ad-crop-zoom" }, [h("span", { text: "Zoom" }), zoom]),
          h("div", { class: "ad-actions" }, [fitBtn, fillBtn, h("span", { class: "ad-crop-gap" }), cancelBtn, okBtn])
        ]);
        document.body.append(dlg);

        var iw = bmp.width, ih = bmp.height;
        var SW, SH, FW, FH, PH, k, kMin, kMax, cx = iw / 2, cy = ih / 2;

        function layout() {
          SW = stage.clientWidth;
          SH = stage.clientHeight;
          FW = Math.min(SW * 0.86, SH * 0.9 * PHONE); // the phone frame must fit too
          FH = FW / WIDE;
          PH = FW / PHONE;
          var dpr = window.devicePixelRatio || 1;
          canvas.width = Math.round(SW * dpr);
          canvas.height = Math.round(SH * dpr);
          frame.style.width = FW + "px";
          frame.style.height = FH + "px";
          phone.style.width = FW + "px";
          phone.style.height = PH + "px";
          kMin = Math.min(FW / iw, FH / ih);       // whole photo fits in the computer frame
          kMax = Math.max(FW / iw, FH / ih) * 4;  // 4× closer than "fill"
        }

        function kFill() { return Math.max(FW / iw, FH / ih); }
        function setK(v) {
          k = Math.min(kMax, Math.max(kMin, v));
          zoom.value = String(Math.round(Math.log(k / kMin) / Math.log(kMax / kMin) * 1000) || 0);
        }

        function draw() {
          var dpr = canvas.width / SW;
          var ctx = canvas.getContext("2d");
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, SW, SH);
          drawBlurFill(ctx, bmp, SW, SH);
          ctx.drawImage(bmp, SW / 2 - cx * k, SH / 2 - cy * k, iw * k, ih * k);
        }

        function clampCenter() {
          cx = Math.min(iw, Math.max(0, cx));
          cy = Math.min(ih, Math.max(0, cy));
        }

        zoom.addEventListener("input", function () {
          k = kMin * Math.pow(kMax / kMin, Number(zoom.value) / 1000);
          draw();
        });
        stage.addEventListener("wheel", function (e) {
          e.preventDefault();
          setK(k * Math.pow(1.0015, -e.deltaY));
          draw();
        }, { passive: false });

        var drag = null;
        stage.addEventListener("pointerdown", function (e) {
          drag = { x: e.clientX, y: e.clientY, cx: cx, cy: cy };
          try { stage.setPointerCapture(e.pointerId); } catch (err) {}
          stage.classList.add("is-dragging");
        });
        stage.addEventListener("pointermove", function (e) {
          if (!drag) return;
          cx = drag.cx - (e.clientX - drag.x) / k;
          cy = drag.cy - (e.clientY - drag.y) / k;
          clampCenter();
          draw();
        });
        function endDrag() {
          drag = null;
          stage.classList.remove("is-dragging");
        }
        stage.addEventListener("pointerup", endDrag);
        stage.addEventListener("pointercancel", endDrag);

        // Arrow keys move the photo too
        stage.tabIndex = 0;
        stage.addEventListener("keydown", function (e) {
          var step = 10 / k;
          if (e.key === "ArrowLeft") cx += step;
          else if (e.key === "ArrowRight") cx -= step;
          else if (e.key === "ArrowUp") cy += step;
          else if (e.key === "ArrowDown") cy -= step;
          else return;
          e.preventDefault();
          clampCenter();
          draw();
        });

        fitBtn.addEventListener("click", function () {
          cx = iw / 2; cy = ih / 2;
          setK(kMin);
          draw();
        });
        fillBtn.addEventListener("click", function () {
          setK(kFill());
          draw();
        });

        function onResize() {
          var rel = k / kMin;
          layout();
          setK(kMin * rel);
          draw();
        }
        window.addEventListener("resize", onResize);

        function finish(result) {
          window.removeEventListener("resize", onResize);
          dlg.close();
          dlg.remove();
          resolve(result);
        }
        cancelBtn.addEventListener("click", function () { finish(null); });
        dlg.addEventListener("cancel", function (e) { e.preventDefault(); finish(null); });
        okBtn.addEventListener("click", function () {
          okBtn.disabled = true;
          okBtn.textContent = "Saving…";
          // Same centre and zoom for both: phones show the same width, a bit more above and below
          Promise.all([
            renderCover(bmp, cx, cy, FW / k, FH / k, OUT_WIDE),
            renderCover(bmp, cx, cy, FW / k, PH / k, OUT_PHONE)
          ]).then(function (out) {
            finish({ wide: out[0], phone: out[1] });
          });
        });

        dlg.showModal();
        layout();
        setK(kFill());
        draw();
      });
    }, function () {
      alert("This photo can't be edited in this browser (for example an iPhone HEIC photo). Try another photo or use Chrome.");
      return null;
    });
  }

  // Upload the two slider images; resolves { cover_wide, cover_phone } (public URLs)
  function uploadCover(listingId, res) {
    var stamp = Date.now().toString(36);
    return Promise.all([["wide", res.wide], ["phone", res.phone]].map(function (p) {
      var path = listingId + "/cover-" + p[0] + ".jpg";
      return sb.storage.from(MEDIA_BUCKET).upload(path, p[1], { upsert: true, contentType: "image/jpeg" }).then(function (u) {
        if (u.error) throw u.error;
        return publicUrl(path, stamp);
      });
    })).then(function (urls) {
      return { cover_wide: urls[0], cover_phone: urls[1] };
    });
  }

  // Download a published photo (public URL in listing-media) as a Blob
  function downloadListingPhoto(url) {
    var m = String(url).split("?")[0].match(/\/listing-media\/(.+)$/);
    if (m) {
      return sb.storage.from(MEDIA_BUCKET).download(decodeURIComponent(m[1])).then(function (d) {
        if (d.error) throw d.error;
        return d.data;
      });
    }
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.blob();
    });
  }

  /* ------------------------------------------------------------------ */
  /* Published cars                                                       */
  /* ------------------------------------------------------------------ */

  function loadLive() {
    body.replaceChildren(note("Loading published cars…"));
    Promise.all([
      sb.from("auctions")
        .select("id,title,ends_at,listed,featured,urgent,featured_fee,urgent_fee,no_reserve,starting_bid,photos,cover_wide")
        .not("submission_id", "is", null)
        .order("ends_at", { ascending: true }),
      sb.from("auction_stats").select("auction_id,bid_count,top_bid,comment_count"),
      sb.from("feature_requests").select("id,auction_id,user_id,created_at").eq("status", "pending")
    ])
      .then(function (res) {
        if (res[0].error) throw res[0].error;
        var stats = {};
        (res[1].data || []).forEach(function (r) { stats[r.auction_id] = r; });
        var requests = {};
        (res[2].data || []).forEach(function (r) { requests[r.auction_id] = r; });
        var cars = res[0].data || [];
        if (!cars.length) {
          body.replaceChildren(note("No cars published yet. Open a submission and click \"Publish to website\"."));
          return;
        }
        var waiting = Object.keys(requests).length;
        body.replaceChildren(
          note("Cars published from this page. Hidden cars keep their bids and comments – you can show them again any time. " +
            "Fees are deducted from the sale amount after each auction ends."),
          waiting ? h("p", { class: "ad-alert", text: waiting + " seller" + (waiting > 1 ? "s have" : " has") + " asked for their listing to be featured – see below." }) : null,
          h("div", { class: "ad-list" }, cars.map(function (a) { return liveRow(a, stats[a.id] || {}, requests[a.id]); }))
        );
      })
      .catch(function (e) {
        body.replaceChildren(errorNote(e, "Couldn't load the published cars."));
      });
  }

  function feesText(a) {
    var parts = [];
    var total = 0;
    if (a.featured_fee) { parts.push("featured " + B.money(a.featured_fee)); total += Number(a.featured_fee); }
    if (a.urgent_fee) { parts.push("urgent " + B.money(a.urgent_fee)); total += Number(a.urgent_fee); }
    return parts.length ? "Fees to deduct after the sale: " + B.money(total) + " (" + parts.join(" + ") + ")" : "No extra fees";
  }

  function liveRow(a, st, request) {
    var ended = B.timeLeft(a.ends_at).ended;
    var state = !a.listed ? "Hidden" : ended ? "Ended" : "Live";
    var top = st.top_bid != null ? "Top bid " + B.money(st.top_bid) : (a.no_reserve ? "No Reserve" : "Starts at " + B.money(a.starting_bid));
    var tags = [a.urgent ? "Urgent" : null, a.featured ? "Featured" : null].filter(Boolean);
    var el = h("article", { class: "sf-card ad-live" + (request ? " has-request" : "") }, [
      a.photos && a.photos[0] ? h("img", { class: "ad-live-img", src: a.photos[0], alt: "", loading: "lazy" }) : h("span", { class: "ad-live-img ad-thumb is-missing" }),
      h("div", { class: "ad-live-main" }, [
        h("a", { class: "ad-sub-title", href: "vehicle.html?id=" + encodeURIComponent(a.id), target: "_blank", rel: "noopener", text: a.title }),
        h("span", { class: "ad-sub-meta", text: [
          (ended ? "Ended " : "Ends ") + new Date(a.ends_at).toLocaleString(),
          top,
          (st.bid_count || 0) + " bids",
          (st.comment_count || 0) + " comments"
        ].join(" · ") }),
        h("span", { class: "ad-sub-meta ad-fees", text: (tags.length ? tags.join(" · ") + " · " : "") + feesText(a) })
      ]),
      h("span", { class: "ad-status is-" + state.toLowerCase(), text: state })
    ]);
    var actions = h("div", { class: "ad-actions ad-live-actions" });
    if (request) {
      actions.append(h("span", { class: "ad-request", text: "The seller asked for this listing to be featured (" + ago(request.created_at) + ")." }));
      actions.append(requestButton(a, request, true), requestButton(a, request, false));
    } else {
      actions.append(featureButton(a));
    }
    actions.append(addPhotosButton(a));
    if (a.photos && a.photos[0]) actions.append(coverButton(a));
    actions.append(listedButton(a));
    el.append(actions);
    return el;
  }

  function saveAuction(a, change, b) {
    b.disabled = true;
    return sb.from("auctions").update(change).eq("id", a.id).then(function (res) {
      if (res.error) throw res.error;
    }).catch(function (e) {
      b.disabled = false;
      alert(DB.message(e, "Couldn't save the change."));
      throw { shown: true };
    });
  }

  // Featuring adds the featured fee (deducted after the sale); unfeaturing removes it
  function featureButton(a) {
    var b = h("button", { type: "button", class: "sf-btn-secondary ad-btn", text: a.featured ? "Unfeature" : "Feature (" + B.money(B.FEES.featured) + " fee)" });
    b.addEventListener("click", function () {
      var on = !a.featured;
      saveAuction(a, { featured: on, featured_fee: on ? B.FEES.featured : null }, b).then(loadLive, function () {});
    });
    return b;
  }

  // Upload more photos to a published car; they're added after its current photos
  function addPhotosButton(a) {
    return uploadPhotosButton(a, function (urls) {
      // Read the current list again so nothing added meanwhile is lost
      return sb.from("auctions").select("photos").eq("id", a.id).single().then(function (res) {
        if (res.error) throw res.error;
        var photos = asList(res.data.photos).concat(urls);
        return sb.from("auctions").update({ photos: photos }).eq("id", a.id).then(function (r) {
          if (r.error) throw r.error;
        });
      });
    }, loadLive);
  }

  function asList(x) {
    if (Array.isArray(x)) return x;
    if (typeof x === "string") { try { var p = JSON.parse(x); return Array.isArray(p) ? p : []; } catch (e) { return []; } }
    return [];
  }

  // Picks photos, uploads them to listing-media/<car id>/, then calls save(urls)
  function uploadPhotosButton(a, save, after) {
    var label = "Add photos";
    var b = h("button", { type: "button", class: "sf-btn-secondary ad-btn", text: label });
    var input = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp", multiple: true, hidden: true });
    b.addEventListener("click", function () { input.click(); });
    input.addEventListener("change", function () {
      var files = [].slice.call(input.files || []);
      input.value = "";
      if (!files.length) return;
      var bad = files.filter(function (f) { return !/^image\/(jpeg|png|webp)$/.test(f.type); });
      if (bad.length) {
        alert("Only JPG, PNG or WEBP photos can be added (not: " + bad.map(function (f) { return f.name; }).join(", ") + ").");
        return;
      }
      b.disabled = true;
      var stamp = Date.now().toString(36);
      var urls = [];
      var chain = Promise.resolve();
      files.forEach(function (file, i) {
        chain = chain.then(function () {
          b.textContent = "Uploading " + (i + 1) + " of " + files.length + "…";
          return DB.shrinkPhoto(file).then(function (blob) {
            var type = blob.type || file.type;
            var ext = { "image/png": "png", "image/webp": "webp" }[type] || "jpg";
            var path = a.id + "/extra-" + stamp + "-" + pad(i + 1) + "." + ext;
            return sb.storage.from(MEDIA_BUCKET).upload(path, blob, { upsert: true, contentType: type }).then(function (u) {
              if (u.error) throw u.error;
              urls.push(publicUrl(path, stamp));
            });
          });
        });
      });
      chain
        .then(function () {
          b.textContent = "Saving…";
          return save(urls);
        })
        .then(function () {
          alert(files.length + " photo" + (files.length > 1 ? "s" : "") + " added to \"" + a.title + "\".");
          after();
        })
        .catch(function (e) {
          var stage = b.textContent; // "Uploading 2 of 5…" or "Saving…"
          b.disabled = false;
          b.textContent = label;
          var detail = e && (e.message || e.error_description || e.error || e.details || (typeof e === "string" ? e : ""));
          alert(DB.message(e, "Couldn't add the photos.") +
            (detail ? "\n\nDetails: " + detail + (e.code ? " (" + e.code + ")" : "") + (e.hint ? "\nHint: " + e.hint : "") : "") +
            "\n\nStep: " + stage);
        });
    });
    return b;
  }

  /* ------------------------------------------------------------------ */
  /* Built-in cars (the ones written in vehicles.js)                      */
  /* Adding photos saves the car in the database (listed = true), which   */
  /* then replaces its vehicles.js entry on the website. Its photo paths   */
  /* in vehicles.js that don't load (missing files) are dropped.          */
  /* ------------------------------------------------------------------ */

  function loadBuiltin() {
    body.replaceChildren(note("Loading built-in cars…"));
    if (!BUILTIN.length) return body.replaceChildren(note("There are no built-in cars in vehicles.js."));
    sb.from("auctions").select("id,listed,photos").in("id", BUILTIN.map(function (v) { return v.id; }))
      .then(function (res) {
        if (res.error) throw res.error;
        var rows = {};
        (res.data || []).forEach(function (r) { rows[r.id] = r; });
        if (tab !== "builtin") return;
        body.replaceChildren(
          note("Cars written in vehicles.js. Adding photos here saves the car in the database, and from then on the website shows the database copy " +
            "(photos that are missing from the public/vehicles folder are left out). Bids and comments are kept."),
          h("div", { class: "ad-list" }, BUILTIN.map(function (v) { return builtinRow(v, rows[v.id]); }))
        );
      })
      .catch(function (e) {
        body.replaceChildren(errorNote(e, "Couldn't load the built-in cars."));
      });
  }

  function builtinRow(v, row) {
    var inDb = !!(row && row.listed);
    var photos = inDb ? asList(row.photos) : (v.photos || []);
    var img = h("span", { class: "ad-live-img ad-thumb is-missing" });
    var meta = h("span", { class: "ad-sub-meta", text: "Checking photos…" });
    workingPhotos(photos).then(function (ok) {
      meta.textContent = ok.length + " of " + photos.length + " photos load" + (inDb ? " · saved in the database" : " · from vehicles.js");
      if (ok[0]) img.replaceWith(h("img", { class: "ad-live-img", src: ok[0], alt: "", loading: "lazy" }));
    });
    var actions = h("div", { class: "ad-actions ad-live-actions" }, [
      uploadPhotosButton(v, function (urls) { return saveBuiltinPhotos(v, urls); }, loadBuiltin)
    ]);
    return h("article", { class: "sf-card ad-live" }, [
      img,
      h("div", { class: "ad-live-main" }, [
        h("a", { class: "ad-sub-title", href: "vehicle.html?id=" + encodeURIComponent(v.id), target: "_blank", rel: "noopener", text: v.title }),
        meta
      ]),
      actions
    ]);
  }

  // Resolves with the photos (in order) that actually load
  function workingPhotos(list) {
    return Promise.all(list.map(function (src) {
      return new Promise(function (resolve) {
        var im = new Image();
        var t = setTimeout(function () { resolve(false); }, 10000);
        im.onload = function () { clearTimeout(t); resolve(true); };
        im.onerror = function () { clearTimeout(t); resolve(false); };
        im.src = src;
      });
    })).then(function (ok) {
      return list.filter(function (src, i) { return ok[i]; });
    });
  }

  function saveBuiltinPhotos(v, urls) {
    return sb.from("auctions").select("*").eq("id", v.id).maybeSingle().then(function (res) {
      if (res.error) throw res.error;
      var row = res.data;
      // Already saved here before: just add to its photos
      if (row && row.listed) {
        return sb.from("auctions").update({ photos: asList(row.photos).concat(urls) }).eq("id", v.id).then(function (r) {
          if (r.error) throw r.error;
        });
      }
      return workingPhotos(v.photos || []).then(function (ok) {
        var data = {
          id: v.id,
          title: v.title,
          subtitle: v.subtitle || null,
          location: v.location || null,
          featured: !!v.featured,
          ends_at: v.endsAt,
          seller: v.seller || null,
          photos: ok.concat(urls),
          videos: v.videos || [],
          details: v.details || [],
          facts: v.facts || [],
          listed: true
        };
        // The database's starting bid / reserve win if the car is already there
        if (!row) {
          data.starting_bid = Number(v.currentBid) || 0;
          data.no_reserve = !!v.noReserve;
        }
        return sb.from("auctions").upsert(data, { onConflict: "id" }).then(function (r) {
          if (r.error) throw r.error;
        });
      });
    });
  }

  // Re-crop the cover photo for the home page slider
  function coverButton(a) {
    var label = a.cover_wide ? "Adjust slider photo ✓" : "Adjust slider photo";
    var b = h("button", { type: "button", class: "sf-btn-secondary ad-btn", text: label, title: a.cover_wide ? "Already adjusted – click to change it" : "" });
    b.addEventListener("click", function () {
      b.disabled = true;
      b.textContent = "Opening…";
      downloadListingPhoto(a.photos[0])
        .then(function (blob) { return editCover(blob, a.title); })
        .then(function (res) {
          if (!res) return false;
          b.textContent = "Saving…";
          return uploadCover(a.id, res).then(function (urls) {
            return sb.from("auctions").update(urls).eq("id", a.id).then(function (r) {
              if (r.error) throw r.error;
              return true;
            });
          });
        })
        .then(function (saved) {
          if (saved) loadLive();
          else {
            b.disabled = false;
            b.textContent = label;
          }
        })
        .catch(function (e) {
          b.disabled = false;
          b.textContent = label;
          alert(DB.message(e, "Couldn't save the slider photo."));
        });
    });
    return b;
  }

  function listedButton(a) {
    var b = h("button", { type: "button", class: "sf-btn-secondary ad-btn", text: a.listed ? "Hide from website" : "Show on website" });
    b.addEventListener("click", function () {
      if (a.listed && !confirm("Hide \"" + a.title + "\" from the website?")) return;
      saveAuction(a, { listed: !a.listed }, b).then(loadLive, function () {});
    });
    return b;
  }

  // Approve: feature the car (fee added) – or decline the seller's request
  function requestButton(a, request, approve) {
    var b = h("button", { type: "button", class: approve ? "sf-submit" : "sf-btn-secondary ad-btn", text: approve ? "Approve – feature it" : "Decline" });
    b.addEventListener("click", function () {
      b.disabled = true;
      var step = approve
        ? saveAuction(a, { featured: true, featured_fee: B.FEES.featured }, b)
        : Promise.resolve();
      step
        .then(function () {
          return sb.from("feature_requests").update({ status: approve ? "approved" : "declined" }).eq("id", request.id);
        })
        .then(function (res) {
          if (res && res.error) throw res.error;
          loadLive();
        })
        .catch(function (e) {
          b.disabled = false;
          if (!(e && e.shown)) alert(DB.message(e, "Couldn't save the change."));
        });
    });
    return b;
  }

  /* ------------------------------------------------------------------ */
  /* Helpers                                                              */
  /* ------------------------------------------------------------------ */

  function ago(iso) {
    var t = new Date(iso).getTime();
    if (!t) return "";
    var s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 60) return "just now";
    if (s < 3600) return Math.floor(s / 60) + "m ago";
    if (s < 86400) return Math.floor(s / 3600) + "h ago";
    if (s < 604800) return Math.floor(s / 86400) + "d ago";
    return new Date(t).toLocaleDateString();
  }
})();
