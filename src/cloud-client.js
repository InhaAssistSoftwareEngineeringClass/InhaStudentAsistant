/*
 * InhaAssist accounts in the browser: talks to the team's Supabase project (sign-in with an
 * Inha Google account, profiles, board posts with photos, replies, reports and your synced
 * data). data/cloud-config.js holds the project address and its public key.
 *
 * Without a project address the accounts are off and the board keeps using the Google Sheet.
 * { demo: true } runs everything inside this browser (tests and the preview link).
 *
 *   InhaCloudClient.create(config) -> client with .mode "supabase" | "demo" | "off"
 *   client.ready()                  -> Promise: finished reading the sign-in (also after Google)
 *   client.user()                   -> { id, email } or null
 *   client.onChange(fn)             -> fn(user) after sign-in or sign-out
 *   client.signIn(email?)           -> goes to Google (demo: signs in with the given email)
 *   client.signOut(), getProfile(), saveProfile(p)
 *   client.listPosts(), createPost(fields, blobs), updatePost(id, fields, keep, blobs), deletePost(id)
 *   client.listReplies(postId), addReply(postId, body), deleteReply(id), report(postId)
 *   client.pullData(), pushData({ data, at })
 *   client.deleteAccount()          -> deletes the photos, then the account with everything in it
 *   InhaCloudClient.resizePhoto(file, maxPx) -> Promise<Blob> (JPEG)
 */
(function (root) {
  var SUPABASE_JS = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js";
  // Integrity check: the browser refuses the file if the CDN ever serves different bytes.
  var SUPABASE_SRI = "sha384-52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV";
  var BUCKET = "post-photos";
  var C = root.InhaCloud;

  function err(msg) { return Promise.reject(new Error(msg)); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

  function loadScript(src) {
    if (root.supabase && root.supabase.createClient) return Promise.resolve();
    return new Promise(function (ok, fail) {
      var s = document.createElement("script");
      s.src = src; s.async = true; s.integrity = SUPABASE_SRI; s.crossOrigin = "anonymous";
      s.onload = function () { ok(); };
      s.onerror = function () { fail(new Error("Could not load the sign-in library. Check your internet connection.")); };
      document.head.appendChild(s);
    });
  }

  // Shrinks a photo on the phone before upload (about 150–300 KB instead of 3–5 MB).
  function resizePhoto(file, max) {
    return new Promise(function (ok, fail) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var s = C.photoSize(img.naturalWidth, img.naturalHeight, max || C.PHOTO_PX);
        var cv = document.createElement("canvas"); cv.width = s.w; cv.height = s.h;
        cv.getContext("2d").drawImage(img, 0, 0, s.w, s.h);
        URL.revokeObjectURL(url);
        cv.toBlob(function (b) { b ? ok(b) : fail(new Error("Could not read this photo.")); }, "image/jpeg", 0.82);
      };
      img.onerror = function () { URL.revokeObjectURL(url); fail(new Error("Could not read this photo. Try a JPEG or PNG.")); };
      img.src = url;
    });
  }

  function blobToDataUrl(b) {
    return new Promise(function (ok) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.readAsDataURL(b); });
  }

  // ---------- Supabase ----------
  function supabaseClient(cfg) {
    var sb = null, me = null, listeners = [], domains = cfg.domains || C.DOMAINS;
    var base = String(cfg.url).replace(/\/+$/, "");

    function toUser(u) { return u ? { id: u.id, email: u.email || "" } : null; }
    function emit() { listeners.forEach(function (fn) { try { fn(me); } catch (e) {} }); }
    function photoUrl(path) { return base + "/storage/v1/object/public/" + BUCKET + "/" + path.split("/").map(encodeURIComponent).join("/"); }
    function check(r) { if (r.error) throw new Error(r.error.message || "Something went wrong."); return r.data; }
    function needInha() {
      if (!me) return err("Sign in with your Inha Google account first.");
      if (!C.isInhaEmail(me.email, domains)) return err("Only Inha accounts (@inha.edu) can post.");
      return null;
    }

    function rowToPost(r) {
      return { id: r.id, time: r.created_at, edited: r.edited_at || "", category: r.category, title: r.title, body: r.body,
               contact: r.contact || "", userId: r.user_id, name: r.name || "",
               author: { name: r.name || "", major: r.major || "", country: r.country || "", languages: r.languages || "" },
               photos: (r.photos || []).map(function (p) { return { path: p, url: photoUrl(p) }; }),
               replyCount: r.reply_count || 0 };
    }

    function upload(blobs) {
      var paths = [];
      return Promise.all((blobs || []).map(function (b) {
        var path = me.id + "/" + uid() + ".jpg";
        return sb.storage.from(BUCKET).upload(path, b, { contentType: "image/jpeg", upsert: false }).then(function (r) {
          if (r.error && /row-level security|violates/i.test(r.error.message || "")) {
            throw new Error("Daily limit: up to " + C.DAILY.photos + " photos a day. Try again tomorrow.");
          }
          check(r); paths.push(path); return path;
        });
      })).catch(function (e) {
        if (paths.length) sb.storage.from(BUCKET).remove(paths);
        throw e;
      });
    }

    var started = null;
    var client = {
      mode: "supabase",
      ready: function () {
        if (started) return started;
        started = loadScript(SUPABASE_JS).then(function () {
          sb = root.supabase.createClient(base, cfg.key, {
            auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true, storageKey: "inhaassist.auth" }
          });
          sb.auth.onAuthStateChange(function (_ev, session) {
            var u = toUser(session && session.user);
            if ((u && u.id) !== (me && me.id)) { me = u; emit(); }
          });
          return sb.auth.getSession();
        }).then(function (r) {
          me = toUser(r && r.data && r.data.session && r.data.session.user);
          // Back from Google: drop ?code=… from the address and return to the tab you were on.
          if (/[?&]code=/.test(location.search)) {
            var back = ""; try { back = sessionStorage.getItem("inhaassist.afterSignIn") || ""; sessionStorage.removeItem("inhaassist.afterSignIn"); } catch (e) {}
            history.replaceState(null, "", location.pathname + (back || location.hash));
          }
          return me;
        });
        return started;
      },
      user: function () { return me; },
      onChange: function (fn) { listeners.push(fn); },
      signIn: function () {
        return client.ready().then(function () {
          try { sessionStorage.setItem("inhaassist.afterSignIn", location.hash || "#board"); } catch (e) {}
          return sb.auth.signInWithOAuth({ provider: "google", options: {
            redirectTo: location.origin + location.pathname,
            queryParams: { hd: domains[0], prompt: "select_account" } } });
        }).then(check);
      },
      signOut: function () { return client.ready().then(function () { return sb.auth.signOut(); }).then(function () { me = null; emit(); }); },
      getProfile: function () {
        if (!me) return Promise.resolve(null);
        return sb.from("profiles").select("name,major,country,languages").eq("id", me.id).maybeSingle().then(check);
      },
      saveProfile: function (p) {
        var bad = needInha(); if (bad) return bad;
        var row = { id: me.id, name: p.name, major: p.major, country: p.country, languages: p.languages, updated_at: new Date().toISOString() };
        return sb.from("profiles").upsert(row).select("name,major,country,languages").single().then(check);
      },
      listPosts: function () {
        return client.ready().then(function () {
          return sb.from("board_posts").select("*").order("created_at", { ascending: false }).limit(200);
        }).then(check).then(function (rows) { return rows.map(rowToPost); });
      },
      createPost: function (f, blobs) {
        var bad = needInha(); if (bad) return bad;
        return upload(blobs).then(function (paths) {
          return sb.from("posts").insert({ category: f.category, title: f.title, body: f.body, contact: f.contact || "", photos: paths })
            .select("id").single().then(function (r) {
              if (r.error && paths.length) sb.storage.from(BUCKET).remove(paths);
              return check(r);
            });
        }).then(function (row) {
          return sb.from("board_posts").select("*").eq("id", row.id).single().then(check).then(rowToPost);
        });
      },
      updatePost: function (id, f, keep, blobs) {
        var bad = needInha(); if (bad) return bad;
        var old = [];
        return sb.from("posts").select("photos").eq("id", id).single().then(check).then(function (row) {
          old = row.photos || [];
          return upload(blobs);
        }).then(function (added) {
          var photos = (keep || []).concat(added);
          return sb.from("posts").update({ category: f.category, title: f.title, body: f.body, contact: f.contact || "",
            photos: photos, edited_at: new Date().toISOString() }).eq("id", id).select("id").single().then(check).then(function () {
            var gone = old.filter(function (p) { return photos.indexOf(p) < 0; });
            if (gone.length) sb.storage.from(BUCKET).remove(gone);
          });
        }).then(function () {
          return sb.from("board_posts").select("*").eq("id", id).single().then(check).then(rowToPost);
        });
      },
      deletePost: function (id) {
        if (!me) return err("Sign in first.");
        return sb.from("posts").select("photos").eq("id", id).single().then(check).then(function (row) {
          return sb.from("posts").delete().eq("id", id).then(check).then(function () {
            if (row.photos && row.photos.length) sb.storage.from(BUCKET).remove(row.photos);
          });
        });
      },
      listReplies: function (postId) {
        return client.ready().then(function () {
          return sb.from("board_replies").select("*").eq("post_id", postId).order("created_at", { ascending: true });
        }).then(check).then(function (rows) {
          return rows.map(function (r) {
            return { id: r.id, postId: r.post_id, userId: r.user_id, body: r.body, time: r.created_at,
                     author: { name: r.name || "", major: r.major || "", country: r.country || "" } };
          });
        });
      },
      addReply: function (postId, body) {
        var bad = needInha(); if (bad) return bad;
        return sb.from("replies").insert({ post_id: postId, body: body }).select("id").single().then(check);
      },
      deleteReply: function (id) { return sb.from("replies").delete().eq("id", id).then(check); },
      report: function (postId) {
        if (!me) return err("Sign in to report a post.");
        return sb.from("reports").upsert({ post_id: postId, user_id: me.id }, { ignoreDuplicates: true }).then(check);
      },
      pullData: function () {
        if (!me) return Promise.resolve(null);
        return sb.from("user_data").select("data,at").eq("user_id", me.id).maybeSingle().then(check);
      },
      pushData: function (rec) {
        if (!me) return Promise.resolve();
        return sb.from("user_data").upsert({ user_id: me.id, data: rec.data, at: rec.at, updated_at: new Date().toISOString() }).then(check);
      },
      deleteAccount: function () {
        if (!me) return err("Sign in first.");
        var folder = me.id;
        // Photo files first (the database cannot delete storage files), then everything else.
        return sb.storage.from(BUCKET).list(folder, { limit: 1000 }).then(check).then(function (files) {
          var paths = (files || []).map(function (f) { return folder + "/" + f.name; });
          return paths.length ? sb.storage.from(BUCKET).remove(paths).then(check) : null;
        }).then(function () {
          return sb.rpc("delete_my_account").then(check);
        }).then(function () {
          return sb.auth.signOut({ scope: "local" });
        }).then(function () { me = null; emit(); });
      }
    };
    return client;
  }

  // ---------- Demo: the same behaviour inside this browser ----------
  function demoClient(cfg) {
    var KEY = "inhaassist.demo-cloud", domains = cfg.domains || C.DOMAINS, listeners = [];
    function db() {
      var d = null; try { d = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) {}
      if (!d) {
        d = { user: null, profiles: {}, posts: [], replies: [], reports: [], userData: {} };
        (cfg.samples || []).forEach(function (s, i) {
          var id = "sample" + i;
          d.profiles[id] = { name: s.name || "Student", major: s.major || "", country: s.country || "", languages: "" };
          d.posts.push({ id: "p-" + id, user_id: id, category: s.category, title: s.title, body: s.body, contact: s.contact || "",
                         photos: [], created_at: s.time || new Date().toISOString(), edited_at: "" });
        });
      }
      return d;
    }
    function put(d) { localStorage.setItem(KEY, JSON.stringify(d)); }
    function me() { return db().user; }
    function emit() { var u = me(); listeners.forEach(function (fn) { try { fn(u); } catch (e) {} }); }
    function needInha() {
      var u = me();
      if (!u) return "Sign in with your Inha Google account first.";
      if (!C.isInhaEmail(u.email, domains)) return "Only Inha accounts (@inha.edu) can post.";
      return null;
    }
    function later(v) { return new Promise(function (ok) { setTimeout(function () { ok(v); }, 30); }); }
    function toPost(d, p) {
      var pr = d.profiles[p.user_id] || {};
      return { id: p.id, time: p.created_at, edited: p.edited_at || "", category: p.category, title: p.title, body: p.body,
               contact: p.contact, userId: p.user_id, name: pr.name || "",
               author: { name: pr.name || "", major: pr.major || "", country: pr.country || "", languages: pr.languages || "" },
               photos: p.photos.map(function (x) { return { path: x, url: x }; }),
               replyCount: d.replies.filter(function (r) { return r.post_id === p.id; }).length };
    }
    function visible(d, p) { return d.reports.filter(function (r) { return r.post_id === p.id; }).length < 3; }
    function urls(blobs) { return Promise.all((blobs || []).map(blobToDataUrl)); }

    var client = {
      mode: "demo",
      ready: function () { return later(me()); },
      user: me,
      onChange: function (fn) { listeners.push(fn); },
      signIn: function (email) {
        email = String(email || "").trim().toLowerCase();
        if (!/^[^@\s]+@[^@\s]+$/.test(email)) return err("Type an email address.");
        var d = db(); d.user = { id: "demo-" + email.split("@")[0], email: email }; put(d);
        emit(); return later(d.user);
      },
      signOut: function () { var d = db(); d.user = null; put(d); emit(); return later(); },
      getProfile: function () { var d = db(); return later(d.user ? d.profiles[d.user.id] || null : null); },
      saveProfile: function (p) {
        var bad = needInha(); if (bad) return err(bad);
        var d = db(); d.profiles[d.user.id] = { name: p.name, major: p.major, country: p.country, languages: p.languages };
        put(d); return later(d.profiles[d.user.id]);
      },
      listPosts: function () {
        var d = db();
        return later(d.posts.filter(function (p) { return visible(d, p); })
          .sort(function (a, b) { return a.created_at < b.created_at ? 1 : -1; }).map(function (p) { return toPost(d, p); }));
      },
      createPost: function (f, blobs) {
        var bad = needInha(); if (bad) return err(bad);
        if (!db().profiles[me().id]) return err("Add your name in your profile first.");
        var d0 = db(), mine = d0.posts.filter(function (p) { return p.user_id === d0.user.id; });
        var over = C.dailyLimit("posts", mine.map(function (p) { return p.created_at; })) ||
          (blobs && blobs.length ? C.dailyLimit("photos", [].concat.apply([], mine.map(function (p) { return p.photos.map(function () { return p.created_at; }); })).concat(blobs.slice(1).map(function () { return Date.now(); }))) : "");
        if (over) return err(over);
        return urls(blobs).then(function (photos) {
          var d = db();
          var p = { id: "p-" + uid(), user_id: d.user.id, category: f.category, title: f.title, body: f.body,
                    contact: f.contact || "", photos: photos, created_at: new Date().toISOString(), edited_at: "" };
          d.posts.push(p); put(d); return toPost(d, p);
        });
      },
      updatePost: function (id, f, keep, blobs) {
        var bad = needInha(); if (bad) return err(bad);
        return urls(blobs).then(function (added) {
          var d = db(), p = d.posts.filter(function (x) { return x.id === id; })[0];
          if (!p || p.user_id !== d.user.id) throw new Error("You can only change your own posts.");
          p.category = f.category; p.title = f.title; p.body = f.body; p.contact = f.contact || "";
          p.photos = (keep || []).concat(added); p.edited_at = new Date().toISOString();
          put(d); return toPost(d, p);
        });
      },
      deletePost: function (id) {
        var d = db(), p = d.posts.filter(function (x) { return x.id === id; })[0];
        if (!p || !d.user || p.user_id !== d.user.id) return err("You can only delete your own posts.");
        d.posts = d.posts.filter(function (x) { return x.id !== id; });
        d.replies = d.replies.filter(function (r) { return r.post_id !== id; });
        put(d); return later();
      },
      listReplies: function (postId) {
        var d = db();
        return later(d.replies.filter(function (r) { return r.post_id === postId; }).map(function (r) {
          var pr = d.profiles[r.user_id] || {};
          return { id: r.id, postId: r.post_id, userId: r.user_id, body: r.body, time: r.created_at,
                   author: { name: pr.name || "", major: pr.major || "", country: pr.country || "" } };
        }));
      },
      addReply: function (postId, body) {
        var bad = needInha(); if (bad) return err(bad);
        var d = db(); if (!d.profiles[d.user.id]) return err("Add your name in your profile first.");
        var overR = C.dailyLimit("replies", d.replies.filter(function (x) { return x.user_id === d.user.id; }).map(function (x) { return x.created_at; }));
        if (overR) return err(overR);
        var r = { id: "r-" + uid(), post_id: postId, user_id: d.user.id, body: body, created_at: new Date().toISOString() };
        d.replies.push(r); put(d); return later(r);
      },
      deleteReply: function (id) {
        var d = db(), r = d.replies.filter(function (x) { return x.id === id; })[0];
        if (!r || !d.user || r.user_id !== d.user.id) return err("You can only delete your own replies.");
        d.replies = d.replies.filter(function (x) { return x.id !== id; }); put(d); return later();
      },
      report: function (postId) {
        var d = db(); if (!d.user) return err("Sign in to report a post.");
        if (!d.reports.some(function (r) { return r.post_id === postId && r.user_id === d.user.id; })) d.reports.push({ post_id: postId, user_id: d.user.id });
        put(d); return later();
      },
      pullData: function () { var d = db(); return later(d.user ? d.userData[d.user.id] || null : null); },
      pushData: function (rec) { var d = db(); if (!d.user) return later(); d.userData[d.user.id] = { data: rec.data, at: rec.at }; put(d); return later(); },
      deleteAccount: function () {
        var d = db(); if (!d.user) return err("Sign in first.");
        var id = d.user.id;
        var gone = d.posts.filter(function (p) { return p.user_id === id; }).map(function (p) { return p.id; });
        d.posts = d.posts.filter(function (p) { return p.user_id !== id; });
        d.replies = d.replies.filter(function (r) { return r.user_id !== id && gone.indexOf(r.post_id) < 0; });
        d.reports = d.reports.filter(function (r) { return r.user_id !== id && gone.indexOf(r.post_id) < 0; });
        delete d.profiles[id]; delete d.userData[id];
        d.user = null; put(d); emit(); return later();
      }
    };
    return client;
  }

  function create(cfg) {
    cfg = cfg || {};
    if (cfg.demo) return demoClient(cfg);
    if (cfg.url && cfg.key && /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(cfg.url)) return supabaseClient(cfg);
    return { mode: "off" };
  }

  root.InhaCloudClient = { create: create, resizePhoto: resizePhoto };
})(this);
