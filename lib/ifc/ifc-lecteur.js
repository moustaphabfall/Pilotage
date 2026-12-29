/*IFC-LECTEUR-BEGIN*/
/* Lecteur IFC : lit un modèle déjà ouvert par web-ifc et rend un modèle normalisé (JSON) + un maillage 3D léger.
   Tout se passe sur l'appareil : ce fichier ne fait aucun accès réseau. Chargé dans le Web Worker (importScripts) et dans Node (require, tests).
   Toutes les longueurs rendues sont en mètres, axes IFC (x, y horizontaux, z vers le haut). */
(function (root) {
  'use strict';
  var Geom = (typeof require === 'function' && typeof module !== 'undefined') ? require('./ifc-geom.js') : root.IfcGeom;
  var VERSION = 1;

  /* ---------- catégories d'éléments (classe IFC -> famille d'ouvrage) ---------- */
  var CAT = {
    IFCWALL: 'mur', IFCWALLSTANDARDCASE: 'mur', IFCWALLELEMENTEDCASE: 'mur', IFCCURTAINWALL: 'mur',
    IFCSLAB: 'dalle', IFCSLABSTANDARDCASE: 'dalle', IFCSLABELEMENTEDCASE: 'dalle', IFCROOF: 'toit',
    IFCDOOR: 'porte', IFCDOORSTANDARDCASE: 'porte', IFCWINDOW: 'fenetre', IFCWINDOWSTANDARDCASE: 'fenetre',
    IFCCOLUMN: 'poteau', IFCCOLUMNSTANDARDCASE: 'poteau', IFCBEAM: 'poutre', IFCBEAMSTANDARDCASE: 'poutre', IFCMEMBER: 'poutre', IFCMEMBERSTANDARDCASE: 'poutre',
    IFCSTAIR: 'escalier', IFCSTAIRFLIGHT: 'escalier', IFCRAMP: 'rampe', IFCRAMPFLIGHT: 'rampe',
    IFCCOVERING: 'revetement', IFCFOOTING: 'fondation', IFCPILE: 'fondation', IFCRAILING: 'garde-corps',
    IFCFURNISHINGELEMENT: 'equipement', IFCFURNITURE: 'equipement', IFCSYSTEMFURNITUREELEMENT: 'equipement', IFCTRANSPORTELEMENT: 'equipement',
    IFCBUILDINGELEMENTPROXY: 'proxy', IFCPLATE: 'autre', IFCELEMENTASSEMBLY: 'assemblage', IFCBUILDINGELEMENTPART: 'autre', IFCCHIMNEY: 'autre', IFCSHADINGDEVICE: 'autre'
  };
  var CAT_LIB = { mur: 'Murs', dalle: 'Dalles', toit: 'Toitures', porte: 'Portes', fenetre: 'Fenêtres', poteau: 'Poteaux', poutre: 'Poutres', escalier: 'Escaliers', rampe: 'Rampes', revetement: 'Revêtements', fondation: 'Fondations', 'garde-corps': 'Garde-corps', equipement: 'Équipements', proxy: 'Objets génériques', assemblage: 'Assemblages', autre: 'Autres éléments' };
  function categorie(nomUp, pred) {
    var c = CAT[nomUp];
    if (!c) { if (/^IFC(FLOW|DISTRIBUTION|ENERGY|ELECTRIC|LAMP|LIGHTFIXTURE|SANITARY|OUTLET|SENSOR|ACTUATOR|ALARM|COMMUNICATIONS|AUDIOVISUAL|BOILER|CHILLER|COIL|COMPRESSOR|CONDENSER|COOLED|COOLING|DAMPER|DUCT|ELECTRIC|EVAPORATIVE|FAN|FILTER|FIRESUPPRESSION|HEATEXCHANGER|HUMIDIFIER|INTERCEPTOR|JUNCTIONBOX|MOTORCONNECTION|PIPE|PUMP|SOLARDEVICE|SPACEHEATER|STACKTERMINAL|SWITCHINGDEVICE|TANK|TRANSFORMER|TUBEBUNDLE|UNITARY|VALVE|WASTETERMINAL)/.test(nomUp)) c = 'equipement'; else c = 'autre'; }
    if (c === 'dalle' && pred === 'ROOF') c = 'toit';
    if (c === 'dalle' && (pred === 'BASESLAB' || pred === 'FOUNDATION')) c = 'dalle';
    return c;
  }
  function sousCategorieRevetement(pred) { pred = String(pred || ''); if (/FLOORING/.test(pred)) return 'sol'; if (/CEILING/.test(pred)) return 'plafond'; if (/CLADDING|WRAPPING|MOLDING|INSULATION|SKIRTING/.test(pred)) return 'mur'; return ''; }

  var PREF = { EXA: 1e18, PETA: 1e15, TERA: 1e12, GIGA: 1e9, MEGA: 1e6, KILO: 1e3, HECTO: 1e2, DECA: 10, DECI: 0.1, CENTI: 0.01, MILLI: 0.001, MICRO: 1e-6, NANO: 1e-9, PICO: 1e-12, FEMTO: 1e-15, ATTO: 1e-18 };
  var MESURE_LONGUEUR = /^IFC(POSITIVE)?LENGTHMEASURE$|^IFCNONNEGATIVELENGTHMEASURE$|^IFCLENGTHMEASURE$/, MESURE_AIRE = /^IFCAREAMEASURE$/, MESURE_VOLUME = /^IFCVOLUMEMEASURE$/;

  function V(x) { if (x == null) return null; if (typeof x !== 'object') return x; if ('_representationValue' in x) return x._representationValue; if ('value' in x) return x.value; return null; }
  function R(x) { return x && x.type === 5 ? x.value : null; }
  function RL(a) { var o = [], i; if (!Array.isArray(a)) return o; for (i = 0; i < a.length; i++) { var r = R(a[i]); if (r != null) o.push(r); } return o; }
  function S(x) { var v = V(x); return v == null ? '' : String(v); }
  function r3(v) { return Math.round(v * 1000) / 1000; }
  function r4(v) { return Math.round(v * 10000) / 10000; }

  /* messages d'erreur en français simple */
  function ErreurIfc(code, message) { var e = new Error(message); e.code = code; e.ifc = true; return e; }

  function schemaCourt(s) {
    s = String(s || '').toUpperCase();
    if (/^IFC2X3/.test(s)) return 'IFC2X3';
    if (/^IFC4X3/.test(s)) return 'IFC4X3';
    if (/^IFC4/.test(s)) return 'IFC4';
    return '';
  }

  /* ---------- lecture principale ---------- */
  /* W : espace de noms web-ifc (constantes), api : IfcAPI initialisée, id : modèle ouvert
     opt : {progression(pc, etape), annule(), max3dTris, geometrie3D:'complete'|'boites'|'aucune', nomFichier, taille} */
  function lire(W, api, id, opt) {
    opt = opt || {}; var t0 = Date.now(), avert = [], stats = { ms: {} };
    function prog(pc, etape) { if (opt.progression) opt.progression(Math.round(pc), etape); if (opt.annule && opt.annule()) throw ErreurIfc('annule', 'Lecture annulée.'); }
    function chrono(k, f) { var t = Date.now(); var r = f(); stats.ms[k] = Date.now() - t; return r; }
    var schemaBrut = ''; try { schemaBrut = api.GetModelSchema(id); } catch (e) { schemaBrut = ''; }
    var schema = schemaCourt(schemaBrut);
    if (!schema) throw ErreurIfc('schema', 'Ce fichier IFC utilise une version que l’application ne sait pas lire (' + (schemaBrut || 'inconnue') + '). Exportez-le de nouveau en IFC2x3, IFC4 ou IFC4x3.');
    var nomClasse = {}; function nom(code) { var n = nomClasse[code]; if (!n) { try { n = api.GetNameFromTypeCode(code); } catch (e) { n = ''; } nomClasse[code] = n || ''; } return nomClasse[code]; }
    function ids(t, inh) { var o = [], v; if (t == null) return o; try { v = api.GetLineIDsWithType(id, t, !!inh); } catch (e) { return o; } var n = v.size(), i; for (i = 0; i < n; i++) o.push(v.get(i)); return o; }
    function ligne(i) { try { return api.GetLine(id, i, false); } catch (e) { return null; } }
    function classeDe(i) { try { return nom(api.GetLineType(id, i)); } catch (e) { return ''; } }

    prog(2, 'Lecture de la structure du fichier');
    var projetIds = ids(W.IFCPROJECT);
    if (!projetIds.length) throw ErreurIfc('vide', 'Ce fichier IFC ne contient pas de projet lisible. Il est peut-être incomplet ou abîmé.');

    /* ---------- unités ---------- */
    var U = { lon: 1, aire: 1, vol: 1, ang: 1, masse: 1, nomLon: 'm' };
    chrono('unites', function () {
      var pr = ligne(projetIds[0]), ua = pr && R(pr.UnitsInContext), ul = ua ? ligne(ua) : null, haveAire = false, haveVol = false;
      function echelleUnite(u) { /* facteur vers l'unité SI */
        if (!u) return null; var c = classeDe(u.expressID).toUpperCase(), f = 1;
        if (/IFCSIUNIT/.test(c)) { var p = S(u.Prefix); f = (PREF[p] || 1); return { f: f, type: S(u.UnitType), nom: S(u.Name), pref: p }; }
        if (/IFCCONVERSIONBASEDUNIT/.test(c)) { var mu = ligne(R(u.ConversionFactor)); if (!mu) return null; var comp = ligne(R(mu.UnitComponent)), base = echelleUnite(comp), val = V(mu.ValueComponent); if (!base || val == null) return null; return { f: val * base.f, type: S(u.UnitType), nom: S(u.Name), conv: true }; }
        return null;
      }
      if (ul && ul.Units) RL(ul.Units).forEach(function (r) {
        var u = ligne(r), e = echelleUnite(u); if (!e) return;
        if (e.type === 'LENGTHUNIT') { U.lon = e.f; U.nomLon = (e.pref ? e.pref.toLowerCase() : '') + (e.nom || 'METRE').toLowerCase(); if (!haveAire) U.aire = e.f * e.f; if (!haveVol) U.vol = e.f * e.f * e.f; }
        else if (e.type === 'AREAUNIT') { U.aire = e.f; haveAire = true; }
        else if (e.type === 'VOLUMEUNIT') { U.vol = e.f; haveVol = true; }
        else if (e.type === 'PLANEANGLEUNIT') { U.ang = e.nom === 'RADIAN' ? 1 : e.f; }
        else if (e.type === 'MASSUNIT') { U.masse = e.f; }
      });
      else avert.push('Les unités du fichier ne sont pas indiquées : le mètre est supposé.');
    });
    var LS = U.lon;

    /* ---------- relations (une seule passe sur chaque type de relation) ---------- */
    prog(5, 'Lecture des liens entre les objets');
    var enfants = {}, parentAgr = {}, contenu = {}, contenant = {}, defsDe = {}, typeDe = {}, matDe = {}, classifDe = {}, limites = {}, remplit = {}, perce = {}, zoneDe = {}, groupes = {};
    function pousse(o, k, v) { (o[k] = o[k] || []).push(v); }
    chrono('relations', function () {
      ids(W.IFCRELAGGREGATES).forEach(function (r) { var l = ligne(r); if (!l) return; var p = R(l.RelatingObject); RL(l.RelatedObjects).forEach(function (c) { pousse(enfants, p, c); parentAgr[c] = p; }); });
      ids(W.IFCRELNESTS).forEach(function (r) { var l = ligne(r); if (!l) return; var p = R(l.RelatingObject); RL(l.RelatedObjects).forEach(function (c) { if (parentAgr[c] == null) parentAgr[c] = p; }); });
      ids(W.IFCRELCONTAINEDINSPATIALSTRUCTURE).forEach(function (r) { var l = ligne(r); if (!l) return; var s = R(l.RelatingStructure); RL(l.RelatedElements).forEach(function (e) { contenant[e] = s; pousse(contenu, s, e); }); });
      ids(W.IFCRELSPACEBOUNDARY, true).forEach(function (r) { var l = ligne(r); if (!l) return; var sp = R(l.RelatingSpace), el = R(l.RelatedBuildingElement); if (sp != null && el != null) { pousse(limites, sp, el); } });
      ids(W.IFCRELVOIDSELEMENT).forEach(function (r) { var l = ligne(r); if (!l) return; var h = R(l.RelatingBuildingElement), o = R(l.RelatedOpeningElement); if (h != null && o != null) perce[o] = h; });
      ids(W.IFCRELFILLSELEMENT).forEach(function (r) { var l = ligne(r); if (!l) return; var o = R(l.RelatingOpeningElement), e = R(l.RelatedBuildingElement); if (o != null && e != null) remplit[e] = o; });
      ids(W.IFCRELDEFINESBYTYPE).forEach(function (r) { var l = ligne(r); if (!l) return; var t = R(l.RelatingType); RL(l.RelatedObjects).forEach(function (o) { typeDe[o] = t; }); });
      ids(W.IFCRELASSIGNSTOGROUP).forEach(function (r) { var l = ligne(r); if (!l) return; var g = R(l.RelatingGroup); RL(l.RelatedObjects).forEach(function (o) { pousse(groupes, g, o); zoneDe[o] = g; }); });
    });

    /* ---------- structure spatiale ---------- */
    var sitesId = ids(W.IFCSITE), batsId = ids(W.IFCBUILDING), niveauxId = ids(W.IFCBUILDINGSTOREY), espacesId = ids(W.IFCSPACE), zonesId = ids(W.IFCZONE);
    var sousZones = ids(W.IFCSPATIALZONE);
    if (!niveauxId.length) avert.push('Le fichier ne contient aucun niveau (étage) : tout est rangé dans un niveau unique « Niveau 0 ».');
    if (!batsId.length) avert.push('Le fichier ne contient aucun bâtiment : un bâtiment « Bâtiment » est créé pour ranger les niveaux.');

    var M = { version: VERSION, schema: schema, schemaBrut: schemaBrut, fichier: { nom: opt.nomFichier || '', taille: opt.taille || 0 }, unites: { longueur: 'm', echelleSource: LS, uniteSource: U.nomLon }, projet: null, sites: [], batiments: [], niveaux: [], espaces: [], elements: [], zones: [], plans: {}, avertissements: avert, propositions: [], stats: stats };
    var pl = ligne(projetIds[0]); M.projet = { id: projetIds[0], guid: S(pl.GlobalId), nom: S(pl.Name) || S(pl.LongName) || 'Projet IFC', description: S(pl.Description) };
    sitesId.forEach(function (s) { var l = ligne(s); M.sites.push({ id: s, guid: S(l.GlobalId), nom: S(l.Name) || 'Site' }); });

    var niveauParId = {}, batParId = {}, espaceParId = {}, elParId = {};
    batsId.forEach(function (b) { var l = ligne(b); var o = { id: b, guid: S(l.GlobalId), nom: S(l.Name) || S(l.LongName) || 'Bâtiment', elevation: l.ElevationOfRefHeight ? r3(V(l.ElevationOfRefHeight) * LS) : null }; M.batiments.push(o); batParId[b] = o; });
    function batimentDe(i) { var g = 0; while (i != null && g++ < 50) { if (batParId[i]) return batParId[i].id; i = parentAgr[i]; if (i == null) break; } return null; }
    var batDefaut = null;
    if (!batsId.length) { batDefaut = { id: -1, guid: '', nom: 'Bâtiment', elevation: null, virtuel: true }; M.batiments.push(batDefaut); batParId[-1] = batDefaut; }
    /* placement vertical d'un objet : Z mondial en mètres (via sa matrice de placement) */
    function placement(i) { /* {x,y,z} en mètres, axes IFC */
      var l = ligne(i); if (!l) return null; var pi = R(l.ObjectPlacement); if (pi == null) return null;
      try { var m = api.GetWorldTransformMatrix(id, pi); return { x: m[12] * LS, y: m[13] * LS, z: m[14] * LS, m: m }; } catch (e) { return null; }
    }
    niveauxId.forEach(function (n) {
      var l = ligne(n), pp = placement(n), el = l.Elevation != null ? V(l.Elevation) * LS : (pp ? pp.z : 0);
      var b = batimentDe(n); if (b == null) b = batsId.length ? batsId[0] : -1;
      var o = { id: n, guid: S(l.GlobalId), nom: S(l.Name) || S(l.LongName) || ('Niveau ' + (M.niveaux.length)), cote: r3(el || 0), zMonde: pp ? r3(pp.z) : r3(el || 0), batimentId: b, hauteur: null, espaces: [], elements: [] };
      M.niveaux.push(o); niveauParId[n] = o;
    });
    if (!niveauxId.length) { var nu = { id: -2, guid: '', nom: 'Niveau 0', cote: 0, zMonde: 0, batimentId: batsId.length ? batsId[0] : -1, hauteur: null, virtuel: true, espaces: [], elements: [] }; M.niveaux.push(nu); niveauParId[-2] = nu; }
    M.niveaux.sort(function (a, b) { return a.cote - b.cote; });
    M.niveaux.forEach(function (n, i) { var sv = M.niveaux.filter(function (m) { return m.batimentId === n.batimentId && m.cote > n.cote; }).sort(function (a, b) { return a.cote - b.cote; })[0]; if (sv) n.hauteur = r3(sv.cote - n.cote); });
    function niveauDeStructure(i) { var g = 0, s = i; while (s != null && g++ < 50) { if (niveauParId[s]) return s; var p = parentAgr[s]; if (p == null) p = contenant[s]; s = p; } return null; }
    function niveauPlusProche(z) { var best = null, i, l = M.niveaux.slice().sort(function (a, b) { return a.zMonde - b.zMonde; }); for (i = 0; i < l.length; i++) { if (l[i].zMonde <= z + 0.05) best = l[i]; } return best || l[0]; }
    M.stats.batiments = M.batiments.length; M.stats.niveaux = M.niveaux.length;
    prog(10, 'Lecture des objets');

    /* ---------- objets à lire ---------- */
    var elIds = ids(W.IFCELEMENT, true), elSet = {}, listeEl = [];
    elIds.forEach(function (e) { var c = classeDe(e); if (/^IFCOPENINGELEMENT$|^IFCOPENINGSTANDARDCASE$|^IFCVIRTUALELEMENT$|^IFCFEATUREELEMENT/.test(c.toUpperCase())) return; elSet[e] = c; listeEl.push(e); });
    /* objets génériques supplémentaires utiles (annotations nommées, éléments de site) : ignorés ; seuls les éléments bâtiment comptent */
    var ouvertures = ids(W.IFCOPENINGELEMENT, true);
    var interesse = {}; listeEl.forEach(function (e) { interesse[e] = 1; }); espacesId.forEach(function (e) { interesse[e] = 1; }); niveauxId.forEach(function (e) { interesse[e] = 1; }); batsId.forEach(function (e) { interesse[e] = 1; }); interesse[projetIds[0]] = 1; sousZones.forEach(function (e) { interesse[e] = 1; }); ouvertures.forEach(function (e) { interesse[e] = 1; });

    /* ---------- géométrie (une passe sur tous les maillages) ---------- */
    var geo = {}, tampon3d = { pos: [], idx: [], parts: [], nbV: 0, nbT: 0, budget: opt.max3dTris || 1500000, mode: opt.geometrie3D || 'complete' };
    var premiere = Date.now();
    function traiterMaillage(mesh, estEspace) {
      var n = mesh.geometries.size(), i, P = [], I = [], base = 0, couleur = null, ge, v, ix, M16, k, x, y, z, X, Yv, Zv, ex = mesh.expressID;
      for (i = 0; i < n; i++) {
        var pg = mesh.geometries.get(i); M16 = pg.flatTransformation; ge = api.GetGeometry(id, pg.geometryExpressID);
        try {
          v = api.GetVertexArray(ge.GetVertexData(), ge.GetVertexDataSize()); ix = api.GetIndexArray(ge.GetIndexData(), ge.GetIndexDataSize());
          if (!couleur && pg.color) couleur = [pg.color.x, pg.color.y, pg.color.z, pg.color.w];
          for (k = 0; k < v.length; k += 6) {
            x = v[k]; y = v[k + 1]; z = v[k + 2];
            X = M16[0] * x + M16[4] * y + M16[8] * z + M16[12]; Yv = M16[1] * x + M16[5] * y + M16[9] * z + M16[13]; Zv = M16[2] * x + M16[6] * y + M16[10] * z + M16[14];
            /* web-ifc rend Y vers le haut : retour aux axes IFC (x, -Z, Y) */
            P.push(X, -Zv, Yv);
          }
          for (k = 0; k < ix.length; k++) I.push(ix[k] + base);
          base += v.length / 6;
        } finally { ge.delete(); }
      }
      if (!I.length) return;
      var Pf = new Float64Array(P), If = new Uint32Array(I), x0 = 1e18, y0 = 1e18, z0 = 1e18, x1 = -1e18, y1 = -1e18, z1 = -1e18;
      for (k = 0; k < Pf.length; k += 3) { if (Pf[k] < x0) x0 = Pf[k]; if (Pf[k] > x1) x1 = Pf[k]; if (Pf[k + 1] < y0) y0 = Pf[k + 1]; if (Pf[k + 1] > y1) y1 = Pf[k + 1]; if (Pf[k + 2] < z0) z0 = Pf[k + 2]; if (Pf[k + 2] > z1) z1 = Pf[k + 2]; }
      var g = { bbox: [r4(x0), r4(y0), r4(z0), r4(x1), r4(y1), r4(z1)] };
      /* emprise : le plus grand des contours « faces du dessous » et « faces du dessus » (certains exports ont des faces retournées ou des ouvertures dans le mur) */
      var cb = Geom.contour(Pf, If, 'bas'), ch = Geom.contour(Pf, If, 'haut'), c = (cb && ch) ? (ch.aire > cb.aire * 1.02 ? ch : cb) : (cb || ch || Geom.contour(Pf, If, 'tous'));
      if (c) { g.contour = c.pts.map(function (p) { return [r3(p[0]), r3(p[1])]; }); g.aireContour = r3(c.aire); if (c.trous && c.trous.length) g.trous = c.trous.map(function (h) { return h.map(function (p) { return [r3(p[0]), r3(p[1])]; }); }); if (c.autres && c.autres.length) g.nbContours = 1 + c.autres.length; }
      else { g.contour = [[r3(x0), r3(y0)], [r3(x1), r3(y0)], [r3(x1), r3(y1)], [r3(x0), r3(y1)]]; g.aireContour = r3((x1 - x0) * (y1 - y0)); g.contourBoite = true; }
      g.volume = r4(Geom.volume(Pf, If)); g.nbTri = If.length / 3; g.couleur = couleur;
      /* maillage 3D pour la visionneuse (budget de triangles) */
      if (tampon3d.mode !== 'aucune') {
        var boites = tampon3d.mode === 'boites' || tampon3d.nbT + g.nbTri > tampon3d.budget || estEspace;
        if (!boites || !estEspace) {
          var part = { id: ex, pos: tampon3d.nbV, idx: tampon3d.nbT * 3 };
          if (!tampon3d.o) tampon3d.o = [Math.round((x0 + x1) / 2), Math.round((y0 + y1) / 2), Math.round((z0 + z1) / 2)];
          if (!boites) { var pv = new Float32Array(Pf.length); for (k = 0; k < Pf.length; k += 3) { pv[k] = Pf[k] - tampon3d.o[0]; pv[k + 1] = Pf[k + 1] - tampon3d.o[1]; pv[k + 2] = Pf[k + 2] - tampon3d.o[2]; } tampon3d.pos.push(pv); tampon3d.idx.push(Uint32Array.from(If, function (q) { return q + tampon3d.nbV; })); part.nV = Pf.length / 3; part.nT = If.length / 3; tampon3d.nbV += part.nV; tampon3d.nbT += part.nT; }
          else { var oo = tampon3d.o, ax = x0 - oo[0], ay = y0 - oo[1], az = z0 - oo[2], bx2 = x1 - oo[0], by2 = y1 - oo[1], bz2 = z1 - oo[2], bx = new Float32Array([ax, ay, az, bx2, ay, az, bx2, by2, az, ax, by2, az, ax, ay, bz2, bx2, ay, bz2, bx2, by2, bz2, ax, by2, bz2]), o = tampon3d.nbV; tampon3d.pos.push(bx); tampon3d.idx.push(Uint32Array.from([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7], function (q) { return q + o; })); part.nV = 8; part.nT = 12; part.boite = 1; tampon3d.nbV += 8; tampon3d.nbT += 12; }
          if (couleur) part.c = couleur; tampon3d.parts.push(part);
        }
      }
      geo[ex] = g;
    }
    chrono('geometrie', function () {
      var tot = Math.max(1, listeEl.length), count = 0;
      api.StreamAllMeshes(id, function (mesh, index, total) {
        count++; if (count % 200 === 0) prog(10 + 60 * (index / Math.max(1, total || tot)), 'Lecture de la géométrie (' + count + ' objets)');
        try { traiterMaillage(mesh, false); } catch (e) { stats.erreursGeo = (stats.erreursGeo || 0) + 1; }
      });
      /* espaces : non fournis par la passe générale, lus un par un */
      var sIds = espacesId.concat(sousZones);
      if (sIds.length) api.StreamMeshes(id, sIds, function (mesh) { try { traiterMaillage(mesh, true); } catch (e) { stats.erreursGeo = (stats.erreursGeo || 0) + 1; } });
    });
    stats.objetsAvecGeometrie = Object.keys(geo).length;
    prog(72, 'Lecture des propriétés');

    /* ---------- propriétés, quantités, matériaux, classification ---------- */
    var defs = [], defIdx = {};
    function convUnite(nomMesure, val) { if (typeof val !== 'number') return { v: val }; var n = String(nomMesure || '').toUpperCase(); if (MESURE_LONGUEUR.test(n)) return { v: r4(val * LS), u: 'm' }; if (MESURE_AIRE.test(n)) return { v: r4(val * U.aire), u: 'm²' }; if (MESURE_VOLUME.test(n)) return { v: r4(val * U.vol), u: 'm³' }; if (/^IFCMASSMEASURE$/.test(n)) return { v: r4(val * U.masse), u: 'kg' }; return n ? { v: val, t: n } : { v: val }; }
    function valeurProp(p) {
      var c = classeDe(p.expressID).toUpperCase();
      if (c === 'IFCPROPERTYSINGLEVALUE') { var nv = p.NominalValue; if (nv == null) return null; var val = V(nv); if (val === null || val === '') return null; return convUnite(nv.name, val); }
      if (c === 'IFCPROPERTYENUMERATEDVALUE') { var ev = (p.EnumerationValues || []).map(V).filter(function (x) { return x != null; }); return ev.length ? { v: ev.join(', ') } : null; }
      if (c === 'IFCPROPERTYBOUNDEDVALUE') { var lo = V(p.LowerBoundValue), up = V(p.UpperBoundValue); return (lo == null && up == null) ? null : { v: (lo == null ? '' : lo) + ' … ' + (up == null ? '' : up) }; }
      if (c === 'IFCPROPERTYLISTVALUE') { var lv = (p.ListValues || []).map(V).filter(function (x) { return x != null; }); return lv.length ? { v: lv.join(', ') } : null; }
      if (c === 'IFCPROPERTYREFERENCEVALUE') { return null; }
      return null;
    }
    function lireDef(did) {
      if (defIdx[did] !== undefined) return defIdx[did];
      var l = ligne(did), c = l ? classeDe(did).toUpperCase() : '', d = null;
      if (c === 'IFCPROPERTYSET') {
        d = { n: S(l.Name), t: 'p', v: {} };
        RL(l.HasProperties).forEach(function (pi) { var p = ligne(pi); if (!p) return; var pc = classeDe(pi).toUpperCase(); if (pc === 'IFCCOMPLEXPROPERTY') { RL(p.HasProperties).forEach(function (qi) { var q = ligne(qi), vv = q && valeurProp(q); if (vv) d.v[S(p.Name) + '.' + S(q.Name)] = vv; }); return; } var vv = valeurProp(p); if (vv) d.v[S(p.Name)] = vv; });
      } else if (c === 'IFCELEMENTQUANTITY') {
        d = { n: S(l.Name), t: 'q', v: {} };
        RL(l.Quantities).forEach(function (qi) {
          var q = ligne(qi); if (!q) return; var qc = classeDe(qi).toUpperCase(), nm = S(q.Name), val, u;
          if (qc === 'IFCQUANTITYLENGTH') { val = V(q.LengthValue) * LS; u = 'm'; } else if (qc === 'IFCQUANTITYAREA') { val = V(q.AreaValue) * U.aire; u = 'm²'; } else if (qc === 'IFCQUANTITYVOLUME') { val = V(q.VolumeValue) * U.vol; u = 'm³'; } else if (qc === 'IFCQUANTITYCOUNT') { val = V(q.CountValue); u = 'u'; } else if (qc === 'IFCQUANTITYWEIGHT') { val = V(q.WeightValue) * U.masse; u = 'kg'; } else if (qc === 'IFCQUANTITYTIME') { val = V(q.TimeValue); u = 's'; } else return;
          if (typeof val === 'number' && isFinite(val)) d.v[nm] = { v: r4(val), u: u };
        });
      } else if (c === 'IFCPROPERTYSETDEFINITIONSET' || (l && l.length)) { d = null; }
      if (d && !Object.keys(d.v).length) d.vide = true;
      defIdx[did] = d ? defs.push(d) - 1 : -1; return defIdx[did];
    }
    chrono('proprietes', function () {
      var rels = ids(W.IFCRELDEFINESBYPROPERTIES), n = 0, tot = Math.max(1, rels.length);
      rels.forEach(function (r) {
        if (++n % 2000 === 0) prog(72 + 14 * (n / tot), 'Lecture des propriétés');
        var l = ligne(r); if (!l) return; var cibles = RL(l.RelatedObjects).filter(function (o) { return interesse[o]; }); if (!cibles.length) return;
        var rp = l.RelatingPropertyDefinition, lst = Array.isArray(rp) ? RL(rp) : [R(rp)]; /* IFC4 : une définition ; certaines versions : un ensemble */
        lst.forEach(function (did) { if (did == null) return; var di = lireDef(did); if (di < 0) return; cibles.forEach(function (o) { pousse(defsDe, o, di); }); });
      });
      /* propriétés portées par le type (IFC4 : HasPropertySets) */
      Object.keys(typeDe).forEach(function (o) { if (!interesse[o]) return; var t = ligne(typeDe[o]); if (!t || !t.HasPropertySets) return; RL(t.HasPropertySets).forEach(function (did) { var di = lireDef(did); if (di >= 0) pousse(defsDe, o, di); }); });
    });
    var matCache = {}, matProps = {};
    function chargerPropsMateriaux() {
      var vus = {}, ATTRS = ['CompressiveStrength', 'YieldStress', 'UltimateStress', 'YoungModulus', 'ShearModulus', 'PoissonRatio', 'MassDensity'];
      [W.IFCMATERIALPROPERTIES, W.IFCEXTENDEDMATERIALPROPERTIES].forEach(function (t) {
        if (t == null) return;
        ids(t, true).forEach(function (pid) {
          if (vus[pid]) return; vus[pid] = 1; var l = ligne(pid); if (!l) return; var mat = R(l.Material); if (mat == null) return; var o = matProps[mat] = matProps[mat] || {}, nomJeu = S(l.Name);
          RL(l.Properties || l.ExtendedProperties).forEach(function (pi) { var p = ligne(pi), vv = p && valeurProp(p); if (vv) o[(nomJeu ? nomJeu + '.' : '') + S(p.Name)] = vv; });
          ATTRS.forEach(function (k) { var v = l[k] != null ? V(l[k]) : null; if (typeof v === 'number' && isFinite(v)) o[(nomJeu ? nomJeu + '.' : '') + k] = { v: v }; });
        });
      });
    }
    function lireMateriau(mid) {
      if (matCache[mid] !== undefined) return matCache[mid]; var l = ligne(mid), c = l ? classeDe(mid).toUpperCase() : '', o = null;
      function nomMat(r) { var m = ligne(r); return m ? S(m.Name) : ''; }
      function pm(r) { return r != null && matProps[r] ? matProps[r] : undefined; }
      if (c === 'IFCMATERIAL') { o = { nom: S(l.Name) }; var cat = S(l.Category), dsc = S(l.Description); if (cat) o.categorie = cat; if (dsc) o.description = dsc; if (matProps[mid]) o.props = matProps[mid]; }
      else if (c === 'IFCMATERIALLIST') o = { nom: RL(l.Materials).map(nomMat).join(' / '), couches: RL(l.Materials).map(function (r) { return { nom: nomMat(r), props: pm(r) }; }) };
      else if (c === 'IFCMATERIALLAYERSETUSAGE') o = lireMateriau(R(l.ForLayerSet));
      else if (c === 'IFCMATERIALLAYERSET') { var cs = RL(l.MaterialLayers).map(function (ci) { var cl = ligne(ci); return cl ? { nom: nomMat(R(cl.Material)), epaisseur: r4((V(cl.LayerThickness) || 0) * LS), props: pm(R(cl.Material)) } : null; }).filter(Boolean); o = { nom: S(l.LayerSetName) || cs.map(function (q) { return q.nom; }).join(' / '), couches: cs }; }
      else if (c === 'IFCMATERIALCONSTITUENTSET') { var cc = RL(l.MaterialConstituents).map(function (ci) { var cl = ligne(ci); return cl ? { nom: nomMat(R(cl.Material)) || S(cl.Name), props: pm(R(cl.Material)) } : null; }).filter(Boolean); o = { nom: S(l.Name) || cc.map(function (q) { return q.nom; }).join(' / '), couches: cc }; }
      else if (c === 'IFCMATERIALPROFILESET') { var pp = RL(l.MaterialProfiles).map(function (ci) { var cl = ligne(ci); return cl ? { nom: nomMat(R(cl.Material)) || S(cl.Name), props: pm(R(cl.Material)), profil: (function () { var pr = ligne(R(cl.Profile)); return pr ? S(pr.ProfileName) : ''; })() } : null; }).filter(Boolean); o = { nom: S(l.Name) || pp.map(function (q) { return q.nom; }).join(' / '), couches: pp }; }
      else if (c === 'IFCMATERIALPROFILESETUSAGE') o = lireMateriau(R(l.ForProfileSet));
      matCache[mid] = o; return o;
    }
    var classifCache = {};
    function lireClassif(cid) {
      if (classifCache[cid] !== undefined) return classifCache[cid]; var l = ligne(cid), o = null; if (!l) { classifCache[cid] = null; return null; }
      var c = classeDe(cid).toUpperCase();
      if (c === 'IFCCLASSIFICATIONREFERENCE') { var src = ligne(R(l.ReferencedSource)); o = { code: S(l.Identification) || S(l.ItemReference), nom: S(l.Name), systeme: src ? (S(src.Name) || S(src.Source)) : '', edition: src ? S(src.Edition) : '' }; }
      else if (c === 'IFCCLASSIFICATION') o = { code: '', nom: S(l.Name), systeme: S(l.Name) || S(l.Source), edition: S(l.Edition) };
      classifCache[cid] = o; return o;
    }
    chrono('materiaux', function () {
      try { chargerPropsMateriaux(); } catch (e) { stats.erreursMat = (stats.erreursMat || 0) + 1; }
      var typesIds = {}; Object.keys(typeDe).forEach(function (o) { typesIds[typeDe[o]] = 1; });
      ids(W.IFCRELASSOCIATESMATERIAL).forEach(function (r) { var l = ligne(r); if (!l) return; var m = lireMateriau(R(l.RelatingMaterial)); if (!m) return; RL(l.RelatedObjects).forEach(function (o) { if (interesse[o] || typesIds[o]) matDe[o] = m; }); });
      /* matériau porté par le type : repris pour l'objet qui n'a pas le sien */
      Object.keys(typeDe).forEach(function (o) { if (!interesse[o] || matDe[o]) return; if (matDe[typeDe[o]]) { matDe[o] = matDe[typeDe[o]]; } });
      ids(W.IFCRELASSOCIATESCLASSIFICATION).forEach(function (r) { var l = ligne(r); if (!l) return; var c = lireClassif(R(l.RelatingClassification)); if (!c) return; RL(l.RelatedObjects).forEach(function (o) { if (interesse[o]) pousse(classifDe, o, c); }); });
    });
    prog(88, 'Assemblage du modèle');

    /* ---------- profil (section) d'un objet : lu dans sa représentation, jamais déduit d'un nom ---------- */
    var DIMS_PROFIL = ['XDim', 'YDim', 'Radius', 'OverallWidth', 'OverallDepth', 'WebThickness', 'FlangeThickness', 'FlangeWidth', 'Depth', 'Width', 'Thickness', 'WallThickness', 'InnerFilletRadius', 'OuterFilletRadius'];
    var profilCache = {};
    function profilDef(pid) {
      if (pid == null) return null; if (profilCache[pid] !== undefined) return profilCache[pid];
      var l = ligne(pid), o = null; if (l) { o = { classe: classeDe(pid), nom: S(l.ProfileName), dims: {} }; DIMS_PROFIL.forEach(function (k) { if (l[k] != null) { var v = V(l[k]); if (typeof v === 'number' && isFinite(v)) o.dims[k] = r4(v * LS); } }); if (!Object.keys(o.dims).length) delete o.dims; }
      profilCache[pid] = o; return o;
    }
    function profilItem(ii, prof) {
      if (ii == null || prof > 4) return null; var it = ligne(ii); if (!it) return null; var c = classeDe(ii).toUpperCase();
      if (c === 'IFCEXTRUDEDAREASOLID' || c === 'IFCEXTRUDEDAREASOLIDTAPERED' || c === 'IFCREVOLVEDAREASOLID') { var p = profilDef(R(it.SweptArea)); if (!p) return null; var o = JSON.parse(JSON.stringify(p)); if (c !== 'IFCREVOLVEDAREASOLID' && it.Depth != null) { var d = V(it.Depth); if (typeof d === 'number' && isFinite(d)) o.extrusion = r4(d * LS); } return o; }
      if (c === 'IFCSWEPTDISKSOLID') { var rr = V(it.Radius), o2 = { classe: 'IFCSWEPTDISKSOLID', nom: '', dims: {} }; if (typeof rr === 'number') o2.dims.Radius = r4(rr * LS); return o2; }
      if (c === 'IFCMAPPEDITEM') { var ms = ligne(R(it.MappingSource)), mr = ms && ligne(R(ms.MappedRepresentation)); if (!mr) return null; var its = RL(mr.Items), k, x; for (k = 0; k < its.length; k++) { x = profilItem(its[k], prof + 1); if (x) return x; } return null; }
      if (c === 'IFCBOOLEANCLIPPINGRESULT' || c === 'IFCBOOLEANRESULT') return profilItem(R(it.FirstOperand), prof + 1);
      return null;
    }
    function profilDe(l) {
      try {
        var rep = R(l.Representation); if (rep == null) return null; var pd = ligne(rep); if (!pd) return null; var reps = RL(pd.Representations), i, j, sr, its, x;
        for (i = 0; i < reps.length; i++) { sr = ligne(reps[i]); if (!sr) continue; its = RL(sr.Items); for (j = 0; j < its.length; j++) { x = profilItem(its[j], 0); if (x) return x; } }
      } catch (e) { }
      return null;
    }
    /* attributs propres à certaines classes (armatures, treillis, portes…) : lus tels quels, avec conversion d'unité */
    var ATTR_NOMS = { NominalDiameter: 'L', CrossSectionArea: 'A', BarLength: 'L', SteelGrade: 'S', BarSurface: 'S', BarRole: 'S', MeshLength: 'L', MeshWidth: 'L', LongitudinalBarNominalDiameter: 'L', TransverseBarNominalDiameter: 'L', LongitudinalBarCrossSectionArea: 'A', TransverseBarCrossSectionArea: 'A', LongitudinalBarSpacing: 'L', TransverseBarSpacing: 'L', ConstructionType: 'S', OverallWidth: 'L', OverallHeight: 'L', LongName: 'S', ShapeType: 'S' };
    function attrsClasse(l) {
      var o = {}, n = 0; Object.keys(ATTR_NOMS).forEach(function (k) {
        if (l[k] == null) return; var v = V(l[k]); if (v == null || v === '') return; var t = ATTR_NOMS[k];
        if (t === 'S') { o[k] = { v: String(v) }; n++; } else if (typeof v === 'number' && isFinite(v)) { o[k] = t === 'L' ? { v: r4(v * LS), u: 'm' } : { v: r4(v * U.aire), u: 'm²' }; n++; }
      });
      return n ? o : null;
    }

    /* ---------- valeurs communes d'un objet ---------- */
    function attrsObjet(l, i) {
      var o = { id: i, guid: S(l.GlobalId), nom: S(l.Name), description: S(l.Description), objType: S(l.ObjectType) };
      if (!o.guid) { o.guid = 'x' + i; o.guidInstable = true; }
      return o;
    }
    function quantites(i) { var q = {}, p = {}, d = defsDe[i] || []; d.forEach(function (di) { var df = defs[di]; if (!df) return; if (df.t === 'q') Object.keys(df.v).forEach(function (k) { q[k] = df.v[k]; }); }); return q; }
    function propsDe(i) { var out = []; (defsDe[i] || []).forEach(function (di) { if (out.indexOf(di) < 0) out.push(di); }); return out; }
    function qtoVal(q, noms, u) { var i, k; for (i = 0; i < noms.length; i++) { k = noms[i]; if (q[k] && typeof q[k].v === 'number') return q[k].v; } return null; }
    function psetVal(i, noms) { var d = defsDe[i] || [], k, j; for (j = 0; j < d.length; j++) { var df = defs[d[j]]; if (!df || df.t !== 'p') continue; for (k = 0; k < noms.length; k++) if (df.v[noms[k]] !== undefined) return df.v[noms[k]].v; } return null; }

    /* ---------- espaces ---------- */
    var pieceDeProxy = /space|room|pi[eè]ce|salle|chambre|cuisine|salon|bureau|local|hall|couloir|circulation|sanitaire|wc|cage|palier|open/i;
    function lireEspace(i, source, classeBrute) {
      var l = ligne(i); if (!l) return null; var a = attrsObjet(l, i), g = geo[i], q = quantites(i), pp = placement(i);
      var niv = niveauDeStructure(parentAgr[i] != null ? parentAgr[i] : contenant[i]), sp = parentAgr[i];
      var e = { id: i, guid: a.guid, nom: a.nom || a.description || ('Pièce ' + (M.espaces.length + 1)), nomLong: S(l.LongName), classe: classeBrute || 'IfcSpace', source: source, niveauId: niv, parentEspaceId: (sp != null && espaceParId[sp] ? sp : null), pred: S(l.PredefinedType) };
      if (a.guidInstable) e.guidInstable = true;
      if (g) { e.poly = g.contour; if (g.trous) e.trous = g.trous; e.zmin = g.bbox[2]; e.zmax = g.bbox[5]; e.hauteurGeo = r3(g.bbox[5] - g.bbox[2]); e.aireGeo = g.aireContour; if (g.contourBoite) e.contourApprox = true; }
      else if (pp) { e.pt = [r3(pp.x), r3(pp.y)]; e.zmin = r3(pp.z); }
      var aireQ = qtoVal(q, ['NetFloorArea', 'GrossFloorArea', 'NetArea', 'GrossArea', 'FloorArea']), hQ = qtoVal(q, ['FinishCeilingHeight', 'Height', 'NetHeight', 'GrossHeight']);
      if (aireQ != null) e.aireQto = aireQ; if (hQ != null) e.hauteurQto = hQ;
      e.surface = aireQ != null ? aireQ : (e.aireGeo != null ? e.aireGeo : null); e.surfaceSource = aireQ != null ? 'maquette (quantités du fichier)' : (e.aireGeo != null ? 'calculée sur le contour' : '');
      e.hauteur = hQ != null ? hQ : (e.hauteurGeo != null && e.hauteurGeo > 0.5 ? e.hauteurGeo : null);
      if (aireQ != null && e.aireGeo != null && aireQ > 0 && Math.abs(e.aireGeo - aireQ) / aireQ > 0.01) { e.ecartAire = r3((e.aireGeo - aireQ) / aireQ); }
      e.defs = propsDe(i); if (matDe[i]) e.materiau = matDe[i]; if (classifDe[i]) e.classification = classifDe[i];
      if (limites[i]) e.limites = limites[i].map(function (x) { return x; });
      var z = zoneDe[i]; if (z != null) { var zl = ligne(z); e.zone = zl ? (S(zl.Name) || S(zl.LongName)) : ''; }
      espaceParId[i] = e; M.espaces.push(e); return e;
    }
    chrono('espaces', function () {
      espacesId.forEach(function (i) { lireEspace(i, 'ifcspace', 'IfcSpace'); });
      sousZones.forEach(function (i) { var e = lireEspace(i, 'ifcspatialzone', 'IfcSpatialZone'); if (e) e.zoneSpatiale = true; });
    });

    /* ---------- éléments ---------- */
    chrono('elements', function () {
      var n = 0, tot = Math.max(1, listeEl.length);
      listeEl.forEach(function (i) {
        if (++n % 1500 === 0) prog(88 + 8 * (n / tot), 'Assemblage du modèle (' + n + ' objets)');
        var l = ligne(i); if (!l) return; var c = elSet[i], cu = c.toUpperCase(), a = attrsObjet(l, i), pred = S(l.PredefinedType), g = geo[i], cat = categorie(cu, pred);
        var e = { id: i, guid: a.guid, classe: c, cat: cat, nom: a.nom || a.objType || c, objType: a.objType, tag: S(l.Tag), pred: pred };
        if (a.guidInstable) e.guidInstable = true;
        var t = typeDe[i] ? ligne(typeDe[i]) : null; if (t) { e.typeNom = S(t.Name); e.typeId = typeDe[i]; }
        if (cat === 'revetement') { var sc = sousCategorieRevetement(pred); if (sc) e.sousCat = sc; }
        var q = quantites(i); e.defs = propsDe(i); if (matDe[i]) e.materiau = matDe[i]; if (classifDe[i]) e.classification = classifDe[i];
        var pfl = profilDe(l); if (!pfl && e.materiau && e.materiau.couches) { var cpf = e.materiau.couches.filter(function (z) { return z.profil; })[0]; if (cpf) pfl = { classe: 'IFCMATERIALPROFILE', nom: cpf.profil }; } if (pfl) e.profil = pfl;
        var atc = attrsClasse(l); if (atc) e.attrs = atc; if (t && t.PredefinedType != null && S(t.PredefinedType)) e.typePred = S(t.PredefinedType); if (t) e.typeClasse = classeDe(typeDe[i]);
        /* niveau */
        var st = contenant[i], niv = null, esp = null;
        if (st != null) { if (niveauParId[st]) niv = st; else if (espaceParId[st]) { esp = st; niv = espaceParId[st].niveauId; } else niv = niveauDeStructure(st); }
        if (niv == null && parentAgr[i] != null) { var p = parentAgr[i], gg = 0; while (p != null && gg++ < 20) { if (contenant[p] != null) { var s2 = contenant[p]; niv = niveauParId[s2] ? s2 : niveauDeStructure(s2); break; } if (niveauParId[p]) { niv = p; break; } p = parentAgr[p]; } }
        e.niveauId = niv;
        if (g) {
          e.bbox = g.bbox; e.zmin = g.bbox[2]; e.zmax = g.bbox[5]; e.hauteurGeo = r3(g.bbox[5] - g.bbox[2]); if (niv != null && niveauParId[niv]) e.zRel = r3(g.bbox[2] - niveauParId[niv].zMonde);
          var rect = Geom.rectOriente(g.contour), ctr = Geom.centroide(g.contour); e.centre = [r3(ctr[0]), r3(ctr[1])];
          e.contour = g.contour; if (g.trous) e.trous = g.trous; e.aireGeo = g.aireContour; e.volumeGeo = g.volume; if (g.contourBoite) e.contourApprox = true;
          if (rect) {
            e.axe = { a: [r3(rect.c[0] - rect.u[0] * rect.L / 2), r3(rect.c[1] - rect.u[1] * rect.L / 2)], b: [r3(rect.c[0] + rect.u[0] * rect.L / 2), r3(rect.c[1] + rect.u[1] * rect.L / 2)], L: r3(rect.L), W: r3(rect.W) };
            e.rempli = rect.L * rect.W > 0 ? r3(Math.abs(g.aireContour) / (rect.L * rect.W)) : 0;
          }
        } else { var pp = placement(i); if (pp) { e.pt = [r3(pp.x), r3(pp.y)]; e.zmin = r3(pp.z); e.centre = e.pt; } }
        if (e.niveauId == null && e.zmin != null) { var pn = niveauPlusProche(e.zmin); e.niveauId = pn ? pn.id : null; e.niveauDeduit = true; if (pn) e.zRel = r3(e.zmin - pn.zMonde); }
        if (esp != null) e.espaceId = esp;
        /* dimensions d'ouvertures déclarées */
        if (cat === 'porte' || cat === 'fenetre') { var ow = V(l.OverallWidth), oh = V(l.OverallHeight); if (ow != null) e.largeurDecl = r3(ow * LS); if (oh != null) e.hauteurDecl = r3(oh * LS); var op = remplit[i]; if (op != null && perce[op] != null) e.hoteId = perce[op]; }
        if (cat === 'mur' || cat === 'dalle' || cat === 'toit' || cat === 'poteau' || cat === 'poutre' || cat === 'escalier' || cat === 'rampe' || cat === 'fondation' || cat === 'revetement') { /* quantités du fichier */ }
        e.qto = {}; ['Length', 'Width', 'Height', 'Depth', 'GrossArea', 'NetArea', 'NetSideArea', 'GrossSideArea', 'GrossFootprintArea', 'NetFootprintArea', 'GrossVolume', 'NetVolume', 'Perimeter', 'CrossSectionArea', 'GrossWeight', 'NetWeight', 'Area', 'Volume', 'Count'].forEach(function (k) { if (q[k] && typeof q[k].v === 'number') e.qto[k] = q[k].v; });
        if (!Object.keys(e.qto).length) delete e.qto;
        if (limites && false) { }
        var ext = psetVal(i, ['IsExternal']); if (ext != null) e.exterieur = !!ext; var lb = psetVal(i, ['LoadBearing']); if (lb != null) e.porteur = !!lb;
        M.elements.push(e); elParId[i] = e;
      });
      /* pièce d'un élément : liens de limites d'espace, sinon position dans un contour du même niveau */
      var parNiv = {}; M.espaces.forEach(function (s) { if (s.poly && s.niveauId != null && !s.zoneSpatiale) pousse(parNiv, s.niveauId, s); });
      var limDe = {}; M.espaces.forEach(function (s) { (s.limites || []).forEach(function (el) { pousse(limDe, el, s.id); }); });
      M.elements.forEach(function (e) {
        if (limDe[e.id]) { e.espacesLimites = limDe[e.id]; }
        if (e.espaceId == null && e.cat !== 'mur' && e.cat !== 'dalle' && e.cat !== 'toit' && e.cat !== 'fondation' && e.centre && parNiv[e.niveauId]) {
          var pts = e.centre, lst = parNiv[e.niveauId], k;
          for (k = 0; k < lst.length; k++) { if (Geom.dansPoly(pts, lst[k].poly)) { e.espaceId = lst[k].id; e.espaceDeduit = true; break; } }
          if (e.espaceId == null && (e.cat === 'porte' || e.cat === 'fenetre' || e.cat === 'poteau')) { /* ouverture ou poteau pris dans l'épaisseur d'un mur : pièce la plus proche à moins de 0,5 m */
            var bd = 0.5, bs = null; lst.forEach(function (sp) { var d = Geom.distancePoly(pts, sp.poly); if (d < bd) { bd = d; bs = sp; } }); if (bs) { e.espaceId = bs.id; e.espaceDeduit = true; } }
        }
        if (e.espaceId == null && e.espacesLimites && e.cat !== 'dalle') { e.espaceId = e.espacesLimites[0]; e.espaceDeduit = true; }
      });
    });

    /* ---------- ouvertures (réservations, baies) : lues pour la nomenclature seulement, jamais importées comme éléments ---------- */
    M.ouvertures = [];
    chrono('ouvertures', function () {
      ouvertures.forEach(function (i) {
        var l = ligne(i); if (!l) return; var a = attrsObjet(l, i), g = geo[i], o = { id: i, guid: a.guid, classe: classeDe(i), nom: a.nom || classeDe(i), objType: a.objType, pred: S(l.PredefinedType), defs: propsDe(i) };
        if (a.guidInstable) o.guidInstable = true;
        var h = perce[i]; if (h != null && elParId[h]) { o.hoteId = h; o.hoteGuid = elParId[h].guid; o.hoteNom = elParId[h].nom; o.niveauId = elParId[h].niveauId; } else if (h != null) { var hl = ligne(h); if (hl) { o.hoteGuid = S(hl.GlobalId); o.hoteNom = S(hl.Name); } o.niveauId = niveauDeStructure(contenant[h] != null ? contenant[h] : parentAgr[h]); }
        if (o.niveauId == null && contenant[i] != null) o.niveauId = niveauDeStructure(contenant[i]);
        var q = quantites(i), qq = {}; Object.keys(q).forEach(function (k) { if (typeof q[k].v === 'number') qq[k] = q[k].v; }); if (Object.keys(qq).length) o.qto = qq;
        if (g) { o.volumeGeo = g.volume; o.aireGeo = g.aireContour; }
        M.ouvertures.push(o);
      });
    });

    /* ---------- cas dégradés : pièces sans IfcSpace ---------- */
    if (!M.espaces.length) {
      var cand = M.elements.filter(function (e) { return e.cat === 'proxy' && (pieceDeProxy.test(e.objType) || pieceDeProxy.test(e.nom)); });
      if (cand.length) {
        cand.forEach(function (e) {
          var s = { id: e.id, guid: e.guid, nom: e.nom, nomLong: '', classe: e.classe, source: 'objet-nomme', niveauId: e.niveauId, parentEspaceId: null, pred: e.pred, defs: e.defs };
          if (e.contour && !e.contourApprox) { s.poly = e.contour; s.zmin = e.zmin; s.zmax = e.zmax; s.aireGeo = e.aireGeo; s.surface = e.aireGeo; s.surfaceSource = 'calculée sur le contour'; } else if (e.pt) { s.pt = e.pt; s.zmin = e.zmin; }
          M.espaces.push(s); e.estPiece = true;
        });
        M.elements = M.elements.filter(function (e) { return !e.estPiece; });
        avert.push('Le fichier ne contient aucune pièce « IfcSpace ». ' + cand.length + ' objet(s) génériques portant un nom de pièce sont utilisés à la place.');
      } else if (zonesId.length) {
        zonesId.forEach(function (i) { var l = ligne(i); if (!l) return; var a = attrsObjet(l, i); var z = { id: i, guid: a.guid, nom: a.nom || 'Zone', nomLong: '', classe: 'IfcZone', source: 'zone', niveauId: null, parentEspaceId: null, defs: propsDe(i) }; if ((groupes[i] || []).length && false) { } M.espaces.push(z); });
        avert.push('Le fichier ne contient aucune pièce « IfcSpace ». Les zones nommées du fichier sont utilisées à la place (sans contour).');
      }
      if (!M.espaces.length) {
        M.propositions.push({ type: 'pieces_deduites_murs', texte: 'Le fichier ne contient aucune pièce. Les pièces peuvent être déduites des murs (les murs fermant un volume forment une pièce). Cette déduction utilisera la lecture automatique des plans ; elle sera proposée « à valider ».' });
        avert.push('Le fichier ne contient aucune pièce (ni IfcSpace, ni zone, ni objet nommé). Seuls les niveaux et les éléments sont lus.');
      }
    }
    /* espaces rattachés au niveau par leur altitude s'ils n'ont pas de parent */
    M.espaces.forEach(function (s) { if (s.niveauId == null && s.zmin != null) { var nn = niveauPlusProche(s.zmin); if (nn) { s.niveauId = nn.id; s.niveauDeduit = true; } } if (s.niveauId == null && M.niveaux.length === 1) s.niveauId = M.niveaux[0].id; });
    M.espaces.forEach(function (s) { if (s.niveauId != null && niveauParId[s.niveauId]) niveauParId[s.niveauId].espaces.push(s.id); });
    /* hauteur du dernier niveau (sans niveau au-dessus) : plus haut point des murs et poteaux, sinon hauteur des pièces */
    M.niveaux.forEach(function (n) { if (n.hauteur != null) return; var zm = null; M.elements.forEach(function (e) { if (e.niveauId === n.id && (e.cat === 'mur' || e.cat === 'poteau') && e.zmax != null && (zm == null || e.zmax > zm)) zm = e.zmax; }); if (zm != null && zm - n.zMonde > 0.5) { n.hauteur = r3(zm - n.zMonde); n.hauteurDeduite = true; } else { var hs = M.espaces.filter(function (s) { return s.niveauId === n.id && s.hauteur; }).map(function (s) { return s.hauteur; }); if (hs.length) { n.hauteur = Math.max.apply(null, hs); n.hauteurDeduite = true; } } });
    M.elements.forEach(function (e) { if (e.niveauId != null && niveauParId[e.niveauId]) niveauParId[e.niveauId].elements.push(e.id); if (e.niveauId == null && M.niveaux.length === 1) { e.niveauId = M.niveaux[0].id; M.niveaux[0].elements.push(e.id); } });
    var sansNiveau = M.elements.filter(function (e) { return e.niveauId == null; }).length; if (sansNiveau) avert.push(sansNiveau + ' élément(s) n’ont pas de niveau dans le fichier et ne seront pas importés.');
    var sansGeo = M.elements.filter(function (e) { return !e.contour; }).length;
    if (M.elements.length && sansGeo === M.elements.length) avert.push('Le fichier ne contient aucune géométrie exploitable : seule la structure (niveaux, pièces, éléments nommés) est lue. Les plans ne pourront pas être dessinés.');
    else if (sansGeo) avert.push(sansGeo + ' élément(s) n’ont pas de géométrie (position seulement).');

    /* ---------- sortie 2D par niveau (contrat « plan.vec ») ---------- */
    chrono('plans', function () {
      M.niveaux.forEach(function (n) {
        var vec = { unit: 'm', repere: { origine: 'ifc', axes: 'x,y horizontaux ; z vers le haut', niveau: n.nom, cote: n.cote }, recale: true, vectoriel: true, origine: 'ifc', segments: [], murs: [], ouvertures: [], pieces: [], circulations: [], escaliers: [] };
        M.espaces.forEach(function (s) { if (s.niveauId === n.id && s.poly) vec.pieces.push({ pts: s.poly, surface: s.surface, etiquette: s.nom, origine: 'ifc', confiance: 1, guid: s.guid }); });
        M.elements.forEach(function (e) {
          if (e.niveauId !== n.id || !e.contour) return;
          if (e.cat === 'mur' && e.axe) { var w = { a: e.axe.a, b: e.axe.b, epaisseur: e.axe.W, origine: 'ifc', guid: e.guid }; if (e.rempli < 0.75) w.pts = e.contour; vec.murs.push(w); vec.segments.push([e.axe.a[0], e.axe.a[1], e.axe.b[0], e.axe.b[1]]); }
          else if ((e.cat === 'porte' || e.cat === 'fenetre') && e.axe) { vec.ouvertures.push({ type: e.cat === 'porte' ? 'porte' : 'fenetre', a: e.axe.a, b: e.axe.b, largeur: e.largeurDecl != null ? e.largeurDecl : e.axe.L, origine: 'ifc', confiance: 1, guid: e.guid, hote: e.hoteId != null && elParId[e.hoteId] ? elParId[e.hoteId].guid : undefined }); }
          else if (e.cat === 'escalier') vec.escaliers.push({ pts: e.contour, origine: 'ifc', guid: e.guid });
        });
        n.vec = vec;
      });
    });
    M.stats.espaces = M.espaces.length; M.stats.elements = M.elements.length; M.stats.msTotal = Date.now() - t0;
    var cats = {}; M.elements.forEach(function (e) { cats[e.cat] = (cats[e.cat] || 0) + 1; }); M.stats.parCategorie = cats;
    M.defs = defs;
    prog(98, 'Fin de la lecture');
    /* tampon 3D final : un seul bloc de positions et d'indices (transférable) */
    var out3 = null;
    if (tampon3d.mode !== 'aucune' && tampon3d.parts.length) {
      var pos = new Float32Array(tampon3d.nbV * 3), idx = new Uint32Array(tampon3d.nbT * 3), po = 0, io = 0;
      tampon3d.pos.forEach(function (a) { pos.set(a, po); po += a.length; }); tampon3d.idx.forEach(function (a) { idx.set(a, io); io += a.length; });
      out3 = { pos: pos, idx: idx, parts: tampon3d.parts, nbT: tampon3d.nbT, origine: tampon3d.o || [0, 0, 0] }; M.stats.triangles3d = tampon3d.nbT; M.stats.boites3d = tampon3d.parts.filter(function (p) { return p.boite; }).length;
    }
    return { modele: M, geo3d: out3 };
  }

  var API = { lire: lire, VERSION: VERSION, CAT_LIB: CAT_LIB, categorie: categorie, schemaCourt: schemaCourt, ErreurIfc: ErreurIfc };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.IfcLecteur = API;
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
/*IFC-LECTEUR-END*/
