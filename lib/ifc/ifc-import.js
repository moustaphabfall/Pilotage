/*IFC-IMPORT-BEGIN*/
/* Import d'un modèle IFC lu (voir ifc-lecteur.js) dans les données de l'application, sans nouveau schéma : champs optionnels seulement.
   Logique pure : aucune page, aucun réseau. Les fonctions de l'application (uid, nextTaskId, taskBase, ensureZoneFamille…) sont passées par « H »
   (valeurs de repli fournies pour les tests). Rapprochement par identifiant unique (GUID) : un réimport ne crée jamais de doublon.
   Tout arrive « à valider » ; rien n'est validé automatiquement ; rien n'est perdu (les données saisies par l'utilisateur ne sont jamais écrasées). */
(function (root) {
  'use strict';
  var Geom = (typeof require === 'function' && typeof module !== 'undefined') ? require('./ifc-geom.js') : root.IfcGeom;
  var Nom = (typeof require === 'function' && typeof module !== 'undefined') ? require('./ifc-nomenclature.js') : root.IfcNomenclature;
  var NOM_MAX_CAR = 2500000; /* au-delà, les jeux de propriétés détaillés ne sont pas gardés (stockage local limité) */
  var LIB_QTE = 'Quantité calculée depuis la maquette';
  var SING = { ouverture: 'Ouverture', mur: 'Mur', dalle: 'Dalle', toit: 'Toiture', porte: 'Porte', fenetre: 'Fenêtre', poteau: 'Poteau', poutre: 'Poutre', escalier: 'Escalier', rampe: 'Rampe', revetement: 'Revêtement', fondation: 'Fondation', 'garde-corps': 'Garde-corps', equipement: 'Équipement', proxy: 'Objet', assemblage: 'Assemblage', autre: 'Élément' };
  var PLUR = { ouverture: 'Ouvertures de mur', mur: 'Murs', dalle: 'Dalles', toit: 'Toitures', porte: 'Portes', fenetre: 'Fenêtres', poteau: 'Poteaux', poutre: 'Poutres', escalier: 'Escaliers', rampe: 'Rampes', revetement: 'Revêtements', fondation: 'Fondations', 'garde-corps': 'Garde-corps', equipement: 'Équipements', proxy: 'Objets génériques', assemblage: 'Assemblages', autre: 'Autres éléments' };
  /* classement interne (mêmes entrées que le classement interne existant de la liste unique d'ouvrages) */
  var CL = {
    sol: { systeme: 'interne', table: 'elements', code: 'EL.SOL', libelle: 'Sols', niveau: 2 }, mur: { systeme: 'interne', table: 'elements', code: 'EL.MUR', libelle: 'Murs', niveau: 2 },
    plafond: { systeme: 'interne', table: 'elements', code: 'EL.PLAFOND', libelle: 'Plafonds', niveau: 2 }, structure: { systeme: 'interne', table: 'elements', code: 'EL.STRUCTURE', libelle: 'Structure', niveau: 2 },
    ouverture: { systeme: 'interne', table: 'elements', code: 'EL.OUVERTURE', libelle: 'Ouvertures', niveau: 2 }, element: { systeme: 'interne', table: 'elements', code: 'EL', libelle: 'Éléments de construction', niveau: 1 }, piece: { systeme: 'interne', table: 'espaces', code: 'ES.PIECE', libelle: 'Pièces', niveau: 2 }
  };
  /* règles de correspondance par défaut : catégorie du lecteur -> type d'ouvrage. sure=false : à faire valider par l'utilisateur */
  var REGLES_DEFAUT = {
    mur: { ftId: 'ft-base-murs', base: true, nom: 'Murs', icone: '🧱', fam: 'ft-base-murs', cl: 'mur', sure: true, aide: 'Les murs rejoignent la famille de base « Murs ».' },
    dalle: { ftId: 'ft-base-sols', base: true, nom: 'Sols', icone: '🟫', fam: 'ft-base-sols', cl: 'sol', sure: false, aide: 'Une dalle peut être un sol, un plafond ou une toiture : elle est rangée dans les sols par défaut.' },
    toit: { ftId: 'ft-ifc-toit', nom: 'Toitures (maquette)', icone: '🏠', fam: 'ft-base-plafonds', cl: 'plafond', sure: false, aide: 'Une toiture est rangée avec les plafonds, dans un type « Toitures (maquette) ».' },
    porte: { ftId: 'ft-ifc-porte', nom: 'Portes (maquette)', icone: '🚪', fam: null, cl: 'ouverture', sure: true, aide: 'Les portes sont rangées dans un type « Portes (maquette) ».' },
    fenetre: { ftId: 'ft-ifc-fenetre', nom: 'Fenêtres (maquette)', icone: '🪟', fam: null, cl: 'ouverture', sure: true, aide: 'Les fenêtres sont rangées dans un type « Fenêtres (maquette) ».' },
    poteau: { ftId: 'ft-ifc-poteau', nom: 'Poteaux (maquette)', icone: '🏛️', fam: null, cl: 'structure', sure: true, aide: 'Les poteaux sont rangés avec la structure.' },
    poutre: { ftId: 'ft-ifc-poutre', nom: 'Poutres (maquette)', icone: '📏', fam: null, cl: 'structure', sure: true, aide: 'Les poutres sont rangées avec la structure.' },
    escalier: { ftId: 'ft-ifc-escalier', nom: 'Escaliers (maquette)', icone: '🪜', fam: null, cl: 'element', sure: true, aide: 'Les escaliers ont leur propre type.' },
    rampe: { ftId: 'ft-ifc-rampe', nom: 'Rampes (maquette)', icone: '♿', fam: null, cl: 'element', sure: true, aide: 'Les rampes ont leur propre type.' },
    revetement: { ftId: 'ft-ifc-revetement', nom: 'Revêtements (maquette)', icone: '🎨', fam: null, cl: 'element', sure: false, aide: 'Un revêtement peut être au sol, au mur ou au plafond : il garde son propre type tant que vous ne choisissez pas.' },
    'revetement-sol': { ftId: 'ft-base-sols', base: true, nom: 'Sols', icone: '🟫', fam: 'ft-base-sols', cl: 'sol', sure: true, aide: 'Un revêtement de sol rejoint les sols.' },
    'revetement-plafond': { ftId: 'ft-base-plafonds', base: true, nom: 'Plafonds', icone: '🔳', fam: 'ft-base-plafonds', cl: 'plafond', sure: true, aide: 'Un revêtement de plafond rejoint les plafonds.' },
    'revetement-mur': { ftId: 'ft-base-murs', base: true, nom: 'Murs', icone: '🧱', fam: 'ft-base-murs', cl: 'mur', sure: true, aide: 'Un revêtement de mur rejoint les murs.' },
    fondation: { ftId: 'ft-ifc-fondation', nom: 'Fondations (maquette)', icone: '⛏️', fam: null, cl: 'structure', sure: true, aide: 'Les fondations sont rangées avec la structure.' },
    'mur-cloison': { ftId: 'ft-ifc-cloison', nom: 'Cloisons (maquette)', icone: '🚧', fam: 'ft-base-murs', cl: 'mur', sure: true, aide: 'Un mur de moins de 10 cm d’épaisseur est classé cloison (seuil modifiable dans les paramètres avancés) ; son épaisseur exacte est conservée en centimètres.' },
    'mur-voile': { ftId: 'ft-ifc-voile', nom: 'Voiles (maquette)', icone: '🧱', fam: 'ft-base-murs', cl: 'mur', sure: true, aide: 'Un mur à usage structurel (porteur, contreventement, soutènement) est un voile : type « Voiles (maquette) » rattaché aux murs.' },
    ouverture: { ftId: 'ft-ifc-ouverture', nom: 'Ouvertures de mur (maquette)', icone: '🕳️', fam: null, cl: 'ouverture', sure: false, aide: 'Ouverture posée dans un mur (réservation, baie) : à préciser.' },
    'garde-corps': { ftId: 'ft-ifc-garde-corps', nom: 'Garde-corps (maquette)', icone: '🛡️', fam: null, cl: 'element', sure: true, aide: 'Les garde-corps ont leur propre type.' },
    equipement: { ftId: 'ft-ifc-equipement', nom: 'Équipements (maquette)', icone: '🔧', fam: null, cl: 'element', sure: false, aide: 'Les équipements (mobilier, installations) sont rangés dans un type commun ; leur métier est à préciser.' },
    proxy: { ftId: 'ft-ifc-proxy', nom: 'Objets génériques (maquette)', icone: '📦', fam: null, cl: 'element', sure: false, aide: 'Un objet générique n’a pas de nature connue : il est rangé à part, à vous de le classer.' },
    assemblage: { ftId: 'ft-ifc-assemblage', nom: 'Assemblages (maquette)', icone: '🧩', fam: null, cl: 'element', sure: false, aide: 'Un assemblage regroupe plusieurs éléments.' },
    autre: { ftId: 'ft-ifc-autre', nom: 'Autres éléments (maquette)', icone: '▫️', fam: null, cl: 'element', sure: false, aide: 'Élément dont la nature n’est pas reconnue.' }
  };
  var PARAMS_DEFAUT = { tolerance_m: 0.01, categories_defaut_exclues_au_dela: 3000, seuil_cloison_m: 0.10 };
  function cleRegle(e, P) { var seuil = P && P.seuil_cloison_m != null ? P.seuil_cloison_m : PARAMS_DEFAUT.seuil_cloison_m; if (e.cat === 'mur' && e.sousCat === 'voile') return 'mur-voile'; if (e.cat === 'mur' && e.axe && e.axe.W > 0 && e.axe.W < seuil) return 'mur-cloison'; return e.cat === 'revetement' && e.sousCat ? 'revetement-' + e.sousCat : e.cat; }

  function clone(o) { return o === undefined ? undefined : JSON.parse(JSON.stringify(o)); }
  function r3(v) { return Math.round(v * 1000) / 1000; }
  function norm(s) { return String(s == null ? '' : s).trim(); }
  function cyrb(str) { var h1 = 0xdeadbeef, h2 = 0x41c6ce57, i, ch; for (i = 0; i < str.length; i++) { ch = str.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); } h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909); return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36); }
  function arr(a) { return Array.isArray(a) ? a : []; }

  /* ---------- fonctions de l'application (repli simple pour les tests) ---------- */
  function helpers(H, st) {
    H = H || {}; var G = (typeof window !== 'undefined') ? window : {};
    var seq = 0;
    var h = {
      uid: H.uid || G.uid || function (p) { seq++; return p + '-' + Date.now().toString(36) + seq.toString(36) + Math.random().toString(36).slice(2, 5); },
      nextTaskId: H.nextTaskId || (typeof G.nextTaskId === 'function' ? G.nextTaskId : function () { st.nextNum = st.nextNum || 1; var id = 'T-' + String(st.nextNum).padStart(3, '0'); st.nextNum++; return id; }),
      taskBase: H.taskBase || (typeof G.taskBase === 'function' ? G.taskBase : function (id, quoi, niveau, extra) { return Object.assign({ id: id, quoi: quoi, quand: '', ou: '', niveau: niveau, zone: '', zoneChantierId: null, zoneChantierIds: [], zoneFamilleId: null, quadrant: 'planifier', portee: 'specifique', etat: 'afaire', dureeEstimee: 1, dependances: [], comment: '', photos: [], planUrl: '', illu: '', notes: '', sousTaches: [], scenario: null, pos: null, lotId: null, historique: [{ date: new Date().toLocaleDateString('fr-FR'), champ: 'Création', ancienne: '—', nouvelle: quoi }] }, extra || {}); }),
      today: H.today || (typeof G.todayISO === 'function' ? G.todayISO : function () { return new Date().toISOString().slice(0, 10); }),
      me: H.me || (typeof G.pilotageMe === 'function' ? G.pilotageMe : function () { return null; })
    };
    h.ensureZoneFamille = H.ensureZoneFamille || (typeof G.ensureZoneFamille === 'function' ? G.ensureZoneFamille : function (ft, zid, niv) {
      var zf = st.zoneFamilles.find(function (z) { return z.familleTypeId === ft.id && (zid ? z.zoneChantierId === zid : (!z.zoneChantierId && z.niveau === niv)); });
      if (!zf) { zf = { id: h.uid('F'), zoneChantierId: zid || null, familleTypeId: ft.id, entreprise: null, responsableId: null, securite: {}, hygiene: { propre: false, range: false }, actions: [], familleBaseId: ft.familleBaseId || null }; if (!zid) zf.niveau = niv; st.zoneFamilles.push(zf); }
      return zf;
    });
    return h;
  }
  function assurer(st) {
    ['batiments', 'niveaux', 'zonesChantier', 'zoneFamilles', 'tasks', 'plans', 'ged', 'gedMasques', 'familleTypes', 'ifcImports'].forEach(function (k) { if (!Array.isArray(st[k])) st[k] = []; });
    if (!st.nivBat) st.nivBat = {}; if (!st.niveauCotes) st.niveauCotes = {}; if (!st.ifcRegles) st.ifcRegles = { map: {}, valide: null, params: clone(PARAMS_DEFAUT) };
    if (!st.ifcRegles.map) st.ifcRegles.map = {}; if (!st.ifcRegles.params) st.ifcRegles.params = clone(PARAMS_DEFAUT);
  }
  var SLICES = ['batiments', 'niveaux', 'nivBat', 'niveauCotes', 'zonesChantier', 'zoneFamilles', 'tasks', 'plans', 'ged', 'gedMasques', 'familleTypes', 'ifcImports', 'ifcRegles', 'nextNum', 'perimetre', 'nomenclature'];

  /* ---------- règles : ce que le fichier contient, et la correspondance proposée pour chaque catégorie ---------- */
  function reglesDuModele(M, st, cats) {
    var cnt = {}; arr(M.elements).forEach(function (e) { if (cats && !cats[e.cat]) return; var k = cleRegle(e, st && st.ifcRegles && st.ifcRegles.params); if (!cnt[k]) cnt[k] = { cle: k, n: 0, classes: {}, ex: [] }; cnt[k].n++; cnt[k].classes[e.classe] = 1; if (cnt[k].ex.length < 3) cnt[k].ex.push(e.nom); });
    var user = (st && st.ifcRegles && st.ifcRegles.map) || {};
    return Object.keys(cnt).map(function (k) {
      var d = REGLES_DEFAUT[k] || REGLES_DEFAUT.autre, o = cnt[k];
      var choix = user[k] || null;
      return { cle: k, n: o.n, classes: Object.keys(o.classes), exemples: o.ex, defaut: d.ftId, ftId: choix && choix.ftId || d.ftId, nom: choix && choix.nom || d.nom, sure: d.sure && !choix, personnalise: !!choix, aide: d.aide, icone: d.icone };
    }).sort(function (a, b) { return b.n - a.n; });
  }
  function regleDe(st, e) { var k = cleRegle(e, st.ifcRegles && st.ifcRegles.params), d = REGLES_DEFAUT[k] || REGLES_DEFAUT.autre, u = st.ifcRegles && st.ifcRegles.map && st.ifcRegles.map[k]; return u ? { cle: k, ftId: u.ftId, nom: u.nom || d.nom, icone: d.icone, fam: u.fam !== undefined ? u.fam : d.fam, cl: u.cl || d.cl, base: !!u.base } : { cle: k, ftId: d.ftId, nom: d.nom, icone: d.icone, fam: d.fam, cl: d.cl, base: !!d.base }; }
  function assurerType(st, r) {
    var ft = (st.familleTypes || []).find(function (f) { return f.id === r.ftId; });
    if (!ft) { ft = { id: r.ftId, nom: r.nom, icone: r.icone, items: ['Zone sécurisée', 'Zone propre en fin d\'intervention'], lot: null, familleBaseId: r.fam || null, classe: clone(CL[r.cl] || CL.element), ifcClasses: [] }; st.familleTypes.push(ft); }
    else if (!ft.classe && CL[r.cl]) ft.classe = clone(CL[r.cl]);
    return ft;
  }

  /* ---------- quantités de la maquette (jamais mêlées aux quantités d'un devis) ---------- */
  function qteMaquette(e) {
    var q = e.qto || {}, v = {}, src = {}, ax = e.axe;
    function pose(k, val, s) { if (val != null && isFinite(val)) { v[k] = r3(val); src[k] = s; } }
    function pref(k, noms, geo, sg) { var i; for (i = 0; i < noms.length; i++) if (typeof q[noms[i]] === 'number') { pose(k, q[noms[i]], 'fichier'); return; } if (geo != null) pose(k, geo, sg || 'calcul'); }
    pref('hauteur', ['Height', 'Depth'], e.hauteurGeo);
    if (e.cat === 'mur' || e.cat === 'poutre' || e.cat === 'garde-corps') { pref('longueur', ['Length'], ax ? ax.L : null); pref('epaisseur', ['Width'], ax ? ax.W : null); }
    else if (e.cat === 'poteau') { pref('epaisseur', ['Width'], ax ? Math.min(ax.L, ax.W) : null); }
    if (e.cat === 'mur') { pref('surface', ['NetSideArea', 'GrossSideArea'], (v.longueur != null && v.hauteur != null) ? v.longueur * v.hauteur : null); }
    else if (e.cat === 'porte' || e.cat === 'fenetre') { if (e.largeurDecl != null) pose('largeur', e.largeurDecl, 'fichier'); else if (ax) pose('largeur', ax.L, 'calcul'); if (e.hauteurDecl != null) pose('hauteur', e.hauteurDecl, 'fichier'); pref('surface', ['Area'], (v.largeur != null && v.hauteur != null) ? v.largeur * v.hauteur : null); }
    else if (e.cat === 'dalle' || e.cat === 'toit' || e.cat === 'revetement' || e.cat === 'escalier' || e.cat === 'rampe') { pref('surface', ['NetArea', 'GrossArea', 'GrossFootprintArea', 'NetFootprintArea', 'Area'], e.aireGeo); if (e.cat === 'dalle' || e.cat === 'toit') pref('epaisseur', ['Width', 'Depth'], e.hauteurGeo); }
    pref('volume', ['NetVolume', 'GrossVolume', 'Volume'], e.volumeGeo);
    if (typeof q.GrossWeight === 'number') pose('masse_kg', q.GrossWeight, 'fichier'); else if (typeof q.NetWeight === 'number') pose('masse_kg', q.NetWeight, 'fichier');
    var pr = null;
    if (e.cat === 'mur' || e.cat === 'dalle' || e.cat === 'toit' || e.cat === 'revetement') pr = v.surface != null ? { k: 'surface', v: v.surface, u: 'm²' } : null;
    else if (e.cat === 'poutre' || e.cat === 'garde-corps') pr = v.longueur != null ? { k: 'longueur', v: v.longueur, u: 'm' } : null;
    else if (e.cat === 'poteau') pr = v.hauteur != null ? { k: 'hauteur', v: v.hauteur, u: 'm' } : null;
    else if (e.cat === 'fondation') pr = v.volume != null ? { k: 'volume', v: v.volume, u: 'm³' } : null;
    if (!pr) pr = { k: 'nombre', v: 1, u: 'u' };
    v.nombre = 1;
    var tout = Object.keys(src).map(function (k) { return src[k]; }), sources = tout.indexOf('fichier') >= 0 ? (tout.indexOf('calcul') >= 0 ? 'fichier et calcul' : 'fichier') : (tout.length ? 'calcul' : 'comptage');
    return { libelle: LIB_QTE, principale: pr, valeurs: v, sources: src, origine: sources };
  }

  /* ---------- plan vectoriel d'un niveau et repère d'image ---------- */
  function repereNiveau(vec) {
    var pts = [];
    arr(vec.pieces).forEach(function (p) { arr(p.pts).forEach(function (q) { pts.push(q); }); });
    arr(vec.murs).forEach(function (m) { pts.push(m.a); pts.push(m.b); arr(m.pts).forEach(function (q) { pts.push(q); }); });
    arr(vec.ouvertures).forEach(function (o) { pts.push(o.a); pts.push(o.b); });
    arr(vec.escaliers).forEach(function (s) { arr(s.pts).forEach(function (q) { pts.push(q); }); });
    if (!pts.length) return null;
    var b = Geom.boite(pts), marge = Math.max(0.5, 0.03 * Math.max(b[2] - b[0], b[3] - b[1])), Wm = b[2] - b[0] + 2 * marge, Hm = b[3] - b[1] + 2 * marge;
    var ppm = Math.min(100, 2000 / Math.max(Wm, Hm));
    return { origine: 'ifc', x0: r3(b[0]), y0: r3(b[1]), x1: r3(b[2]), y1: r3(b[3]), marge_m: r3(marge), px_par_m: r3(ppm), w: Math.ceil(Wm * ppm), h: Math.ceil(Hm * ppm), yVersLeBas: true };
  }
  function versNorm(R, x, y) { return [Math.round(((x - R.x0 + R.marge_m) * R.px_par_m / R.w) * 10000) / 10000, Math.round(((R.y1 + R.marge_m - y) * R.px_par_m / R.h) * 10000) / 10000]; }
  function svgFond(vec, R) {
    var s = R.px_par_m, X = function (x) { return r3((x - R.x0 + R.marge_m) * s); }, Y = function (y) { return r3((R.y1 + R.marge_m - y) * s); }, o = [];
    o.push('<svg xmlns="http://www.w3.org/2000/svg" width="' + R.w + '" height="' + R.h + '" viewBox="0 0 ' + R.w + ' ' + R.h + '"><rect width="100%" height="100%" fill="#ffffff"/>');
    arr(vec.pieces).forEach(function (p) { o.push('<polygon points="' + p.pts.map(function (q) { return X(q[0]) + ',' + Y(q[1]); }).join(' ') + '" fill="#eef3f7" stroke="#9fb3c2" stroke-width="1"/>'); });
    arr(vec.murs).forEach(function (m) { if (m.pts) o.push('<polygon points="' + m.pts.map(function (q) { return X(q[0]) + ',' + Y(q[1]); }).join(' ') + '" fill="#2b2f33"/>'); else o.push('<line x1="' + X(m.a[0]) + '" y1="' + Y(m.a[1]) + '" x2="' + X(m.b[0]) + '" y2="' + Y(m.b[1]) + '" stroke="#2b2f33" stroke-width="' + Math.max(1.5, r3(m.epaisseur * s)) + '" stroke-linecap="butt"/>'); });
    arr(vec.ouvertures).forEach(function (a) { o.push('<line x1="' + X(a.a[0]) + '" y1="' + Y(a.a[1]) + '" x2="' + X(a.b[0]) + '" y2="' + Y(a.b[1]) + '" stroke="' + (a.type === 'porte' ? '#CC5F00' : '#2E86AB') + '" stroke-width="' + Math.max(2, r3(0.1 * s)) + '"/>'); });
    arr(vec.escaliers).forEach(function (a) { o.push('<polygon points="' + a.pts.map(function (q) { return X(q[0]) + ',' + Y(q[1]); }).join(' ') + '" fill="none" stroke="#7F8C8D" stroke-dasharray="4 3"/>'); });
    o.push('</svg>'); return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(o.join(''));
  }

  /* ---------- l'état voulu à partir du modèle ---------- */
  function guidBat(M, b) { return b.guid || ('projet:' + M.projet.guid + ':batiment'); }
  function guidNiv(M, n) { return n.guid || ('projet:' + M.projet.guid + ':niveau:' + n.nom + ':' + n.cote); }
  function nomPiece(s) { var a = norm(s.nom), b = norm(s.nomLong); return b ? (a && a !== b ? a + ' — ' + b : b) : (a || 'Pièce'); }
  function filtrer(M, f) {
    f = f || {}; var cats = f.categories, nivs = f.niveaux;
    var xe = f.excluEl || {}, xs = f.excluEsp || {};
    var elems = arr(M.elements).filter(function (e) { if (cats && !cats[e.cat]) return false; if (xe[e.id]) return false; if (nivs && e.niveauId != null && nivs[e.niveauId] === false) return false; return e.niveauId != null; });
    var esp = arr(M.espaces).filter(function (s) { if (xs[s.id]) return false; if (nivs && s.niveauId != null && nivs[s.niveauId] === false) return false; return true; });
    return { elements: elems, espaces: esp };
  }
  function voulu(M, st, f) {
    var P = filtrer(M, f), lnk = { bat: {}, niv: {}, esp: {}, el: {} }, o = { batiments: [], niveaux: [], pieces: [], elements: [] };
    arr(M.batiments).forEach(function (b) { var g = guidBat(M, b); lnk.bat[b.id] = g; o.batiments.push({ guid: g, nom: norm(b.nom) || 'Bâtiment', src: b }); });
    arr(M.niveaux).forEach(function (n) { if (f && f.niveaux && f.niveaux[n.id] === false) return; var g = guidNiv(M, n); lnk.niv[n.id] = g; o.niveaux.push({ guid: g, nom: norm(n.nom), cote: n.cote, hauteur: n.hauteur, batGuid: lnk.bat[n.batimentId], vec: n.vec, src: n }); });
    P.espaces.forEach(function (s) { lnk.esp[s.id] = s.guid; });
    P.espaces.forEach(function (s) { o.pieces.push({ guid: s.guid, nom: nomPiece(s), niveauGuid: lnk.niv[s.niveauId], parentGuid: s.parentEspaceId != null ? lnk.esp[s.parentEspaceId] : null, poly: s.poly, pt: s.pt, surface: s.surface, hauteur: s.hauteur, src: s }); });
    var vus = {}; P.elements.forEach(function (e) { if (vus[e.guid]) return; vus[e.guid] = 1; o.elements.push({ guid: e.guid, nom: norm(e.nom), niveauGuid: lnk.niv[e.niveauId], espaceGuid: e.espaceId != null ? lnk.esp[e.espaceId] : null, cat: e.cat, regle: regleDe(st, e), qte: qteMaquette(e), src: e }); });
    return { o: o, lnk: lnk };
  }
  function polyVecPieces(p) { return p.poly ? p.poly.map(function (q) { return [r3(q[0]), r3(q[1])]; }) : null; }
  function sigPiece(p) { return cyrb(JSON.stringify([p.nom, p.niveauGuid, polyVecPieces(p), p.surface != null ? r3(p.surface) : null, p.hauteur != null ? r3(p.hauteur) : null, p.parentGuid || null])); }
  function vecElement(e) {
    var s = e.src, o = { unit: 'm', origine: 'ifc', confiance: 1, z0: s.zRel != null ? r3(s.zRel) : (s.zmin != null ? r3(s.zmin) : null), hauteur: s.hauteurGeo != null ? r3(s.hauteurGeo) : null };
    if ((s.cat === 'mur' || s.cat === 'porte' || s.cat === 'fenetre' || s.cat === 'poutre' || s.cat === 'garde-corps') && s.axe) { o.kind = 'segment'; o.a = s.axe.a; o.b = s.axe.b; o.epaisseur = s.axe.W; if (s.cat === 'mur' && s.rempli != null && s.rempli < 0.75) o.pts = s.contour; if (s.cat === 'porte' || s.cat === 'fenetre') o.largeur = s.largeurDecl != null ? s.largeurDecl : s.axe.L; }
    else if (s.contour) { o.kind = 'poly'; o.pts = s.contour; if (s.trous) o.trous = s.trous; if (s.centre) o.c = s.centre; }
    else if (s.pt) { o.kind = 'point'; o.c = s.pt; }
    else return null;
    return o;
  }
  function sigElement(e) { return cyrb(JSON.stringify([e.nom, e.niveauGuid, e.espaceGuid || null, e.src.classe, e.cat, vecElement(e), e.qte.principale, e.src.materiau ? e.src.materiau.nom : null, e.src.typeNom || null])); }

  /* ---------- index de l'existant par GUID ---------- */
  function indexer(st) {
    var I = { bat: {}, niv: {}, esp: {}, el: {}, plan: {}, revit: {} };
    arr(st.batiments).forEach(function (b) { if (b && b.ifcGuid) I.bat[b.ifcGuid] = b; });
    Object.keys(st.niveauCotes || {}).forEach(function (n) { var c = st.niveauCotes[n]; if (c && c.ifcGuid) I.niv[c.ifcGuid] = { nom: n, c: c }; });
    arr(st.zonesChantier).forEach(function (z) { if (z && z.ifcGuid) I.esp[z.ifcGuid] = z; });
    arr(st.tasks).forEach(function (t) { if (t && t.ifcGuid) { I.el[t.ifcGuid] = t; var rv = (t.dwfx && t.dwfx.idRevit) || (t.ifc && t.ifc.tag); if (rv) I.revit[rv] = t; } });
    arr(st.plans).forEach(function (p) { if (p && p.ifcGuidNiveau) I.plan[p.ifcGuidNiveau] = p; });
    return I;
  }
  function champsModifies(avant, apres) { var o = []; Object.keys(apres).forEach(function (k) { if (JSON.stringify(avant[k]) !== JSON.stringify(apres[k])) o.push(k); }); return o; }

  /* ---------- étape 1 : calculer ce qui sera ajouté / modifié / supprimé (rien n'est écrit) ---------- */
  function calculer(M, st, f) {
    var V = voulu(M, st, f), o = V.o, I = indexer(st), diff = [], present = {}, k;
    function add(type, op, guid, nom, extra) { diff.push(Object.assign({ cle: type + ':' + guid, type: type, op: op, guid: guid, nom: nom }, extra || {})); }
    o.batiments.forEach(function (b) { present['bat:' + b.guid] = 1; var ex = I.bat[b.guid]; if (!ex) add('batiment', 'ajout', b.guid, b.nom); else if (norm(ex.ifcNom) !== b.nom) add('batiment', 'modif', b.guid, b.nom, { champs: ['nom'], avant: ex.nom }); });
    o.niveaux.forEach(function (n) { present['niv:' + n.guid] = 1; var ex = I.niv[n.guid]; if (!ex) add('niveau', 'ajout', n.guid, n.nom, { cote: n.cote }); else { var c = ex.c, ch = []; var cref = c.ifcCote != null ? c.ifcCote : c.cote; if (cref != null && Math.abs(cref - n.cote) > 0.005) ch.push('cote'); if (n.hauteur != null && c.haut != null && Math.abs(c.haut - n.hauteur) > 0.005) ch.push('hauteur'); if (ch.length) add('niveau', 'modif', n.guid, ex.nom, { champs: ch, avant: c.cote, apres: n.cote }); } });
    o.pieces.forEach(function (p) { present['esp:' + p.guid] = 1; var ex = I.esp[p.guid], sg = sigPiece(p); if (!ex) add('piece', 'ajout', p.guid, p.nom, { niveauGuid: p.niveauGuid, surface: p.surface }); else if (!ex.ifc || ex.ifc.sig !== sg) add('piece', 'modif', p.guid, ex.nom, { niveauGuid: p.niveauGuid, champs: (function () { var ch = []; var old = ex.ifc || {}; if (old.nomImport !== p.nom) ch.push('nom'); if (JSON.stringify(old.poly) !== JSON.stringify(polyVecPieces(p))) ch.push('contour'); if (old.surface != null && p.surface != null && Math.abs(old.surface - p.surface) > 0.01) ch.push('surface'); if (!ch.length) ch.push('données'); return ch; })(), avant: ex.ifc && ex.ifc.surface, apres: p.surface }); });
    var dw = M.source === 'dwfx';
    o.elements.forEach(function (e) { present['el:' + e.guid] = 1; var ex = I.el[e.guid] || (e.src.idRevit && I.revit[e.src.idRevit]) || null, sg = sigElement(e); if (ex && ex.ifcGuid !== e.guid) present['el:' + ex.ifcGuid] = 1; if (!ex) add('element', 'ajout', e.guid, e.nom, { niveauGuid: e.niveauGuid, cat: e.cat }); else if (dw && ex.ifc && ex.ifc.source !== 'dwfx') { if (!ex.dwfx || ex.dwfx.sig !== sg) add('element', 'modif', e.guid, ex.quoi, { niveauGuid: e.niveauGuid, cat: e.cat, champs: ['propriétés et feuille DWFX'], enrichi: true }); } else if (!ex.ifc || ex.ifc.sig !== sg) add('element', 'modif', e.guid, ex.quoi, { niveauGuid: e.niveauGuid, cat: e.cat, champs: (function () { var ch = [], old = ex.ifc || {}; if (old.nomImport !== e.nom) ch.push('nom'); if (old.niveauGuid !== e.niveauGuid) ch.push('niveau'); if (JSON.stringify(old.vec) !== JSON.stringify(vecElement(e))) ch.push('géométrie'); if (JSON.stringify(old.qte) !== JSON.stringify(e.qte.principale)) ch.push('quantité'); if (old.classe !== e.src.classe) ch.push('classe'); if (!ch.length) ch.push('données'); return ch; })(), avant: ex.ifc && ex.ifc.qte, apres: e.qte.principale }); });
    /* supprimés : présents dans l'application, liés à ce projet IFC, absents du nouveau fichier (dans le périmètre choisi) */
    var projG = M.projet.guid, nivsOk = {}; o.niveaux.forEach(function (n) { nivsOk[n.guid] = 1; });
    Object.keys(I.esp).forEach(function (g) { var z = I.esp[g]; if (!present['esp:' + g] && z.ifc && z.ifc.projet === projG && !z.ifc.retire && (!z.ifc.niveauGuid || nivsOk[z.ifc.niveauGuid])) add('piece', 'suppr', g, z.nom, { niveauGuid: z.ifc.niveauGuid }); });
    var catsOk = f && f.categories; Object.keys(I.el).forEach(function (g) { var t = I.el[g]; if (!present['el:' + g] && t.ifc && t.ifc.projet === projG && !t.ifc.retire && (!catsOk || catsOk[t.ifc.cat]) && (!t.ifc.niveauGuid || nivsOk[t.ifc.niveauGuid])) add('element', 'suppr', g, t.quoi, { niveauGuid: t.ifc.niveauGuid, cat: t.ifc.cat }); });
    var res = { ajout: 0, modif: 0, suppr: 0, identique: 0 }; diff.forEach(function (d) { res[d.op]++; });
    var nbEl = o.elements.length, nbP = o.pieces.length; res.identique = (nbEl + nbP) - diff.filter(function (d) { return (d.type === 'element' || d.type === 'piece') && d.op !== 'suppr'; }).length;
    return { diff: diff, resume: res, voulu: V, regles: reglesDuModele(M, st, f && f.categories), premiereFois: !diff.some(function (d) { return d.op === 'modif' || d.op === 'suppr'; }) && !Object.keys(I.el).length && !Object.keys(I.esp).length && !Object.keys(I.niv).length };
  }

  /* ce que le DWFX apporte à un ouvrage : identifiants Revit, famille, feuilles, catégorie déduite des propriétés, quelques propriétés clés */
  function dwfxInfo(e, impId, sg) { var s = e.src, d = { idRevit: s.idRevit, guidRevit: s.guidRevit || '', ifcGuid: s.ifcGuid || '', famille: s.famille || '', type: s.typeNom || '', cat: s.cat, sousCat: s.sousCat || '', catSource: s.catSource || '', catRaison: s.catRaison || '', usage: s.usageStructurel || '', feuilles: arr(s.feuilles), niveauNom: s.niveauNom || '', import: impId, sig: sg }; if (s.lienIfc) d.lienIfc = s.lienIfc; return d; }

  /* ---------- étape 2 : appliquer les choix de l'utilisateur ---------- */
  function nomNiveauLibre(st, nom, batNom) { var base = nom, i = 2, ex = function (n) { return arr(st.niveaux).some(function (x) { return String(x).toLowerCase() === n.toLowerCase(); }); }; if (!ex(base)) return base; var alt = base + ' (' + batNom + ')'; if (!ex(alt)) return alt; while (ex(alt + ' ' + i)) i++; return alt + ' ' + i; }
  function lettre(n) { var s = '', k = n; do { s = String.fromCharCode(65 + (k % 26)) + s; k = Math.floor(k / 26) - 1; } while (k >= 0); return s; }
  function indiceSuivant(prec) { if (prec == null || prec === '') return '0'; if (/^\d+$/.test(prec)) return String(+prec + 1); var m = /^([A-Z]+)$/.exec(prec); if (m) { var v = 0, i; for (i = 0; i < m[1].length; i++) v = v * 26 + (m[1].charCodeAt(i) - 64); return lettre(v); } return prec + '+'; }
  function appliquer(st, M, calc, choix, opts) {
    opts = opts || {}; var avant = {}; SLICES.forEach(function (k) { if (st[k] !== undefined) avant[k] = clone(st[k]); });
    assurer(st); var h = helpers(opts.H, st), V = calc.voulu, o = V.o, I = indexer(st), now = h.today(), me = (h.me() || {}).nom || '';
    var ch = choix || {}, oui = function (d) { var v = ch[d.cle]; return v === undefined ? (d.op !== 'suppr') : !!v; };
    var diffParCle = {}; calc.diff.forEach(function (d) { diffParCle[d.cle] = d; });
    var rap = { ajoutes: { batiments: 0, niveaux: 0, pieces: 0, elements: 0 }, modifies: { pieces: 0, elements: 0, niveaux: 0, batiments: 0 }, supprimes: { pieces: 0, elements: 0 }, retires: { pieces: 0, elements: 0 }, ignores: 0, avertissements: [] };
    var prevImp = null, projG = M.projet.guid; arr(st.ifcImports).forEach(function (r) { if (r.projetGuid === projG) prevImp = r; });
    var impId = h.uid('IFC'), indice = indiceSuivant(prevImp && prevImp.indice);
    /* règles : mémoriser les choix de correspondance validés */
    if (opts.regles) { st.ifcRegles.map = Object.assign({}, st.ifcRegles.map, opts.regles); }
    if (opts.validation) st.ifcRegles.valide = Object.assign({ date: now }, opts.validation);
    if (opts.params) st.ifcRegles.params = Object.assign({}, st.ifcRegles.params, opts.params);
    var mapBat = {}, mapNiv = {}, mapNivNom = {}, mapPlan = {}, mapZone = {};
    /* bâtiments */
    o.batiments.forEach(function (b) {
      var ex = I.bat[b.guid], d = diffParCle['batiment:' + b.guid];
      if (!ex) { ex = { id: 'B' + h.uid('x').replace(/[^a-z0-9]/gi, '').slice(-8), nom: b.nom, ifcGuid: b.guid, ifcNom: b.nom, ifcImport: impId }; if (arr(st.batiments).some(function (x) { return String(x.nom).toLowerCase() === b.nom.toLowerCase(); })) { var base = b.nom, n = 2; while (st.batiments.some(function (x) { return String(x.nom).toLowerCase() === (base + ' (IFC' + (n > 2 ? ' ' + n : '') + ')').toLowerCase(); })) n++; ex.nom = base + ' (IFC' + (n > 2 ? ' ' + n : '') + ')'; } st.batiments.push(ex); rap.ajoutes.batiments++; }
      else if (d && d.op === 'modif' && oui(d)) { ex.ifcNom = b.nom; if (ex.nom === d.avant) ex.nom = b.nom; ex.ifcImport = impId; rap.modifies.batiments++; }
      mapBat[b.guid] = ex;
    });
    /* niveaux */
    o.niveaux.forEach(function (n) {
      var ex = I.niv[n.guid], d = diffParCle['niveau:' + n.guid], bat = mapBat[n.batGuid] || st.batiments[0], nom;
      if (!ex) {
        var exN = arr(st.niveaux).find(function (x) { return String(x).toLowerCase() === n.nom.toLowerCase(); }), cN = exN && st.niveauCotes[exN];
        if (exN && !(cN && cN.ifcGuid)) { nom = exN; if (bat && !st.nivBat[nom]) st.nivBat[nom] = bat.id; /* même nom, pas encore lié à une maquette : on le reprend, sans toucher à ses valeurs saisies */ }
        else { nom = nomNiveauLibre(st, n.nom, bat ? bat.nom : 'IFC'); st.niveaux.push(nom); if (bat) st.nivBat[nom] = bat.id; }
        var cur = st.niveauCotes[nom] || {};
        st.niveauCotes[nom] = Object.assign({}, cur, { cote: cur.cote != null ? cur.cote : n.cote, haut: cur.haut != null ? cur.haut : (n.hauteur != null ? n.hauteur : null), ifcGuid: n.guid, ifcImport: impId, ifcNom: n.nom, ifcCote: n.cote, ifcStatut: 'a_valider' }); rap.ajoutes.niveaux++;
      } else { nom = ex.nom; if (d && d.op === 'modif' && oui(d)) { if (ex.c.ifcCote == null || ex.c.cote === ex.c.ifcCote) ex.c.cote = n.cote; ex.c.ifcCote = n.cote; if (n.hauteur != null) ex.c.haut = n.hauteur; ex.c.ifcImport = impId; rap.modifies.niveaux++; } }
      mapNivNom[n.guid] = nom; mapNiv[n.guid] = n;
    });
    /* ordre des niveaux : par cote croissante pour les niveaux importés (sans toucher aux autres) */
    /* plans (un par niveau ayant une géométrie) */
    var plansVec = {};
    o.niveaux.forEach(function (n) {
      if (!n.vec || !(arr(n.vec.murs).length || arr(n.vec.pieces).length || arr(n.vec.ouvertures).length)) return;
      /* le plan vectoriel du niveau (contrat plan.vec) est gardé dans l'import ; aucun plan n'est créé dans l'espace Plan (décision du propriétaire) */
      if (!opts.creerPlans) { var lite = clone(n.vec); delete lite.dessin; if (lite.segments && lite.segments.length > 2000) lite.segments = lite.segments.slice(0, 2000); plansVec[n.guid] = lite; return; }
      var R = repereNiveau(n.vec); if (!R) return; var vec = clone(n.vec); vec.repere = Object.assign({}, vec.repere, R); vec.ifc = { niveauGuid: n.guid, import: impId };
      var nom = mapNivNom[n.guid], bat = mapBat[n.batGuid], pl = I.plan[n.guid];
      if (!pl) { pl = { id: h.uid('PL'), nom: (bat ? bat.nom + ' — ' : '') + 'Maquette IFC — ' + nom, batiment: bat ? bat.nom : '', niveau: nom, lot: 'Architecture', ce: 'Architecture', typeDoc: 'Plan d’étage', src: svgFond(vec, R), w: R.w, h: R.h, texts: [], date: now, version: 1, vec: vec, ifcGuidNiveau: n.guid, ifcImport: impId }; st.plans.push(pl); st.gedMasques.push(pl.id); }
      else { pl.vec = vec; pl.src = svgFond(vec, R); pl.w = R.w; pl.h = R.h; pl.version = (pl.version || 1) + 1; pl.date = now; pl.ifcImport = impId; }
      mapPlan[n.guid] = { plan: pl, R: R };
    });
    function pos(nivG, x, y) { var m = mapPlan[nivG]; if (!m || x == null) return null; var q = versNorm(m.R, x, y); return { planId: m.plan.id, x: q[0], y: q[1] }; }
    /* zone « Zone générale » de chaque niveau (parent des pièces sans parent) */
    var zoneGen = {};
    function zoneNiveau(nivG) {
      if (zoneGen[nivG]) return zoneGen[nivG]; var nom = mapNivNom[nivG];
      var z = arr(st.zonesChantier).find(function (q) { return q.niveau === nom && !q.poly && !q.parentId && !q.ifcGuid && (q.nom === 'Zone générale' || q.nom === 'Zone IFC'); });
      if (!z) { z = { id: h.uid('Z'), nom: 'Zone générale', niveau: nom, parentId: null, ifc: { auto: true, import: impId } }; st.zonesChantier.push(z); }
      zoneGen[nivG] = z; return z;
    }
    /* pièces : d'abord celles sans parent */
    var pieces = o.pieces.slice().sort(function (a, b) { return (a.parentGuid ? 1 : 0) - (b.parentGuid ? 1 : 0); });
    pieces.forEach(function (p) {
      var ex = I.esp[p.guid], d = diffParCle['piece:' + p.guid], nivG = p.niveauGuid; if (nivG == null || !mapNivNom[nivG]) { rap.ignores++; return; }
      var nomN = mapNivNom[nivG], sg = sigPiece(p), M2 = mapPlan[nivG], pv = polyVecPieces(p);
      function remplir(z, neuf) {
        var parent = p.parentGuid && mapZone[p.parentGuid] ? mapZone[p.parentGuid] : zoneNiveau(nivG);
        z.niveau = nomN; z.parentId = z.parentId && !neuf ? z.parentId : parent.id;
        if (pv) z.polyVec = { unit: 'm', pts: pv, origine: p.src.origineVec || 'ifc', confiance: p.src.confiance != null ? p.src.confiance : 1 };
        if (pv && M2) { z.poly = { planId: M2.plan.id, pts: pv.map(function (q) { return versNorm(M2.R, q[0], q[1]); }), vec: { unit: 'm', pts: pv, origine: p.src.origineVec || 'ifc', confiance: p.src.confiance != null ? p.src.confiance : 1 } }; } else if (pv) { z.poly = undefined; delete z.poly; }
        if (p.surface != null) z.surface = r3(p.surface); if (p.hauteur != null) z.hauteur = r3(p.hauteur);
        z.ifcGuid = p.guid; z.ifcImport = impId; z.ifcStatut = z.ifcStatut || 'a_valider';
        var old = z.ifc || {}; z.ifc = { projet: projG, niveauGuid: nivG, classe: p.src.classe, source: p.src.source, nomImport: p.nom, nomLong: p.src.nomLong || '', poly: pv, pt: p.pt || null, surface: p.surface != null ? r3(p.surface) : null, surfaceSource: p.src.surfaceSource || '', surfaceQto: p.src.aireQto != null ? p.src.aireQto : null, hauteurQto: p.src.hauteurQto != null ? p.src.hauteurQto : null, sig: sg, statut: z.ifcStatut, zone: p.src.zone || '' };
        if (p.src.source === 'deduit-murs') { z.ifc.deduit = true; z.ifc.confiance = p.src.confiance; } if (p.src.materiau) z.ifc.materiau = p.src.materiau.nom; if (p.src.classification) z.ifc.classification = p.src.classification;
        if (old.retire) delete z.ifc.retire;
      }
      if (!ex) { if (d && !oui(d)) { rap.ignores++; return; } var z = { id: h.uid('Z'), nom: p.nom }; remplir(z, true); st.zonesChantier.push(z); mapZone[p.guid] = z; rap.ajoutes.pieces++; }
      else {
        mapZone[p.guid] = ex;
        if (d && d.op === 'modif' && oui(d)) { var old = ex.ifc || {}, nomA = ex.nom; remplir(ex, false); if (nomA === old.nomImport || !old.nomImport) ex.nom = p.nom; rap.modifies.pieces++; }
      }
    });
    /* éléments */
    var ftVus = {};
    o.elements.forEach(function (e) {
      var ex = I.el[e.guid] || (e.src.idRevit && I.revit[e.src.idRevit]) || null, d = diffParCle['element:' + e.guid], nivG = e.niveauGuid; if (nivG == null || !mapNivNom[nivG]) { rap.ignores++; return; }
      if (M.source === 'dwfx' && ex && ex.ifc && ex.ifc.source !== 'dwfx') { if (d && d.op === 'modif' && oui(d)) { ex.dwfx = dwfxInfo(e, impId, sigElement(e)); ex.ifcImport = ex.ifcImport || impId; rap.enrichis = (rap.enrichis || 0) + 1; } return; }
      if (ex && !(d && d.op === 'modif' && oui(d))) return; if (!ex && d && !oui(d)) { rap.ignores++; return; }
      var nomN = mapNivNom[nivG], vec = vecElement(e), sg = sigElement(e), r = (e.regle = regleDe(st, e.src)), ft = ftVus[r.ftId] || (ftVus[r.ftId] = assurerType(st, r));
      if (ft.ifcClasses && ft.ifcClasses.indexOf(e.src.classe) < 0) ft.ifcClasses.push(e.src.classe);
      var z = e.espaceGuid && mapZone[e.espaceGuid] ? mapZone[e.espaceGuid] : null, zf = h.ensureZoneFamille(ft, z ? z.id : null, nomN);
      var sing = SING[e.cat] || 'Élément', quoi = (new RegExp('^' + sing, 'i').test(e.nom) ? e.nom : sing + ' — ' + e.nom);
      var epCm = e.src.axe && (e.cat === 'mur') ? Math.round(e.src.axe.W * 1000) / 10 : null;
      var ifcInfo = { epaisseur_cm: epCm, projet: projG, source: M.source || 'ifc', tag: e.src.tag || '', niveauGuid: nivG, classe: e.src.classe, cat: e.cat, sousCat: e.src.sousCat || '', type: e.src.typeNom || '', pred: e.src.pred || '', nomImport: e.nom, vec: vec, qte: e.qte.principale, sig: sg, statut: 'a_valider', regle: r.cle };
      if (e.src.materiau) ifcInfo.materiau = e.src.materiau; if (e.src.classification) ifcInfo.classification = e.src.classification; if (e.src.exterieur != null) ifcInfo.exterieur = e.src.exterieur; if (e.src.porteur != null) ifcInfo.porteur = e.src.porteur; if (e.src.espaceDeduit) ifcInfo.pieceDeduite = true; if (e.src.niveauDeduit) ifcInfo.niveauDeduit = true;
      var centre = vec && (vec.c || (vec.a ? [(vec.a[0] + vec.b[0]) / 2, (vec.a[1] + vec.b[1]) / 2] : null));
      var p = centre ? pos(nivG, centre[0], centre[1]) : null;
      if (!ex) {
        var t = h.taskBase(h.nextTaskId(), quoi, nomN, { zone: '', zoneChantierId: z ? z.id : null, zoneChantierIds: z ? [z.id] : [], zoneFamilleId: zf.id, ifcGuid: e.guid, ifcImport: impId, ifcStatut: 'a_valider', ifc: ifcInfo, vec: vec || undefined, qteMaquette: e.qte });
        if (M.source === 'dwfx') t.dwfx = dwfxInfo(e, impId, sg);
        if (p) t.pos = p; st.tasks.push(t); rap.ajoutes.elements++;
      } else {
        var old = ex.ifc || {}, nomA = ex.quoi;
        ex.niveau = nomN; ex.zoneChantierId = z ? z.id : null; ex.zoneChantierIds = z ? [z.id] : []; ex.zoneFamilleId = zf.id; ex.vec = vec || undefined; ex.qteMaquette = e.qte; ex.ifc = Object.assign({}, ifcInfo, { statut: ex.ifcStatut || 'a_valider' }); ex.ifcImport = impId; if (p) ex.pos = p;
        if (!old.nomImport || nomA === old.nomImport || nomA === ((SING[old.cat] || 'Élément') + ' — ' + old.nomImport)) ex.quoi = quoi;
        ex.historique = ex.historique || []; ex.historique.push({ date: new Date().toLocaleDateString('fr-FR'), champ: 'Maquette IFC', ancienne: 'version ' + (prevImp ? prevImp.indice : '—'), nouvelle: 'version ' + indice }); rap.modifies.elements++;
      }
    });
    /* supprimés de la maquette : retirés seulement s'ils n'ont jamais été touchés, sinon marqués « retiré de la maquette » */
    calc.diff.filter(function (d) { return d.op === 'suppr' && oui(d); }).forEach(function (d) {
      if (d.type === 'element') { var t = I.el[d.guid]; if (!t) return; var intact = t.etat === 'afaire' && !arr(t.photos).length && !norm(t.comment) && !norm(t.notes) && arr(t.historique).length <= 1; if (intact) { st.tasks = st.tasks.filter(function (x) { return x !== t; }); rap.supprimes.elements++; } else { t.ifc = Object.assign({}, t.ifc, { retire: now }); rap.retires.elements++; } }
      else if (d.type === 'piece') { var z = I.esp[d.guid]; if (!z) return; var util = arr(st.tasks).some(function (x) { return x.zoneChantierId === z.id && !(x.ifcGuid && x.ifc && x.ifc.retire); }) || arr(st.zonesChantier).some(function (x) { return x.parentId === z.id; }); if (!util) { st.zonesChantier = st.zonesChantier.filter(function (x) { return x !== z; }); st.zoneFamilles = st.zoneFamilles.filter(function (f) { return f.zoneChantierId !== z.id; }); rap.supprimes.pieces++; } else { z.ifc = Object.assign({}, z.ifc, { retire: now }); rap.retires.pieces++; } }
    });
    /* GED : une ligne par maquette, avec indice ; reliée à l'import */
    var ged = prevImp && prevImp.gedId ? arr(st.ged).find(function (r) { return r.id === prevImp.gedId; }) : null;
    if (!ged) { ged = { id: 'G-IFC-' + impId, planId: '', niveau: '', corps: 'Maquette numérique', type: M.source === 'dwfx' ? 'Maquette DWFX' : 'Maquette IFC', nom: M.fichier.nom || (M.source === 'dwfx' ? 'Maquette DWFX' : 'Maquette IFC'), phase: '', indice: indice, date: now, statut: 'avis', lien: '', ifcImport: impId, note: 'Lue sur cet appareil : le fichier n’est envoyé à aucun serveur.' }; st.ged.push(ged); }
    else { ged.indice = indice; if (ged.corps !== 'Maquette numérique') { ged.corpsAvant = ged.corps || ''; ged.corps = 'Maquette numérique'; } ged.date = now; ged.nom = M.fichier.nom || ged.nom; ged.ifcImport = impId; }
    if (M.source === 'dwfx') { ged.faces = ['fichier DWFX', 'plans vectoriels des feuilles']; }
    ged.ifcHash = M.fichier.hash || ''; ged.ifcTaille = M.fichier.taille || 0; ged.ifcSchema = M.schema;
    var rec = { id: impId, date: now, par: me, fichier: { nom: M.fichier.nom, taille: M.fichier.taille, hash: M.fichier.hash || '', schema: M.schema }, projetGuid: projG, projetNom: M.projet.nom, indice: indice, gedId: ged.id, precedent: prevImp ? prevImp.id : null, resume: rap, statut: 'a_valider', niveaux: mapNivNom, plansVec: plansVec, plans: Object.keys(mapPlan).reduce(function (a, g) { a[g] = mapPlan[g].plan.id; return a; }, {}), unites: M.unites, avertissements: arr(M.avertissements).slice(0, 20) };
    st.ifcImports.push(rec);
    /* nomenclature COMPLÈTE de la maquette (toutes les classes, toutes les quantités et propriétés lues) : enregistrée dans le projet, relue sans rouvrir le fichier. Indépendante des cases décochées à l'import. */
    try { if (Nom) { var nomen = Nom.construire(M, { importId: impId, date: now }); var mis = (opts && opts.missionId) || (typeof window !== 'undefined' && window.ifcMissionCourante) || ''; if (mis) { nomen.source = nomen.source || {}; nomen.source.missionId = String(mis); } var taille = JSON.stringify(nomen).length; if (taille > NOM_MAX_CAR) { nomen.lignes.forEach(function (l) { delete l.j; }); nomen.jeux = []; nomen.allegee = { raison: 'Maquette très volumineuse : les propriétés détaillées (jeux de propriétés) ne sont pas gardées dans le projet pour ne pas saturer le stockage ; quantités, matériaux, profils et classes restent enregistrés.', tailleAvant: taille }; } st.nomenclature = nomen; rap.nomenclature = { lignes: nomen.lignes.length, groupes: nomen.agrege.length }; } else rap.nomenclature = { erreur: 'module absent' }; } catch (eNom) { rap.nomenclature = { erreur: String(eNom && eNom.message || eNom) }; }
    /* les tâches « sol » et « plafond » créées automatiquement pour chaque pièce (po) ne comptent pas comme une modification de l'utilisateur */
    function sig() { return JSON.stringify(SLICES.map(function (k) { var v = st[k]; if (v === undefined) return 0; if (k === 'tasks') return v.filter(function (x) { return !x.po; }).length; if (k === 'zoneFamilles') return v.filter(function (x) { return !x.po; }).length; return Array.isArray(v) ? v.length : 1; })); }
    var signature = sig();
    rap.importId = impId; rap.indice = indice; rap.gedId = ged.id;
    rap.annuler = function () { if (sig() !== signature) return { ok: false, raison: 'Des modifications ont eu lieu depuis l’import : utilisez « Annuler » (Ctrl+Z) de l’application.' }; SLICES.forEach(function (k) { if (avant[k] !== undefined) st[k] = clone(avant[k]); else delete st[k]; }); return { ok: true }; };
    return rap;
  }

  /* ---------- validation : jamais automatique ---------- */
  function valider(st, spec, H) {
    assurer(st); spec = spec || {}; var h = helpers(H, st), now = h.today(), me = (h.me() || {}).nom || '', n = { pieces: 0, elements: 0, niveaux: 0 };
    var nomsNiv = spec.niveau ? [spec.niveau] : null, imp = spec.importId;
    function dansPerimetre(niv, impId) { if (imp && impId && impId !== imp && !spec.tousImports) return false; return !nomsNiv || nomsNiv.indexOf(niv) >= 0; }
    function marque(o, niv) { if (!o.ifcGuid || o.ifcStatut === 'valide') return false; if (spec.piecesSeules && o.ifcGuid && !(o.poly || (o.ifc && o.ifc.classe === 'IfcSpace')) && o.quoi) return false; if (o.ifc && o.ifc.retire) return false; if (!dansPerimetre(niv, o.ifcImport)) return false; o.ifcStatut = 'valide'; if (o.ifc) { o.ifc.statut = 'valide'; o.ifc.valideLe = now; o.ifc.validePar = me; } return true; }
    arr(st.zonesChantier).forEach(function (z) { if (marque(z, z.niveau)) n.pieces++; });
    if (!spec.piecesSeules) arr(st.tasks).forEach(function (t) { if (marque(t, t.niveau)) n.elements++; });
    if (!spec.piecesSeules) Object.keys(st.niveauCotes || {}).forEach(function (nm) { var c = st.niveauCotes[nm]; if (c && c.ifcGuid && c.ifcStatut !== 'valide' && dansPerimetre(nm, c.ifcImport)) { c.ifcStatut = 'valide'; n.niveaux++; } });
    arr(st.ifcImports).forEach(function (r) { if (r.statut === 'valide') return; var reste = arr(st.tasks).some(function (t) { return t.ifcImport === r.id && t.ifcStatut === 'a_valider'; }) || arr(st.zonesChantier).some(function (z) { return z.ifcImport === r.id && z.ifcStatut === 'a_valider'; }); if (!reste) r.statut = 'valide'; });
    return n;
  }

  /* ---------- arbre de synthèse (à partir des données de l'application) ---------- */
  function arbre(st, importId) {
    assurer(st); var res = { batiments: [], total: { pieces: 0, elements: 0, aValider: 0 } };
    var tasksParNiv = {}, zonesParNiv = {}; arr(st.tasks).forEach(function (t) { if (t.ifcGuid && (!importId || t.ifcImport === importId || true)) (tasksParNiv[t.niveau] = tasksParNiv[t.niveau] || []).push(t); });
    arr(st.zonesChantier).forEach(function (z) { if (z.ifcGuid) (zonesParNiv[z.niveau] = zonesParNiv[z.niveau] || []).push(z); });
    arr(st.batiments).forEach(function (b) {
      var nivs = arr(st.niveaux).filter(function (n) { var c = st.niveauCotes[n]; return st.nivBat[n] === b.id && c && c.ifcGuid; }).sort(function (a, c) { return st.niveauCotes[a].cote - st.niveauCotes[c].cote; });
      if (!nivs.length) return;
      var B = { id: b.id, nom: b.nom, niveaux: [] };
      nivs.forEach(function (n) {
        var c = st.niveauCotes[n], zs = zonesParNiv[n] || [], ts = tasksParNiv[n] || [], N = { nom: n, cote: c.cote, statut: c.ifcStatut || 'a_valider', pieces: [], sansPiece: [] }, parZ = {};
        ts.forEach(function (t) { if (t.zoneChantierId) (parZ[t.zoneChantierId] = parZ[t.zoneChantierId] || []).push(t); else N.sansPiece.push(t); });
        zs.forEach(function (z) { N.pieces.push({ z: z, elements: parZ[z.id] || [] }); });
        N.nbAValider = ts.filter(function (t) { return t.ifcStatut === 'a_valider' && !(t.ifc && t.ifc.retire); }).length + zs.filter(function (z) { return z.ifcStatut === 'a_valider' && !(z.ifc && z.ifc.retire); }).length;
        res.total.pieces += zs.length; res.total.elements += ts.length; res.total.aValider += N.nbAValider; B.niveaux.push(N);
      });
      res.batiments.push(B);
    });
    return res;
  }


  /* ---------- ouvrages créés dans Bina, liés à la maquette et placés dans son repère ---------- */
  function centroPoly(pts) { return Geom.centroide(pts); }
  function distSeg(p, a, b) { var dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, u = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0; return Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy); }
  /* Lie chaque ouvrage Bina (sans identifiant de maquette) à sa pièce, son niveau et, si possible, son mur hôte ; position en mètres dans le repère de la maquette (x, y absolus, z relatif au niveau).
     Ne touche jamais une liaison posée à la main (manuel:true). Rend {lies, sans, details}. */
  function lierOuvragesBina(st, opts) {
    opts = opts || {}; var now = (opts.today || function () { return new Date().toISOString().slice(0, 10); })(), zones = {}, niv = {}, murs = {}, n = 0, sans = 0;
    arr(st.zonesChantier).forEach(function (z) { if (z.ifcGuid && z.polyVec && z.polyVec.pts) zones[z.id] = z; });
    Object.keys(st.niveauCotes || {}).forEach(function (nom) { var c = st.niveauCotes[nom]; if (c && c.ifcGuid) niv[nom] = { guid: c.ifcGuid, nom: nom, pts: [] }; });
    arr(st.tasks).forEach(function (x) { if (!x.ifcGuid || !x.vec || !niv[x.niveau]) return; var V = x.vec; if (V.kind === 'segment') { niv[x.niveau].pts.push(V.a, V.b); if (x.ifc && x.ifc.cat === 'mur') (murs[x.niveau] = murs[x.niveau] || []).push(x); } else if (V.c) niv[x.niveau].pts.push(V.c); });
    arr(st.tasks).forEach(function (x) {
      if (!x || x.ifcGuid || (x.liaisonMaquette && x.liaisonMaquette.manuel)) return; var z = zones[x.zoneChantierId], nv = niv[x.niveau], p = null, src = '', pg = null;
      if (z) { p = centroPoly(z.polyVec.pts); src = 'centre de la pièce'; pg = z.ifcGuid; nv = niv[z.niveau] || nv; }
      else if (nv && nv.pts.length) { var b = Geom.boite(nv.pts); p = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; src = 'centre du niveau'; }
      if (!p || !nv) { if (x.liaisonMaquette && !x.liaisonMaquette.manuel) delete x.liaisonMaquette; sans++; return; }
      var hote = null, bd = 1e9; arr(murs[nv.nom]).forEach(function (w) { var d = distSeg(p, w.vec.a, w.vec.b) - (w.vec.epaisseur || 0) / 2; if (d < bd) { bd = d; hote = w; } });
      var haut = (z && z.hauteur) || 0, zr = (x.support === 'plafond') ? haut : 0;
      x.liaisonMaquette = { niveauGuid: nv.guid, pieceGuid: pg, hoteGuid: hote && bd < (opts.hote_max_m || 3) ? hote.ifcGuid : null, x: Math.round(p[0] * 1000) / 1000, y: Math.round(p[1] * 1000) / 1000, zRel: Math.round(zr * 1000) / 1000, source: src, date: now }; n++;
    });
    return { lies: n, sans: sans };
  }
  /* structure réutilisable « lot -> ouvrages » (moteur du plan, visionneuse) : {lots:[{id, nom, couleur, ids:[…]}], parLot:{id:[…]}} ; visibilité tenue par l'appelant : {id:true|false} */
  var PAL_LOT = ['#2E86AB', '#C0392B', '#27AE60', '#E67E22', '#8E44AD', '#16A085', '#D4AC0D', '#C2185B', '#5D6D7E', '#7F8C8D'];
  function lotsOuvrages(st, filtre) {
    var ents = {}; arr(st.reperage && st.reperage.entreprises).forEach(function (e) { ents[e.id] = e.nom || e.id; }); var lots = {}, ordre = [];
    arr(st.tasks).forEach(function (x) { if (!x || x.ifcGuid || !x.liaisonMaquette) return; if (filtre && !filtre(x)) return; var id = x.lotId || '__sans', L = lots[id]; if (!L) { L = lots[id] = { id: id, nom: id === '__sans' ? 'Sans lot' : (x.lotNom || ents[id] || id), couleur: PAL_LOT[ordre.length % PAL_LOT.length], ids: [] }; ordre.push(id); } L.ids.push(x.id); });
    var liste = ordre.map(function (id) { return lots[id]; }).sort(function (a, b) { return String(a.nom).localeCompare(b.nom); }); liste.forEach(function (L, i) { L.couleur = PAL_LOT[i % PAL_LOT.length]; }); var parLot = {}; liste.forEach(function (L) { parLot[L.id] = L.ids; });
    return { lots: liste, parLot: parLot };
  }

  var API = { lierOuvragesBina: lierOuvragesBina, lotsOuvrages: lotsOuvrages, LIB_QTE: LIB_QTE, REGLES_DEFAUT: REGLES_DEFAUT, PARAMS_DEFAUT: PARAMS_DEFAUT, SING: SING, PLUR: PLUR, calculer: calculer, appliquer: appliquer, valider: valider, arbre: arbre, reglesDuModele: reglesDuModele, qteMaquette: qteMaquette, vecElement: vecElement, repereNiveau: repereNiveau, versNorm: versNorm, svgFond: svgFond, filtrer: filtrer, indexer: indexer, assurer: assurer, indiceSuivant: indiceSuivant, cleRegle: cleRegle };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.IfcImport = API;
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
/*IFC-IMPORT-END*/
