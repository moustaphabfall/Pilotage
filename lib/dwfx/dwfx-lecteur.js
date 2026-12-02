/*DWFX-LECTEUR-BEGIN*/
/* Lecteur DWFX : DWF = Design Web Format d'Autodesk ; DWFX = le même contenu emballé au format XPS/OPC de Microsoft, c'est-à-dire une archive zip lisible.
   Ce fichier lit l'archive (voir zip.js), les feuilles (traits vectoriels XPS), les textes, et pour chaque objet Revit son Id, son Guid, ses propriétés et quantités.
   Il rend un modèle normalisé de même forme que celui du lecteur IFC (niveaux, éléments, plan.vec par feuille), pour réutiliser la visionneuse et l'import.
   Aucun accès réseau. Chargé dans le Web Worker (importScripts) et dans Node (require, tests). Longueurs en mètres, axes : x vers la droite, y vers le haut. */
(function (root) {
  'use strict';
  var req = (typeof require === 'function' && typeof module !== 'undefined');
  var Geom = req ? require('../ifc/ifc-geom.js') : root.IfcGeom, Zip = req ? require('./zip.js') : root.DwfxZip;
  var VERSION = 1;
  function Err(code, msg) { var e = new Error(msg); e.code = code; e.dwfx = true; return e; }
  function r3(v) { return Math.round(v * 1000) / 1000; }
  function dec(s) { return String(s == null ? '' : s).replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, function (m, g) { if (g === 'amp') return '&'; if (g === 'lt') return '<'; if (g === 'gt') return '>'; if (g === 'quot') return '"'; if (g === 'apos') return "'"; return String.fromCodePoint(g[1] === 'x' ? parseInt(g.slice(2), 16) : parseInt(g.slice(1), 10)); }); }
  function attrs(s) { var o = {}, re = /([A-Za-z_:][\w:.\-]*)\s*=\s*"([^"]*)"/g, m; while ((m = re.exec(s))) o[m[1]] = dec(m[2]); return o; }
  function num(s) { var v = parseFloat(s); return isFinite(v) ? v : null; }

  /* ---------- unités du fichier (descripteur : _UnitLinear, _UnitArea, _UnitVolume) -> facteurs SI ---------- */
  var LONG = { foot: 0.3048, feet: 0.3048, inch: 0.0254, meter: 1, metre: 1, millimeter: 0.001, millimetre: 0.001, centimeter: 0.01, centimetre: 0.01, yard: 0.9144 };
  function facteursUnites(p) {
    var l = LONG[String(p._UnitLinear || 'foot').toLowerCase()] || 0.3048, a = /square_(\w+)/.exec(p._UnitArea || ''), v = /cubic_(\w+)/.exec(p._UnitVolume || '');
    return { lon: l, aire: a && LONG[a[1]] ? LONG[a[1]] * LONG[a[1]] : l * l, vol: v && LONG[v[1]] ? Math.pow(LONG[v[1]], 3) : l * l * l, nomLon: p._UnitLinear || 'foot' };
  }

  /* ---------- géométrie XPS : « Data » abrégé (M L H V C Q A Z, majuscules absolues, minuscules relatives) ---------- */
  function lireData(d, tol) {
    var re = /([MmLlHhVvCcSsQqTtAaZz])|(-?\d*\.?\d+(?:[eE][-+]?\d+)?)/g, t = [], m, subs = [], cur = null, x = 0, y = 0, sx = 0, sy = 0, cmd = '', args = [], i;
    while ((m = re.exec(d))) { if (m[1]) t.push(m[1]); else t.push(parseFloat(m[2])); }
    var NA = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
    function pousse(px, py) { if (!cur) { cur = { pts: [], closed: false }; subs.push(cur); } cur.pts.push([px, py]); }
    function bez(p0, p1, p2, p3, n) { var k, o = []; for (k = 1; k <= n; k++) { var s = k / n, u = 1 - s; o.push([u * u * u * p0[0] + 3 * u * u * s * p1[0] + 3 * u * s * s * p2[0] + s * s * s * p3[0], u * u * u * p0[1] + 3 * u * u * s * p1[1] + 3 * u * s * s * p2[1] + s * s * s * p3[1]]); } return o; }
    var lc = null, lq = null;
    i = 0;
    while (i < t.length) {
      if (typeof t[i] === 'string') { cmd = t[i]; i++; if (cmd === 'Z' || cmd === 'z') { if (cur) { cur.closed = true; x = sx; y = sy; cur = null; } continue; } }
      var up = cmd.toUpperCase(), rel = cmd !== up, n = NA[up]; if (n === undefined || i + n > t.length) break;
      args = t.slice(i, i + n); i += n;
      if (up === 'M') { x = args[0] + (rel ? x : 0); y = args[1] + (rel ? y : 0); sx = x; sy = y; cur = null; pousse(x, y); cmd = rel ? 'l' : 'L'; lc = lq = null; }
      else if (up === 'L') { x = args[0] + (rel ? x : 0); y = args[1] + (rel ? y : 0); pousse(x, y); lc = lq = null; }
      else if (up === 'H') { x = args[0] + (rel ? x : 0); pousse(x, y); lc = lq = null; }
      else if (up === 'V') { y = args[0] + (rel ? y : 0); pousse(x, y); lc = lq = null; }
      else if (up === 'C') { var p1 = [args[0] + (rel ? x : 0), args[1] + (rel ? y : 0)], p2 = [args[2] + (rel ? x : 0), args[3] + (rel ? y : 0)], p3 = [args[4] + (rel ? x : 0), args[5] + (rel ? y : 0)]; bez([x, y], p1, p2, p3, 8).forEach(function (p) { pousse(p[0], p[1]); }); x = p3[0]; y = p3[1]; lc = p2; lq = null; }
      else if (up === 'S') { var q1 = lc ? [2 * x - lc[0], 2 * y - lc[1]] : [x, y], q2 = [args[0] + (rel ? x : 0), args[1] + (rel ? y : 0)], q3 = [args[2] + (rel ? x : 0), args[3] + (rel ? y : 0)]; bez([x, y], q1, q2, q3, 8).forEach(function (p) { pousse(p[0], p[1]); }); x = q3[0]; y = q3[1]; lc = q2; lq = null; }
      else if (up === 'Q') { var c1 = [args[0] + (rel ? x : 0), args[1] + (rel ? y : 0)], e1 = [args[2] + (rel ? x : 0), args[3] + (rel ? y : 0)]; bez([x, y], [x + 2 / 3 * (c1[0] - x), y + 2 / 3 * (c1[1] - y)], [e1[0] + 2 / 3 * (c1[0] - e1[0]), e1[1] + 2 / 3 * (c1[1] - e1[1])], e1, 6).forEach(function (p) { pousse(p[0], p[1]); }); x = e1[0]; y = e1[1]; lq = c1; lc = null; }
      else if (up === 'T') { var c2 = lq ? [2 * x - lq[0], 2 * y - lq[1]] : [x, y], e2 = [args[0] + (rel ? x : 0), args[1] + (rel ? y : 0)]; bez([x, y], [x + 2 / 3 * (c2[0] - x), y + 2 / 3 * (c2[1] - y)], [e2[0] + 2 / 3 * (c2[0] - e2[0]), e2[1] + 2 / 3 * (c2[1] - e2[1])], e2, 6).forEach(function (p) { pousse(p[0], p[1]); }); x = e2[0]; y = e2[1]; lq = c2; lc = null; }
      else if (up === 'A') { var ex = args[5] + (rel ? x : 0), ey = args[6] + (rel ? y : 0); arc(x, y, args[0], args[1], args[2], args[3], args[4], ex, ey).forEach(function (p) { pousse(p[0], p[1]); }); x = ex; y = ey; lc = lq = null; }
    }
    return subs;
  }
  function arc(x1, y1, rx, ry, phi, fa, fs, x2, y2) { /* arc elliptique SVG/XPS -> points */
    if (!rx || !ry) return [[x2, y2]]; rx = Math.abs(rx); ry = Math.abs(ry); var ph = phi * Math.PI / 180, c = Math.cos(ph), s = Math.sin(ph), dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, x1p = c * dx + s * dy, y1p = -s * dx + c * dy, l = x1p * x1p / (rx * rx) + y1p * y1p / (ry * ry);
    if (l > 1) { var q = Math.sqrt(l); rx *= q; ry *= q; } var sg = (fa === fs) ? -1 : 1, num_ = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p, den = rx * rx * y1p * y1p + ry * ry * x1p * x1p, co = sg * Math.sqrt(Math.max(0, num_ / den)), cxp = co * rx * y1p / ry, cyp = -co * ry * x1p / rx, cx = c * cxp - s * cyp + (x1 + x2) / 2, cy = s * cxp + c * cyp + (y1 + y2) / 2;
    function ang(ux, uy, vx, vy) { var a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy); return a; }
    var th1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry), dth = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry); if (!fs && dth > 0) dth -= 2 * Math.PI; else if (fs && dth < 0) dth += 2 * Math.PI;
    var n = Math.max(4, Math.ceil(Math.abs(dth) / (Math.PI / 12))), o = [], k; for (k = 1; k <= n; k++) { var a = th1 + dth * k / n; o.push([c * rx * Math.cos(a) - s * ry * Math.sin(a) + cx, s * rx * Math.cos(a) + c * ry * Math.sin(a) + cy]); } return o;
  }
  function matMul(A, B) { return [A[0] * B[0] + A[1] * B[2], A[0] * B[1] + A[1] * B[3], A[2] * B[0] + A[3] * B[2], A[2] * B[1] + A[3] * B[3], A[4] * B[0] + A[5] * B[2] + B[4], A[4] * B[1] + A[5] * B[3] + B[5]]; }
  function matDe(s) { if (!s) return null; var v = s.split(/[,\s]+/).map(parseFloat); return v.length === 6 && v.every(isFinite) ? v : null; }

  /* ---------- feuille : parcours du FixedPage (Canvas / Path / Glyphs) sans analyseur XML complet ---------- */
  function lireFeuille(xml, ctx) {
    var re = /<(\/?)(Canvas|Path|Glyphs)\b([^>]*?)(\/?)>/g, m, pile = [{ M: [1, 0, 0, 1, 0, 0], nom: '' }], paths = [], textes = [], H = 0;
    var mp = /<FixedPage\b[^>]*?\bHeight="([\d.]+)"[^>]*?\bWidth="([\d.]+)"/.exec(xml); var page = mp ? { h: parseFloat(mp[1]), w: parseFloat(mp[2]) } : { h: 0, w: 0 };
    while ((m = re.exec(xml))) {
      var ferme = m[1] === '/', tag = m[2], a = m[3], auto = m[4] === '/';
      if (tag === 'Canvas') {
        if (ferme) { if (pile.length > 1) pile.pop(); continue; }
        var at = attrs(a), M0 = pile[pile.length - 1].M, T = matDe(at.RenderTransform), nom = at.Name || '';
        var nv = { M: T ? matMul(T, M0) : M0, nom: nom || pile[pile.length - 1].nom, vp: pile[pile.length - 1].vp };
        if (nom && ctx.vp[nom]) nv.vp = nom;
        if (!auto) pile.push(nv);
      } else if (tag === 'Path') {
        var ap = attrs(a), cur = pile[pile.length - 1], M1 = cur.M, Tp = matDe(ap.RenderTransform); if (Tp) M1 = matMul(Tp, M1);
        if (!ap.Data) continue; paths.push({ nom: ap.Name || '', data: ap.Data, M: M1, vp: cur.vp, fill: ap.Fill || '', stroke: ap.Stroke || '', ep: parseFloat(ap.StrokeThickness) || 0, dash: ap.StrokeDashArray || '' });
      } else if (tag === 'Glyphs') {
        var ag = attrs(a), cur2 = pile[pile.length - 1], M2 = cur2.M, Tg = matDe(ag.RenderTransform); if (Tg) M2 = matMul(Tg, M2);
        if (ag.UnicodeString != null && ag.UnicodeString.trim()) textes.push({ t: ag.UnicodeString, x: parseFloat(ag.OriginX) || 0, y: parseFloat(ag.OriginY) || 0, em: parseFloat(ag.FontRenderingEmSize) || 0, M: M2, vp: cur2.vp });
      }
    }
    return { paths: paths, textes: textes, page: page };
  }

  /* ---------- extension graphique (W2X) : échelle des vues et lien chemin -> objet ---------- */
  function lireW2X(xml) {
    var re = /<(RenditionSync|\/RenditionSync|Viewport|Object_Node|Units)\b([^>]*?)(\/?)>/g, m, ref = null, units = {}, vp = {}, obj = {}, nums = {};
    while ((m = re.exec(xml))) {
      var t = m[1], a = attrs(m[2]);
      if (t === 'RenditionSync') ref = a.refName; else if (t === '/RenditionSync') ref = null;
      else if (t === 'Units') units[a.refName] = { label: a.Label, T: num((a.Transform || '').split(',')[0]) };
      else if (t === 'Viewport' && ref) vp[ref] = { nom: a.Name, label: a.Label, T: num((a.Transform || '').split(',')[0]) };
      else if (t === 'Object_Node' && ref) { obj[ref] = a.Name; nums[ref] = a.Number; }
    }
    return { units: units, vp: vp, obj: obj, nums: nums };
  }

  /* ---------- objets : Instances et propriétés ---------- */
  function lireObjets(xml) {
    var out = [], re = /<Instance\b([^>]*)>([\s\S]*?)<\/Instance>/g, m;
    while ((m = re.exec(xml))) {
      var a = attrs(m[1]), props = [], pr = /<Property\b([^>]*?)\/>/g, p;
      while ((p = pr.exec(m[2]))) { var q = attrs(p[1]); if (q.name != null) props.push({ n: q.name, v: q.value == null ? '' : q.value, c: q.category || '', nat: q['native:value'], dt: q['native:dataType'] }); }
      out.push({ objet: a.object || '', noeuds: (a.nodes || '').split(/\s+/).filter(Boolean), props: props });
    }
    return out;
  }
  var RE_OBJ = /^(.*) \[(\d+)\]$/;

  /* catégorie déduite des PROPRIÉTÉS (jamais du nom seul) : poteau, voile, poutre, dalle, fondation, ouverture ; sinon « autre » signalé comme déduit du nom */
  function categorie(d) {
    var has = function (k) { return d[k] !== undefined; }, fam = String(d['Nom de la famille'] || ''), usage = d['Utilisation structurelle'] || {}, un = String(usage.nat != null ? usage.nat : '');
    if (has('ID hôte') && has('Niveau')) return { cat: 'ouverture', src: 'propriétés', raison: 'objet posé dans un mur (identifiant d’hôte)' };
    if (has('Contrainte inférieure') && has('Limite de pièce')) {
      var voile = (un === '1' || un === '2' || un === '3');
      return { cat: 'mur', sousCat: voile ? 'voile' : 'cloison', src: 'propriétés', raison: voile ? 'mur à usage structurel (' + (usage.v || '') + ') : voile' : 'mur sans usage structurel : cloison' };
    }
    if (has('Niveau de base') && has('Niveau supérieur')) return { cat: 'poteau', src: 'propriétés', raison: 'niveaux de base et supérieur renseignés : poteau' };
    if (has('Longueur de coupe') && has('Niveau de référence')) return { cat: 'poutre', sousCat: usage.v ? String(usage.v).toLowerCase() : '', src: 'propriétés', raison: 'longueur de coupe et niveau de référence : élément filant (' + (usage.v || 'poutre') + ')' };
    if (has('Elévation à la base') && has('Elévation en haut') && has('Niveau')) return { cat: 'dalle', src: 'propriétés', raison: 'élévations haut et bas avec niveau : dalle' };
    if (has('Elévation à la base') && has('Elévation en haut') && has('Largeur')) return { cat: 'fondation', src: 'propriétés', raison: 'élévations sans niveau, avec largeur : fondation' };
    if (/^(Shear plate|Base plate|Clip angle|Stiffener|Embed|SCN_|SC_|End Bearing|Custom Connection|A307|Reinf)/i.test(fam)) return { cat: 'autre', src: 'nom', raison: 'pièce d’assemblage ou d’armature (déduit du nom)' };
    return { cat: 'autre', src: 'aucune', raison: 'aucune propriété ne permet de le classer' };
  }
  var CLASSE_IFC = { mur: 'IfcWall', poteau: 'IfcColumn', poutre: 'IfcBeam', dalle: 'IfcSlab', fondation: 'IfcFooting', ouverture: 'IfcOpeningElement' };

  /* ---------- lecture principale ---------- */
  /* lire : async (offset,longueur) -> Uint8Array ; taille ; opt : {progression(pc,etape), annule(), nomFichier} */
  async function lireDwfx(lireOctets, taille, opt) {
    opt = opt || {}; var t0 = Date.now(), avert = [], stats = { ms: {} };
    function prog(pc, etape) { if (opt.progression) opt.progression(Math.round(pc), etape); if (opt.annule && opt.annule()) throw Err('annule', 'Lecture annulée.'); }
    var head = await lireOctets(0, Math.min(taille, 16)), txt = ''; for (var i = 0; i < head.length; i++) txt += String.fromCharCode(head[i]);
    if (/^\(DWF V/.test(txt)) throw Err('dwf_ancien', 'Ce fichier est un DWF classique (format binaire ancien) : format non pris en charge. Exportez-le en DWFX depuis votre logiciel (Revit, AutoCAD…).');
    if (!(head[0] === 0x50 && head[1] === 0x4b)) throw Err('pas_dwfx', 'Ce fichier n’est pas un DWFX lisible : ce n’est pas une archive. Exportez-le de nouveau en DWFX.');
    prog(2, 'Ouverture de l’archive');
    var zip = await Zip.ouvrir(lireOctets, taille), manifName = Object.keys(zip.entrees).filter(function (n) { return /\/manifest\.xml$/.test(n); })[0];
    if (!manifName) throw Err('pas_dwfx', 'Cette archive ne contient pas de manifeste DWFX : ce n’est pas un DWFX Autodesk.');
    var man = await zip.texte(manifName), base = manifName.replace(/manifest\.xml$/, '');
    var docId = (/<dwf:Manifest[^>]*objectId="([^"]*)"/.exec(man) || [])[1] || '', projProps = {};
    var secs = [], rs = /<dwf:Section\b([^>]*)>([\s\S]*?)<\/dwf:Section>/g, ms;
    while ((ms = rs.exec(man))) { var sa = attrs(ms[1]); if (sa.type !== 'com.autodesk.dwf.ePlot') continue; var res = {}, rr = /<dwf:Resource\b([^>]*?)\/>/g, mr; while ((mr = rr.exec(ms[2]))) { var ra = attrs(mr[1]); var h = (ra.href || '').replace(/\?.*$/, '').replace(/^\//, ''); (res[ra.role] = res[ra.role] || []).push(h); } secs.push({ nom: sa.name, titre: sa.title || sa.name, res: res }); }
    if (!secs.length) throw Err('vide', 'Ce DWFX ne contient aucune feuille.');
    var F = null, feuilles = [], elems = {}, ordre = [], defs = [], defIdx = {}, unitesF = null;
    function defDe(cat, nom, val) { return [cat, nom]; }
    function propsVersDefs(props, U) {
      var groupes = {}; props.forEach(function (p) { if (p.n === 'Guid' || p.n === 'Id' || p.n === 'IfcGUID' || p.n === 'Type IfcGUID') return; var g = groupes[p.c || 'Autre'] = groupes[p.c || 'Autre'] || {}; var v = p.v; if (v.length > 140) v = v.slice(0, 140) + '…'; var o = { v: v }; if (p.nat != null && p.nat !== '' && isFinite(+p.nat) && p.dt) { var f = /Linear/.test(p.dt) ? U.lon : /Area/.test(p.dt) ? U.aire : /Volume/.test(p.dt) ? U.vol : 1; if (f !== 1 || !/Angular/.test(p.dt)) { if (/Linear|Area|Volume/.test(p.dt)) { o = { v: r3(+p.nat * f * 1000) / 1000, u: /Linear/.test(p.dt) ? 'm' : /Area/.test(p.dt) ? 'm²' : 'm³' }; } } } g[p.n] = o; });
      var out = []; Object.keys(groupes).forEach(function (c) { var d = { n: c, t: 'p', v: groupes[c] }, sig = JSON.stringify(d); if (defIdx[sig] === undefined) { defIdx[sig] = defs.push(d) - 1; } out.push(defIdx[sig]); }); return out;
    }
    var totSecs = secs.length, indexFeuille = 0;
    for (var si = 0; si < secs.length; si++) {
      var s = secs[si]; prog(5 + 85 * si / totSecs, 'Lecture de la feuille ' + (si + 1) + ' sur ' + totSecs);
      var desc = await zip.texte((s.res.descriptor || [])[0] || ''), pap = /<ePlot:Paper\b([^>]*)\/>/.exec(desc || ''), pa = pap ? attrs(pap[1]) : {}, pp = {}, prr = /<ePlot:Property\b([^>]*?)\/>/g, mp;
      while ((mp = prr.exec(desc || ''))) { var qa = attrs(mp[1]); if (qa.name && pp[qa.name] === undefined) pp[qa.name] = qa.value; }
      if (!unitesF) unitesF = facteursUnites(pp); var U = unitesF;
      var projNom = pp['Nom du projet'] || pp['Project Name'] || '', batNom = pp['Nom du bâtiment'] || pp['Building Name'] || '', projNum = pp['Numéro de projet'] || '';
      if (projNom && !projProps.nom) projProps = { nom: projNom, bat: batNom, num: projNum, adresse: pp['Adresse du projet'] || '', client: pp['Nom du client'] || '', etat: pp['Etat du projet'] || '' };
      var fpName = (s.res['2d streaming graphics'] || [])[0], w2xName = (s.res['2d graphics extension'] || [])[0], objName = (s.res['object definition'] || [])[0];
      var fp = fpName ? await zip.texte(fpName) : '', w2x = w2xName ? lireW2X(await zip.texte(w2xName)) : { units: {}, vp: {}, obj: {}, nums: {} }, objs = objName ? lireObjets(await zip.texte(objName)) : [];
      /* échelle de chaque vue : (unités internes par pouce de papier) / (unités internes par unité du modèle) */
      var ctx = { vp: {} }; Object.keys(w2x.vp).forEach(function (k) { var u = w2x.units[k] || null, v = w2x.vp[k]; if (v && v.T) ctx.vp[k] = { nom: v.nom, label: v.label, T: v.T, U: u && u.T, denom: u && u.T && v.T ? u.T / v.T : 1 }; });
      var page = fp ? lireFeuille(fp, ctx) : { paths: [], textes: [], page: { w: 0, h: 0 } };
      var plan = null; Object.keys(ctx.vp).forEach(function (k) { var v = ctx.vp[k]; if (/^(Plan|Floor Plan|Structural Plan|Plan de)/i.test(v.nom || '') && !/_Annotation$/.test(v.nom) && !plan) plan = { nom: v.nom, denom: v.denom, ref: k }; });
      var feu = { idx: si, nom: s.nom, titre: String(s.titre).replace(/^Feuille:\s*/, ''), papier: { unite: pa.units || 'in', l: parseFloat(pa.width) || 0, h: parseFloat(pa.height) || 0 }, plan: !!plan, vue: plan ? String(plan.nom).replace(/^[^:]*:\s*/, '') : '', echelle: plan ? Math.round(plan.denom * 100) / 100 : null, nbChemins: page.paths.length, nbTextes: page.textes.length, nbObjets: objs.length, textes: [], dessin: [] };
      /* chemins -> mètres (papier en pouces x dénominateur d'échelle x 0,0254), axe y vers le haut */
      var parObj = {}, segs = [];
      page.paths.forEach(function (p, k) {
        var vp = p.vp ? ctx.vp[p.vp] : null, f = vp ? vp.denom * 0.0254 / 96 : null, objNom = w2x.obj[p.nom];
        var subs = lireData(p.data); if (!subs.length) return; var M = p.M;
        var polys = subs.map(function (sp) { return { pts: sp.pts.map(function (q) { var X = M[0] * q[0] + M[2] * q[1] + M[4], Y = M[1] * q[0] + M[3] * q[1] + M[5]; return f ? [r3(X * f), r3(-Y * f)] : [X, -Y]; }), closed: sp.closed }; });
        if (!f) return; /* annotations de la feuille : ignorées pour la géométrie (échelle papier) */
        if (objNom) { (parObj[objNom] = parObj[objNom] || []).push({ polys: polys, fill: p.fill, ep: p.ep * f * 1, nom: p.nom }); }
        else if (segs.length < 30000) polys.forEach(function (pl) { for (var i = 1; i < pl.pts.length; i++) segs.push([pl.pts[i - 1][0], pl.pts[i - 1][1], pl.pts[i][0], pl.pts[i][1]]); });
      });
      page.textes.forEach(function (t) { if (feu.textes.length < 400) feu.textes.push(t.t); });
      /* éléments de cette feuille */
      objs.forEach(function (o) {
        var mo = RE_OBJ.exec(o.objet); if (!mo) return; var idR = mo[2], famille = mo[1], d = {}; o.props.forEach(function (p) { if (d[p.n] === undefined) d[p.n] = { v: p.v, nat: p.nat, dt: p.dt }; });
        var E = elems[idR]; if (!E) { E = elems[idR] = { idRevit: idR, objet: o.objet, famille: famille, d: d, props: o.props, geos: {}, feuilles: [] }; ordre.push(idR); }
        else if (o.props.length > E.props.length) { E.props = o.props; E.d = d; }
        E.feuilles.push(si); var gs = parObj[o.objet]; if (gs) E.geos[si] = gs;
      });
      feu.geom = parObj; feu.segments = segs; feu.U = U; feuilles.push(feu);
      stats.ms['feuille' + si] = Date.now() - t0;
    }
    prog(92, 'Assemblage du modèle');
    var U2 = unitesF || facteursUnites({}), M = { version: VERSION, source: 'dwfx', schema: 'DWFX', schemaBrut: 'DWFX', fichier: { nom: opt.nomFichier || '', taille: taille }, unites: { longueur: 'm', uniteSource: U2.nomLon, echelleSource: U2.lon }, projet: { id: 0, guid: docId || ('dwfx:' + (projProps.num || projProps.nom || 'projet')), nom: projProps.nom || 'Projet DWFX', description: projProps.adresse || '', numero: projProps.num, client: projProps.client, etat: projProps.etat }, sites: [], batiments: [], niveaux: [], espaces: [], elements: [], plans: {}, avertissements: avert, propositions: [], stats: stats, feuilles: [] };
    M.batiments.push({ id: 1, guid: 'dwfx:' + M.projet.guid + ':batiment', nom: projProps.bat || projProps.nom || 'Bâtiment', elevation: null });
    var planFeuilles = feuilles.filter(function (f) { return f.plan; });
    var niveauParNom = {}; planFeuilles.forEach(function (f, i) { var n = { id: 100 + f.idx, guid: 'dwfx:' + M.projet.guid + ':feuille:' + f.nom, nom: f.vue || f.titre, titre: f.titre, feuilleNom: f.nom, cote: 0, coteInconnue: true, hauteur: null, batimentId: 1, espaces: [], elements: [], echelle: f.echelle, feuille: f.idx }; M.niveaux.push(n); niveauParNom[String(n.nom).toLowerCase()] = n; f.niveau = n; });
    /* niveau d'une propriété ↔ feuille de plan : nom identique, ou nom de la feuille suivi de « _ » ou d'un espace (ex. « L1_35_Low » pour la vue « L1 ») */
    var nomsNiv = function (v) { if (!v) return null; var k = String(v).toLowerCase(); if (niveauParNom[k]) return niveauParNom[k]; var best = null; Object.keys(niveauParNom).forEach(function (n) { if ((k.indexOf(n + '_') === 0 || k.indexOf(n + ' ') === 0) && (!best || n.length > best.length)) best = n; }); return best ? niveauParNom[best] : null; };
    /* éléments */
    var U3 = U2, idNum = 0;
    ordre.forEach(function (idR) {
      var E = elems[idR], d = E.d, g = function (k) { return d[k] ? d[k].v : ''; }, gn = function (k, f) { return d[k] && d[k].nat != null && isFinite(+d[k].nat) ? +d[k].nat * f : null; };
      var guidRevit = g('Guid'), ifcGuid = g('IfcGUID'), cl = categorie(d), typeNom = g('Nom du type'), famille = g('Nom de la famille') || E.famille;
      var e = { id: ++idNum, guid: ifcGuid || guidRevit || ('dwfx:' + idR), guidRevit: guidRevit, ifcGuid: ifcGuid || '', idRevit: idR, tag: idR, classe: CLASSE_IFC[cl.cat] || '', cat: cl.cat, nom: famille + (typeNom ? ':' + typeNom : '') + ':' + idR, famille: famille, typeNom: typeNom ? famille + ':' + typeNom : '', catSource: cl.src, catRaison: cl.raison, pred: '', feuilles: E.feuilles.slice() };
      if (cl.sousCat) e.sousCat = cl.sousCat; if (!e.guidRevit && !e.ifcGuid) e.guidInstable = true;
      var us = d['Utilisation structurelle']; if (us && us.nat === '1') e.porteur = true; if (us) e.usageStructurel = us.v;
      var mat = g('Matériau structurel'); if (mat) e.materiau = { nom: mat };
      var q = {}, L = gn('Longueur', U3.lon), Lc = gn('Longueur de coupe', U3.lon), Ls = gn('Longueur système', U3.lon), W = gn('Largeur', U3.lon), Hh = gn('Hauteur sans contrainte', U3.lon), V = gn('Volume', U3.vol), A = gn('Surface', U3.aire);
      if (L != null) q.Length = r3(L); else if (Lc != null) q.Length = r3(Lc); else if (Ls != null) q.Length = r3(Ls); if (W != null) q.Width = r3(W); if (Hh != null) q.Height = r3(Hh); if (V != null) q.NetVolume = r3(V); if (A != null) { q.NetSideArea = r3(A); q.Area = r3(A); }
      if (Object.keys(q).length) e.qto = q;
      e.defs = propsVersDefs(E.props, U3);
      /* niveau : propriété de niveau de l'objet, sinon la feuille où il apparaît */
      var lv = g('Contrainte inférieure') || g('Niveau de base') || g('Niveau de référence') || g('Niveau'); e.niveauNom = lv || '';
      var niv = nomsNiv(lv), prim = null;
      E.feuilles.forEach(function (fi) { var f = feuilles[fi]; if (f.plan && !prim && niv && f.niveau === niv) prim = f; }); if (!prim) E.feuilles.forEach(function (fi) { var f = feuilles[fi]; if (f.plan && !prim) prim = f; });
      if (prim) { e.niveauId = prim.niveau.id; e.feuillePrimaire = prim.idx; if (niv && niv !== prim.niveau) e.niveauDeduit = true; }
      var geo = prim && E.geos[prim.idx]; e._geo = E.geos;
      if (geo) {
        var pts = [], best = null, closedAll = []; geo.forEach(function (gp) { gp.polys.forEach(function (pl) { pl.pts.forEach(function (p) { pts.push(p); }); if (pl.closed && pl.pts.length >= 3) { var a = Math.abs(Geom.aire(pl.pts)); if (a > 1e-4) closedAll.push({ pts: pl.pts, a: a }); } }); });
        closedAll.sort(function (a, b) { return b.a - a.a; }); if (closedAll.length) best = closedAll[0];
        if (best) { var pl2 = Geom.simplifier(best.pts, 0.002); if (Geom.aire(pl2) < 0) pl2 = pl2.slice().reverse(); e.contour = pl2.map(function (p) { return [r3(p[0]), r3(p[1])]; }); e.aireGeo = r3(Math.abs(Geom.aire(pl2))); }
        if (pts.length >= 2) { var rect = Geom.rectOriente(best ? best.pts : pts), ctr = best ? Geom.centroide(e.contour) : (rect ? rect.c : pts[0]); e.centre = [r3(ctr[0]), r3(ctr[1])]; if (rect) { e.axe = { a: [r3(rect.c[0] - rect.u[0] * rect.L / 2), r3(rect.c[1] - rect.u[1] * rect.L / 2)], b: [r3(rect.c[0] + rect.u[0] * rect.L / 2), r3(rect.c[1] + rect.u[1] * rect.L / 2)], L: r3(rect.L), W: r3(rect.W) }; e.rempli = best && rect.L * rect.W > 0 ? r3(best.a / (rect.L * rect.W)) : 0; } if (!e.contour && rect) { var hw = rect.W / 2, hl = rect.L / 2, ux = rect.u[0], uy = rect.u[1]; e.contour = [[rect.c[0] - ux * hl + uy * hw, rect.c[1] - uy * hl - ux * hw], [rect.c[0] + ux * hl + uy * hw, rect.c[1] + uy * hl - ux * hw], [rect.c[0] + ux * hl - uy * hw, rect.c[1] + uy * hl + ux * hw], [rect.c[0] - ux * hl - uy * hw, rect.c[1] - uy * hl + ux * hw]].map(function (p) { return [r3(p[0]), r3(p[1])]; }); e.contourApprox = true; e.aireGeo = r3(rect.L * rect.W); } }
      }
      var hz = gn('Hauteur sans contrainte', U3.lon); if (hz != null) e.hauteurGeo = r3(hz);
      e.zRel = 0; M.elements.push(e);
    });
    /* hauteur et cote des niveaux déduites des propriétés (jamais inventées) */
    planFeuilles.forEach(function (f) {
      var n = f.niveau, vals = {}; M.elements.forEach(function (e) { if (e.niveauId !== n.id) return; var E = elems[e.idRevit], d = E.d, v = d['Elévation du niveau de référence'] || d['Elévation à la base']; if (v && v.nat != null && isFinite(+v.nat) && e.cat !== 'fondation') { var k = Math.round(+v.nat * unitesF.lon * 100) / 100; vals[k] = (vals[k] || 0) + 1; } });
      var ks = Object.keys(vals).sort(function (a, b) { return vals[b] - vals[a]; }); if (ks.length) { n.cote = +ks[0]; n.coteInconnue = false; n.coteDeduite = 'valeur la plus fréquente de l’élévation de référence des éléments'; }
    });
    var tri = M.niveaux.slice().sort(function (a, b) { return a.cote - b.cote; }); M.niveaux = tri;
    M.niveaux.forEach(function (n, i) { var nx = M.niveaux[i + 1]; if (nx && nx.cote > n.cote) n.hauteur = r3(nx.cote - n.cote); });
    M.niveaux.forEach(function (n) { M.elements.forEach(function (e) { if (e.niveauId === n.id) n.elements.push(e.id); }); });
    /* sortie 2D par feuille (contrat plan.vec) : segments, murs, ouvertures, pièces + dessin complet de la feuille */
    var parRevit = {}; M.elements.forEach(function (e) { parRevit[e.idRevit] = e; });
    feuilles.forEach(function (f) {
      var n = f.niveau; var vec = { unit: 'm', repere: { origine: 'dwfx', feuille: f.nom, titre: f.titre, vue: f.vue, echelle: f.echelle ? '1:' + f.echelle : '', axes: 'x vers la droite, y vers le haut (repère de la feuille)', calage: 'repère propre à la feuille' }, recale: false, vectoriel: true, origine: 'dwfx', segments: f.segments || [], murs: [], ouvertures: [], pieces: [], circulations: [], escaliers: [], dessin: [] };
      if (f.plan) M.elements.forEach(function (e) { if (e.feuilles.indexOf(f.idx) < 0) return; var gs = (elems[e.idRevit].geos || {})[f.idx]; if (!gs) return; var polys = []; gs.forEach(function (g) { g.polys.forEach(function (p) { polys.push(p); }); }); var it = { eid: e.id, cat: e.cat, nom: e.nom, polys: polys.slice(0, 6).map(function (p) { return { pts: p.pts.length > 400 ? p.pts.filter(function (_, i) { return i % Math.ceil(p.pts.length / 400) === 0; }) : p.pts, closed: p.closed }; }) }; vec.dessin.push(it); if (e.feuillePrimaire === f.idx && e.cat === 'mur' && e.axe) { var w = { a: e.axe.a, b: e.axe.b, epaisseur: e.axe.W, origine: 'dwfx', guid: e.guid }; if (e.rempli != null && e.rempli < 0.75) w.pts = e.contour; vec.murs.push(w); } });
      f.vec = vec; if (n) n.vec = vec;
      M.feuilles.push({ idx: f.idx, nom: f.nom, titre: f.titre, plan: f.plan, vue: f.vue, echelle: f.echelle, papier: f.papier, nbChemins: f.nbChemins, nbTextes: f.nbTextes, nbObjets: f.nbObjets, textes: f.textes.slice(0, 60), niveauId: n ? n.id : null });
    });
    /* nettoyage : les géométries brutes ne sortent pas du lecteur */
    M.elements.forEach(function (e) { delete e._geo; });
    M.defs = defs; M.stats.niveaux = M.niveaux.length; M.stats.elements = M.elements.length; M.stats.espaces = 0; M.stats.batiments = 1; M.stats.feuilles = M.feuilles.length; M.stats.msTotal = Date.now() - t0;
    var cats = {}; M.elements.forEach(function (e) { cats[e.cat] = (cats[e.cat] || 0) + 1; }); M.stats.parCategorie = cats; M.stats.avecIfcGuid = M.elements.filter(function (e) { return e.ifcGuid; }).length; M.stats.avecGeometrie = M.elements.filter(function (e) { return e.contour; }).length;
    if (!planFeuilles.length) avert.push('Ce DWFX ne contient aucune feuille de plan (vue en plan) : aucune géométrie de niveau à afficher.');
    var sg = M.elements.filter(function (e) { return !e.contour; }).length; if (sg && M.elements.length) avert.push(sg + ' objet(s) n’ont pas de dessin sur les feuilles de plan (détails, coupes ou connexions) : propriétés seulement.');
    var autres = M.elements.filter(function (e) { return e.cat === 'autre'; }).length; if (autres) avert.push(autres + ' objet(s) n’ont pas pu être rangés par leurs propriétés (assemblages, armatures, éléments sans famille) : classe « Autres éléments ».');
    var sansIfc = M.elements.filter(function (e) { return !e.ifcGuid; }).length; if (sansIfc) avert.push(sansIfc + ' objet(s) n’ont pas d’identifiant IFC dans le fichier : ils ne pourront être reliés à un IFC que par leur Id Revit.');
    prog(98, 'Fin de la lecture'); return { modele: M, geo3d: null };
  }

  /* ---------- liaison avec l'IFC du même modèle : clé double GUID IFC + Id Revit ---------- */
  /* ifcIndex : {parGuid:{guid:{cat,classe,nom,niveauNom?,centre?,contour?}}, parTag:{tag:{...}}} (voir indexIfc) */
  function indexIfc(Mifc) {
    var g = {}, t = {}, i, e; for (i = 0; i < (Mifc.elements || []).length; i++) { e = Mifc.elements[i]; var o = { guid: e.guid, tag: e.tag, cat: e.cat, sousCat: e.sousCat, classe: e.classe, nom: e.nom, centre: e.centre, niveauId: e.niveauId }; g[e.guid] = o; if (e.tag) t[e.tag] = o; }
    var nv = {}; (Mifc.niveaux || []).forEach(function (n) { nv[n.id] = n; }); return { parGuid: g, parTag: t, niveaux: nv };
  }
  function relier(Md, idx) {
    var res = { parGuid: 0, parTag: 0, sans: 0, conflits: 0, parCategorie: {}, paires: [], niveauxLies: {} }, cmp = {};
    Md.elements.forEach(function (e) {
      var h = (e.ifcGuid && idx.parGuid[e.ifcGuid]) || null, how = h ? 'guid' : null;
      if (!h && e.idRevit && idx.parTag[e.idRevit]) { h = idx.parTag[e.idRevit]; how = 'tag'; }
      var rc = res.parCategorie[e.cat] = res.parCategorie[e.cat] || { n: 0, lies: 0, accord: 0 }; rc.n++;
      if (!h) { res.sans++; return; }
      if (how === 'guid') res.parGuid++; else res.parTag++; rc.lies++;
      e.lienIfc = { par: how, guid: h.guid, cat: h.cat, classe: h.classe }; if (how === 'tag') { e.guid = h.guid; e.ifcGuid = h.guid; }
      if (h.cat === e.cat) rc.accord++; else { res.conflits++; e.lienIfc.conflit = { dwfx: e.cat, ifc: h.cat }; }
      if (e.centre && h.centre) res.paires.push({ id: e.id, d: e.centre, i: h.centre, f: e.feuillePrimaire });
      var nvI = idx.niveaux[h.niveauId]; if (nvI && e.niveauId != null && e.feuillePrimaire != null) { var cc = cmp[e.niveauId] = cmp[e.niveauId] || {}; cc[nvI.nom] = (cc[nvI.nom] || 0) + 1; }
    });
    Object.keys(cmp).forEach(function (k) { var tot = 0, best = null; Object.keys(cmp[k]).forEach(function (n) { tot += cmp[k][n]; if (!best || cmp[k][n] > cmp[k][best]) best = n; }); res.niveauxLies[k] = { nom: best, n: cmp[k][best], part: Math.round(100 * cmp[k][best] / tot) / 100, autres: Object.keys(cmp[k]).filter(function (n) { return n !== best; }) }; });
    res.total = Md.elements.length; res.lies = res.parGuid + res.parTag; return res;
  }
  /* recalage d'une feuille sur le repère de l'IFC : translation + rotation (échelle 1) par moindres carrés sur les objets reliés ; symétrie en y testée ; valeurs aberrantes écartées (plusieurs passes) */
  function ajuster(P) {
    var n = P.length, cdx = 0, cdy = 0, cix = 0, ciy = 0; P.forEach(function (p) { cdx += p.d[0]; cdy += p.d[1]; cix += p.i[0]; ciy += p.i[1]; }); cdx /= n; cdy /= n; cix /= n; ciy /= n;
    var sxx = 0, sxy = 0; P.forEach(function (p) { var ax = p.d[0] - cdx, ay = p.d[1] - cdy, bx = p.i[0] - cix, by = p.i[1] - ciy; sxx += ax * bx + ay * by; sxy += ax * by - ay * bx; });
    var th = Math.atan2(sxy, sxx), c = Math.cos(th), s = Math.sin(th); return { angle: th, tx: cix - (c * cdx - s * cdy), ty: ciy - (s * cdx + c * cdy) };
  }
  function residus(P, T) { var c = Math.cos(T.angle), s = Math.sin(T.angle); return P.map(function (p) { var X = c * p.d[0] - s * p.d[1] + T.tx, Y = s * p.d[0] + c * p.d[1] + T.ty; return Math.hypot(X - p.i[0], Y - p.i[1]); }); }
  function recaler(paires) {
    if (paires.length < 3) return null; var best = null, flip;
    for (flip = 0; flip < 2; flip++) {
      var P = paires.map(function (p) { return { d: [p.d[0], flip ? -p.d[1] : p.d[1]], i: p.i }; }), T = null, it, garde = P;
      for (it = 0; it < 6 && garde.length >= 3; it++) { T = ajuster(garde); var r = residus(P, T), tri = r.slice().sort(function (a, b) { return a - b; }), med = tri[Math.floor(tri.length / 2)], seuil = Math.max(0.05, 3 * med); garde = P.filter(function (_, k) { return r[k] <= seuil; }); if (garde.length < Math.max(3, P.length * 0.3)) break; }
      T = ajuster(garde); var rr = residus(garde, T), rms = Math.sqrt(rr.reduce(function (a, v) { return a + v * v; }, 0) / garde.length);
      var cand = { rms: rms, angle: T.angle, tx: T.tx, ty: T.ty, flip: !!flip, n: garde.length, sur: P.length };
      if (!best || (cand.n >= best.n * 0.9 && cand.rms < best.rms) || cand.n > best.n * 1.5) best = cand;
    }
    return best;
  }
  function appliquerRecalage(Md, feuilleIdx, T) { /* retourne les points d'une feuille dans le repère IFC */
    var c = Math.cos(T.angle), s = Math.sin(T.angle); return function (p) { var y = T.flip ? -p[1] : p[1]; return [c * p[0] - s * y + T.tx, s * p[0] + c * y + T.ty]; };
  }
  var API = { lire: lireDwfx, VERSION: VERSION, lireData: lireData, lireFeuille: lireFeuille, lireW2X: lireW2X, lireObjets: lireObjets, categorie: categorie, indexIfc: indexIfc, relier: relier, recaler: recaler, appliquerRecalage: appliquerRecalage, facteursUnites: facteursUnites, ErrDwfx: Err };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.DwfxLecteur = API;
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
/*DWFX-LECTEUR-END*/
