/*GROS-FICHIERS-BEGIN*/
/* Stockage des gros fichiers (maquettes IFC / DWFX de 36 à 100 Mo, documents de 25 Mo) : le fichier est découpé en morceaux de quelques Mo, chacun envoyé séparément
   (envoi reprenable, plusieurs morceaux en parallèle, barre de progression, annulation), puis un « manifeste » (nom, taille, empreinte SHA-256, nombre de morceaux) est écrit EN DERNIER :
   un fichier n'existe pour les autres appareils que s'il est complet. À la lecture, les morceaux sont rassemblés et l'empreinte est vérifiée.
   Le moteur ne connaît pas Supabase : il parle à un « magasin » {putChunk, getChunk, listChunks, putManifest, getManifest} (table « media » aujourd'hui, seau de stockage plus tard).
   Hors connexion : le fichier est gardé sur l'appareil (IndexedDB) et envoyé dès que la connexion revient. L'ancien format (un fichier = une ligne) n'est pas géré ici : il reste lu par l'ancien code. */
(function (root) {
  'use strict';
  var MO = 1024 * 1024;
  var LIMITES = { maquette: 100 * MO, autre: 25 * MO, sansEnLigne: 2 * MO, autreFournisseur: 15 * MO };
  var EXT_MAQUETTE = /\.(ifc|ifczip|dwfx|dwf|rvt)$/i;
  var PETIT = 3 * MO, MORCEAU = 2 * MO, MORCEAU_MIN = 256 * 1024, PARALLELE = 3, ESSAIS = 3;
function Sha256() {
  var K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
  var h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19], buf = new Uint8Array(64), bl = 0, tot = 0, w = new Int32Array(64);
  function bloc(b, o) {
    var i, a, bb, c, d, e, f, g, hh, s0, s1, t1, t2;
    for (i = 0; i < 16; i++) w[i] = (b[o + 4 * i] << 24) | (b[o + 4 * i + 1] << 16) | (b[o + 4 * i + 2] << 8) | b[o + 4 * i + 3];
    for (i = 16; i < 64; i++) { s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3); s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10); w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0; }
    a = h[0]; bb = h[1]; c = h[2]; d = h[3]; e = h[4]; f = h[5]; g = h[6]; hh = h[7];
    for (i = 0; i < 64; i++) { s1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7)); t1 = (hh + s1 + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0; s0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10)); t2 = (s0 + ((a & bb) ^ (a & c) ^ (bb & c))) | 0; hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = bb; bb = a; a = (t1 + t2) | 0; }
    h[0] = (h[0] + a) | 0; h[1] = (h[1] + bb) | 0; h[2] = (h[2] + c) | 0; h[3] = (h[3] + d) | 0; h[4] = (h[4] + e) | 0; h[5] = (h[5] + f) | 0; h[6] = (h[6] + g) | 0; h[7] = (h[7] + hh) | 0;
  }
  return {
    add: function (u8) { var i = 0, n = u8.length; tot += n; if (bl) { while (bl < 64 && i < n) buf[bl++] = u8[i++]; if (bl === 64) { bloc(buf, 0); bl = 0; } } for (; i + 64 <= n; i += 64) bloc(u8, i); while (i < n) buf[bl++] = u8[i++]; },
    fin: function () { var bits = tot * 8, pad = new Uint8Array(((bl < 56) ? 56 - bl : 120 - bl) + 8), k; pad[0] = 0x80; var hi = Math.floor(bits / 4294967296), lo = bits >>> 0; for (k = 0; k < 4; k++) { pad[pad.length - 8 + k] = (hi >>> (24 - 8 * k)) & 255; pad[pad.length - 4 + k] = (lo >>> (24 - 8 * k)) & 255; } var t = tot; this.add(pad); tot = t; return h.map(function (x) { return ('00000000' + (x >>> 0).toString(16)).slice(-8); }).join(''); }
  };
}


  function mo(n, d) { return (Math.round(n / MO * (d === 0 ? 1 : 10)) / (d === 0 ? 1 : 10)).toString().replace('.', ','); }
  function estMaquette(nom) { return EXT_MAQUETTE.test(String(nom || '')); }
  /* limite applicable à un fichier ; retient le fournisseur de stockage : { en_ligne:boolean, fournisseur:'supabase'|autre } */
  function limite(fichier, ctx) {
    ctx = ctx || {}; var max, genre = estMaquette(fichier.name) ? 'maquette' : 'autre';
    if (ctx.enLigne === false && !ctx.local) max = LIMITES.sansEnLigne; else if (ctx.fournisseur && ctx.fournisseur !== 'supabase') max = LIMITES.autreFournisseur; else max = LIMITES[genre];
    var ok = fichier.size <= max, msg = '';
    if (!ok) msg = '« ' + (fichier.name || 'fichier') + ' » fait ' + mo(fichier.size) + ' Mo : c’est trop pour cet espace. ' + (ctx.enLigne === false && !ctx.local ? 'Sans stockage en ligne, la limite est de ' + mo(max, 0) + ' Mo.' : (ctx.fournisseur && ctx.fournisseur !== 'supabase' ? 'Avec ce fournisseur de stockage, la limite est de ' + mo(max, 0) + ' Mo.' : 'La limite est de ' + mo(LIMITES.maquette, 0) + ' Mo pour une maquette (IFC, DWFX) et de ' + mo(LIMITES.autre, 0) + ' Mo pour les autres documents.')) + ' Réduisez le fichier (export d’un seul bâtiment, compression) ou gardez-le sur cet appareil.';
    return { ok: ok, max: max, genre: genre, message: msg };
  }
  function b64(u8) { var s = '', i, n = u8.length, K = 0x8000; for (i = 0; i < n; i += K) s += String.fromCharCode.apply(null, u8.subarray(i, Math.min(n, i + K))); return btoa(s); }
  function deB64(s) { var bin = atob(s), n = bin.length, u = new Uint8Array(n), i; for (i = 0; i < n; i++) u[i] = bin.charCodeAt(i); return u; }
  function hex(hash) { return hash; }
  function Err(code, msg, extra) { var e = new Error(msg); e.code = code; e.gros = true; if (extra) for (var k in extra) e[k] = extra[k]; return e; }
  function dormir(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function tropGros(e) { var m = String((e && (e.message || e.code || e.status)) || ''); return /413|payload too large|request entity|too large|statement timeout|body size/i.test(m) || (e && e.status === 413); }
  function reseau(e) { var m = String((e && (e.message || '')) || ''); return /failed to fetch|networkerror|load failed|network request|offline|hors ligne|timeout|ECONN|fetch failed/i.test(m) || (typeof navigator !== 'undefined' && navigator.onLine === false); }
  async function lireTranche(fichier, o, n) { var b = fichier.slice(o, Math.min(fichier.size, o + n)); return new Uint8Array(await b.arrayBuffer()); }
  async function empreinte(fichier, onPas, signal) {
    var h = Sha256(), o = 0, K = 4 * MO; while (o < fichier.size) { if (signal && signal.aborted) throw Err('annule', 'Envoi annulé.'); h.add(await lireTranche(fichier, o, K)); o += K; if (onPas) onPas(Math.min(1, o / fichier.size)); } return h.fin();
  }
  /* pool de tâches : au plus « n » en même temps ; s'arrête à la première erreur ou à l'annulation */
  async function pool(taches, n, signal) {
    var i = 0, err = null, actifs = [];
    async function boucle() { while (!err) { if (signal && signal.aborted) { err = Err('annule', 'Envoi annulé.'); return; } var k = i++; if (k >= taches.length) return; try { await taches[k](); } catch (e) { err = err || e; return; } } }
    for (var j = 0; j < Math.min(n, taches.length); j++) actifs.push(boucle()); await Promise.all(actifs); if (err) throw err;
  }
  async function avecEssais(f, signal) { var d = 400, k; for (k = 0; ; k++) { try { return await f(); } catch (e) { if ((signal && signal.aborted) || (e && e.code === 'annule') || tropGros(e) || k >= ESSAIS - 1) throw e; await dormir(d); d *= 2; } } }

  /* ---------- copie locale (IndexedDB) : mode hors connexion et file d'envoi ---------- */
  function creerLocal(idbFactory, nomBase) {
    var P = null; nomBase = nomBase || 'bina-gros-fichiers';
    function ouvrir() { if (P) return P; P = new Promise(function (ok, ko) { var rq = idbFactory.open(nomBase, 1); rq.onupgradeneeded = function () { var d = rq.result; if (!d.objectStoreNames.contains('fichiers')) d.createObjectStore('fichiers'); }; rq.onsuccess = function () { ok(rq.result); }; rq.onerror = function () { ko(rq.error); }; }); return P; }
    function tx(mode, f) { return ouvrir().then(function (d) { return new Promise(function (ok, ko) { var t = d.transaction('fichiers', mode), s = t.objectStore('fichiers'), r = f(s); t.oncomplete = function () { ok(r && r.result !== undefined ? r.result : undefined); }; t.onerror = function () { ko(t.error); }; t.onabort = function () { ko(t.error); }; }); }); }
    return {
      put: function (id, blob, meta) { return tx('readwrite', function (s) { return s.put({ blob: blob, meta: meta || {}, envoye: false, date: Date.now() }, id); }); },
      get: function (id) { return tx('readonly', function (s) { return s.get(id); }); },
      marquerEnvoye: function (id) { return tx('readwrite', function (s) { var g = s.get(id); g.onsuccess = function () { if (g.result) { s.put(Object.assign({}, g.result, { envoye: true }), id); } }; return g; }); },
      enAttente: function () { return ouvrir().then(function (d) { return new Promise(function (ok, ko) { var out = [], t = d.transaction('fichiers', 'readonly'), c = t.objectStore('fichiers').openCursor(); c.onsuccess = function () { var cu = c.result; if (cu) { if (!cu.value.envoye) out.push({ id: cu.key, v: cu.value }); cu.continue(); } }; t.oncomplete = function () { ok(out); }; t.onerror = function () { ko(t.error); }; }); }); },
      retirer: function (id) { return tx('readwrite', function (s) { return s.delete(id); }); }
    };
  }

  /* ---------- moteur ---------- */
  /* opts : { magasin, local (facultatif), enLigne:()=>bool, fournisseur } */
  function creerMoteur(opts) {
    var M = opts.magasin, L = opts.local || null, enLigne = opts.enLigne || function () { return typeof navigator === 'undefined' || navigator.onLine !== false; }, stats = { envoyes: 0, reprises: 0 };
    var cle = function (sha, cs, i) { return 'c:' + sha + ':' + cs + ':' + i; };
    async function envoyer(fichier, sha, id, o) {
      var cs = o.taille || (M.nom === 'seau' ? 8 * MO : MORCEAU), total = fichier.size, rep = o.onProgress || function () { };
      for (;;) {
        var n = Math.max(1, Math.ceil(total / cs)), prefixe = 'c:' + sha + ':' + cs + ':', deja = {}, t0 = Date.now();
        try { (await M.listChunks(prefixe)).forEach(function (c) { deja[c] = 1; }); } catch (e) { if (reseau(e)) throw e; }
        var faits = 0, octets = 0, taches = [], i;
        for (i = 0; i < n; i++) (function (k) {
          var dk = cle(sha, cs, k), len = Math.min(cs, total - k * cs);
          if (deja[dk]) { faits++; octets += len; stats.reprises++; return; }
          taches.push(async function () { var u8 = await lireTranche(fichier, k * cs, cs); await avecEssais(function () { return M.putChunk(dk, u8); }, o.signal); faits++; octets += len; stats.envoyes++; rep({ phase: 'envoi', pc: 15 + Math.round(85 * octets / total), octets: octets, total: total, morceaux: faits, n: n }); });
        })(i);
        rep({ phase: 'envoi', pc: 15 + Math.round(85 * octets / total), octets: octets, total: total, morceaux: faits, n: n, reprise: faits > 0 });
        try { await pool(taches, o.parallele || PARALLELE, o.signal); }
        catch (e) { if (tropGros(e) && cs > MORCEAU_MIN) { cs = Math.max(MORCEAU_MIN, Math.floor(cs / 2)); rep({ phase: 'adaptation', taille: cs }); continue; } throw e; }
        /* tous les morceaux sont là : le manifeste est écrit en dernier */
        var presents = {}; (await M.listChunks(prefixe)).forEach(function (c) { presents[c] = 1; }); for (i = 0; i < n; i++) if (!presents[cle(sha, cs, i)]) throw Err('incomplet', 'Un morceau manque après l’envoi : réessayez (l’envoi reprend là où il s’est arrêté).');
        await avecEssais(function () { return M.putManifest(id, { v: 2, name: fichier.name || 'fichier', type: fichier.type || '', size: total, sha256: sha, csize: cs, n: n, date: new Date().toISOString().slice(0, 10) }); }, o.signal);
        return { id: id, n: n, csize: cs };
      }
    }
    var api = {
      stats: stats, limite: function (f, ctx) { return limite(f, Object.assign({ fournisseur: opts.fournisseur, enLigne: enLigne() }, ctx || {})); },
      /* envoie un fichier ; rend {id, local?:true}. onProgress({phase, pc, octets, total, ...}), signal = AbortSignal */
      upload: async function (fichier, o) {
        o = o || {}; var rep = o.onProgress || function () { }; var lim = api.limite(fichier, { local: !!L }); if (!lim.ok) throw Err('limite', lim.message, { limite: lim });
        rep({ phase: 'empreinte', pc: 0 }); var sha = await empreinte(fichier, function (p) { rep({ phase: 'empreinte', pc: Math.round(15 * p) }); }, o.signal), id = 'm:' + sha;
        var existe = null; if (enLigne()) { try { existe = await M.getManifest(id); } catch (e) { if (!reseau(e)) throw e; } }
        if (existe) { rep({ phase: 'fini', pc: 100, dejaLa: true }); return { id: id, dejaLa: true }; }
        if (!enLigne()) { if (!L) throw Err('hors_ligne', 'Hors connexion : le fichier ne peut pas être envoyé maintenant.'); await L.put(id, fichier, { name: fichier.name, type: fichier.type, size: fichier.size }); rep({ phase: 'local', pc: 100 }); return { id: id, local: true }; }
        try { await envoyer(fichier, sha, id, o); }
        catch (e) { if (e && e.code === 'annule') throw e; if (reseau(e) && L) { await L.put(id, fichier, { name: fichier.name, type: fichier.type, size: fichier.size }); rep({ phase: 'local', pc: 100 }); return { id: id, local: true, coupure: true }; } throw e; }
        if (L) { try { await L.retirer(id); } catch (e) { } }
        rep({ phase: 'fini', pc: 100 }); return { id: id };
      },
      /* lecture : copie locale d'abord si elle existe encore (fichier pas encore envoyé), sinon rassemblement des morceaux avec vérification de l'empreinte */
      fetch: async function (id, o) {
        o = o || {}; var rep = o.onProgress || function () { }, man = null;
        if (enLigne()) { try { man = await M.getManifest(id); } catch (e) { if (!reseau(e)) return { ok: false, erreur: 'lecture', message: String(e && e.message || e) }; } }
        if (!man) { if (L) { var loc = await L.get(id); if (loc && loc.blob) return { ok: true, local: true, blob: async function () { return loc.blob; } }; } return { ok: false, erreur: enLigne() ? 'absent' : 'hors_ligne' }; }
        var parts = new Array(man.n), faits = 0, taches = [], i;
        for (i = 0; i < man.n; i++) (function (k) { taches.push(async function () { var u = await avecEssais(function () { return M.getChunk(cle(man.sha256, man.csize, k)); }, o.signal); if (!u) throw Err('morceau', 'Un morceau du fichier est introuvable sur le serveur.'); parts[k] = u; faits++; rep({ phase: 'lecture', pc: Math.round(90 * faits / man.n), morceaux: faits, n: man.n }); }); })(i);
        try { await pool(taches, o.parallele || 4, o.signal); } catch (e) { if (e && e.code === 'annule') return { ok: false, erreur: 'annule' }; return { ok: false, erreur: e && e.code === 'morceau' ? 'morceau' : 'lecture', message: String(e && e.message || e) }; }
        var h = Sha256(), taille = 0; parts.forEach(function (p) { h.add(p); taille += p.length; }); var sha = h.fin();
        if (sha !== man.sha256 || taille !== man.size) return { ok: false, erreur: 'empreinte', message: 'Le fichier reçu est corrompu (l’empreinte ne correspond pas) : il n’est pas ouvert.' };
        rep({ phase: 'fini', pc: 100 }); var blob = new Blob(parts, { type: man.type || '' }); return { ok: true, blob: async function () { return blob; }, meta: { name: man.name, type: man.type, size: man.size } };
      },
      /* envoie les fichiers gardés sur l'appareil quand la connexion est revenue */
      synchroniser: async function (o) {
        if (!L || !enLigne()) return { envoyes: 0, restants: L ? (await L.enAttente()).length : 0 }; var att = await L.enAttente(), ok = 0, ko = 0;
        for (var i = 0; i < att.length; i++) { var it = att[i], f = it.v.blob; if (!f.name) { try { f = new File([f], it.v.meta.name || 'fichier', { type: it.v.meta.type || '' }); } catch (e) { } } try { await envoyer(f, it.id.slice(2), it.id, o || {}); await L.retirer(it.id); ok++; } catch (e) { ko++; } }
        return { envoyes: ok, restants: ko };
      },
      enAttente: async function () { return L ? (await L.enAttente()).map(function (x) { return { id: x.id, name: x.v.meta && x.v.meta.name, size: x.v.meta && x.v.meta.size }; }) : []; }
    };
    return api;
  }

  /* ---------- magasins ---------- */
  /* table « media » de Supabase (aucun changement de schéma) : les morceaux sont des lignes « c:<empreinte>:<taille>:<n> » en base64 ; le manifeste une ligne « m:<empreinte> » en JSON */
  function magasinTable(sb, projetId) {
    var T = function () { return sb.from('media'); };
    function ver(r) { if (r && r.error) { var e = new Error(r.error.message || 'erreur'); e.status = r.status; e.code = r.error.code; throw e; } return r; }
    return {
      nom: 'table',
      putChunk: async function (k, u8) { ver(await T().upsert({ projet_id: projetId, id: k, data: b64(u8) }, { onConflict: 'projet_id,id' })); },
      getChunk: async function (k) { var r = ver(await T().select('data').eq('projet_id', projetId).eq('id', k).maybeSingle()); return r.data ? deB64(r.data.data) : null; },
      listChunks: async function (prefixe) { var out = [], from = 0, K = 1000; for (;;) { var r = ver(await T().select('id').eq('projet_id', projetId).like('id', prefixe + '%').range(from, from + K - 1)); (r.data || []).forEach(function (x) { out.push(x.id); }); if (!r.data || r.data.length < K) break; from += K; } return out; },
      putManifest: async function (id, obj) { ver(await T().upsert({ projet_id: projetId, id: id, data: JSON.stringify(obj) }, { onConflict: 'projet_id,id' })); },
      getManifest: async function (id) { var r = ver(await T().select('data').eq('projet_id', projetId).eq('id', id).maybeSingle()); if (!r.data) return null; try { var o = JSON.parse(r.data.data); return o && o.v === 2 ? o : null; } catch (e) { return null; } },
      listManifests: async function () { var r = ver(await T().select('id,data').eq('projet_id', projetId).like('id', 'm:%')); return (r.data || []).map(function (x) { try { return JSON.parse(x.data); } catch (e) { return null; } }).filter(Boolean); }
    };
  }
  /* seau de stockage Supabase « maquettes » (PRÉPARÉ, non activé : voir supabase/propositions/migration-seau-maquettes.sql) : morceaux = objets binaires, pas de base64, quota de stockage plutôt que de base */
  function magasinSeau(sb, projetId, seau) {
    seau = seau || 'maquettes'; var S = function () { return sb.storage.from(seau); }, chemin = function (k) { return projetId + '/' + k.replace(/:/g, '_'); };
    function ver(r) { if (r && r.error) { var e = new Error(r.error.message || 'erreur'); e.status = r.error.statusCode || r.status; throw e; } return r; }
    return {
      nom: 'seau',
      putChunk: async function (k, u8) { ver(await S().upload(chemin(k), new Blob([u8]), { upsert: true, contentType: 'application/octet-stream' })); },
      getChunk: async function (k) { var r = await S().download(chemin(k)); if (r.error) return null; return new Uint8Array(await r.data.arrayBuffer()); },
      listChunks: async function (prefixe) { var pre = prefixe.replace(/:/g, '_'), out = [], off = 0; for (;;) { var r = ver(await S().list(projetId, { limit: 1000, offset: off, search: pre })); (r.data || []).forEach(function (x) { if (x.name.indexOf(pre) === 0) out.push(x.name.replace(/^c_([0-9a-f]+)_(\d+)_(\d+)$/, 'c:$1:$2:$3')); }); if (!r.data || r.data.length < 1000) break; off += 1000; } return out; },
      putManifest: async function (id, obj) { ver(await S().upload(chemin(id), new Blob([JSON.stringify(obj)], { type: 'application/json' }), { upsert: true, contentType: 'application/json' })); },
      getManifest: async function (id) { var r = await S().download(chemin(id)); if (r.error) return null; try { var o = JSON.parse(await r.data.text()); return o && o.v === 2 ? o : null; } catch (e) { return null; } }
    };
  }
  /* magasin en mémoire (tests, avec pannes injectables) */
  function magasinMemoire(o) {
    o = o || {}; var C = {}, Mf = {}, S = { putChunk: 0, getChunk: 0 };
    return { nom: 'memoire', _c: C, _m: Mf, _s: S, panne: null, tailleMax: o.tailleMax || 0, latence: o.latence || 0,
      putChunk: async function (k, u8) { S.putChunk++; if (this.latence) await dormir(this.latence); if (this.tailleMax && u8.length > this.tailleMax) { var e = new Error('413 Payload Too Large'); e.status = 413; throw e; } if (this.panne && this.panne(k, 'put', S)) { var e2 = new Error('Failed to fetch'); throw e2; } C[k] = new Uint8Array(u8); },
      getChunk: async function (k) { S.getChunk++; if (this.panne && this.panne(k, 'get', S)) throw new Error('Failed to fetch'); return C[k] ? new Uint8Array(C[k]) : null; },
      listChunks: async function (p) { return Object.keys(C).filter(function (k) { return k.indexOf(p) === 0; }); },
      putManifest: async function (id, obj) { if (this.panne && this.panne(id, 'manifeste', S)) throw new Error('Failed to fetch'); Mf[id] = JSON.parse(JSON.stringify(obj)); },
      getManifest: async function (id) { if (this.panne && this.panne(id, 'getm', S)) throw new Error('Failed to fetch'); return Mf[id] ? JSON.parse(JSON.stringify(Mf[id])) : null; },
      listManifests: async function () { return Object.keys(Mf).map(function (k) { return Mf[k]; }); } };
  }

  /* ---------- branchement sur « PILOTAGE_BLOBS » (upload / fetch utilisés par tous les dépôts) ---------- */
  /* o : { ancien:{upload,fetch} (une ligne par fichier, inchangé), creerMagasin:()=>magasin, local, fournisseur, enLigne:()=>bool, ui:()=>{debut(nom,annuler)->{maj(p),fin(r)}}|null, info:(texte)=>void }
     Les petits fichiers (3 Mo et moins : photos, plans) gardent l'ancien format ; les gros passent par le moteur. L'ancien format se lit toujours (identifiants sans « m: »). */
  function brancher(o) {
    var E = null; function moteur() { return E || (E = creerMoteur({ magasin: o.creerMagasin(), local: o.local || null, fournisseur: o.fournisseur, enLigne: o.enLigne })); }
    var msgPhase = { empreinte: 'Préparation du fichier (empreinte)…', envoi: 'Envoi…', adaptation: 'Connexion limitée : envoi en morceaux plus petits…', lecture: 'Lecture…', local: 'Gardé sur cet appareil', fini: 'Terminé' };
    function suivi(nom, titre) { var ui = o.ui && o.ui(), ac = new AbortController(), h = ui ? ui.debut(nom, function () { ac.abort(); }, titre) : null; return { ac: ac, h: h, rep: function (p) { if (h) h.maj(p, msgPhase[p.phase] || ''); } }; }
    return {
      gros: true,
      moteur: moteur,
      limite: function (f, ctx) { return moteur().limite(f, ctx); },
      upload: async function (b, opt) {
        if (!b || b.size <= PETIT) return o.ancien.upload(b);
        var sv = suivi(b.name || 'fichier', 'Envoi'); try { var r = await moteur().upload(b, Object.assign({ signal: sv.ac.signal, onProgress: sv.rep }, opt || {})); if (sv.h) sv.h.fin(r); if (r.local && o.info) o.info(r.coupure ? 'Connexion perdue : le fichier est gardé sur cet appareil et sera envoyé dès que possible.' : 'Hors connexion : le fichier est gardé sur cet appareil et sera envoyé dès que la connexion revient.'); return { id: r.id, local: !!r.local }; }
        catch (e) { if (sv.h) sv.h.fin(null, e); throw e; }
      },
      fetch: async function (id, opt) {
        if (!/^m:/.test(String(id))) return o.ancien.fetch(id);
        var sv = suivi('Lecture du fichier', 'Lecture'); try { var r = await moteur().fetch(id, Object.assign({ signal: sv.ac.signal, onProgress: sv.rep }, opt || {})); if (sv.h) sv.h.fin(r.ok ? r : null, r.ok ? null : { message: r.message || (r.erreur === 'hors_ligne' ? 'Hors connexion : ce fichier n’est pas encore sur cet appareil.' : 'Fichier introuvable.') }); return r; }
        catch (e) { if (sv.h) sv.h.fin(null, e); throw e; }
      },
      synchroniser: function () { return moteur().synchroniser({}); },
      enAttente: function () { return moteur().enAttente(); },
      usage: async function () { var m = moteur(); var mg = o.creerMagasin(); if (!mg.listManifests) return null; var L = await mg.listManifests(), t = 0; L.forEach(function (x) { t += x.size || 0; }); return { fichiers: L.length, octets: t }; }
    };
  }

  var API = { brancher: brancher, creerMoteur: creerMoteur, creerLocal: creerLocal, magasinTable: magasinTable, magasinSeau: magasinSeau, magasinMemoire: magasinMemoire, limite: limite, estMaquette: estMaquette, LIMITES: LIMITES, PETIT: PETIT, MORCEAU: MORCEAU, Sha256: Sha256, mo: mo, b64: b64, deB64: deB64 };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.GrosFichiers = API;
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
/*GROS-FICHIERS-END*/
