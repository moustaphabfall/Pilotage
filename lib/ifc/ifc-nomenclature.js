/*IFC-NOMENCLATURE-BEGIN*/
/* Nomenclature complète d'une maquette lue (voir ifc-lecteur.js) : une ligne par objet IFC (toutes classes : poutres, poteaux, dalles, murs, fondations,
   pieux, armatures, ouvertures, pièces…), avec GlobalId, classe, nom, type, profil, matériau, niveau, TOUTES les quantités et propriétés lues dans le fichier,
   puis un regroupement par classe / type / matériau / niveau avec effectifs et totaux.
   Logique pure : aucune page, aucun réseau. Chargé dans la page (import), dans Node (tests) ; l'application et l'IA relisent ensuite l'objet enregistré
   dans le projet (state.nomenclature) sans rouvrir le fichier.
   Règle d'or : une donnée absente du fichier n'est pas écrite (elle s'affiche « Donnée manquante ») ; rien n'est inventé (pas de poids déduit d'une masse volumique,
   pas de charge déduite). Une valeur calculée sur la géométrie est marquée « c » (calcul) ; une valeur lue dans le fichier est marquée « f » (fichier).
   Arborescence : Projet > famille d’ouvrages (Dalles, Longrines, Poteaux, Poutres, Voiles, Semelles, Pieux, Armatures… ; le non structurel va sous « Autres ») > ouvrage > rubriques « Géométrie » et « Charges » (rubriques extensibles : RUBRIQUES).
   Forme enregistrée : {v, source, niveaux, materiaux, jeux, lignes, agrege, stats, manquant}
     ligne : {g:GlobalId, c:classe IFC, cat:famille, n:nom, t:type, pf:profil, m:n° de matériau, nv:niveau, ep:pièce, q:{clé:[valeur, unité, 'f'|'c']}, j:[n° de jeux de propriétés], a:{attribut:[valeur, unité]}, r:{beton, acier, enrobage_mm, charges}}
     jeu   : {n:nom, t:'p'|'q', v:{propriété:[valeur, unité, type de mesure]}} (dédoublonné : un jeu identique n'est écrit qu'une fois) */
(function (root) {
  'use strict';
  var VERSION = 1, MANQ = 'Donnée manquante';
  var LIB_CAT = { mur: 'Murs', dalle: 'Dalles', toit: 'Toitures', porte: 'Portes', fenetre: 'Fenêtres', poteau: 'Poteaux', poutre: 'Poutres', escalier: 'Escaliers', rampe: 'Rampes', revetement: 'Revêtements', fondation: 'Fondations', 'garde-corps': 'Garde-corps', equipement: 'Équipements', proxy: 'Objets génériques', assemblage: 'Assemblages', autre: 'Autres éléments', espace: 'Pièces', ouverture: 'Ouvertures' };
  var NOMS_CLASSES = ['IfcBeam', 'IfcColumn', 'IfcSlab', 'IfcWall', 'IfcWallStandardCase', 'IfcFooting', 'IfcPile', 'IfcMember', 'IfcPlate', 'IfcReinforcingBar', 'IfcReinforcingMesh', 'IfcTendon', 'IfcOpeningElement', 'IfcDoor', 'IfcWindow', 'IfcStair', 'IfcStairFlight', 'IfcRamp', 'IfcRampFlight', 'IfcRoof', 'IfcCovering', 'IfcRailing', 'IfcCurtainWall', 'IfcBuildingElementProxy', 'IfcElementAssembly', 'IfcFastener', 'IfcMechanicalFastener', 'IfcDiscreteAccessory', 'IfcSpace', 'IfcFurnishingElement', 'IfcBuildingElementPart', 'IfcChimney', 'IfcShadingDevice', 'IfcTransportElement', 'IfcSlabStandardCase', 'IfcBeamStandardCase', 'IfcColumnStandardCase', 'IfcPipeSegment', 'IfcDuctSegment', 'IfcFlowTerminal'];
  var CLASSES = {}; NOMS_CLASSES.forEach(function (n) { CLASSES[n.toUpperCase()] = n; });
  function libClasse(c) { c = String(c || ''); var u = c.toUpperCase(); return CLASSES[u] || (u.indexOf('IFC') === 0 ? 'Ifc' + u.charAt(3) + u.slice(4).toLowerCase() : c); }
  /* ---------- familles d'ouvrages (Projet > famille > ouvrage > rubriques) : structure d'abord, tout le reste sous « Autres » ---------- */
  var FAMILLES = ['Dalles', 'Longrines', 'Poteaux', 'Poutres', 'Voiles', 'Semelles', 'Têtes de pieux', 'Pieux', 'Armatures', 'Autres'];
  /* rubriques d'un ouvrage ; d'autres pourront s'ajouter ensuite sans changer le reste */
  var RUBRIQUES = [{ id: 'geometrie', lib: 'Géométrie' }, { id: 'charges', lib: 'Charges' }, { id: 'proprietes', lib: 'Autres propriétés du fichier' }];
  function familleDe(classe, cat, pred, nom, type, porteur) {
    var c = String(classe || '').toUpperCase(), p = String(pred || '').toUpperCase(), t = (String(nom || '') + ' ' + String(type || '')).toLowerCase();
    if (/BEAM|MEMBER/.test(c) && !/REINFORC/.test(c)) { if (/GRADEBEAM|GRADE_BEAM/.test(p) || /longrine|grade ?beam|tie ?beam|ground ?beam/.test(t)) return 'Longrines'; if (c === 'IFCBEAM' || c === 'IFCBEAMSTANDARDCASE') return 'Poutres'; return 'Autres'; }
    if (/^IFCSLAB/.test(c)) return p === 'ROOF' ? 'Autres' : 'Dalles';
    if (/^IFCCOLUMN/.test(c)) return 'Poteaux';
    if (/^IFCWALL/.test(c) || c === 'IFCCURTAINWALL') return (c !== 'IFCCURTAINWALL' && (porteur || /voile|shear|refend/.test(t))) ? 'Voiles' : 'Autres';
    if (c === 'IFCFOOTING') return p === 'PILE_CAP' || /t[eê]te de pieu|pile ?cap/.test(t) ? 'Têtes de pieux' : 'Semelles';
    if (c === 'IFCPILE') return 'Pieux';
    if (/^IFCREINFORCING|^IFCTENDON/.test(c)) return 'Armatures';
    return 'Autres';
  }
  function arr(a) { return Array.isArray(a) ? a : []; }
  function num(v) { return typeof v === 'number' && isFinite(v); }
  function r3(v) { return Math.round(v * 1000) / 1000; }
  function r4(v) { return Math.round(v * 10000) / 10000; }
  function txt(s) { return s == null ? '' : String(s).replace(/\s+/g, ' ').trim(); }
  function cleNom(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ''); }

  /* ---------- quantités normalisées : noms reconnus (ordre = priorité), unité attendue ---------- */
  var QN = {
    longueur: { u: 'm', noms: ['length', 'netlength', 'grosslength', 'barlength', 'meshlength', 'longueur'] },
    largeur: { u: 'm', noms: ['width', 'meshwidth', 'largeur'] },
    hauteur: { u: 'm', noms: ['height', 'netheight', 'grossheight', 'hauteur'] },
    epaisseur: { u: 'm', noms: ['thickness', 'epaisseur'] },
    profondeur: { u: 'm', noms: ['depth', 'profondeur'] },
    diametre: { u: 'm', noms: ['nominaldiameter', 'diameter', 'diametre'] },
    perimetre: { u: 'm', noms: ['perimeter', 'perimetre'] },
    section: { u: 'm²', noms: ['crosssectionarea', 'sectionarea', 'section'] },
    aire: { u: 'm²', noms: ['netarea', 'grossarea', 'netsidearea', 'grosssidearea', 'netfootprintarea', 'grossfootprintarea', 'netsurfacearea', 'grosssurfacearea', 'netfloorarea', 'grossfloorarea', 'area', 'aire', 'surface'] },
    volume: { u: 'm³', noms: ['netvolume', 'grossvolume', 'volume'] },
    poids: { u: 'kg', noms: ['grossweight', 'netweight', 'weight', 'poids', 'mass', 'masse'] }
  };
  var QCLES = Object.keys(QN);
  var QLIB = { longueur: 'Longueur', largeur: 'Largeur', hauteur: 'Hauteur', epaisseur: 'Épaisseur', profondeur: 'Profondeur', diametre: 'Diamètre', perimetre: 'Périmètre', section: 'Section', aire: 'Surface', volume: 'Volume', poids: 'Poids' };
  var QSOMME = ['longueur', 'aire', 'volume', 'poids']; /* grandeurs additionnables dans le regroupement */

  /* ---------- classes de béton, d'acier, enrobage, charges : lus dans les propriétés, les noms et les matériaux ---------- */
  var RXB = /(?:^|[^A-Za-z0-9])C\s?(\d{2})\s?[\/-]\s?(\d{2,3})(?![0-9])/;
  var RXA = /(?:^|[^A-Za-z0-9])(S\s?(?:235|275|355|420|460)(?:\s?[A-Z]\d?)?|B\s?500\s?[ABC]?|HA\s?500|Fe\s?E\s?500|Fe\s?E\s?400|B\s?400)(?![0-9])/i;
  var RXCH = /charge|load|effort|force|moment|pression|pressure|dead|live|imposed|permanent|exploitation|neige|snow|vent|wind|surcharge|reaction/i, RXCH_NON = /loadbearing|load\s?bearing|porteur|bearing|capacity\s?of|chargeable/i;
  function trouverRegex(rx, sources) { var i, m; for (i = 0; i < sources.length; i++) { m = rx.exec(String(sources[i][0] == null ? '' : sources[i][0])); if (m) return { m: m, src: sources[i][1] }; } return null; }

  /* ---------- une ligne par objet ---------- */
  function construire(M, opt) {
    opt = opt || {}; M = M || {};
    var defsM = arr(M.defs), niveaux = {}, jeux = [], jeuIdx = {}, mats = [], matIdx = {}, lignes = [], i;
    arr(M.niveaux).forEach(function (n) { niveaux[n.id] = n; });
    var nomNiv = function (id) { var n = id != null ? niveaux[id] : null; return n ? txt(n.nom) : ''; };
    var espNom = {}; arr(M.espaces).forEach(function (s) { espNom[s.id] = txt(s.nom || s.nomLong); });
    function vJeu(x) { var o = [x.v]; if (x.u || x.t) o.push(x.u || ''); if (x.t) o.push(x.t); return o; }
    function jeuDe(di) {
      var d = defsM[di]; if (!d || d.vide || !d.v) return -1; var v = {}, k, n = 0;
      for (k in d.v) { if (Object.prototype.hasOwnProperty.call(d.v, k) && d.v[k] && d.v[k].v != null && d.v[k].v !== '') { v[k] = vJeu(d.v[k]); n++; } }
      if (!n) return -1; var o = { n: txt(d.n), t: d.t === 'q' ? 'q' : 'p', v: v }, cle = JSON.stringify(o);
      if (jeuIdx[cle] === undefined) { jeuIdx[cle] = jeux.length; jeux.push(o); } return jeuIdx[cle];
    }
    function propsMat(p) { var o = {}, n = 0, k; if (p) for (k in p) { if (p[k] && p[k].v != null) { o[k] = vJeu(p[k]); n++; } } return n ? o : undefined; }
    function matDe(m) {
      if (!m) return undefined; var o = { nom: txt(m.nom) }; if (m.categorie) o.categorie = txt(m.categorie); if (m.description) o.description = txt(m.description);
      var p = propsMat(m.props); if (p) o.props = p;
      if (arr(m.couches).length) o.couches = m.couches.map(function (c) { var q = { nom: txt(c.nom) }; if (num(c.epaisseur) && c.epaisseur > 0) q.epaisseur = c.epaisseur; if (c.profil) q.profil = txt(c.profil); var pp = propsMat(c.props); if (pp) q.props = pp; return q; });
      var cle = JSON.stringify(o); if (matIdx[cle] === undefined) { matIdx[cle] = mats.length; mats.push(o); } return matIdx[cle];
    }
    function idxProps(e) { var j = [], k, x; arr(e.defs).forEach(function (di) { x = jeuDe(di); if (x >= 0 && j.indexOf(x) < 0) j.push(x); }); return j; }

    /* quantités : fichier d'abord (jeux de quantités, puis propriétés ayant la bonne unité), calcul sur la géométrie en dernier recours */
    function quantites(e, j, calc) {
      var q = {}, parNom = { q: {}, p: {} };
      j.forEach(function (ji) { var js = jeux[ji]; Object.keys(js.v).forEach(function (k) { var x = js.v[k]; if (num(x[0])) { var cn = cleNom(k); if (parNom[js.t][cn] === undefined) parNom[js.t][cn] = { v: x[0], u: x[1] || '', k: js.n + '.' + k }; } }); });
      QCLES.forEach(function (c) {
        var Q = QN[c], i2, hit = null, lst = ['q', 'p'], t, a;
        for (a = 0; a < lst.length && !hit; a++) { t = lst[a]; for (i2 = 0; i2 < Q.noms.length; i2++) { var x = parNom[t][Q.noms[i2]]; if (x && (t === 'q' ? (!x.u || x.u === Q.u) : x.u === Q.u)) { hit = x; break; } } }
        if (hit) q[c] = [r4(hit.v), Q.u, 'f'];
      });
      var at = e.attrs || {}; /* attributs propres à la classe (armatures, treillis, portes) */
      [['BarLength', 'longueur'], ['MeshLength', 'longueur'], ['MeshWidth', 'largeur'], ['OverallWidth', 'largeur'], ['OverallHeight', 'hauteur'], ['NominalDiameter', 'diametre'], ['CrossSectionArea', 'section']].forEach(function (p) { if (!q[p[1]] && at[p[0]] && num(at[p[0]].v)) q[p[1]] = [at[p[0]].v, QN[p[1]].u, 'f']; });
      if (!q.largeur && num(e.largeurDecl)) q.largeur = [e.largeurDecl, 'm', 'f']; if (!q.hauteur && num(e.hauteurDecl)) q.hauteur = [e.hauteurDecl, 'm', 'f'];
      if (e.qto) { /* quantités standard déjà lues par le lecteur (filet de sécurité si les jeux n'étaient pas fournis) */
        var S = { longueur: ['Length'], largeur: ['Width'], hauteur: ['Height'], profondeur: ['Depth'], perimetre: ['Perimeter'], section: ['CrossSectionArea'], aire: ['NetArea', 'GrossArea', 'NetSideArea', 'GrossSideArea', 'GrossFootprintArea', 'NetFootprintArea', 'Area'], volume: ['NetVolume', 'GrossVolume', 'Volume'], poids: ['GrossWeight', 'NetWeight'] };
        Object.keys(S).forEach(function (c) { if (q[c]) return; var k; for (k = 0; k < S[c].length; k++) if (num(e.qto[S[c][k]])) { q[c] = [r4(e.qto[S[c][k]]), QN[c].u, 'f']; return; } });
      }
      if (calc !== false) { /* calcul sur la géométrie : marqué « c », jamais mêlé aux valeurs du fichier */
        var ax = e.axe, pf = e.profil, cat = e.cat;
        function c(k, v) { if (!q[k] && num(v) && v > 0) q[k] = [r3(v), QN[k].u, 'c']; }
        if (e.hauteurGeo != null) c('hauteur', e.hauteurGeo);
        if (ax && (cat === 'mur' || cat === 'poutre' || cat === 'garde-corps')) { c('longueur', ax.L); if (cat === 'mur') { if (!q.largeur) c('epaisseur', ax.W); } else c('largeur', ax.W); }
        if (cat === 'dalle' || cat === 'toit' || cat === 'revetement' || cat === 'escalier' || cat === 'rampe' || cat === 'espace') c('aire', e.aireGeo != null ? e.aireGeo : e.surface);
        if (cat === 'mur' && !q.aire && q.longueur && q.hauteur) c('aire', q.longueur[0] * q.hauteur[0]);
        if (e.volumeGeo != null) c('volume', e.volumeGeo);
        if (pf && pf.dims && !q.section) { var cl = String(pf.classe || '').toUpperCase(); if (cl === 'IFCRECTANGLEPROFILEDEF' && num(pf.dims.XDim) && num(pf.dims.YDim)) c('section', pf.dims.XDim * pf.dims.YDim); else if (cl === 'IFCCIRCLEPROFILEDEF' && num(pf.dims.Radius)) c('section', Math.PI * pf.dims.Radius * pf.dims.Radius); }
      }
      return q;
    }

    /* classe de béton / d'acier / enrobage / charges : lus, jamais supposés */
    function techniques(e, j, mIdx) {
      var r = {}, src = {}, props = [], tx = [];
      j.forEach(function (ji) { var js = jeux[ji]; Object.keys(js.v).forEach(function (k) { props.push({ k: k, set: js.n, v: js.v[k][0], u: js.v[k][1] || '', t: js.v[k][2] || '' }); }); });
      var m = mIdx != null ? mats[mIdx] : null;
      var propsMatTous = []; if (m) { Object.keys(m.props || {}).forEach(function (k) { propsMatTous.push([m.props[k][0], 'propriété de matériau « ' + k + ' »']); }); arr(m.couches).forEach(function (c) { Object.keys(c.props || {}).forEach(function (k) { propsMatTous.push([c.props[k][0], 'propriété de matériau « ' + k + ' »']); }); }); }
      var listeB = [], listeA = [];
      props.forEach(function (p) { if (typeof p.v === 'string' || /concrete|b[eé]ton|resist|strength|grade|classe|class|fck|steel|acier|reinf|armature|rebar/i.test(p.k)) { var s = [p.v, 'propriété « ' + p.set + '.' + p.k + ' »']; listeB.push(s); listeA.push(s); } });
      if (m) { tx.push([m.nom, 'matériau « ' + m.nom + ' »']); arr(m.couches).forEach(function (c) { if (c.nom) tx.push([c.nom, 'matériau « ' + c.nom + ' »']); }); if (m.categorie) tx.push([m.categorie, 'catégorie du matériau « ' + m.categorie + ' »']); }
      if (e.typeNom) tx.push([e.typeNom, 'type « ' + e.typeNom + ' »']); if (e.objType) tx.push([e.objType, 'type d’objet « ' + e.objType + ' »']); if (e.nom) tx.push([e.nom, 'nom « ' + e.nom + ' »']); if (e.profil && e.profil.nom) tx.push([e.profil.nom, 'profil « ' + e.profil.nom + ' »']);
      if (e.attrs && e.attrs.SteelGrade) tx.unshift([e.attrs.SteelGrade.v, 'attribut SteelGrade']);
      var b = trouverRegex(RXB, listeB.concat(propsMatTous, tx)); if (b) { r.beton = 'C' + b.m[1] + '/' + b.m[2]; src.beton = b.src; }
      var a = trouverRegex(RXA, listeA.concat(propsMatTous, tx)); if (a) { r.acier = a.m[1].replace(/\s+/g, '').toUpperCase(); src.acier = a.src; }
      for (var i2 = 0; i2 < props.length; i2++) { var p = props[i2]; if (/enrobage|(^|[^a-z])cover(?!ing)/i.test(p.k) && num(p.v)) { var f = p.u === 'm' ? 1000 : (/\bmm\b/i.test(p.k) ? 1 : (/\bcm\b/i.test(p.k) ? 10 : 0)); if (f) { r.enrobage_mm = r4(p.v * f); src.enrobage_mm = 'propriété « ' + p.set + '.' + p.k + ' »'; break; } } }
      var ch = []; props.forEach(function (p) { if (ch.length < 12 && RXCH.test(p.k) && !RXCH_NON.test(p.k) && typeof p.v !== 'boolean' && p.v !== '' && p.v != null) { var o = { k: (p.set ? p.set + '.' : '') + p.k, v: p.v }; if (p.u) o.u = p.u; else if (p.t) o.u = p.t; ch.push(o); } });
      if (ch.length) r.charges = ch;
      if (Object.keys(src).length) r.src = src;
      return Object.keys(r).length ? r : undefined;
    }
    function bool(j, noms) { var out = null; j.forEach(function (ji) { var js = jeux[ji]; if (js.t !== 'p') return; noms.forEach(function (n) { if (out === null && js.v[n] !== undefined && typeof js.v[n][0] === 'boolean') out = js.v[n][0]; }); }); return out; }

    function ligneDe(e, cat, classe, extra) {
      var j = idxProps(e), mi = e.materiau ? matDe(e.materiau) : undefined, L = { g: txt(e.guid), c: String(classe || e.classe || '').toUpperCase(), cat: cat, n: txt(e.nom) };
      if (e.guidInstable) L.gi = 1;
      var t = txt(e.typeNom || e.type || e.famille || e.objType); if (t) L.t = t; if (e.typeNom && e.objType && txt(e.objType) !== t) L.ot = txt(e.objType);
      if (e.typeClasse) L.tc = String(e.typeClasse).toUpperCase(); if (e.pred && e.pred !== 'NOTDEFINED') L.pd = String(e.pred); if (e.tag) L.tag = txt(e.tag);
      if (e.profil && (e.profil.nom || e.profil.dims)) { var pf = { classe: String(e.profil.classe || '').toUpperCase() }; if (e.profil.nom) pf.nom = txt(e.profil.nom); if (e.profil.dims) pf.dims = e.profil.dims; if (num(e.profil.extrusion)) pf.extrusion = e.profil.extrusion; L.pf = pf; }
      if (mi !== undefined) L.m = mi;
      var nv = nomNiv(e.niveauId); if (nv) L.nv = nv; if (e.niveauDeduit) L.nvd = 1;
      if (e.espaceId != null && espNom[e.espaceId]) L.ep = espNom[e.espaceId];
      if (e.hoteGuid) { L.hote = e.hoteGuid; if (e.hoteNom) L.hn = txt(e.hoteNom); }
      var q = quantites(e, j); if (Object.keys(q).length) L.q = q;
      if (j.length) L.j = j;
      if (e.attrs) { var a = {}; Object.keys(e.attrs).forEach(function (k) { var x = e.attrs[k]; a[k] = x.u ? [x.v, x.u] : [x.v]; }); L.a = a; }
      var r = techniques(e, j, mi); if (r) L.r = r;
      var po = bool(j, ['LoadBearing', 'IsLoadBearing']), ex = bool(j, ['IsExternal']); if (po === null && e.porteur != null) po = e.porteur; if (ex === null && e.exterieur != null) ex = e.exterieur; if (po !== null) L.po = po ? 1 : 0; if (ex !== null) L.ex = ex ? 1 : 0;
      if (arr(e.classification).length) L.cl = e.classification.map(function (c) { return { code: txt(c.code), nom: txt(c.nom), systeme: txt(c.systeme) }; });
      L.fam = familleDe(L.c, cat, e.pred, e.nom, L.t, L.po === 1);
      if (extra) Object.keys(extra).forEach(function (k) { L[k] = extra[k]; });
      return L;
    }

    arr(M.elements).forEach(function (e) { lignes.push(ligneDe(e, e.cat || 'autre')); });
    arr(M.espaces).forEach(function (s) { var e = Object.assign({}, s, { cat: 'espace', classe: s.classe || 'IfcSpace', typeNom: '' }); lignes.push(ligneDe(e, 'espace', s.classe || 'IFCSPACE')); });
    arr(M.ouvertures).forEach(function (o) { lignes.push(ligneDe(o, 'ouverture', o.classe || 'IFCOPENINGELEMENT')); });
    lignes.forEach(function (l) { if (!l.g) l.g = ''; });

    var N = {
      v: VERSION,
      source: { type: M.source === 'dwfx' ? 'dwfx' : 'ifc', fichier: txt(M.fichier && M.fichier.nom), taille: (M.fichier && M.fichier.taille) || 0, hash: (M.fichier && M.fichier.hash) || '', schema: M.schema || '', projetGuid: txt(M.projet && M.projet.guid), projetNom: txt(M.projet && M.projet.nom), importId: opt.importId || '', date: opt.date || '', unites: 'longueurs en m, surfaces en m², volumes en m³, poids en kg' },
      niveaux: arr(M.niveaux).map(function (n) { return { nom: txt(n.nom), cote: n.cote }; }),
      materiaux: mats, jeux: jeux, lignes: lignes
    };
    N.agrege = agreger(N);
    N.stats = statistiques(N);
    return N;
  }

  /* ---------- regroupement : classe × type × matériau × niveau ---------- */
  function nomMat(N, l) { var m = l.m != null ? N.materiaux[l.m] : null; return m ? txt(m.nom) : ''; }
  function agreger(N) {
    var G = {}, ordre = [];
    arr(N.lignes).forEach(function (l) {
      var mat = nomMat(N, l), cle = [l.fam || 'Autres', l.c, l.t || '', mat, l.nv || ''].join('\u0001'), g = G[cle];
      if (!g) { g = G[cle] = { famille: l.fam || 'Autres', classe: l.c, cat: l.cat, type: l.t || '', materiau: mat, niveau: l.nv || '', n: 0, tot: {} }; ordre.push(cle); }
      g.n++;
      QSOMME.forEach(function (k) { var x = l.q && l.q[k]; var t = g.tot[k] || (g.tot[k] = { s: 0, n: 0, c: 0 }); if (x && num(x[0])) { t.s += x[0]; t.n++; if (x[2] === 'c') t.c++; } });
    });
    return ordre.map(function (k) { var g = G[k]; QSOMME.forEach(function (q) { var t = g.tot[q]; if (!t.n) delete g.tot[q]; else { t.s = r3(t.s); if (!t.c) delete t.c; } }); return g; }).sort(function (a, b) { var fa = FAMILLES.indexOf(a.famille), fb = FAMILLES.indexOf(b.famille); return fa - fb || (a.classe < b.classe ? -1 : a.classe > b.classe ? 1 : b.n - a.n); });
  }
  function statistiques(N) {
    var L = arr(N.lignes), S = { lignes: L.length, classes: {}, manquant: {} }, mq = S.manquant;
    function m(k) { mq[k] = (mq[k] || 0) + 1; }
    L.forEach(function (l) {
      S.classes[l.c] = (S.classes[l.c] || 0) + 1;
      if (l.m == null) m('materiau'); if (!l.t) m('type'); if (!l.nv) m('niveau'); if (!l.pf && /BEAM|COLUMN|MEMBER|PILE|FOOTING|REINFORCING/.test(l.c)) m('profil');
      QSOMME.forEach(function (k) { if (!l.q || !l.q[k]) m(k); });
      if (/BEAM|COLUMN|SLAB|WALL|FOOTING|PILE|MEMBER/.test(l.c)) { if (!(l.r && l.r.beton) && !(l.r && l.r.acier)) m('classe_beton_ou_acier'); if (!(l.r && l.r.enrobage_mm)) m('enrobage'); }
    });
    S.familles = {}; L.forEach(function (l) { var f = l.fam || 'Autres'; S.familles[f] = (S.familles[f] || 0) + 1; });
    S.avecProprietes = L.filter(function (l) { return l.j && l.j.length; }).length; S.avecCharges = L.filter(function (l) { return l.r && l.r.charges; }).length;
    S.nbJeux = arr(N.jeux).length; S.nbMateriaux = arr(N.materiaux).length;
    return S;
  }

  /* ---------- lecture de l'objet enregistré (page, analyse, IA) ---------- */
  function proprietes(N, l) { /* {nom:{v,u,set}} : mêmes formes que les propriétés lues dans la maquette ouverte */
    var o = {}; arr(l && l.j).forEach(function (ji) { var js = N.jeux[ji]; if (!js) return; Object.keys(js.v).forEach(function (k) { var x = js.v[k]; if (x && x[0] != null && typeof x[0] !== 'object' && o[k] === undefined) o[k] = { v: x[0], u: x[1] || '', set: js.n }; }); });
    return o;
  }
  function materiau(N, l) { var m = l && l.m != null ? N.materiaux[l.m] : null; return m ? { nom: m.nom, couches: arr(m.couches).map(function (c) { return { nom: c.nom, epaisseur: c.epaisseur }; }), categorie: m.categorie } : null; }
  function parGuid(N) { var o = {}; arr(N && N.lignes).forEach(function (l) { if (l.g && !o[l.g]) o[l.g] = l; }); return o; }
  /* rubriques d'un ouvrage lues dans l'objet enregistré : Géométrie (dimensions, niveau, matériau, quantités) et Charges (seulement si le fichier en porte) */
  function rubriques(N, l) {
    var g = { classe: libClasse(l.c), globalId: l.g, type: l.t || null, profil: profilTxt(l.pf) || null, materiau: nomMat(N, l) || null, niveau: l.nv || null, piece: l.ep || null, beton: (l.r && l.r.beton) || null, acier: (l.r && l.r.acier) || null, enrobage_mm: l.r && num(l.r.enrobage_mm) ? l.r.enrobage_mm : null, quantites: {} };
    QCLES.forEach(function (k) { var x = l.q && l.q[k]; g.quantites[k] = x && num(x[0]) ? { v: x[0], u: x[1], source: x[2] === 'c' ? 'calcul sur la géométrie' : 'fichier' } : null; });
    return { geometrie: g, charges: l.r && l.r.charges ? l.r.charges : null };
  }
  function valeur(l, k) { var x = l && l.q && l.q[k]; return x && num(x[0]) ? x[0] : null; }

  /* ---------- export CSV (ouvre dans Excel : séparateur « ; », décimale « , », UTF-8 avec marque) ---------- */
  function fr(v) { return String(v).replace('.', ','); }
  function cel(v) {
    if (v == null || v === '') return MANQ; if (typeof v === 'number') return fr(r4(v)); if (typeof v === 'boolean') return v ? 'oui' : 'non';
    var s = String(v).replace(/\r?\n/g, ' '); if (/^[=+@\t\r]/.test(s) || (/^-/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s))) s = '\'' + s; if (/[;"]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"'; return s;
  }
  function ligneCsv(a) { return a.map(cel).join(';'); }
  function profilTxt(p) { if (!p) return ''; var d = p.dims ? Object.keys(p.dims).map(function (k) { return k + ' ' + fr(p.dims[k]) + ' m'; }).join(', ') : ''; return [libClasse(p.classe), p.nom ? '« ' + p.nom + ' »' : '', d, num(p.extrusion) ? 'longueur d’extrusion ' + fr(p.extrusion) + ' m' : ''].filter(Boolean).join(' · '); }
  function propsTxt(N, l) { var o = []; arr(l.j).forEach(function (ji) { var js = N.jeux[ji]; if (!js) return; Object.keys(js.v).forEach(function (k) { var x = js.v[k]; o.push(js.n + '.' + k + '=' + (typeof x[0] === 'number' ? fr(x[0]) : x[0]) + (x[1] ? ' ' + x[1] : '')); }); }); return o.join(' | '); }
  function csvLignes(N) {
    var H = ['GlobalId', 'Classe IFC', 'Famille', 'Nom', 'Type', 'Profil', 'Matériau', 'Niveau', 'Pièce'].concat(QCLES.map(function (k) { return QLIB[k] + ' (' + QN[k].u + ')'; }), ['Quantités calculées sur la géométrie', 'Classe de béton', 'Classe d’acier', 'Enrobage (mm)', 'Charges (propriétés du fichier)', 'Classement', 'Toutes les propriétés']);
    var out = [ligneCsv(H)];
    arr(N.lignes).forEach(function (l) {
      var calc = l.q ? Object.keys(l.q).filter(function (k) { return l.q[k][2] === 'c'; }).map(function (k) { return QLIB[k]; }).join(', ') : '';
      out.push(ligneCsv([l.g, libClasse(l.c), LIB_CAT[l.cat] || l.cat, l.n, l.t, profilTxt(l.pf), nomMat(N, l), l.nv, l.ep].concat(QCLES.map(function (k) { return valeur(l, k); }), [calc || 'aucune', l.r && l.r.beton, l.r && l.r.acier, l.r && l.r.enrobage_mm, l.r && l.r.charges ? l.r.charges.map(function (c) { return c.k + '=' + c.v + (c.u ? ' ' + c.u : ''); }).join(' | ') : '', arr(l.cl).map(function (c) { return [c.systeme, c.code, c.nom].filter(Boolean).join(' '); }).join(' | '), propsTxt(N, l)])));
    });
    return '﻿' + out.join('\r\n');
  }
  function csvAgrege(N) {
    var H = ['Classe IFC', 'Famille', 'Type', 'Matériau', 'Niveau', 'Effectif'];
    QSOMME.forEach(function (k) { H.push('Total ' + QLIB[k].toLowerCase() + ' (' + QN[k].u + ')'); H.push(QLIB[k] + ' : éléments renseignés'); });
    var out = [ligneCsv(H)];
    arr(N.agrege).forEach(function (g) { var r = [libClasse(g.classe), LIB_CAT[g.cat] || g.cat, g.type, g.materiau, g.niveau, g.n]; QSOMME.forEach(function (k) { var t = g.tot[k]; r.push(t ? t.s : null); r.push(t ? t.n + ' sur ' + g.n : '0 sur ' + g.n); }); out.push(ligneCsv(r)); });
    return '﻿' + out.join('\r\n');
  }

  var API = { FAMILLES: FAMILLES, RUBRIQUES: RUBRIQUES, familleDe: familleDe, rubriques: rubriques, VERSION: VERSION, MANQ: MANQ, QN: QN, QCLES: QCLES, QLIB: QLIB, QSOMME: QSOMME, LIB_CAT: LIB_CAT, libClasse: libClasse, construire: construire, agreger: agreger, statistiques: statistiques, proprietes: proprietes, materiau: materiau, parGuid: parGuid, valeur: valeur, nomMat: nomMat, profilTxt: profilTxt, csvLignes: csvLignes, csvAgrege: csvAgrege };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.IfcNomenclature = API;
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
/*IFC-NOMENCLATURE-END*/
