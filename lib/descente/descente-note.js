/*DESCENTE-NOTE-BEGIN*/
/* Descente de charge : note de calcul au modèle commun des notes (titre = constat, sous-titre, cartouche, chiffres clés, sections, points à confirmer, avertissement).
   Produit directement le HTML au format « ncDoc » de l'application (aucun texte de source ou de référence). Fonction pure. */
(function (root) {
  'use strict';
  var C = (typeof require === 'function' && typeof module !== 'undefined') ? require('./descente-calc.js') : root.DescenteCalc;
  var D = (typeof require === 'function' && typeof module !== 'undefined') ? require('./descente-dessin.js') : root.DescenteDessin;
  var fr = C.fr, esc = C.esc;
  var AVERT = '⚠ Cette note de calcul est générée automatiquement à partir des données lues dans la maquette ou le plan et de la méthode indiquée. Elle doit être vérifiée et validée par un ingénieur structure avant toute utilisation pour l’exécution. Elle ne remplace pas une étude signée par un bureau d’études qualifié. Les coefficients non fournis par l’utilisateur sont retenus aux valeurs usuelles par défaut et doivent être recoupés par le validateur. Les zones d’influence sont une simplification géométrique : elles ne remplacent pas un calcul de plancher.';
  function arr(a) { return Array.isArray(a) ? a : []; }
  function kt(v) { return fr(v, 1) + ' kN (' + fr(v / 10, 2) + ' t)'; }
  function td(v, r) { return '<td' + (r ? ' style="text-align:right;white-space:nowrap"' : '') + '>' + v + '</td>'; }
  function tbl(head, rows, cls) { return '<table class="' + (cls || 'ncT') + '"><thead><tr>' + head.map(function (h, i) { return '<th' + (i >= head.length - (head.right || 0) ? ' style="text-align:right"' : '') + '>' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table>'; }
  function fdate(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : (iso || ''); }
  var LIBVAL = { accepte: 'validé (j’accepte)', modifie: 'modifié par l’utilisateur', methode: 'méthode décrite par l’utilisateur, non vérifiée par un moteur' };

  function paramsRows(P, saisis, valid) {
    var rows = [], dateDe = function (id) { var v = valid && valid[id]; return v ? ' · ' + (LIBVAL[v.choix] || 'validé') + ' le ' + fdate(v.date) : ''; };
    C.PARAMS.forEach(function (p) { var v = P[p.k]; var vtxt = v == null ? 'selon l’usage' : (p.unit && p.unit.indexOf('0 =') === 0 ? (v ? 'oui' : 'non') : fr(v, p.step < 0.1 ? 2 : (p.step < 1 ? 2 : 0)) + (p.unit ? ' ' + p.unit : '')); rows.push('<tr>' + td(esc(p.lbl)) + td(esc(vtxt), 1) + td(saisis.indexOf(p.k) >= 0 ? 'saisi' : 'par défaut') + '</tr>'); });
    Object.keys(C.CHOIX).forEach(function (k) { var o = C.CHOIX[k].opts.filter(function (x) { return x[0] === P[k]; })[0]; rows.push('<tr>' + td(esc(C.CHOIX[k].aide)) + td(esc(o ? o[1] : P[k])) + td(saisis.indexOf(k) >= 0 ? 'saisi' : 'par défaut') + '</tr>'); });
    return rows;
  }
  function usagesRows(T, saisiU) { return Object.keys(T).map(function (k) { var u = T[k]; return '<tr>' + td(esc(u.nom)) + td(fr(u.gFin, 2), 1) + td(fr(u.gCloison, 2), 1) + td(fr(C.qEff(u), 2), 1) + td(fr(u.psi0, 2), 1) + td(saisiU && saisiU[k] ? 'saisi' : 'par défaut') + '</tr>'; }); }

  function descenteElement(res, e) {
    var h = '', chaine = e.chaine.map(function (i) { return res.elements.filter(function (x) { return x.id === i; })[0]; }).filter(Boolean), P = res.params;
    var rows = [];
    chaine.forEach(function (x, i) {
      var p = x.pied, dims = x.type === 'poteau' ? fr(x.b, 2) + ' × ' + fr(x.h, 2) + ' m, H = ' + fr(x.H, 2) + ' m' : 'e = ' + fr(x.e, 2) + ' m, L = ' + fr(x.L, 2) + ' m, H = ' + fr(x.H, 2) + ' m';
      rows.push('<tr class="ncSub2"><td colspan="4"><b>Niveau ' + esc(x.nivNom) + '</b> — ' + esc(x.nom) + ' (' + dims + ')' + (x.supposes && x.supposes.length ? ' · supposé : ' + esc(x.supposes.join(', ')) : '') + '</td></tr>');
      x.lignes.forEach(function (l) {
        if (l.k === 'poutre') rows.push('<tr>' + td(esc(l.lib)) + td('réaction d’appui de la poutre' + (l.k2 && l.k2 !== 1 ? ' : ' + fr(l.G0, 2) + ' × ' + fr(l.k2, 2) + ' (continuité)' : ' (voir « Poutres »)')) + td(fr(l.G, 2), 1) + td(fr(l.Q, 2), 1) + '</tr>');
        else if (l.k === 'dalle') rows.push('<tr>' + td(esc(l.lib)) + td(esc(l.formule) + ' (g) ; ' + fr(l.aire, 2) + ' m² × ' + fr(l.q, 2) + ' kN/m² (q)') + td(fr(l.G, 2), 1) + td(fr(l.Q, 2), 1) + '</tr>');
        else if (l.k === 'report') rows.push('<tr>' + td(esc(l.lib)) + td('charge cumulée à la base de l’élément du niveau supérieur' + (l.part !== 1 ? ' × ' + fr(l.part, 2) : '')) + td(fr(l.G, 2), 1) + td(fr(l.Q, 2), 1) + '</tr>');
      });
      rows.push('<tr>' + td('Poids propre') + td(esc(x.pp.formule)) + td(fr(x.pp.G, 2), 1) + td('', 1) + '</tr>');
      rows.push('<tr class="ncTot">' + td('<b>Cumul à la base du niveau ' + esc(x.nivNom) + '</b>') + td('G cumulé ; Q cumulé (non réduit : ' + fr(p.Qtot, 2) + ' kN)') + td('<b>' + fr(p.G, 2) + '</b>', 1) + td('<b>' + fr(p.Qtot, 2) + '</b>', 1) + '</tr>');
      var deg = res.params.degMode === 'aucune' ? 'aucune dégressivité' : 'n = ' + p.nq + ' niveau' + (p.nq > 1 ? 'x' : '') + ' chargé' + (p.nq > 1 ? 's' : '') + ', α = ' + fr(p.alpha, 3) + (p.Qt > 0 ? ', toiture ' + fr(p.Qt, 2) + ' kN non réduite' : '');
      rows.push('<tr>' + td('Charges d’exploitation retenues') + td(esc(deg) + ' : Q = ' + (p.Qt > 0 ? fr(p.Qt, 2) + ' + ' : '') + fr(p.alpha, 3) + ' × ' + fr(p.Qfl, 2) + ' = ' + fr(p.Qred, 2) + ' kN') + td('', 1) + td(fr(p.Qred, 2), 1) + '</tr>');
      rows.push('<tr>' + td('<b>N ELU</b>') + td(fr(P.gammaG, 2) + ' × ' + fr(p.G, 2) + ' + ' + fr(P.gammaQ, 2) + ' × ' + fr(p.Qred, 2) + ' = ' + fr(p.ELU, 2) + ' kN = ' + fr(p.ELU / 10, 2) + ' t') + td('<b>' + fr(p.ELU, 2) + '</b>', 1) + td('', 1) + '</tr>');
      rows.push('<tr>' + td('<b>N ELS</b>') + td(fr(p.G, 2) + ' + ' + fr(p.Qred, 2) + ' = ' + fr(p.ELS, 2) + ' kN = ' + fr(p.ELS / 10, 2) + ' t') + td('<b>' + fr(p.ELS, 2) + '</b>', 1) + td('', 1) + '</tr>');
    });
    var b = chaine[chaine.length - 1];
    return '<h5>' + esc(e.nom) + ' (' + esc(e.nivNom) + ' → ' + (b && b.fondation ? esc(b.fondation.nom) : 'fondation') + ')</h5>' + tbl(['Terme', 'Calcul', 'G (kN)', 'Q (kN)'], rows).replace('<thead>', '<thead>') ;
  }
  function tablePoutre(b) {
    var rows = []; b.items.forEach(function (it) {
      if (it.k === 'dalle') rows.push('<tr>' + td(esc(it.lib) + ' (zone d’influence)') + td(fr(it.aire, 2) + ' m² × (' + fr(it.e, 2) + ' m × poids volumique + finitions ' + fr(it.gFin, 2) + ' + cloisons ' + fr(it.gCl, 2) + ') = ' + fr(it.aire, 2) + ' m² × ' + fr(it.g, 2) + ' kN/m² ; q : ' + fr(it.aire, 2) + ' × ' + fr(it.q, 2)) + td(fr(it.G, 2), 1) + td(fr(it.Q, 2), 1) + '</tr>');
      else if (it.k === 'pp') rows.push('<tr>' + td('Poids propre de la poutre') + td(fr(it.bw, 2) + ' × (' + fr(it.hh, 2) + ' − ' + fr(it.hd, 2) + ') m × ' + fr(it.L, 2) + ' m × poids volumique') + td(fr(it.G, 2), 1) + td('', 1) + '</tr>');
      else if (it.k === 'mur') rows.push('<tr>' + td(esc(it.lib)) + td(fr(it.L, 2) + ' m × ' + fr(it.H, 2) + ' m × ' + fr(it.ee, 2) + ' m × poids volumique') + td(fr(it.G, 2), 1) + td('', 1) + '</tr>');
      else rows.push('<tr>' + td(esc(it.lib)) + td('charge reportée' + (it.s != null ? ' à ' + fr(it.s, 2) + ' m de l’extrémité' : '')) + td(fr(it.G, 2), 1) + td(fr(it.Q, 2), 1) + '</tr>');
    });
    rows.push('<tr class="ncTot">' + td('<b>Total sur la poutre</b>') + td('') + td('<b>' + fr(b.G, 2) + '</b>', 1) + td('<b>' + fr(b.Q, 2) + '</b>', 1) + '</tr>');
    b.appuis.forEach(function (a) { rows.push('<tr>' + td('Appui : ' + esc(a.nom) + ' (' + esc(a.type) + (a.s != null ? ', à ' + fr(a.s, 2) + ' m' : '') + ')') + td('réaction ' + fr(a.G0, 2) + ' G / ' + fr(a.Q0, 2) + ' Q' + (a.k !== 1 ? ' × ' + fr(a.k, 2) + ' (continuité)' : '')) + td(fr(a.G, 2), 1) + td(fr(a.Q, 2), 1) + '</tr>'); });
    return '<h5>' + esc(b.nom) + ' (' + esc(b.nivNom) + ') · L = ' + fr(b.L, 2) + ' m · ' + fr(b.bw, 2) + ' × ' + fr(b.hh, 2) + ' m</h5>' + tbl(['Terme', 'Calcul', 'G (kN)', 'Q (kN)'], rows);
  }

  /* points à confirmer : liste {bad, tx} (bloquant ou à confirmer), partagée par la note et l'écran */
  function points(ctx) {
    var res = ctx.res, P = res.params, S = ctx.struct || { elements: [] }, valid = ctx.valid || {}, saisis = ctx.saisis || C.paramsSaisis(P);
    var pts = [];
    /* points à confirmer */
    var aVal = arr(S.elements).filter(function (e) { return e.aValider !== false && !(valid.ds_structure); }).length, estimes = arr(res.info);
    if (aVal && !valid.ds_structure) pts.push({ bad: false, tx: aVal + ' élément(s) porteur(s) lu(s) dans ' + (S.source && S.source.type === 'document' ? 'le plan' : 'la maquette') + ' sont « à valider » : leurs dimensions, leur position et leur rôle porteur doivent être confirmés par l’utilisateur.' });
    estimes.slice(0, 12).forEach(function (i) { if (i.txt) pts.push({ bad: false, tx: i.txt + ' : à confirmer.' }); });
    if (estimes.length > 12) pts.push({ bad: false, tx: 'Et ' + (estimes.length - 12) + ' autre(s) élément(s) dont une dimension absente a été remplacée par la valeur supposée : à confirmer.' });
    var nr = arr(res.nonReprise).slice().sort(function (a, b) { return (b.G + b.Q) - (a.G + a.Q); }), sg = 0, sq = 0; nr.forEach(function (x) { sg += x.G; sq += x.Q; });
    nr.slice(0, 8).forEach(function (x) { pts.push({ bad: true, tx: x.txt + ' (G = ' + fr(x.G, 1) + ' kN, Q = ' + fr(x.Q, 1) + ' kN).' }); });
    if (nr.length > 8) pts.push({ bad: true, tx: 'Et ' + (nr.length - 8) + ' autre(s) charge(s) non reprise(s) : au total G = ' + fr(sg, 1) + ' kN et Q = ' + fr(sq, 1) + ' kN ne sont reprises par aucun élément (poutre, voile ou poteau absent ou non reconnu dans la source).' });
    var autres = []; res.niveauxRes.forEach(function (n) { n.avert.forEach(function (w) { if (/aucun appui|n’est pas reprise|aucun poteau, poutre ni voile/.test(w)) return; autres.push(w); }); });
    autres.slice(0, 15).forEach(function (w) { pts.push({ bad: false, tx: w }); }); if (autres.length > 15) pts.push({ bad: false, tx: 'Et ' + (autres.length - 15) + ' autre(s) remarque(s) du même genre sur les appuis et les zones d’influence : à vérifier.' });
    if (saisis.indexOf('psi0') < 0 && P.degMode === 'en1991') pts.push({ bad: false, tx: 'Dégressivité des charges d’exploitation : coefficient ψ0 pris selon l’usage (valeur par défaut) : à confirmer.' });
    if (P.degMode === 'saisie') pts.push({ bad: false, tx: 'Dégressivité : coefficients saisis niveau par niveau par l’utilisateur, non vérifiés par l’application.' });
    pts.push({ bad: false, tx: 'Zones d’influence : lignes à mi-portée (dalle portant dans un seul sens à partir du rapport ' + fr(P.seuilUnSens, 2) + ') et lignes à 45° (deux sens) : règle simplifiée, à confirmer.' });
    pts.push({ bad: false, tx: 'Charges permanentes de finition et de cloisons, charges d’exploitation et coefficients de combinaison : valeurs par défaut de la table d’usages, à confirmer selon le projet.' });
    if (P.continuite) pts.push({ bad: false, tx: 'Majoration de continuité des poutres (' + fr(P.kInter2, 2) + ' pour deux travées, ' + fr(P.kInterN, 2) + ' au-delà) : non redistribuée, côté sécurité, à confirmer.' });
    Object.keys(valid).forEach(function (id) { var v = valid[id]; if (v && v.choix === 'methode') pts.push({ bad: false, tx: 'Calcul par méthode décrite par l’utilisateur (' + id + '), non vérifié par un moteur, validé le ' + fdate(v.date) + '.' }); });
    return pts;
  }
  /* ctx : {res, struct, nom, projet, batiment, indice, date, valid, saisis, usagesSaisis, source, svgs:{[j]: svg}, sel} */
  function noteHtml(ctx) {
    var res = ctx.res, P = res.params, S = ctx.struct || { elements: [] }, nom = ctx.nom || 'Bâtiment', ind = ctx.indice != null ? String(ctx.indice) : '0', valid = ctx.valid || {}, saisis = ctx.saisis || C.paramsSaisis(P);
    var ver = res.elements.slice().sort(function (a, b) { return b.pied.ELU - a.pied.ELU; }), top = ver[0], tot = res.total;
    var pts = points(ctx);
    var nBad = pts.filter(function (p) { return p.bad; }).length;
    var constat = nom + ' : ' + (top ? 'N ELU maximal ' + fr(top.pied.ELU, 0) + ' kN (' + fr(top.pied.ELU / 10, 1) + ' t) à la base de « ' + top.nom.replace(/^.*— /, '') + ' »' : 'aucun poteau ni voile à descendre') + (nBad ? ', ' + nBad + ' charge(s) non reprise(s) à reprendre' : ', ' + (pts.length) + ' point' + (pts.length > 1 ? 's' : '') + ' à confirmer');
    var comptes = S.comptes || {}, date = ctx.date || '';
    var cart = '<table class="ncCart" aria-label="Cartouche"><tr><td><b>Projet</b>' + esc(ctx.projet || '—') + '</td><td><b>Ouvrage</b>' + esc(nom) + ' · Descente de charge</td><td><b>Norme</b>Eurocodes (combinaisons ELU et ELS)</td></tr>'
      + '<tr><td><b>Document</b>Note de calcul Descente de charge ' + esc(nom) + '</td><td><b>Indice</b>' + esc(ind) + (ind === '0' ? ' — première émission' : '') + '</td><td><b>Statut</b>À vérifier par un ingénieur structure</td></tr>'
      + '<tr><td><b>Établi par</b>Been11 · descente de charge</td><td><b>Vérifié par</b>—</td><td><b>Source</b>' + esc((S.source && S.source.type === 'document' ? 'Plan traité' : 'Maquette') + (ctx.sourceNom ? ' · ' + ctx.sourceNom : '')) + '</td></tr></table>';
    var kp = '<div class="ncKpi"><div class="ncK' + (nBad ? ' bad' : '') + '"><b>' + (top ? fr(top.pied.ELU, 0) + ' kN' : '—') + '</b><small>N ELU maximal à la base (' + (top ? esc(top.nom.replace(/^.*— /, '')) + ', ' + fr(top.pied.ELU / 10, 1) + ' t' : '') + ')</small></div>'
      + '<div class="ncK"><b>' + fr(tot.G + tot.Q, 0) + ' kN</b><small>charge totale à la base (G = ' + fr(tot.G, 0) + ' kN, Q = ' + fr(tot.Q, 0) + ' kN)</small></div>'
      + '<div class="ncK"><b>' + res.elements.length + '</b><small>poteaux et voiles descendus sur ' + res.niveaux.length + ' niveau' + (res.niveaux.length > 1 ? 'x' : '') + '</small></div>'
      + '<div class="ncK' + (nBad ? ' bad' : '') + '"><b>' + (nBad || pts.length) + '</b><small>' + (nBad ? 'charges non reprises, à reprendre' : 'points à confirmer') + '</small></div></div>';
    var secs = [];
    secs.push('<section class="ncSec"><h4>Hypothèses</h4>' + tbl(['Donnée', 'Valeur', 'Origine'], paramsRows(P, saisis, valid)) + '<h5>Usages et charges (kN/m²)</h5>' + tbl(['Usage', 'Finitions', 'Cloisons', 'Exploitation', 'ψ0', 'Origine'], usagesRows(res.usages, ctx.usagesSaisis)) + (Object.keys(valid).length ? '<h5>Validations</h5><ul>' + Object.keys(valid).map(function (id) { var v = valid[id]; return '<li>' + esc(ctx.libValid && ctx.libValid[id] ? ctx.libValid[id] : id) + ' : ' + esc(LIBVAL[v.choix] || 'validé') + ', le ' + fdate(v.date) + '</li>'; }).join('') + '</ul>' : '') + '</section>');
    /* éléments porteurs pris en compte */
    var els = arr(S.elements), parNiv = {}; els.forEach(function (e) { (parNiv[e.niv] = parNiv[e.niv] || []).push(e); });
    var LT = { poteau: 'Poteau', voile: 'Voile', poutre: 'Poutre', dalle: 'Dalle', murNP: 'Mur non porteur', fondation: 'Fondation' };
    secs.push('<section class="ncSec"><h4>Éléments porteurs pris en compte</h4>' + res.niveaux.map(function (n) { var l0 = (parNiv[n.id] || []).filter(function (e) { return e.type !== 'murNP'; }), l = l0.slice(0, 80); if (!l.length) return ''; return '<h5>Niveau ' + esc(n.nom) + (n.cote != null ? ' · cote ' + fr(n.cote, 2) + ' m' : '') + ' · hauteur ' + fr(n.hauteur, 2) + ' m' + (n.hauteurDef ? ' (supposée)' : '') + '</h5>' + tbl(['Élément', 'Type', 'Dimensions', 'Origine'], l.map(function (e) { var d = e.type === 'poteau' ? fr(e.b, 2) + ' × ' + fr(e.h, 2) + ' m' : e.type === 'poutre' ? fr(e.bw, 2) + ' × ' + fr(e.hh, 2) + ' m, L = ' + fr(e.L, 2) + ' m' : e.type === 'voile' ? 'e = ' + fr(e.e, 2) + ' m, L = ' + fr(e.L, 2) + ' m' : e.type === 'dalle' ? 'e = ' + fr(e.e, 2) + ' m' : ''; return '<tr>' + td(esc(e.nom)) + td(LT[e.type] || e.type) + td(esc(d || '—')) + td(esc(e.origine || '') + (e.estime && e.estime.length ? ' · estimé : ' + esc(e.estime.join(', ')) : '')) + '</tr>'; })) + (l0.length > l.length ? '<p class="pcNote">Et ' + (l0.length - l.length) + ' autre(s) élément(s) de ce niveau, non détaillés ici.</p>' : ''); }).join('') + '</section>');
    /* zones d'influence */
    secs.push('<section class="ncSec"><h4>Zones d’influence et limites de coupure</h4><p class="pcNote">Chaque dalle porte sur ses appuis par zones : lignes à mi-portée entre deux appuis parallèles, lignes à 45° entre deux appuis perpendiculaires. Les hachures montrent la zone reprise par chaque poutre, voile ou poteau ; les traits en tirets sont les limites de coupure.</p>' + res.niveauxRes.map(function (n) { if (!n.panneaux.length) return ''; var svg = ctx.svgs && ctx.svgs[n.j] ? '<div class="pcDraw">' + ctx.svgs[n.j] + '</div>' : ''; return '<h5>Plancher porté par le niveau ' + esc(n.niv.nom) + '</h5>' + svg + tbl(['Dalle', 'Usage', 'g (kN/m²)', 'q (kN/m²)', 'Règle', 'Zones d’influence'], n.panneaux.slice(0, 60).map(function (p) { var zs = p.cells.map(function (c) { var nm = (res.elements.filter(function (x) { return x.id === c.support; })[0] || n.poutres.filter(function (x) { return x.id === c.support; })[0] || { nom: c.support }).nom; return esc(String(nm).replace(/^.*— /, '')) + ' : ' + fr(c.aire, 2) + ' m²'; }).join(' ; '); return '<tr>' + td(esc(p.nom) + ' (' + fr(p.aire, 2) + ' m², e = ' + fr(p.e, 2) + ' m)') + td(esc(p.usageNom)) + td(fr(p.g, 2), 1) + td(fr(p.q, 2), 1) + td(esc(p.mod || '—')) + td(zs || '—') + '</tr>'; })); }).join('') + '</section>');
    /* poutres */
    var poutres = []; res.niveauxRes.forEach(function (n) { n.poutres.forEach(function (b) { b.nivNom = n.niv.nom; poutres.push(b); }); });
    if (poutres.length) { var pl = poutres.slice().sort(function (a, b) { return (b.G + b.Q) - (a.G + a.Q); }), pc = pl.slice(0, 60); secs.push('<section class="ncSec"><h4>Poutres</h4>' + (pl.length > pc.length ? '<p class="pcNote">Les ' + pc.length + ' poutres les plus chargées sur ' + pl.length + ' sont détaillées.</p>' : '') + pc.map(tablePoutre).join('') + '</section>'); }
    /* descente par élément */
    var lim = 40, liste = ver.length > lim ? ver.slice(0, lim) : res.elements.slice().sort(function (a, b) { return b.j - a.j; });
    var tetes = liste.filter(function (e) { return res.tetes.indexOf(e.id) >= 0; });
    var detail = (tetes.length ? tetes : liste).slice(0, lim);
    secs.push('<section class="ncSec"><h4>Descente de charge par élément</h4><p class="pcNote">Du dernier niveau aux fondations : chaque ligne donne la charge permanente G et la charge d’exploitation Q de l’élément, la formule et les valeurs prises en compte.' + (ver.length > lim ? ' Les ' + lim + ' éléments les plus chargés sont détaillés.' : '') + '</p>' + detail.map(function (e) { return descenteElement(res, e); }).join('') + '</section>');
    /* synthèse aux fondations */
    secs.push('<section class="ncSec"><h4>Charges aux fondations</h4>' + tbl(['Élément', 'Niveau bas', 'Fondation', 'N ELU (kN)', 'N ELU (t)', 'N ELS (kN)'], res.bases.map(function (b) { return '<tr>' + td(esc(b.nom)) + td(esc(b.niv)) + td(b.fondation ? esc(b.fondation.nom) : '—') + td(fr(b.N_ELU, 1), 1) + td(fr(b.N_ELU / 10, 2), 1) + td(fr(b.N_ELS, 1), 1) + '</tr>'; })) + '<p class="pcNote">1 t = 10 kN.</p></section>');
    var an = '<section class="ncSec"><h4>Points à confirmer</h4>' + pts.map(function (p) { return '<div class="ncAn' + (p.bad ? '' : ' conf') + '"><b>' + (p.bad ? 'Bloquant : ' : 'À confirmer : ') + '</b>' + esc(p.tx) + '</div>'; }).join('') + '</section>';
    var json = '<details class="ncJson"><summary>Données transmises au module Poteau</summary><pre>' + esc(JSON.stringify({ format: 'descente-charge', bases: res.bases.map(function (b) { return { element: b.nom, niveau: b.niv, N_ELU_kN: Math.round(b.N_ELU * 100) / 100, N_ELS_kN: Math.round(b.N_ELS * 100) / 100 }; }) }, null, 1)) + '</pre></details>';
    return '<div class="pcNC ncDoc"><h3 class="ncH1">' + esc(constat) + '</h3><p class="ncSub">' + esc([ctx.projet, ctx.batiment, 'Note de calcul indice ' + ind, date].filter(Boolean).join(' · ')) + '</p>' + cart + kp + secs.join('') + an + json + '<div class="ncWarn">' + esc(AVERT) + '</div></div>';
  }
  var API = { noteHtml: noteHtml, points: points, AVERT: AVERT, descenteElement: descenteElement };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.DescenteNote = API;
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this));
/*DESCENTE-NOTE-END*/
