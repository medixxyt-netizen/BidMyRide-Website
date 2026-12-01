/* BidMyRide – "Sell Your Car" form (sell.html).
   - Business / Individual switch shows a different set of questions
   - Year dropdown 1900–2100
   - VIN "Check" validates the VIN and looks it up in the free NHTSA vPIC
     database (https://vpic.nhtsa.dot.gov/api/) to fill in year/make/model etc.
   - "Has the car been modified?" Yes reveals a details box
   - "Reserve or No Reserve?" Reserve reveals a starting price box
   - Photo uploader: click or drag & drop, previews, remove, choose cover photo
   - Optional video uploader (max 3 × 50 MB) and a box for YouTube / Drive links
   - Inline validation with clear error messages

   Submissions are saved to Supabase via db.js (demo mode without keys). */
(function () {
  "use strict";

  var form = document.getElementById("sell-form");
  if (!form) return;

  var doneBox = document.querySelector(".sf-done");
  var formError = form.querySelector(".sf-form-error");
  var submitBtn = form.querySelector(".sf-submit");

  var MIN_PHOTOS = 3;
  var MAX_PHOTOS = 30;
  var MAX_PHOTO_BYTES = 15 * 1024 * 1024;
  // Videos are optional. 50 MB is the largest file Supabase's free plan accepts.
  var MAX_VIDEOS = 3;
  var MAX_VIDEO_BYTES = 50 * 1024 * 1024;
  var videos = []; // { file, url, id }
  // Urgent auctions: the seller picks when bidding closes, within these limits
  var URGENT_MIN_HOURS = 12; // time for us to check and publish the listing
  var URGENT_MAX_DAYS = 30;

  var submitted = false; // after the first submit attempt, validate as you type
  var dirty = false;
  var photos = []; // { file, url, id }
  var photoSeq = 0;

  function h(tag, props, text) {
    var el = document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) {
      if (k === "class") el.className = props[k];
      else el.setAttribute(k, props[k]);
    });
    if (text != null) el.textContent = text;
    return el;
  }

  /* ---------------- Year dropdown: 1900 → 2100 ---------------- */
  var yearSel = form.elements.year;
  for (var y = 1900; y <= 2100; y++) yearSel.add(new Option(String(y), String(y)));

  /* ---------------- Validation rules ---------------- */
  var NAME_RE = /^[\p{L}][\p{L} .'\-]*$/u;

  function digitsOf(s) {
    return s.replace(/\D/g, "");
  }

  function required(msg) {
    return function (v) {
      return v ? "" : msg;
    };
  }

  function personName(emptyMsg) {
    return function (v) {
      if (!v) return emptyMsg;
      if (v.length < 2) return "Please enter the full name.";
      if (!NAME_RE.test(v)) return "Names can only contain letters, spaces, dots, apostrophes and hyphens.";
      return "";
    };
  }

  function phone(v) {
    if (!v) return "Please enter a contact number.";
    var d = digitsOf(v);
    if (!/^\+?[\d\s()\-]+$/.test(v) || d.length < 7 || d.length > 15) {
      return "Enter a valid phone number, e.g. +94 77 123 4567.";
    }
    return "";
  }

  function emailRule(v) {
    if (!v) return "Please enter an email address.";
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? "" : "Enter a valid email address, e.g. name@example.com.";
  }

  // VIN / chassis number: any length from 5 to 30, letters, numbers and dashes.
  // Standard VINs have 17 characters, but older and imported cars (e.g. Japanese
  // chassis numbers like JZA80-1234567) can be shorter or longer and use dashes.
  var VIN_MIN = 5;
  var VIN_MAX = 30;

  // While typing: capitals, drop spaces and other symbols, keep dashes
  function normVin(s) {
    return s.toUpperCase().replace(/[^A-Z0-9-]/g, "");
  }

  // Final form: also tidy up repeated dashes and dashes at the start/end
  function finalVin(s) {
    return normVin(s).replace(/-{2,}/g, "-").replace(/^-+|-+$/g, "");
  }

  function vinRule(v) {
    v = finalVin(v);
    if (!v) return "Please enter the VIN or chassis number.";
    if (v.length < VIN_MIN) return "That looks too short – please enter at least " + VIN_MIN + " characters.";
    if (v.length > VIN_MAX) return "That looks too long – please use at most " + VIN_MAX + " characters.";
    if (!/[0-9]/.test(v)) return "A VIN or chassis number always contains numbers – please check it.";
    return "";
  }

  var RULES = {
    // Individual
    fullName: personName("Please enter your full name."),
    contactNumber: phone,
    email: emailRule,
    tin: function (v) {
      if (!v) return "Please enter your TIN number.";
      return /^[A-Za-z0-9][A-Za-z0-9 \-]{3,19}$/.test(v) ? "" : "Enter a valid TIN (letters and numbers only).";
    },
    // Business
    businessName: function (v) {
      if (!v) return "Please enter the business name.";
      return v.length < 2 ? "Business name looks too short." : "";
    },
    businessRegNumber: function (v) {
      if (!v) return "Please enter the business registration number.";
      return /^[A-Za-z0-9][A-Za-z0-9 \/.\-]{2,29}$/.test(v) ? "" : "Enter a valid registration number, e.g. PV 12345.";
    },
    ownerName: personName("Please enter the owner's name."),
    businessContactNumber: phone,
    businessEmail: emailRule,
    // Car
    vin: vinRule,
    year: required("Please select the year."),
    make: required("Please enter the make."),
    model: required("Please enter the model."),
    bodyStyle: required("Please select a body style."),
    engineCc: function (v) {
      if (!v) return "Please enter the engine capacity (0 for electric).";
      var n = v.replace(/[,\s]/g, "").replace(/cc$/i, "");
      if (/^\d{1,2}(\.\d+)?l?$/i.test(n) && /\.|l$/i.test(n)) {
        return "Please enter it in cc, not litres – " + n.replace(/l$/i, "") + " litres is about " + Math.round(parseFloat(n) * 1000).toLocaleString("en-US") + " cc.";
      }
      if (!/^\d+$/.test(n)) return "Use numbers only, e.g. 1998.";
      n = Number(n);
      if (n !== 0 && (n < 50 || n > 10000)) return "Enter the size in cc, e.g. 1998 (a 2.0 litre engine is about 2,000 cc).";
      return "";
    },
    transmission: required("Please select the transmission."),
    mileage: function (v) {
      if (!v) return "Please enter the mileage.";
      var n = v.replace(/[,\s]/g, "");
      if (!/^\d+$/.test(n)) return "Use numbers only, e.g. 85000.";
      return Number(n) > 2000000 ? "That mileage looks too high – please check it." : "";
    },
    modified: required("Please choose Yes or No."),
    modifications: function (v) {
      if (!v) return "Please explain what has been modified.";
      return v.length < 10 ? "Please add a little more detail (at least 10 characters)." : "";
    },
    location: function (v) {
      if (!v) return "Please tell us where the car is located.";
      return v.length < 2 ? "Location looks too short." : "";
    },
    reserve: required("Please choose Reserve or No Reserve."),
    reservePrice: function (v) {
      if (!v) return "Please enter your starting price.";
      var n = v.replace(/[$,\s]/g, "");
      if (!/^\d+$/.test(n)) return "Use numbers only, e.g. 15000.";
      if (Number(n) < 100) return "The starting price must be at least $100.";
      return Number(n) > 100000000 ? "That price looks too high – please check it." : "";
    },
    photos: function () {
      if (photos.length === 0) return "Please upload at least " + MIN_PHOTOS + " photos.";
      var need = MIN_PHOTOS - photos.length;
      return need > 0 ? "Please add " + need + " more photo" + (need > 1 ? "s" : "") + " (at least " + MIN_PHOTOS + " needed)." : "";
    },
    videos: function () {
      return ""; // optional
    },
    videoLinks: function (v) {
      if (!v) return "";
      var bad = v.split(/\s+/).filter(Boolean).filter(function (l) { return !/^https?:\/\/\S+\.\S+/i.test(l); });
      return bad.length ? "Each link should start with https:// – check: " + bad[0].slice(0, 40) : "";
    },
    // Listing options
    featured: required("Please choose Yes or No."),
    urgent: required("Please choose Yes or No."),
    urgentEnds: function (v) {
      if (!v) return "Please choose when your auction should end.";
      var t = new Date(v).getTime();
      if (isNaN(t)) return "Please choose a valid date and time.";
      if (t < Date.now() + URGENT_MIN_HOURS * 3600e3) return "Please choose a time at least " + URGENT_MIN_HOURS + " hours from now.";
      if (t > Date.now() + URGENT_MAX_DAYS * 864e5) return "Please choose a time within the next " + URGENT_MAX_DAYS + " days.";
      return "";
    },
  };

  /* ---------------- Field registry: error slot + aria wiring ---------------- */
  var fields = {};
  var photoInput = document.getElementById("sf-photos");
  var videoInput = document.getElementById("sf-videos");
  var hintSeq = 0;

  function register(name, controls) {
    var box = controls[0].closest(".sf-field");
    var anchor = controls[0];
    while (anchor.parentElement !== box) anchor = anchor.parentElement;
    if (anchor.tagName === "INPUT" && anchor.type === "file") anchor = box.querySelector(".sf-drop");

    var err = h("p", { class: "sf-error", id: "sf-err-" + name });
    anchor.after(err);

    var ids = [];
    box.querySelectorAll(".sf-hint").forEach(function (hint) {
      if (!hint.id) hint.id = "sf-hint-" + ++hintSeq;
      ids.push(hint.id);
    });
    ids.push(err.id);
    controls.forEach(function (c) {
      c.setAttribute("aria-describedby", ids.join(" "));
    });

    fields[name] = { box: box, controls: controls, err: err, anchor: anchor };
  }

  Object.keys(RULES).forEach(function (name) {
    if (name === "photos") return register(name, [photoInput]);
    if (name === "videos") return register(name, [videoInput]);
    var controls = [].slice.call(form.querySelectorAll('[name="' + name + '"]'));
    if (controls.length) register(name, controls);
  });

  function isActive(name) {
    return !fields[name].box.closest("[hidden]");
  }

  function valueOf(name) {
    if (name === "photos" || name === "videos") return "";
    var el = form.elements[name];
    return String(el.value || "").trim();
  }

  function showError(name, msg) {
    var f = fields[name];
    f.err.textContent = msg;
    var bad = msg ? "true" : null;
    f.controls.forEach(function (c) {
      if (c.type === "radio" || c.type === "file") return;
      if (bad) c.setAttribute("aria-invalid", bad);
      else c.removeAttribute("aria-invalid");
    });
    if (f.anchor.classList.contains("sf-choice") || f.anchor.classList.contains("sf-drop")) {
      f.anchor.classList.toggle("is-invalid", !!msg);
    }
  }

  function validate(name) {
    if (!fields[name]) return true;
    if (!isActive(name)) {
      showError(name, "");
      return true;
    }
    var msg = RULES[name](valueOf(name));
    showError(name, msg);
    return !msg;
  }

  function validateAll() {
    var first = null;
    Object.keys(fields).forEach(function (name) {
      if (!validate(name) && !first) first = name;
    });
    return first;
  }

  function hasError(name) {
    return fields[name] && fields[name].err.textContent !== "";
  }

  function focusField(name) {
    var f = fields[name];
    var target = f.controls[0];
    f.box.scrollIntoView({ behavior: "smooth", block: "center" });
    try {
      target.focus({ preventScroll: true });
    } catch (e) {
      target.focus();
    }
  }

  // Validate as you go: on blur once something is typed, and live while a field shows an error.
  form.addEventListener("focusout", function (e) {
    var name = e.target.name || (e.target === photoInput ? "photos" : "");
    if (!fields[name] || e.target.type === "radio") return;
    if (valueOf(name) || submitted) validate(name);
  });

  function onEdit(e) {
    var t = e.target;
    if (t === photoInput || t === videoInput) return;
    dirty = true;
    if (t.dataset && t.dataset.autofill) delete t.dataset.autofill;
    if (fields[t.name] && (submitted || hasError(t.name) || t.type === "radio" || t.tagName === "SELECT")) {
      validate(t.name);
    }
    if (submitted && !anyErrorShown()) formError.textContent = "";
  }
  form.addEventListener("input", onEdit);
  form.addEventListener("change", onEdit);

  function anyErrorShown() {
    return Object.keys(fields).some(function (n) {
      return hasError(n);
    });
  }

  /* ---------------- Business / Individual ---------------- */
  var groups = {
    individual: form.querySelector('[data-seller="individual"]'),
    business: form.querySelector('[data-seller="business"]'),
  };
  // Carry over what was already typed when switching.
  var SHARED = [
    ["fullName", "ownerName"],
    ["contactNumber", "businessContactNumber"],
    ["email", "businessEmail"],
  ];

  function updateSeller() {
    var type = form.elements.sellerType.value || "individual";
    groups.individual.hidden = type !== "individual";
    groups.business.hidden = type !== "business";
    SHARED.forEach(function (pair) {
      var from = form.elements[type === "business" ? pair[0] : pair[1]];
      var to = form.elements[type === "business" ? pair[1] : pair[0]];
      if (!to.value && from.value) to.value = from.value;
    });
    Object.keys(fields).forEach(function (n) {
      if (!isActive(n)) showError(n, "");
      else if (submitted) validate(n);
    });
  }

  form.querySelectorAll('[name="sellerType"]').forEach(function (r) {
    r.addEventListener("change", updateSeller);
  });

  /* ---------------- Modified? Yes → details box ---------------- */
  var modsBox = form.querySelector('[data-show-if="modified"]');

  function updateModified() {
    modsBox.hidden = form.elements.modified.value !== "yes";
    if (modsBox.hidden) showError("modifications", "");
  }

  form.querySelectorAll('[name="modified"]').forEach(function (r) {
    r.addEventListener("change", updateModified);
  });

  /* ---------------- Listing options: fees + urgent end time ---------------- */
  var FEES = (window.BMR && window.BMR.FEES) || { featured: 50, urgent: 30 };
  form.querySelectorAll("[data-fee]").forEach(function (el) {
    var n = FEES[el.getAttribute("data-fee")];
    el.textContent = window.BMR ? window.BMR.money(n) : "$" + n;
  });

  var urgentBox = form.querySelector('[data-show-if="urgent"]');
  var urgentEnds = form.elements.urgentEnds;

  function localInput(d) {
    var p = function (n) { return String(n).padStart(2, "0"); };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T" + p(d.getHours()) + ":" + p(d.getMinutes());
  }

  function updateUrgent() {
    urgentBox.hidden = form.elements.urgent.value !== "yes";
    urgentEnds.min = localInput(new Date(Date.now() + URGENT_MIN_HOURS * 3600e3));
    urgentEnds.max = localInput(new Date(Date.now() + URGENT_MAX_DAYS * 864e5));
    if (urgentBox.hidden) {
      showError("urgentEnds", "");
    } else if (!urgentEnds.value) {
      // Suggest tomorrow at 8 pm (or later if that's too soon)
      var d = new Date(Date.now() + 864e5);
      d.setHours(20, 0, 0, 0);
      if (d.getTime() < Date.now() + URGENT_MIN_HOURS * 3600e3) d = new Date(d.getTime() + 864e5);
      urgentEnds.value = localInput(d);
    }
  }

  form.querySelectorAll('[name="urgent"]').forEach(function (r) {
    r.addEventListener("change", updateUrgent);
  });

  /* ---------------- Reserve → starting price box ---------------- */
  var reserveBox = form.querySelector('[data-show-if="reserve"]');

  function updateReserve() {
    reserveBox.hidden = form.elements.reserve.value !== "yes";
    if (reserveBox.hidden) showError("reservePrice", "");
  }

  form.querySelectorAll('[name="reserve"]').forEach(function (r) {
    r.addEventListener("change", updateReserve);
  });

  /* ---------------- Mileage / price: show with thousands separators ---------------- */
  [form.elements.mileage, form.elements.reservePrice, form.elements.engineCc].forEach(function (input) {
    input.addEventListener("blur", function () {
      var n = input.value.replace(/[$,\s]/g, "").replace(/(cc|km)$/i, "");
      if (/^\d+$/.test(n)) input.value = Number(n).toLocaleString("en-US");
    });
  });

  /* ---------------- VIN + Check ---------------- */
  var vinInput = form.elements.vin;
  var checkBtn = form.querySelector(".sf-btn-check");
  var vinStatus = form.querySelector(".sf-vin-status");

  function setVinStatus(kind, msg) {
    vinStatus.className = "sf-vin-status" + (kind ? " is-" + kind : "");
    vinStatus.textContent = msg;
  }

  vinInput.addEventListener("input", function () {
    var pos = vinInput.selectionStart;
    var before = vinInput.value;
    var clean = normVin(before);
    if (clean !== before) {
      vinInput.value = clean;
      var removed = before.slice(0, pos).length - normVin(before.slice(0, pos)).length;
      vinInput.setSelectionRange(pos - removed, pos - removed);
    }
    setVinStatus("", "");
  });

  vinInput.addEventListener("keydown", function (e) {
    if (e.key === "Enter") {
      e.preventDefault();
      checkVin();
    }
  });

  checkBtn.addEventListener("click", checkVin);

  var UPPER_MAKES = ["BMW", "GMC", "MG", "AMC", "VW", "BYD"];

  function tidyMake(s) {
    return String(s)
      .trim()
      .split(/(\s|-)/)
      .map(function (w) {
        if (UPPER_MAKES.indexOf(w.toUpperCase()) !== -1) return w.toUpperCase();
        return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
      })
      .join("");
  }

  function mapBody(s) {
    s = String(s || "").toLowerCase();
    if (!s) return "";
    if (/sport utility|suv|crossover/.test(s)) return "SUV";
    if (/pickup/.test(s)) return "Pickup truck";
    if (/van|mpv/.test(s)) return "Van / Minivan";
    if (/convertible|cabriolet|roadster/.test(s)) return "Convertible";
    if (/coupe/.test(s)) return "Coupe";
    if (/hatchback|liftback/.test(s)) return "Hatchback";
    if (/wagon/.test(s)) return "Wagon";
    if (/sedan|saloon/.test(s)) return "Sedan";
    return "Other";
  }

  function mapTransmission(s) {
    s = String(s || "").toLowerCase();
    if (!s) return "";
    if (/dual|dct/.test(s)) return "Dual-clutch";
    if (/cvt|continuously/.test(s)) return "CVT";
    if (/manual|standard/.test(s)) return "Manual";
    if (/auto/.test(s)) return "Automatic";
    return "";
  }

  // Fill a field if it's empty or was filled by an earlier check (never overwrite the user's own typing).
  function autofill(name, value, label, filled) {
    var el = form.elements[name];
    if (!value) return;
    if (el.value && !el.dataset.autofill) return;
    if (el.tagName === "SELECT") {
      var ok = [].some.call(el.options, function (o) {
        return o.value === value;
      });
      if (!ok) return;
    }
    el.value = value;
    el.dataset.autofill = "1";
    filled.push(label);
    if (hasError(name)) validate(name);
  }

  var vinRequest = 0;

  function checkVin() {
    var typed = finalVin(vinInput.value);
    vinInput.value = typed;
    if (!typed) {
      setVinStatus("bad", "Enter the VIN first, then press Check.");
      vinInput.focus();
      return;
    }
    var problem = vinRule(typed);
    if (problem) {
      setVinStatus("bad", problem);
      return;
    }
    // The lookup only knows standard 17-character VINs (dashes ignored)
    var vin = typed.replace(/-/g, "");
    if (vin.length !== 17) {
      setVinStatus("warn", "That's fine – but automatic lookup only works for standard 17-character VINs. Please fill in the details below yourself.");
      return;
    }
    if (/[IOQ]/.test(vin)) {
      setVinStatus("warn", "Standard 17-character VINs never contain the letters I, O or Q – if this is one, check for 1 or 0 instead. Otherwise, just fill in the details below.");
      return;
    }

    var req = ++vinRequest;
    checkBtn.disabled = true;
    checkBtn.textContent = "Checking…";
    setVinStatus("", "Looking up your VIN…");

    var ctrl = "AbortController" in window ? new AbortController() : null;
    var timer = setTimeout(function () {
      if (ctrl) ctrl.abort();
    }, 10000);

    fetch("https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/" + encodeURIComponent(vin) + "?format=json", {
      signal: ctrl ? ctrl.signal : undefined,
    })
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (data) {
        if (req !== vinRequest) return;
        var r = data && data.Results && data.Results[0];
        if (!r || !r.Make) {
          setVinStatus("warn", "We couldn't find this VIN in the vehicle database. Please double-check it, or fill in the details below yourself.");
          return;
        }
        var filled = [];
        autofill("year", r.ModelYear, "Year", filled);
        autofill("make", tidyMake(r.Make), "Make", filled);
        autofill("model", r.Model, "Model", filled);
        autofill("trim", r.Trim, "Trim", filled);
        autofill("bodyStyle", mapBody(r.BodyClass), "Body style", filled);
        autofill("transmission", mapTransmission(r.TransmissionStyle), "Transmission", filled);
        var cc = Math.round(Number(r.DisplacementCC) || Number(r.DisplacementL) * 1000 || 0);
        if (cc >= 50 && cc <= 10000) autofill("engineCc", cc.toLocaleString("en-US"), "Engine capacity", filled);

        var desc = [r.ModelYear, tidyMake(r.Make), r.Model].filter(Boolean).join(" ");
        var msg = "✓ VIN matches a " + desc + "." + (filled.length ? " Filled in: " + filled.join(", ") + "." : "");
        var codes = String(r.ErrorCode || "").split(",").map(function (c) {
          return c.trim();
        });
        if (codes.indexOf("1") !== -1) {
          setVinStatus("warn", msg + " Note: the check digit doesn't add up, so please double-check the VIN.");
        } else {
          setVinStatus("ok", msg);
        }
        if (hasError("vin")) validate("vin");
      })
      .catch(function () {
        if (req !== vinRequest) return;
        setVinStatus("warn", "Your VIN looks valid, but we couldn't reach the vehicle lookup right now. Please fill in the details below yourself.");
      })
      .then(function () {
        clearTimeout(timer);
        if (req !== vinRequest) return;
        checkBtn.disabled = false;
        checkBtn.textContent = "Check";
      });
  }

  /* ---------------- Photos ---------------- */
  var drop = form.querySelector(".sf-drop");
  var photoList = form.querySelector(".sf-photos");
  var photoCount = form.querySelector(".sf-photo-count");

  function sameFile(a, b) {
    return a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;
  }

  function addFiles(list) {
    var problems = [];
    var full = false;
    [].forEach.call(list || [], function (file) {
      if (!/^image\//.test(file.type) && !/\.(heic|heif)$/i.test(file.name)) {
        problems.push(file.name + " isn't an image");
        return;
      }
      if (file.size > MAX_PHOTO_BYTES) {
        problems.push(file.name + " is larger than 15 MB");
        return;
      }
      if (photos.some(function (p) { return sameFile(p.file, file); })) return;
      if (photos.length >= MAX_PHOTOS) {
        full = true;
        return;
      }
      photos.push({ file: file, url: URL.createObjectURL(file), id: ++photoSeq });
    });
    if (list && list.length) dirty = true;
    renderPhotos();

    if (full) problems.push("you can upload up to " + MAX_PHOTOS + " photos");
    if (problems.length) {
      showError("photos", "Skipped: " + problems.join("; ") + ".");
    } else if (submitted || hasError("photos")) {
      validate("photos");
    }
  }

  function removePhoto(id) {
    var i = photos.findIndex(function (p) { return p.id === id; });
    if (i === -1) return;
    URL.revokeObjectURL(photos[i].url);
    photos.splice(i, 1);
    renderPhotos();
    if (submitted || hasError("photos")) validate("photos");
    // Keep keyboard focus somewhere sensible.
    var next = photoList.querySelectorAll(".sf-photo-remove")[Math.min(i, photos.length - 1)];
    (next || photoInput).focus();
  }

  function makeCover(id) {
    var i = photos.findIndex(function (p) { return p.id === id; });
    if (i <= 0) return;
    photos.unshift(photos.splice(i, 1)[0]);
    renderPhotos();
    var first = photoList.querySelector(".sf-photo-remove");
    if (first) first.focus();
  }

  function renderPhotos() {
    photoList.replaceChildren();
    photos.forEach(function (p, i) {
      var li = h("li", { class: "sf-photo" });
      var img = h("img", { src: p.url, alt: "Photo " + (i + 1) + ": " + p.file.name });
      img.addEventListener("error", function () {
        // e.g. HEIC on browsers that can't preview it
        img.replaceWith(h("span", { class: "sf-photo-name" }, p.file.name));
      });
      li.append(img);

      if (i === 0) {
        li.append(h("span", { class: "sf-photo-cover" }, "Cover"));
      } else {
        var cover = h("button", { type: "button", class: "sf-photo-make-cover", "aria-label": "Make photo " + (i + 1) + " the cover photo" }, "Make cover");
        cover.addEventListener("click", function () { makeCover(p.id); });
        li.append(cover);
      }

      var rm = h("button", { type: "button", class: "sf-photo-remove", "aria-label": "Remove photo " + (i + 1) + " (" + p.file.name + ")" }, "×");
      rm.addEventListener("click", function () { removePhoto(p.id); });
      li.append(rm);
      photoList.append(li);
    });

    var n = photos.length;
    if (!n) {
      photoCount.textContent = "";
    } else if (n < MIN_PHOTOS) {
      photoCount.textContent = n + " photo" + (n > 1 ? "s" : "") + " added – add " + (MIN_PHOTOS - n) + " more.";
    } else {
      photoCount.textContent = "✓ " + n + " photos added. The first one is the cover photo.";
    }
    photoCount.classList.toggle("is-ok", n >= MIN_PHOTOS);
  }

  photoInput.addEventListener("change", function () {
    addFiles(photoInput.files);
    photoInput.value = ""; // allow choosing the same file again after removing it
  });

  function hasFiles(e) {
    return e.dataTransfer && [].indexOf.call(e.dataTransfer.types || [], "Files") !== -1;
  }

  ["dragenter", "dragover"].forEach(function (type) {
    drop.addEventListener(type, function (e) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
      drop.classList.add("is-dragover");
    });
  });

  drop.addEventListener("dragleave", function (e) {
    if (!drop.contains(e.relatedTarget)) drop.classList.remove("is-dragover");
  });

  drop.addEventListener("drop", function (e) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    drop.classList.remove("is-dragover");
    addFiles(e.dataTransfer.files);
  });

  /* ---------------- Videos (optional) ---------------- */
  var videoDrop = form.querySelector(".sf-drop-videos");
  var videoList = form.querySelector(".sf-videos");
  var videoCount = form.querySelector(".sf-video-count");
  var videoSeq = 0;

  function isVideo(file) {
    return /^video\//.test(file.type) || /\.(mp4|m4v|mov|webm|3gp)$/i.test(file.name);
  }

  function sizeText(bytes) {
    return bytes >= 1024 * 1024 ? (bytes / 1024 / 1024).toFixed(1) + " MB" : Math.max(1, Math.round(bytes / 1024)) + " KB";
  }

  function addVideos(list) {
    var problems = [];
    var full = false;
    [].forEach.call(list || [], function (file) {
      if (!isVideo(file)) {
        problems.push(file.name + " isn't a video");
        return;
      }
      if (file.size > MAX_VIDEO_BYTES) {
        problems.push(file.name + " is " + sizeText(file.size) + " – the limit is 50 MB, so please trim it or paste a YouTube link below instead");
        return;
      }
      if (videos.some(function (x) { return sameFile(x.file, file); })) return;
      if (videos.length >= MAX_VIDEOS) {
        full = true;
        return;
      }
      videos.push({ file: file, url: URL.createObjectURL(file), id: ++videoSeq });
    });
    if (list && list.length) dirty = true;
    renderVideos();
    if (full) problems.push("you can upload up to " + MAX_VIDEOS + " videos (paste links below for more)");
    showError("videos", problems.length ? "Skipped: " + problems.join("; ") + "." : "");
  }

  function removeVideo(id) {
    var i = videos.findIndex(function (x) { return x.id === id; });
    if (i === -1) return;
    URL.revokeObjectURL(videos[i].url);
    videos.splice(i, 1);
    renderVideos();
    showError("videos", "");
    var next = videoList.querySelectorAll(".sf-photo-remove")[Math.min(i, videos.length - 1)];
    (next || videoInput).focus();
  }

  function renderVideos() {
    videoList.replaceChildren();
    videos.forEach(function (x, i) {
      var li = h("li", { class: "sf-photo sf-video" });
      // "#t=0.1" makes browsers show the first frame as a thumbnail
      var vid = h("video", { src: x.url + "#t=0.1", preload: "metadata", muted: "", playsinline: "", "aria-label": "Video " + (i + 1) + ": " + x.file.name });
      var info = h("span", { class: "sf-video-info" }, sizeText(x.file.size));
      vid.addEventListener("loadedmetadata", function () {
        var s = Math.round(vid.duration);
        if (isFinite(s)) info.textContent = Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0") + " · " + sizeText(x.file.size);
      });
      vid.addEventListener("error", function () {
        // e.g. iPhone .mov files some browsers can't preview – it still uploads fine
        vid.replaceWith(h("span", { class: "sf-photo-name" }, x.file.name));
      });
      li.append(vid, info);
      var rm = h("button", { type: "button", class: "sf-photo-remove", "aria-label": "Remove video " + (i + 1) + " (" + x.file.name + ")" }, "×");
      rm.addEventListener("click", function () { removeVideo(x.id); });
      li.append(rm);
      videoList.append(li);
    });
    var n = videos.length;
    videoCount.textContent = n ? "✓ " + n + " video" + (n > 1 ? "s" : "") + " added." : "";
    videoCount.classList.toggle("is-ok", n > 0);
  }

  videoInput.addEventListener("change", function () {
    addVideos(videoInput.files);
    videoInput.value = "";
  });

  ["dragenter", "dragover"].forEach(function (type) {
    videoDrop.addEventListener(type, function (e) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
      videoDrop.classList.add("is-dragover");
    });
  });

  videoDrop.addEventListener("dragleave", function (e) {
    if (!videoDrop.contains(e.relatedTarget)) videoDrop.classList.remove("is-dragover");
  });

  videoDrop.addEventListener("drop", function (e) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    videoDrop.classList.remove("is-dragover");
    addVideos(e.dataTransfer.files);
  });

  // A file dropped just outside the boxes shouldn't open in the browser and lose the form.
  ["dragover", "drop"].forEach(function (type) {
    window.addEventListener(type, function (e) {
      if (hasFiles(e) && !drop.contains(e.target) && !videoDrop.contains(e.target)) e.preventDefault();
    });
  });

  /* ---------------- Submit ---------------- */
  function collect() {
    var data = { sellerType: form.elements.sellerType.value };
    Object.keys(fields).forEach(function (name) {
      if (name === "photos" || name === "videos" || !isActive(name)) return;
      data[name] = valueOf(name);
    });
    // One link per line, tidied up
    data.videoLinks = String(data.videoLinks || "").split(/\s+/).filter(Boolean).join("\n");
    ["trim", "features"].forEach(function (name) {
      data[name] = valueOf(name);
    });
    data.vin = finalVin(data.vin);
    data.mileage = Number(String(data.mileage).replace(/[,\s]/g, ""));
    data.engineCc = Number(String(data.engineCc).replace(/[,\s]/g, "").replace(/cc$/i, ""));
    if (data.reservePrice != null) data.reservePrice = Number(String(data.reservePrice).replace(/[$,\s]/g, ""));
    return data;
  }

  /* Saves to Supabase (db.js): photos → Storage "sell-photos", videos → Storage "sell-videos",
     details → table sell_submissions.
     You can see submissions in Supabase → Table Editor → sell_submissions. */
  function submitListing(data, photoFiles, videoFiles) {
    if (!window.BMRDB) return Promise.reject(new Error("db.js not loaded"));
    return window.BMRDB.submitListing(data, photoFiles, function (p) {
      submitBtn.textContent = p.kind === "save"
        ? "Saving…"
        : "Uploading " + p.kind + " " + p.index + " of " + p.count + (p.kind === "video" ? " (this can take a minute)…" : "…");
    }, videoFiles);
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    submitted = true;
    var firstBad = validateAll();
    if (firstBad) {
      formError.textContent = "Please fix the highlighted fields above.";
      focusField(firstBad);
      return;
    }
    formError.textContent = "";

    var data = collect();
    submitBtn.disabled = true;
    submitBtn.textContent = photos.length ? "Uploading photos 1 of " + photos.length + "…" : "Submitting…";

    submitListing(
      data,
      photos.map(function (p) { return p.file; }),
      videos.map(function (x) { return x.file; })
    )
      .then(function () {
        showDone(data);
      })
      .catch(function (err) {
        formError.textContent = window.BMRDB
          ? window.BMRDB.message(err, "Something went wrong while sending your details. Please try again.")
          : "Something went wrong while sending your details. Please try again.";
      })
      .then(function () {
        submitBtn.disabled = false;
        submitBtn.textContent = "Submit Vehicle";
      });
  });

  // e.g. " You chose a featured listing and an urgent auction ending … – fees of $80 are deducted …"
  function feeSummary(data) {
    var parts = [];
    var total = 0;
    if (data.featured === "yes") { parts.push("a featured listing"); total += FEES.featured; }
    if (data.urgent === "yes") {
      parts.push("an urgent auction ending " + new Date(data.urgentEnds).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }));
      total += FEES.urgent;
    }
    if (!parts.length) return "";
    return " You chose " + parts.join(" and ") + " – " + window.BMR.money(total) +
      " in fees will be deducted from your sale amount after the auction ends.";
  }

  function showDone(data) {
    dirty = false;
    var who = data.sellerType === "business" ? data.ownerName : data.fullName;
    var first = String(who || "").split(" ")[0];
    var car = [data.year, data.make, data.model].filter(Boolean).join(" ");
    var biz = data.sellerType === "business";
    var phoneNo = biz ? data.businessContactNumber : data.contactNumber;
    var mail = biz ? data.businessEmail : data.email;
    doneBox.querySelector(".sf-card-title").textContent = "Thanks, " + first + "! We've got your details.";
    doneBox.querySelector(".sf-done-text").textContent =
      "We've received the details for your " + car + " along with " + photos.length + " photos" +
      (videos.length ? " and " + videos.length + " video" + (videos.length > 1 ? "s" : "") : "") +
      ". Our team will review them and contact you on " + phoneNo + " or at " + mail + " as soon as possible." +
      feeSummary(data);
    form.hidden = true;
    doneBox.hidden = false;
    window.scrollTo({ top: 0, behavior: "smooth" });
    doneBox.focus({ preventScroll: true });
  }

  doneBox.querySelector(".sf-again").addEventListener("click", function () {
    form.reset();
    photos.forEach(function (p) { URL.revokeObjectURL(p.url); });
    photos = [];
    renderPhotos();
    videos.forEach(function (x) { URL.revokeObjectURL(x.url); });
    videos = [];
    renderVideos();
    submitted = false;
    dirty = false;
    Object.keys(fields).forEach(function (n) { showError(n, ""); });
    form.querySelectorAll("[data-autofill]").forEach(function (el) { delete el.dataset.autofill; });
    formError.textContent = "";
    setVinStatus("", "");
    if (window.BMRAuth) prefillEmail(window.BMRAuth.current());
    updateSeller();
    updateModified();
    updateReserve();
    updateUrgent();
    doneBox.hidden = true;
    form.hidden = false;
    window.scrollTo({ top: 0, behavior: "smooth" });
    form.querySelector('[name="sellerType"]:checked').focus({ preventScroll: true });
  });

  // Warn before leaving with a half-filled form (photos would be lost).
  window.addEventListener("beforeunload", function (e) {
    if (!dirty) return;
    e.preventDefault();
    e.returnValue = "";
  });

  /* ---------------- Signed-in? Pre-fill the email ---------------- */
  function prefillEmail(user) {
    if (!user || !user.email) return;
    ["email", "businessEmail"].forEach(function (name) {
      var el = form.elements[name];
      if (!el.value) el.value = user.email;
    });
  }

  if (window.BMRAuth) {
    prefillEmail(window.BMRAuth.current());
    window.BMRAuth.onChange(prefillEmail);
  }

  updateSeller();
  updateModified();
  updateReserve();
  updateUrgent();
})();
