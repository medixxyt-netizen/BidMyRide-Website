/* BidMyRide – Sign Up / Sign In popup and the header account button.

   Uses Supabase Auth when supabase-config.js has keys (see db.js).
   Without keys it runs in demo mode (email accounts in this browser only).

   Other scripts use:
     BMRAuth.current()          -> { uid, name, email, photo } or null
     BMRAuth.onChange(fn)       -> fn(user) whenever someone signs in/out
     BMRAuth.open({ mode, reason, onSignedIn })
     BMRAuth.signOut()
   Load after common.js and db.js. */
(function () {
  "use strict";

  var B = window.BMR;
  var h = B.h;
  var DB = window.BMRDB || {};
  var CONFIGURED = !!DB.configured;
  var PROVIDER_NAMES = { google: "Google", facebook: "Facebook", apple: "Apple" };

  // Brand marks for the sign-in buttons
  var ICONS = {
    google:
      '<svg class="auth-icon" viewBox="0 0 48 48" aria-hidden="true">' +
      '<path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>' +
      '<path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>' +
      '<path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>' +
      '<path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>' +
      "</svg>",
    facebook:
      '<svg class="auth-icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.413c0-3.026 1.792-4.697 4.533-4.697 1.312 0 2.686.236 2.686.236v2.971H15.83c-1.491 0-1.956.931-1.956 1.886v2.264h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073z"/></svg>',
    apple:
      '<svg class="auth-icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"/></svg>'
  };

  var user = null;
  var listeners = [];
  var pending = null; // what to do once signed in (e.g. reopen the bid box)
  var mode = "signup"; // "signup" | "signin"
  var view = "start";
  var email = "";
  var busy = false;

  var backend = CONFIGURED ? supabaseBackend() : demoBackend();
  var dlg = buildDialog();
  document.body.append(dlg);
  initHeader();

  window.BMRAuth = {
    configured: CONFIGURED,
    current: function () { return user; },
    onChange: function (fn) { listeners.push(fn); },
    open: open,
    signOut: function () { return backend.signOut().then(function () { setUser(null); }); }
  };

  backend.init(setUser);

  /* ------------------------------------------------------------------ */
  /* State                                                                */
  /* ------------------------------------------------------------------ */

  function setUser(u) {
    user = u;
    renderHeader();
    listeners.forEach(function (fn) {
      try { fn(user); } catch (e) { console.error(e); }
    });
    if (!busy) afterSignIn();
  }

  /* Signed in: ask for a profile name if missing, then finish what they were doing */
  function afterSignIn() {
    if (!user) return;
    if (view === "newpw" && dlg.open) return; // finishing a password reset
    if (!user.name) {
      if (!dlg.open) dlg.showModal();
      if (view !== "name") show("name"); // don't wipe a name they're typing
      return;
    }
    var next = pending;
    pending = null;
    if (dlg.open && view !== "message") dlg.close();
    if (next) setTimeout(next, 0);
  }

  function open(opts) {
    opts = opts || {};
    if (user && user.name) {
      if (opts.onSignedIn) opts.onSignedIn();
      return;
    }
    pending = opts.onSignedIn || null;
    mode = opts.mode || "signup";
    var reason = dlg.querySelector(".auth-reason");
    reason.textContent = opts.reason || "";
    reason.hidden = !opts.reason;
    if (!dlg.open) dlg.showModal();
    show(user ? "name" : "start");
  }

  /* ------------------------------------------------------------------ */
  /* Popup                                                                */
  /* ------------------------------------------------------------------ */

  function buildDialog() {
    var d = document.createElement("dialog");
    d.className = "auth";
    d.setAttribute("aria-label", "Sign up or sign in");
    // Static markup only – anything user-supplied is set with textContent below.
    d.innerHTML =
      '<button type="button" class="auth-close" data-action="close" aria-label="Close">&times;</button>' +
      '<div class="auth-logo">Bid<span class="logo-accent">M</span>yRide</div>' +
      '<p class="auth-demo" hidden>Demo mode – accounts are saved in this browser only.</p>' +
      '<p class="auth-reason" hidden></p>' +

      '<section data-view="start">' +
      '  <h2 class="auth-title" data-text="start-title">Sign Up</h2>' +
      '  <p class="auth-switch"><span data-text="switch-q">Already Have an Account?</span> ' +
      '    <button type="button" class="auth-textbtn" data-action="toggle-mode" data-text="switch-a">Sign in here</button></p>' +
      '  <div class="auth-social">' +
      '    <button type="button" class="auth-btn auth-google" data-provider="google">' + ICONS.google + '<span>Continue with Google</span></button>' +
      '    <button type="button" class="auth-btn auth-facebook" data-provider="facebook">' + ICONS.facebook + '<span>Continue with Facebook</span></button>' +
      '    <button type="button" class="auth-btn auth-apple" data-provider="apple">' + ICONS.apple + '<span>Continue with Apple</span></button>' +
      '  </div>' +
      '  <div class="auth-or"><span>OR</span></div>' +
      '  <form class="auth-form" data-form="email" novalidate>' +
      '    <label class="auth-label" for="auth-email">Email Address</label>' +
      '    <input class="auth-input" id="auth-email" type="email" autocomplete="email" inputmode="email" required />' +
      '    <button type="submit" class="auth-submit">Next</button>' +
      '  </form>' +
      '</section>' +

      '<section data-view="password" hidden>' +
      '  <h2 class="auth-title" data-text="pw-title">Create your account</h2>' +
      '  <p class="auth-email-line"><span data-text="email"></span> ' +
      '    <button type="button" class="auth-textbtn" data-action="back">Change</button></p>' +
      '  <form class="auth-form" data-form="password" novalidate>' +
      '    <div class="auth-field" data-only="signup">' +
      '      <label class="auth-label" for="auth-name">Profile Name</label>' +
      '      <input class="auth-input" id="auth-name" type="text" maxlength="24" autocomplete="nickname" />' +
      '      <small class="auth-hint">Shown next to your bids and comments.</small>' +
      '    </div>' +
      '    <div class="auth-field">' +
      '      <label class="auth-label" for="auth-password">Password</label>' +
      '      <div class="auth-pw">' +
      '        <input class="auth-input" id="auth-password" type="password" minlength="6" />' +
      '        <button type="button" class="auth-textbtn auth-showpw" data-action="toggle-pw" aria-label="Show password">Show</button>' +
      '      </div>' +
      '      <small class="auth-hint" data-only="signup">At least 6 characters.</small>' +
      '    </div>' +
      '    <button type="button" class="auth-textbtn auth-forgot" data-action="forgot" data-only="signin">Forgot password?</button>' +
      '    <button type="submit" class="auth-submit" data-text="pw-submit">Create Account</button>' +
      '  </form>' +
      '</section>' +

      '<section data-view="name" hidden>' +
      '  <h2 class="auth-title">Choose a profile name</h2>' +
      '  <p class="auth-sub">This is shown next to your bids and comments.</p>' +
      '  <form class="auth-form" data-form="name" novalidate>' +
      '    <label class="auth-label" for="auth-profile-name">Profile Name</label>' +
      '    <input class="auth-input" id="auth-profile-name" type="text" maxlength="24" autocomplete="nickname" />' +
      '    <button type="submit" class="auth-submit">Save</button>' +
      '  </form>' +
      '</section>' +

      '<section data-view="newpw" hidden>' +
      '  <h2 class="auth-title">Set a new password</h2>' +
      '  <p class="auth-sub">Choose a new password for your account.</p>' +
      '  <form class="auth-form" data-form="newpw" novalidate>' +
      '    <label class="auth-label" for="auth-new-password">New Password</label>' +
      '    <input class="auth-input" id="auth-new-password" type="password" minlength="6" autocomplete="new-password" />' +
      '    <small class="auth-hint">At least 6 characters.</small>' +
      '    <button type="submit" class="auth-submit">Save Password</button>' +
      '  </form>' +
      '</section>' +

      '<section data-view="message" hidden>' +
      '  <h2 class="auth-title" data-text="msg-title"></h2>' +
      '  <p class="auth-sub" data-text="msg-body"></p>' +
      '  <div class="auth-form"><button type="button" class="auth-submit" data-action="msg-ok">Back to Sign In</button></div>' +
      '</section>' +

      '<p class="auth-error" role="alert"></p>';

    d.querySelector(".auth-demo").hidden = CONFIGURED;

    d.addEventListener("click", function (e) {
      if (e.target === d) {
        // Only a click outside the panel (on the dark backdrop) closes it
        var r = d.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
        return;
      }
      var a = e.target.closest("[data-action]");
      var p = e.target.closest("[data-provider]");
      if (p) return social(p);
      if (!a) return;
      var act = a.getAttribute("data-action");
      if (act === "close") d.close();
      else if (act === "toggle-mode") { mode = mode === "signup" ? "signin" : "signup"; show("start"); }
      else if (act === "back") show("start");
      else if (act === "forgot") forgot(a);
      else if (act === "msg-ok") {
        if (msgAction === "close") { d.close(); afterSignIn(); }
        else { mode = "signin"; show(email ? "password" : "start"); }
      }
      else if (act === "toggle-pw") {
        var pw = d.querySelector("#auth-password");
        var showing = pw.type === "text";
        pw.type = showing ? "password" : "text";
        a.textContent = showing ? "Show" : "Hide";
        a.setAttribute("aria-label", showing ? "Show password" : "Hide password");
      }
    });

    d.addEventListener("close", function () {
      pending = null;
      setError("");
    });

    d.querySelector('[data-form="email"]').addEventListener("submit", function (e) {
      e.preventDefault();
      var val = d.querySelector("#auth-email").value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) return setError("Enter a valid email address.", "#auth-email");
      email = val;
      show("password");
    });

    d.querySelector('[data-form="password"]').addEventListener("submit", function (e) {
      e.preventDefault();
      var btn = e.target.querySelector(".auth-submit");
      var pw = d.querySelector("#auth-password").value;
      if (mode === "signup") {
        var name = B.cleanName(d.querySelector("#auth-name").value);
        if (!name) return setError("Profile name must be 2–24 letters or numbers.", "#auth-name");
        if (pw.length < 6) return setError("Password must be at least 6 characters.", "#auth-password");
        run(btn, function () {
          return backend.signUp(email, pw, name).then(function (u) {
            if (u) return setUser(u);
            // Email confirmation is switched on in Supabase
            showMessage("Confirm your email",
              "We've sent a link to " + email + ". Click it to finish creating your account, then sign in.", "signin");
          });
        }).then(done);
      } else {
        if (!pw) return setError("Enter your password.", "#auth-password");
        run(btn, function () { return backend.signIn(email, pw).then(setUser); }).then(done);
      }
    });

    d.querySelector('[data-form="name"]').addEventListener("submit", function (e) {
      e.preventDefault();
      var name = B.cleanName(d.querySelector("#auth-profile-name").value);
      if (!name) return setError("Profile name must be 2–24 letters or numbers.", "#auth-profile-name");
      run(e.target.querySelector(".auth-submit"), function () { return backend.setName(name).then(setUser); }).then(done);
    });

    d.querySelector('[data-form="newpw"]').addEventListener("submit", function (e) {
      e.preventDefault();
      var pw = d.querySelector("#auth-new-password").value;
      if (pw.length < 6) return setError("Password must be at least 6 characters.", "#auth-new-password");
      run(e.target.querySelector(".auth-submit"), function () {
        return backend.updatePassword(pw).then(function () {
          showMessage("Password updated", "Your new password is saved and you're signed in.", "close");
        });
      });
    });

    return d;
  }

  /* Info screen with one button: "signin" goes to Sign In, "close" closes the popup */
  var msgAction = "signin";
  function showMessage(title, body, action) {
    msgAction = action || "signin";
    dlg.querySelector('[data-text="msg-title"]').textContent = title;
    dlg.querySelector('[data-text="msg-body"]').textContent = body;
    dlg.querySelector('[data-action="msg-ok"]').textContent = msgAction === "close" ? "Continue" : "Back to Sign In";
    if (!dlg.open) dlg.showModal();
    show("message");
  }

  function openNewPassword() {
    pending = null;
    if (!dlg.open) dlg.showModal();
    dlg.querySelector(".auth-reason").hidden = true;
    show("newpw");
  }

  function done(ok) {
    if (ok) afterSignIn();
  }

  function social(btn) {
    var id = btn.getAttribute("data-provider");
    run(btn, function () {
      return backend.social(id).then(function (u) {
        if (u) setUser(u); // null = redirected away; we pick it up when they come back
      });
    }, PROVIDER_NAMES[id]).then(done);
  }

  function forgot(btn) {
    run(btn, function () {
      return backend.reset(email).then(function () {
        showMessage("Check your email",
          "If an account exists for " + email + ", we've sent a link to reset your password.", "signin");
      });
    });
  }

  /* Run an async action with a busy button and friendly errors. Resolves true on success. */
  function run(btn, fn, providerName) {
    if (busy) return Promise.resolve(false);
    busy = true;
    setError("");
    var buttons = dlg.querySelectorAll("button:not(.auth-close)");
    buttons.forEach(function (b) { b.disabled = true; });
    var label = btn.querySelector("span") || btn;
    var original = label.textContent;
    label.textContent = "Please wait…";

    return Promise.resolve()
      .then(fn)
      .then(function () { return true; })
      .catch(function (err) {
        var code = (err && err.code) || (err ? "unknown" : "");
        if (code === "unknown" || code === "auth/unknown") console.warn("Sign-in error:", err);
        if (code === "auth/email-already-in-use") {
          mode = "signin";
          show("password");
        }
        setError(errorMessage(code, providerName));
        if (!errorMessage(code, providerName) && code) console.warn("Sign-in error:", err);
        return false;
      })
      .finally(function () {
        busy = false;
        label.textContent = original;
        buttons.forEach(function (b) { b.disabled = false; });
      });
  }

  function show(next) {
    view = next;
    dlg.querySelectorAll("[data-view]").forEach(function (s) {
      s.hidden = s.getAttribute("data-view") !== next;
    });
    var signup = mode === "signup";
    text("start-title", signup ? "Sign Up" : "Sign In");
    text("switch-q", signup ? "Already Have an Account?" : "New to BidMyRide?");
    text("switch-a", signup ? "Sign in here" : "Sign up here");
    text("pw-title", signup ? "Create your account" : "Welcome back");
    text("pw-submit", signup ? "Create Account" : "Sign In");
    text("email", email);
    dlg.querySelectorAll("[data-only]").forEach(function (el) {
      el.hidden = el.getAttribute("data-only") !== mode;
    });
    var pw = dlg.querySelector("#auth-password");
    pw.setAttribute("autocomplete", signup ? "new-password" : "current-password");
    if (next !== "password") pw.value = "";
    if (next !== "newpw") dlg.querySelector("#auth-new-password").value = "";
    if (next === "name" && user) dlg.querySelector("#auth-profile-name").value = user.name || "";
    setError("");

    var first = {
      start: "#auth-email",
      password: signup ? "#auth-name" : "#auth-password",
      name: "#auth-profile-name",
      newpw: "#auth-new-password",
      message: '[data-action="msg-ok"]'
    }[next];
    var el = first && dlg.querySelector(first);
    if (el) setTimeout(function () { el.focus(); }, 0);
  }

  function text(key, value) {
    dlg.querySelectorAll('[data-text="' + key + '"]').forEach(function (el) { el.textContent = value; });
  }

  function setError(msg, focusSel) {
    dlg.querySelector(".auth-error").textContent = msg || "";
    if (focusSel) dlg.querySelector(focusSel).focus();
  }

  function errorMessage(code, provider) {
    var who = provider || "This";
    switch (code) {
      case "":
      case "auth/popup-closed-by-user":
      case "auth/cancelled-popup-request":
      case "auth/user-cancelled":
        return "";
      case "demo/not-configured":
        return who + " sign-in isn't connected yet. Add your Supabase keys in supabase-config.js to turn it on.";
      case "demo/no-email":
        return "Password reset emails need Supabase connected (demo mode can't send email).";
      case "db/unavailable":
        return "Couldn't reach the sign-in service. Check your internet connection and reload the page.";
      case "auth/name-taken":
        return "That profile name is already taken. Please choose another one.";
      case "auth/email-not-confirmed":
        return "Please confirm your email first – click the link we sent to your inbox.";
      case "auth/email-disabled":
        return "Email sign-in is switched off (Supabase → Authentication → Sign In / Providers → Email).";
      case "auth/signup-disabled":
        return "New sign-ups are switched off at the moment.";
      case "auth/same-password":
        return "Your new password must be different from the old one.";
      case "auth/not-signed-in":
        return "Your reset link has expired. Please request a new one.";
      case "auth/schema-missing":
        return "The database isn't set up yet – run supabase/schema.sql in the Supabase SQL Editor.";
      case "auth/invalid-email":
        return "Enter a valid email address.";
      case "auth/email-already-in-use":
        return "You already have an account with this email. Enter your password to sign in.";
      case "auth/weak-password":
        return "Password must be at least 6 characters.";
      case "auth/invalid-credential":
      case "auth/invalid-login-credentials":
      case "auth/wrong-password":
      case "auth/user-not-found":
        return "Email or password is incorrect.";
      case "auth/user-disabled":
        return "This account has been disabled.";
      case "auth/too-many-requests":
        return "Too many attempts. Please wait a few minutes and try again.";
      case "auth/account-exists-with-different-credential":
        return "You already signed up with this email using a different method. Please use that one.";
      case "auth/operation-not-allowed":
        return who + " sign-in isn't turned on yet (Supabase → Authentication → Sign In / Providers).";
      case "auth/operation-not-supported-in-this-environment":
        return "Sign-in needs the site to be opened through a web server (e.g. VS Code Live Server), not as a file.";
      case "auth/user-cancelled-oauth":
        return "";
      case "auth/network-request-failed":
        return "Network error. Check your connection and try again.";
      default:
        return "Something went wrong. Please try again.";
    }
  }

  /* ------------------------------------------------------------------ */
  /* Header button: "Sign In" or the signed-in user with a small menu     */
  /* ------------------------------------------------------------------ */

  function initHeader() {
    document.querySelectorAll(".btn-signin").forEach(function (btn) {
      var wrap = h("div", { class: "account" });
      btn.parentNode.insertBefore(wrap, btn);
      wrap.append(btn);
      var menu = h("div", { class: "account-menu", hidden: true }, [
        h("p", { class: "account-name" }),
        h("p", { class: "account-email" }),
        h("a", { class: "account-admin", href: "admin.html", hidden: true, text: "Admin – publish cars" }),
        h("button", { type: "button", class: "account-signout", text: "Sign out" })
      ]);
      wrap.append(menu);

      btn.addEventListener("click", function (e) {
        e.preventDefault();
        if (!user) return open({ mode: "signup" });
        menu.hidden = !menu.hidden;
        btn.setAttribute("aria-expanded", String(!menu.hidden));
      });
      menu.querySelector(".account-signout").addEventListener("click", function () {
        menu.hidden = true;
        window.BMRAuth.signOut();
      });
    });

    document.addEventListener("click", function (e) {
      document.querySelectorAll(".account-menu").forEach(function (m) {
        if (!m.hidden && !m.parentNode.contains(e.target)) {
          m.hidden = true;
          m.parentNode.querySelector(".btn-signin").setAttribute("aria-expanded", "false");
        }
      });
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") document.querySelectorAll(".account-menu").forEach(function (m) { m.hidden = true; });
    });
  }

  // "Admin" link in the account menu, only for accounts in the admins table
  var adminCheck = { uid: null, promise: null };
  function showAdminLink(linkEl) {
    linkEl.hidden = true;
    var client = DB && DB.client;
    if (!client || !user || !user.uid) return;
    if (adminCheck.uid !== user.uid) {
      adminCheck.uid = user.uid;
      adminCheck.promise = client.rpc("is_admin").then(function (res) { return !res.error && res.data === true; }, function () { return false; });
    }
    var uid = user.uid;
    adminCheck.promise.then(function (isAdmin) {
      if (user && user.uid === uid) linkEl.hidden = !isAdmin;
    });
  }

  function renderHeader() {
    document.querySelectorAll(".account").forEach(function (wrap) {
      var btn = wrap.querySelector(".btn-signin");
      var menu = wrap.querySelector(".account-menu");
      menu.hidden = true;
      if (user) {
        var name = user.name || user.email || "Account";
        btn.replaceChildren(B.avatar(name, user.photo), h("span", { class: "account-label", text: name }));
        btn.classList.add("is-signed-in");
        btn.setAttribute("aria-haspopup", "menu");
        btn.setAttribute("aria-expanded", "false");
        btn.setAttribute("aria-label", "Account: " + name);
        menu.querySelector(".account-name").textContent = name;
        menu.querySelector(".account-email").textContent = user.email || "";
        showAdminLink(menu.querySelector(".account-admin"));
      } else {
        menu.querySelector(".account-admin").hidden = true;
        btn.replaceChildren("Sign In");
        btn.classList.remove("is-signed-in");
        btn.removeAttribute("aria-haspopup");
        btn.removeAttribute("aria-expanded");
        btn.removeAttribute("aria-label");
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* Backends                                                             */
  /* ------------------------------------------------------------------ */

  /* Real accounts – Supabase Auth (client created in db.js) */
  function supabaseBackend() {
    var sb = DB.client;
    var lastUid; // undefined until the first auth event

    function need() {
      if (!sb) throw { code: "db/unavailable" };
      if (location.protocol === "file:") throw { code: "auth/operation-not-supported-in-this-environment" };
      return sb;
    }

    // Translate Supabase errors into the codes errorMessage() understands
    function mapError(e) {
      if (!e) return { code: "auth/unknown" };
      if (e.code && /^(auth|db)\//.test(e.code)) return e;
      var c = String(e.code || "");
      var m = String(e.message || "");
      if (c === "invalid_credentials" || /invalid login credentials/i.test(m)) return { code: "auth/invalid-credential" };
      if (c === "user_already_exists" || c === "email_exists" || /already registered/i.test(m)) return { code: "auth/email-already-in-use" };
      if (c === "weak_password" || /password should be/i.test(m)) return { code: "auth/weak-password" };
      if (c === "same_password") return { code: "auth/same-password" };
      if (c === "email_address_invalid" || /invalid.*email|email.*invalid/i.test(m)) return { code: "auth/invalid-email" };
      if (/rate_limit|rate limit/i.test(c + m)) return { code: "auth/too-many-requests" };
      if (c === "email_not_confirmed" || /email not confirmed/i.test(m)) return { code: "auth/email-not-confirmed" };
      if (c === "signup_disabled") return { code: "auth/signup-disabled" };
      if (c === "email_provider_disabled" || /email (logins|signups) are disabled/i.test(m)) return { code: "auth/email-disabled" };
      if (c === "user_banned") return { code: "auth/user-disabled" };
      if (c === "session_not_found" || c === "no_authorization" || /auth session missing/i.test(m)) return { code: "auth/not-signed-in" };
      if (c === "23505") return { code: "auth/name-taken" };
      if (c === "PGRST202" || c === "PGRST205" || c === "42P01" || /schema cache|does not exist/i.test(m)) return { code: "auth/schema-missing" };
      if (e.name === "AuthRetryableFetchError" || /failed to fetch|network/i.test(m)) return { code: "auth/network-request-failed" };
      console.warn("Supabase auth error:", e);
      return { code: "auth/unknown" };
    }

    function fail(e) {
      throw mapError(e);
    }

    function profileName(uid) {
      return sb.from("profiles").select("name").eq("id", uid).maybeSingle().then(function (res) {
        return (res.data && res.data.name) || "";
      });
    }

    function toUser(u) {
      if (!u) return Promise.resolve(null);
      var meta = u.user_metadata || {};
      var base = { uid: u.id, name: "", email: u.email || "", photo: meta.avatar_url || meta.picture || "" };
      return profileName(u.id)
        .then(function (name) {
          base.name = name;
          return base;
        })
        .catch(function () {
          return base;
        });
    }

    // Is a sign-in provider (google/facebook/apple) switched on in the dashboard?
    function providerEnabled(id) {
      return fetch(DB.url + "/auth/v1/settings", { headers: { apikey: DB.key } })
        .then(function (r) { return r.json(); })
        .then(function (s) { return !!(s && s.external && s.external[id]); })
        .catch(function () { return true; }); // can't tell – let Supabase decide
    }

    // Coming back from Google/Facebook/Apple with an error (?error=... in the URL)
    function oauthErrorFromUrl() {
      var params = new URLSearchParams(location.search + "&" + location.hash.replace(/^#/, ""));
      var err = params.get("error");
      if (!err) return;
      var desc = params.get("error_description") || "";
      history.replaceState(null, "", location.pathname + location.search.replace(/[?&](error|error_code|error_description)=[^&]*/g, "").replace(/^&/, "?"));
      if (err === "access_denied" && !/expired|invalid/i.test(desc)) return; // they pressed Cancel
      setTimeout(function () {
        open({ mode: "signin" });
        setError(/expired|invalid/i.test(desc) ? "That link has expired. Please try again." : "Sign-in didn't complete: " + desc.replace(/\+/g, " "));
      }, 0);
    }

    return {
      init: function (cb) {
        if (!sb) return cb(null);
        oauthErrorFromUrl();
        sb.auth.onAuthStateChange(function (event, session) {
          var u = session && session.user;
          var uid = u ? u.id : null;
          if (event === "PASSWORD_RECOVERY") setTimeout(openNewPassword, 0);
          if (uid === lastUid && event !== "USER_UPDATED") return; // nothing changed (e.g. token refresh)
          lastUid = uid;
          // Supabase asks not to call it again inside this callback, so wait a tick
          setTimeout(function () { toUser(u).then(cb); }, 0);
        });
      },
      signUp: function (mail, pw, name) {
        return Promise.resolve()
          .then(need)
          .then(function () { return sb.rpc("name_available", { p_name: name }); })
          .then(function (res) {
            if (res.error) fail(res.error);
            if (res.data === false) throw { code: "auth/name-taken" };
            return sb.auth.signUp({
              email: mail,
              password: pw,
              options: { data: { name: name }, emailRedirectTo: location.origin + location.pathname + location.search }
            });
          })
          .then(function (res) {
            if (res.error) fail(res.error);
            var u = res.data.user;
            // With "Confirm email" on, an existing address comes back as a user with no identities
            if (u && u.identities && u.identities.length === 0) throw { code: "auth/email-already-in-use" };
            if (!res.data.session) return null; // must confirm by email first
            lastUid = u.id;
            return toUser(u);
          });
      },
      signIn: function (mail, pw) {
        return Promise.resolve()
          .then(need)
          .then(function () { return sb.auth.signInWithPassword({ email: mail, password: pw }); })
          .then(function (res) {
            if (res.error) fail(res.error);
            lastUid = res.data.user.id;
            return toUser(res.data.user);
          });
      },
      reset: function (mail) {
        return Promise.resolve()
          .then(need)
          .then(function () {
            return sb.auth.resetPasswordForEmail(mail, { redirectTo: location.origin + location.pathname + location.search });
          })
          .then(function (res) {
            if (res.error) fail(res.error);
          });
      },
      updatePassword: function (pw) {
        return Promise.resolve()
          .then(need)
          .then(function () { return sb.auth.updateUser({ password: pw }); })
          .then(function (res) {
            if (res.error) fail(res.error);
          });
      },
      social: function (id) {
        return Promise.resolve()
          .then(need)
          .then(function () { return providerEnabled(id); })
          .then(function (on) {
            if (!on) throw { code: "auth/operation-not-allowed" };
            // Leaves the page for Google/Facebook/Apple and comes back here signed in
            return sb.auth.signInWithOAuth({ provider: id, options: { redirectTo: location.href.split("#")[0] } });
          })
          .then(function (res) {
            if (res.error) fail(res.error);
            return null;
          });
      },
      setName: function (name) {
        var uid = user && user.uid;
        return Promise.resolve()
          .then(need)
          .then(function () { return sb.from("profiles").update({ name: name }).eq("id", uid).select("name"); })
          .then(function (res) {
            if (res.error) fail(res.error);
            if (!res.data || !res.data.length) throw { code: "auth/schema-missing" };
            return { uid: user.uid, name: res.data[0].name, email: user.email, photo: user.photo };
          });
      },
      signOut: function () {
        if (!sb) return Promise.resolve();
        lastUid = null;
        return sb.auth.signOut().then(function () {});
      }
    };
  }

  /* Demo mode – email accounts kept in this browser's localStorage */
  function demoBackend() {
    var ACC = "bmr-demo-accounts";
    var SES = "bmr-demo-session";

    function read(key, fallback) {
      try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch (e) { return fallback; }
    }
    function write(key, val) {
      try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
    }
    function fail(code) {
      return Promise.reject({ code: code });
    }
    function toUser(a) {
      return a ? { uid: a.uid, name: a.name, email: a.email, photo: "" } : null;
    }
    // Hashed so the demo never keeps a readable password, even locally
    function hash(mail, pw) {
      if (!window.crypto || !crypto.subtle || !window.TextEncoder) return Promise.resolve("");
      return crypto.subtle.digest("SHA-256", new TextEncoder().encode(mail + "|" + pw)).then(function (buf) {
        return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
      });
    }

    return {
      init: function (cb) {
        var key = read(SES, null);
        cb(toUser(key && read(ACC, {})[key]));
      },
      signUp: function (mail, pw, name) {
        var key = mail.toLowerCase();
        var acc = read(ACC, {});
        if (acc[key]) return fail("auth/email-already-in-use");
        return hash(key, pw).then(function (hashed) {
          acc[key] = { uid: "demo-" + Date.now().toString(36), email: mail, name: name, pw: hashed };
          write(ACC, acc);
          write(SES, key);
          return toUser(acc[key]);
        });
      },
      signIn: function (mail, pw) {
        var key = mail.toLowerCase();
        var a = read(ACC, {})[key];
        if (!a) return fail("auth/invalid-credential");
        return hash(key, pw).then(function (hashed) {
          if (a.pw && hashed && a.pw !== hashed) throw { code: "auth/invalid-credential" };
          write(SES, key);
          return toUser(a);
        });
      },
      reset: function () { return fail("demo/no-email"); },
      social: function () { return fail("demo/not-configured"); },
      setName: function (name) {
        var key = read(SES, null);
        var acc = read(ACC, {});
        if (key && acc[key]) {
          acc[key].name = name;
          write(ACC, acc);
        }
        return Promise.resolve(toUser(acc[key]));
      },
      signOut: function () {
        try { localStorage.removeItem(SES); } catch (e) {}
        return Promise.resolve();
      }
    };
  }
})();
