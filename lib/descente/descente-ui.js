/*DESCENTE-UI-BEGIN*/
/* Descente de charge : page plein écran (commandes à gauche, schémas au centre, sections repliables à droite ; téléphone et tablette : une colonne, barre de commandes en bas).
   Chargé à la demande par le bloc DESCENTE de index.html. Point d'entrée unique : DescenteUi.ouvrir(). Tout le calcul est déterministe (descente-calc.js) ; l'IA ne fait que proposer des usages et des charges, à valider. */
(function () {
  'use strict';
  var G = window, DC = G.DescenteCalc, DD = G.DescenteDessin, DN = G.DescenteNote;
  var esc = DC.esc, fr = DC.fr;
  var T = function (s) { try { return G.dimT ? G.dimT(s) : s; } catch (e) { return s; } };
  function ST() { try { return (typeof state !== 'undefined' && state) ? state : G.state; } catch (e) { return G.state; } }
  function alertM(m) { try { G.miniAlert(m); } catch (e) { alert(m); } }
  function toast(m) { try { G.clipToast(m); } catch (e) { } }
  function arr(a) { return Array.isArray(a) ? a : []; }
  var U = null, ROOT = null, RAF = 0;

  /* ---------- icônes (sans cadre ni fond) ---------- */
  var IC = {
    calc: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 11h2M12 11h2M8 15h2M12 15h2"/>',
    src: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    ok: '<path d="M5 12l5 5 9-10"/>', note: '<path d="M7 3h8l4 4v14H7z"/><path d="M15 3v4h4M10 12h6M10 16h6"/>', pdf: '<path d="M7 3h8l4 4v14H7z"/><path d="M15 3v4h4"/><path d="M9 17v-4h2a1.2 1.2 0 0 1 0 2.4H9"/>',
    pot: '<rect x="9" y="3" width="6" height="18"/><path d="M5 21h14M5 3h14"/>', prn: '<path d="M7 9V3h10v6M7 17H4v-7h16v7h-3"/><rect x="7" y="14" width="10" height="7"/>',
    ex: '<path d="M7 9l5-5 5 5M7 15l5 5 5-5"/>', co: '<path d="M7 5l5 5 5-5M7 19l5-5 5 5"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', back: '<path d="M15 5l-7 7 7 7"/>', more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', arw: '<path d="M9 6l6 6-6 6"/>', plan: '<path d="M3 3h18v18H3zM3 12h18M12 3v18"/>', coupe: '<path d="M4 20V4M4 8h16M4 14h16M12 8v12"/>', arbre: '<rect x="3" y="9" width="6" height="6" rx="1"/><rect x="15" y="4" width="6" height="5" rx="1"/><rect x="15" y="15" width="6" height="5" rx="1"/><path d="M9 12h3M12 6.5h3M12 17.5h3M12 6.5v11"/>',
    ia: '<path d="M12 3l1.8 4.7L18.5 9.5 13.8 11.3 12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8z"/>', undo: '<path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 0 12h-3" transform="translate(0 -6)"/>'
  };
  function ic(k, sz) { return '<svg class="dsIc" width="' + (sz || 20) + '" height="' + (sz || 20) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (IC[k] || '') + '</svg>'; }

  /* ---------- styles ---------- */
  var CSS = ':root{--ds-rail:196px;--ds-form:430px}' +
    '.dsPage{position:fixed;inset:0;z-index:9500;display:grid;grid-template-columns:var(--ds-rail) minmax(0,1fr) minmax(340px,var(--ds-form));grid-template-rows:38px minmax(0,1fr);background:var(--panel,#fff);color:var(--ink,#16232B);font:var(--dn-fs,14px)/var(--dn-lh,1.4) var(--font-ui,system-ui,sans-serif);box-sizing:border-box}.dsPage *{box-sizing:border-box}.dsIc{flex:0 0 auto}' +
    '.dsTop{grid-column:1/4;display:flex;align-items:center;gap:12px;padding:0 10px;border-bottom:1px solid var(--dn-line,rgba(128,128,128,.35));min-width:0}.dsTop .dsBack{width:auto;min-width:28px}.dsTop h1{margin:0;font:700 14px/1.2 var(--font-titre,system-ui,sans-serif);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.dsTop .dsSub{opacity:.7;font-size:var(--dn-fs-sm,12px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.dsTop .dsGr{flex:1}' +
    '.dsRail{grid-row:2;grid-column:1;display:flex;flex-direction:column;gap:2px;padding:8px 8px;border-right:1px solid var(--dn-line,rgba(128,128,128,.35));overflow:auto}' +
    '.dsBtn{display:flex;align-items:center;gap:8px;width:100%;min-height:28px;padding:0 6px;border:0;border-radius:4px;background:transparent;color:inherit;font:500 var(--dn-fs,14px)/1.2 var(--font-ui,system-ui,sans-serif);text-align:start;cursor:pointer;box-shadow:none}.dsBtn:hover{background:var(--dn-hover,rgba(128,128,128,.12))}.dsBtn:focus-visible,.dsSecH:focus-visible,.dsTab:focus-visible{outline:2px solid var(--ds-accent,#FFC400);outline-offset:1px}.dsBtn[disabled]{opacity:.4;cursor:default}.dsBtn.p{font-weight:700}.dsBtn.on{box-shadow:inset 0 -2px 0 var(--ds-accent,#FFC400)}.dsBtn .dsN{margin-inline-start:auto;font-size:var(--dn-fs-sm,12px);opacity:.7}.dsBtn svg{flex:0 0 auto}.dsSp{height:8px}' +
    '.dsMid{grid-row:2;grid-column:2;display:flex;flex-direction:column;min-width:0;min-height:0}.dsBar{display:flex;align-items:center;flex-wrap:wrap;gap:4px 10px;padding:4px 8px;border-bottom:1px solid var(--dn-line,rgba(128,128,128,.35))}.dsTab{display:inline-flex;align-items:center;gap:6px;min-height:28px;padding:0 6px;border:0;border-radius:4px;background:transparent;color:inherit;font:500 var(--dn-fs,14px)/1 var(--font-ui,system-ui,sans-serif);cursor:pointer}.dsTab.on{box-shadow:inset 0 -2px 0 var(--ds-accent,#FFC400);font-weight:700}.dsSel{min-height:28px;max-width:280px;border:0;border-bottom:1px solid var(--dn-line,rgba(128,128,128,.5));background:transparent;color:inherit;font:inherit;padding:0 2px}' +
    '.dsCv,.dsCv *{-webkit-user-select:none;user-select:none}.dsCv{position:relative;flex:1;min-height:240px;overflow:hidden;touch-action:none;cursor:grab}.dsCv.pan{cursor:grabbing}.dsCv>svg{position:absolute;inset:0;width:100%;height:100%}.dsCv .dsVide{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:20px;text-align:center;opacity:.85}.dsCv .dsZm{position:absolute;right:6px;bottom:6px;display:flex;flex-direction:column;gap:0}.dsCv .dsZm button{width:32px;height:32px;padding:0;flex:none;border:0;background:transparent;color:inherit;cursor:pointer;display:flex;align-items:center;justify-content:center;border-radius:4px}.dsCv .dsZm button:hover{background:var(--dn-hover,rgba(128,128,128,.14))}' +
    '.dsLeg{display:flex;flex-wrap:wrap;gap:4px 14px;padding:4px 10px;font-size:var(--dn-fs-sm,12px);border-top:1px solid var(--dn-line,rgba(128,128,128,.35));max-height:64px;overflow:auto}.dsLeg i{display:inline-block;width:14px;height:8px;margin-inline-end:5px;vertical-align:middle;border-radius:1px}' +
    '.dsSide{grid-row:2;grid-column:3;overflow:auto;padding:0 8px 24px 10px;border-left:1px solid var(--dn-line,rgba(128,128,128,.35));min-width:0}.dsSec{border-top:1px solid var(--dn-line,rgba(128,128,128,.3))}.dsSec:first-child{border-top:0}' +
    '.dsSecH{display:flex;align-items:center;gap:4px;width:100%;min-height:30px;padding:0 2px;border:0;background:transparent;color:inherit;font:700 var(--dn-fs,14px)/1.2 var(--font-titre,system-ui,sans-serif);text-align:start;cursor:pointer}.dsSecH svg{transition:transform .12s;flex:0 0 auto}.dsSecH[aria-expanded="true"] svg{transform:rotate(90deg)}.dsSecH.ko{color:var(--ds-danger,#B4432D)}.dsSecH .dsBadge{margin-inline-start:auto;font-weight:500;font-size:var(--dn-fs-sm,12px);opacity:.75}.dsSecB{padding:2px 0 10px 24px}.dsSecB[hidden]{display:none}' +
    '.dsSide p,.dsSide li{margin:2px 0}.dsNote{font-size:var(--dn-fs-sm,12px);opacity:.78}.dsKo{color:var(--ds-danger,#B4432D)}.dsOkT{color:var(--ds-ok,#2f7d4f)}.dsTag{display:inline-block;padding:0 6px;border-radius:9px;font-size:var(--dn-fs-sm,12px);border:1px solid var(--dn-line,rgba(128,128,128,.5));white-space:nowrap}.dsTag.on{border-color:var(--ds-accent,#FFC400);box-shadow:inset 0 0 0 1px var(--ds-accent,#FFC400)}' +
    '.dsRow{display:flex;align-items:center;flex-wrap:wrap;gap:4px 8px;margin:2px 0;min-height:26px}.dsRow label{flex:1 1 150px;min-width:0}.dsIn{width:92px;min-height:26px;border:0;border-bottom:1px solid var(--dn-line,rgba(128,128,128,.55));background:transparent;color:inherit;font:inherit;padding:0 2px;text-align:right}.dsIn.t{width:100%;text-align:start}.dsIn.dsInS{width:44px}select.dsIn{width:auto;max-width:100%;text-align:start}.dsU{font-size:var(--dn-fs-sm,12px);opacity:.7}' +
    '.dsTb{width:100%;border-collapse:collapse;font-size:var(--dn-fs-sm,12px);table-layout:auto}.dsTb th{background:none!important;color:inherit!important;font-weight:700;text-transform:none;letter-spacing:0}.dsTb td:first-child,.dsTb th:first-child{min-width:64px}.dsTb th,.dsTb td{border-left:0!important;border-right:0!important;border-top:0!important;padding:2px 4px;border-bottom:1px solid var(--dn-line,rgba(128,128,128,.28));text-align:start;vertical-align:top;overflow-wrap:anywhere}.dsTb td.n,.dsTb th.n{text-align:right;white-space:nowrap}.dsTb tr.sel td{box-shadow:inset 0 -2px 0 var(--ds-accent,#FFC400)}.dsTb .ncSub2 td{padding-top:8px}.dsTb .ncTot td{border-top:1px solid var(--dn-line,rgba(128,128,128,.6))}.dsScr{overflow-x:auto;max-width:100%}.dsSide h5{margin:8px 0 2px;font-size:var(--dn-fs,14px)}' +
    '.dsPt{margin:3px 0;padding:2px 0 2px 8px;border-left:3px solid var(--ds-accent,#FFC400)}.dsPt.bad{border-left-color:var(--ds-danger,#B4432D)}' +
    '.dsShOv{position:fixed;inset:0;z-index:9700;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:12px}.dsSh{background:var(--panel,#fff);color:var(--ink,#16232B);border-radius:14px;width:100%;max-width:560px;max-height:92vh;overflow:auto;padding:14px 16px;font:var(--dn-fs,14px)/1.4 var(--font-ui,system-ui,sans-serif)}.dsSh h2{margin:0 0 6px;font:700 17px/1.25 var(--font-titre,system-ui,sans-serif)}.dsSh .dsBtns{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:6px;margin-top:10px}.dsSh .dsBtns .dsBtn{width:auto;min-height:44px;padding:0 14px;border:1px solid var(--dn-line,rgba(128,128,128,.5))}.dsSh .dsBtns .dsBtn.p{background:var(--ds-accent,#FFC400);color:#000;border-color:var(--ds-accent,#FFC400)}.dsChk{display:flex;align-items:center;gap:8px;min-height:36px}.dsChk input{width:18px;height:18px}' +
    '.dsMulti{border:1px solid var(--dn-line,rgba(128,128,128,.5));border-radius:8px;max-height:200px;overflow:auto;padding:2px 8px}.dsBottom{display:none}' +
    '@media (max-width:899px),(pointer:coarse){.dsPage{display:block;overflow:auto;padding-bottom:84px;-webkit-overflow-scrolling:touch}.dsTop{position:sticky;top:0;z-index:5;background:var(--panel,#fff);min-height:48px;padding:0 8px;padding-top:env(safe-area-inset-top)}.dsTop .dsSub{display:none}.dsRail{display:none}.dsMid{height:62vh;min-height:360px;border-bottom:1px solid var(--dn-line,rgba(128,128,128,.35))}.dsSide{overflow:visible;border-left:0;padding:0 14px 20px}' +
    '.dsPage{scroll-padding-bottom:96px;scroll-padding-top:56px}.dsTop .dsBack{min-width:44px}.dsBtn,.dsTab{min-height:44px;min-width:44px}.dsSel{min-height:44px;font-size:16px;max-width:60vw}.dsSecH{min-height:48px;font-size:15px}.dsIn{min-height:44px;font-size:16px;width:110px}select.dsIn{max-width:100%}.dsRow label{flex-basis:100%}.dsCv .dsZm button{width:44px;height:44px}.dsTb{font-size:13px}.dsSecB{padding-left:6px}' +
    '.dsBottom{display:flex;position:fixed;left:0;right:0;bottom:0;z-index:9600;gap:4px;padding:6px 8px;padding-bottom:calc(6px + env(safe-area-inset-bottom));background:var(--panel,#fff);border-top:1px solid var(--dn-line,rgba(128,128,128,.4))}.dsBottom .dsBtn{flex:1 1 0;flex-direction:column;justify-content:center;gap:2px;font-size:12px;text-align:center;padding:2px 4px;min-width:0}.dsBottom .dsBtn span{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}}' +
    '@media (min-width:900px) and (max-width:1199px) and (pointer:fine){:root{--ds-rail:176px;--ds-form:360px}}' +
    'html[data-theme="sombre"] .dsPage,html[data-theme="sombre"] .dsSh{background:#0b0b0b;color:#F5D86B}html[data-theme="sombre"] .dsTop,html[data-theme="sombre"] .dsBottom{background:#0b0b0b}html[data-theme="sombre"] .dsSvg{color:#F5D86B}' + DD.CSS;
  function css() { if (document.getElementById('dsCss')) return; var s = document.createElement('style'); s.id = 'dsCss'; s.textContent = CSS; document.head.appendChild(s); }

  /* ---------- données du projet ---------- */
  function records() { var st = ST(); if (!Array.isArray(st.descentes)) st.descentes = []; return st.descentes; }
  function sauver() { try { G.persist(); } catch (e) { } }
  function pieces(S) { var st = ST(), out = []; arr(st.zonesChantier).forEach(function (z) { var v = z.polyVec || (z.poly && z.poly.vec); if (!v || !v.pts || v.pts.length < 3) return; out.push({ niv: z.niveau, nom: z.nom, pts: v.pts }); }); return out; }
  function sources() {
    var st = ST(), imps = DC.importsMaquette(st), plans = arr(st.plans).filter(function (p) { return p && p.vec && (arr(p.vec.murs).length || arr(p.vec.pieces).length || arr(p.vec.poteaux).length); });
    return { maquettes: imps, plans: plans.map(function (p) { return { id: p.id, nom: p.nom, niveau: p.niveau || '' }; }) };
  }
  function nouveau(src) {
    var D = { id: 'DSC-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), nom: '', source: src, niveaux: [], valid: {}, usages: {}, usageNiveau: {}, usageDalle: {}, elements: {}, alphaSaisi: {}, indice: 0, date: new Date().toISOString().slice(0, 10) };
    return D;
  }
  function lireStructure() {
    var st = ST(), D = U.D, S;
    if (D.source.type === 'document') S = DC.lireDocument(st, { planIds: D.source.ids || null }); else S = DC.lireMaquette(st, { importId: D.source.id === 'tout' ? null : D.source.id, niveaux: D.niveaux.length ? D.niveaux : null });
    U.S = S; U.res = null; U.calcule = false; U.prop = DC.usagesProposes(S, pieces(S));
    if (!D.nom) { var b = arr(st.batiments)[0]; D.nom = (b && b.nom) || (D.source.type === 'document' ? 'Plan' : 'Bâtiment'); }
    return S;
  }
  function config() {
    var D = U.D, ud = {}; Object.keys(U.prop || {}).forEach(function (k) { ud[k] = U.prop[k].usage; }); Object.keys(D.usageDalle || {}).forEach(function (k) { ud[k] = D.usageDalle[k]; });
    if (U.S) U.S.elements.forEach(function (e) { if (e.type === 'dalle' && D.usageNiveau && D.usageNiveau[e.niv] && !(D.usageDalle && D.usageDalle[e.id])) delete ud[e.id]; });
    return { usages: D.usages, usageNiveau: D.usageNiveau, usageDalle: ud, elements: D.elements };
  }
  function calculer() {
    if (!U.S) return; var t0 = Date.now();
    try { U.res = DC.calculer(U.S, U.D, config()); U.ms = Date.now() - t0; } catch (e) { U.res = null; alertM('Le calcul n’a pas pu aboutir : ' + (e && e.message) + '. Aucune donnée n’a été modifiée.'); return false; }
    var js = U.res.niveauxRes.map(function (n) { return n.j; }); if (U.j == null || js.indexOf(U.j) < 0) { U.j = null; U.res.niveauxRes.forEach(function (n) { if (U.j == null && (n.panneaux.length || U.res.elements.some(function (e) { return e.j === n.j; }))) U.j = n.j; }); if (U.j == null && js.length) U.j = js[0]; }
    if (!U.sel || !U.res.elements.some(function (e) { return e.id === U.sel; })) U.sel = U.res.tetes[0] || (U.res.elements[0] && U.res.elements[0].id) || null;
    return true;
  }

  /* ---------- validation (fenêtre commune « J'accepte / Je modifie / Je décris ma méthode ») ---------- */
  function paramRows(keys) { var P = DC.paramsFusion(U.D); return keys.map(function (k) { var p = DC.PARAMS.filter(function (x) { return x.k === k; })[0]; if (p) { var v = P[k]; return [p.lbl, (v == null ? 'selon l’usage' : (p.unit && p.unit.indexOf('0 =') === 0 ? (v ? 'oui' : 'non') : fr(v, 2).replace(/,00$/, '') + (p.unit ? ' ' + p.unit : '')))]; } var c = DC.CHOIX[k], o = c && c.opts.filter(function (x) { return x[0] === P[k]; })[0]; return [c ? c.aide : k, o ? o[1] : P[k]]; }); }
  function ch(k) { var p = DC.PARAMS.filter(function (x) { return x.k === k; })[0]; return { k: k, nom: p.lbl, unit: p.unit, min: p.min, max: p.max, always: true, ph: function () { return p.def == null ? '' : String(p.def).replace('.', ','); } }; }
  function sel(k) { var c = DC.CHOIX[k]; return { k: k, nom: c.aide, opts: c.opts, get: function (dp) { return dp[k] == null ? c.def : dp[k]; }, def: function () { return c.def; } }; }
  var SPECS = [
    { id: 'ds_structure', titre: 'Éléments porteurs lus : dimensions, position et rôle porteur', supposes: 'Que les poteaux, voiles, poutres et dalles lus dans la maquette ou le plan sont bien porteurs, à leur place et à leurs dimensions ; les dimensions absentes sont remplacées par des valeurs supposées signalées.', ignore: 'Les éléments non lus (ceux que la maquette ou le plan ne montrent pas), les murs de maçonnerie porteurs non repérés, les planchers préfabriqués ou à nervures traités comme des dalles pleines.', ne: 'Plancher à hourdis, nervures, éléments métalliques ou bois, maquette incomplète, plan sans éléments structurels.', valeurs: function () { var S = U.S || { comptes: {} }; return [['Poteaux', String(S.comptes.poteau || 0)], ['Voiles', String(S.comptes.voile || 0)], ['Poutres', String(S.comptes.poutre || 0)], ['Dalles', String(S.comptes.dalle || 0)]]; }, mod: 'sec:structure' },
    { id: 'ds_zones', titre: 'Zones d’influence des dalles (lignes à mi-portée et à 45°)', supposes: 'Chaque dalle porte sur ses appuis par zones géométriques : lignes à mi-portée entre deux appuis parallèles, lignes à 45° entre deux appuis perpendiculaires ; au-delà du rapport indiqué, la dalle porte dans un seul sens.', ignore: 'La rigidité réelle des appuis, la fissuration, les trémies, les charges concentrées et le report des charges par nervures.', ne: 'Dalles très irrégulières, dalles avec grandes trémies, planchers sans appuis linéaires, appuis plus souples que la dalle.', valeurs: function () { return paramRows(['seuilUnSens', 'tolAppui', 'tolAlign']); }, champs: [ch('seuilUnSens'), ch('tolAppui'), ch('tolAlign')] },
    { id: 'ds_charges', titre: 'Charges permanentes et d’exploitation proposées par usage', supposes: 'Que l’usage proposé pour chaque local est le bon ; les finitions, cloisons et charges d’exploitation viennent de la table d’usages (modifiable) ; la toiture prend le plus grand de l’entretien et de la neige.', ignore: 'Les charges concentrées (équipements lourds, cuves), les charges de façade non modélisées, le vent, la neige accumulée et les surcharges de chantier.', ne: 'Locaux à usage mixte, stockage lourd, équipements techniques, terrasses accessibles ou végétalisées.', valeurs: function () { var T0 = DC.usagesTable(U.D.usages); return Object.keys(T0).map(function (k) { var u = T0[k]; return [u.nom, 'finitions ' + fr(u.gFin, 2) + ' · cloisons ' + fr(u.gCloison, 2) + ' · exploitation ' + fr(DC.qEff(u), 2) + ' kN/m²']; }); }, mod: 'sec:charges' },
    { id: 'ds_convention', titre: 'Position des planchers par rapport aux poteaux', supposes: 'Dit sur quels poteaux repose le plancher d’un niveau : en pied de niveau, il repose sur les poteaux du niveau en dessous ; en haut de niveau, sur ceux du même niveau.', ignore: 'Les planchers décalés (demi-niveaux) et les poteaux interrompus en cours de hauteur.', ne: 'Maquette sans altitude fiable des dalles, niveaux décalés.', valeurs: function () { return paramRows(['conventionPlancher', 'conventionDefaut']); }, selects: [sel('conventionPlancher'), sel('conventionDefaut')] },
    { id: 'ds_degress', titre: 'Dégressivité des charges d’exploitation', supposes: 'Les charges d’exploitation cumulées sur un poteau sont réduites selon le nombre de niveaux chargés (loi choisie) ; la charge de toiture n’est pas réduite.', ignore: 'Les usages très différents d’un niveau à l’autre et les charges d’exploitation très variables (stockage).', ne: 'Poteaux portant moins de trois niveaux (pas de réduction), usages de stockage (ψ0 élevé).', valeurs: function () { return paramRows(['degMode', 'psi0', 'seuilBael', 'toitureHors']); }, selects: [sel('degMode')], champs: [ch('psi0'), ch('seuilBael')] },
    { id: 'ds_continuite', titre: 'Majoration de continuité des poutres', supposes: 'La réaction des appuis intermédiaires d’une poutre continue est majorée (valeurs indiquées) ; la majoration n’est pas retirée des autres appuis : sens de la sécurité.', ignore: 'Le calcul élastique de la poutre continue, la rigidité des poteaux et les travées inégales.', ne: 'Poutres à travées très inégales, porte-à-faux, poutres très flexibles.', valeurs: function () { return paramRows(['continuite', 'kInter2', 'kInterN']); }, champs: [ch('continuite'), ch('kInter2'), ch('kInterN')] }
  ];
  function specDe(id) { return SPECS.filter(function (s) { return s.id === id; })[0]; }
  function enAttente() { return SPECS.filter(function (s) { return !(U.D.valid && U.D.valid[s.id]); }); }
  function valider(id) {
    var sp = specDe(id); if (!sp || !G.dimValidateWindow) { alertM('La fenêtre de validation n’est pas disponible.'); return; }
    var spec = Object.assign({ pfx: 'ds', warn: true }, sp); var ctx = { dp: U.D, pfx: 'ds', id: U.D.id, onAccept: function () { apres(); }, onModifie: sp.mod ? function () { if (sp.mod.indexOf('sec:') === 0) { U.open[sp.mod.slice(4)] = true; } apres(); } : null };
    spec.apply = function () { apres(); };
    G.dimValidateWindow(spec, ctx);
  }
  function apres() { sauver(); if (U.calcule || U.res) { calculer(); } rendre(); }
  function validerTout() { var p = enAttente(); if (!p.length) { toast('Tout est déjà validé.'); return; } valider(p[0].id); }

  /* ---------- feuilles (fenêtres) ---------- */
  function feuille(html, onClick, onOpen) {
    var ov = document.createElement('div'); ov.className = 'dsShOv'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.innerHTML = '<div class="dsSh">' + html + '</div>';
    ov.addEventListener('mousedown', function (e) { ov._d = (e.target === ov); }); ov.addEventListener('click', function (e) { if (e.target === ov && ov._d) { ov.remove(); return; } var b = e.target.closest('[data-sh]'); if (b) { if (b.dataset.sh === 'x') { ov.remove(); return; } onClick && onClick(b.dataset.sh, b, ov); } });
    ov.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); ov.remove(); } }); document.body.appendChild(ov); if (onOpen) onOpen(ov); var f = ov.querySelector('input,select,button'); if (f) try { f.focus({ preventScroll: true }); } catch (e) { } return ov;
  }
  function btnSh(act, label, p, arg) { return '<button type="button" class="dsBtn' + (p ? ' p' : '') + '" data-sh="' + act + '"' + (arg != null ? ' data-arg="' + esc(arg) + '"' : '') + '>' + esc(T(label)) + '</button>'; }
  function feuilleSource() {
    var S0 = sources(), D = U.D, h = '<h2>' + esc(T('Choisir la source')) + '</h2><p class="dsNote">' + esc(T('Une maquette importée ou un document traité : la structure en est lue, puis validée par vous.')) + '</p>';
    var cur = D.source || {}, nivs = {}; arr(ST().tasks).forEach(function (t) { if (t.ifc && t.ifcGuid && (cur.type !== 'maquette' || cur.id === 'tout' || t.ifcImport === cur.id) && t.niveau) nivs[t.niveau] = 1; });
    h += '<h5>' + esc(T('Maquette')) + '</h5>';
    if (!S0.maquettes.length) h += '<p class="dsNote">' + esc(T('Aucune maquette importée dans ce projet.')) + '</p><div class="dsBtns">' + btnSh('lire-maq', 'Lire une maquette') + '</div>';
    else h += '<label class="dsChk"><input type="radio" name="dsSrc" value="m:tout"' + (cur.type === 'maquette' && cur.id === 'tout' ? ' checked' : '') + '> ' + esc(T('Toutes les maquettes importées')) + '</label>' + S0.maquettes.map(function (m) { return '<label class="dsChk"><input type="radio" name="dsSrc" value="m:' + esc(m.id) + '"' + (cur.type === 'maquette' && cur.id === m.id ? ' checked' : '') + '> ' + esc(m.nom + (m.indice != null ? ' (indice ' + m.indice + ')' : '')) + '</label>'; }).join('');
    h += '<h5>' + esc(T('Document (plan traité)')) + '</h5>';
    if (!S0.plans.length) h += '<p class="dsNote">' + esc(T('Aucun plan traité (plan vectoriel) dans ce projet.')) + '</p>';
    else h += S0.plans.map(function (p) { return '<label class="dsChk"><input type="radio" name="dsSrc" value="d:' + esc(p.id) + '"' + (cur.type === 'document' && (cur.ids || []).indexOf(p.id) >= 0 ? ' checked' : '') + '> ' + esc(p.nom + (p.niveau ? ' · ' + p.niveau : '')) + '</label>'; }).join('') + '<label class="dsChk"><input type="radio" name="dsSrc" value="d:tout"' + (cur.type === 'document' && !(cur.ids || []).length ? ' checked' : '') + '> ' + esc(T('Tous les plans traités')) + '</label>';
    h += '<h5>' + esc(T('Niveaux concernés')) + '</h5><div class="dsMulti" id="dsNivs"><p class="dsNote">' + esc(T('Choisissez d’abord la source : tous les niveaux sont pris par défaut.')) + '</p></div>';
    h += '<div class="dsBtns">' + btnSh('x', 'Annuler') + btnSh('go', 'Lire la structure', true) + '</div>';
    return feuille(h, function (a, b, ov) {
      if (a === 'lire-maq') { ov.remove(); fermer(); try { G.ifcOuvrir(); } catch (e) { } return; }
      if (a === 'go') {
        var r = ov.querySelector('input[name=dsSrc]:checked'); if (!r) { alertM(T('Choisissez une maquette ou un document.')); return; }
        var v = r.value, src = v.charAt(0) === 'm' ? { type: 'maquette', id: v.slice(2) } : { type: 'document', ids: v.slice(2) === 'tout' ? [] : [v.slice(2)], id: v.slice(2) };
        var ns = [].slice.call(ov.querySelectorAll('#dsNivs input:checked')).map(function (i) { return i.value; }), tous = ov.querySelectorAll('#dsNivs input').length;
        var D2 = (U.D && U.D.source && U.D.source.type === src.type && U.D.source.id === src.id) ? U.D : nouveau(src); D2.source = src; D2.niveaux = (ns.length === tous) ? [] : ns; U.D = D2; var S = lireStructure();
        if (!S.elements.length) { alertM(T('Aucun élément porteur n’a été trouvé dans cette source : choisissez une autre maquette ou un autre plan.')); }
        var ex = records().filter(function (x) { return x.id === D2.id; })[0]; if (!ex) records().push(D2); sauver(); calculer(); ov.remove(); rendre(); return;
      }
    }, function (ov) {
      function majNivs() { var r = ov.querySelector('input[name=dsSrc]:checked'), box = ov.querySelector('#dsNivs'); if (!r) return; var v = r.value, noms = {}, st = ST(); if (v.charAt(0) === 'm') arr(st.tasks).forEach(function (t) { if (t.ifc && t.ifcGuid && t.niveau && (v === 'm:tout' || t.ifcImport === v.slice(2))) noms[t.niveau] = 1; }); else arr(st.plans).forEach(function (p) { if (p.vec && (v === 'd:tout' || p.id === v.slice(2))) noms[p.niveau || p.nom] = 1; });
        var l = Object.keys(noms), sel0 = (U.D && U.D.niveaux) || []; box.innerHTML = l.length ? l.map(function (n) { return '<label class="dsChk"><input type="checkbox" value="' + esc(n) + '"' + (!sel0.length || sel0.indexOf(n) >= 0 ? ' checked' : '') + '> ' + esc(n) + '</label>'; }).join('') : '<p class="dsNote">' + esc(T('Aucun niveau trouvé.')) + '</p>'; }
      ov.addEventListener('change', function (e) { if (e.target.name === 'dsSrc') majNivs(); }); majNivs();
    });
  }
  function feuilleElement(id) {
    var e = U.S.elements.filter(function (x) { return x.id === id; })[0]; if (!e) return; var o = U.D.elements[id] || {};
    var f = [], def = function (k, lbl, unit) { var v = o[k] != null ? o[k] : e[k]; f.push('<div class="dsRow"><label for="dsE_' + k + '">' + esc(T(lbl)) + '</label><input class="dsIn" id="dsE_' + k + '" data-k="' + k + '" inputmode="decimal" value="' + (v == null ? '' : String(v).replace('.', ',')) + '"><span class="dsU">' + unit + '</span></div>'); };
    if (e.type === 'poteau') { def('b', 'Largeur b', 'm'); def('h', 'Hauteur h', 'm'); def('H', 'Hauteur du poteau', 'm'); } else if (e.type === 'voile') { def('e', 'Épaisseur', 'm'); def('H', 'Hauteur', 'm'); } else if (e.type === 'poutre') { def('bw', 'Largeur', 'm'); def('hh', 'Hauteur', 'm'); } else if (e.type === 'dalle') { def('e', 'Épaisseur', 'm'); } else if (e.type === 'murNP') { def('e', 'Épaisseur', 'm'); def('H', 'Hauteur', 'm'); }
    var h = '<h2>' + esc(e.nom) + '</h2><p class="dsNote">' + esc(e.origine || '') + (e.estime && e.estime.length ? ' · ' + esc(T('estimé')) + ' : ' + esc(e.estime.join(', ')) : '') + '</p>' + f.join('') + '<label class="dsChk"><input type="checkbox" id="dsE_x"' + (o.exclu ? ' checked' : '') + '> ' + esc(T('Exclure du calcul')) + '</label><div class="dsBtns">' + btnSh('rest', 'Rétablir') + btnSh('x', 'Annuler') + btnSh('ok', 'Enregistrer', true) + '</div>';
    feuille(h, function (a, b, ov) {
      if (a === 'rest') { delete U.D.elements[id]; ov.remove(); apres(); return; }
      if (a === 'ok') { var n = {}, ko = false; [].slice.call(ov.querySelectorAll('input[data-k]')).forEach(function (i) { var raw = i.value.trim().replace(',', '.'); if (raw === '') return; var v = Number(raw); if (!isFinite(v) || v <= 0 || v > 100) { ko = true; return; } if (v !== e[i.dataset.k]) n[i.dataset.k] = v; }); if (ko) { alertM(T('Une valeur n’est pas valide : un nombre positif en mètres est attendu.')); return; } if (ov.querySelector('#dsE_x').checked) n.exclu = true; if (Object.keys(n).length) U.D.elements[id] = n; else delete U.D.elements[id]; ov.remove(); apres(); }
    });
  }
  function feuillePlus() {
    var items = [['src', 'Source', 'src'], ['ok', 'Valider (' + enAttente().length + ')', 'valid'], ['pdf', 'Exporter en PDF', 'pdf'], ['pot', 'Reporter dans Poteau', 'pot'], ['prn', 'Imprimer le schéma', 'prn'], [tout() ? 'co' : 'ex', tout() ? 'Tout replier' : 'Tout déplier', 'tout']];
    feuille('<h2>' + esc(T('Commandes')) + '</h2>' + items.map(function (i) { return '<button type="button" class="dsBtn" data-sh="' + i[2] + '" style="min-height:48px">' + ic(i[0], 22) + '<span>' + esc(T(i[1])) + '</span></button>'; }).join('') + '<div class="dsBtns">' + btnSh('x', 'Fermer') + '</div>', function (a, b, ov) { ov.remove(); cmd(a); });
  }

  /* ---------- commandes ---------- */
  function noteCtx() {
    var D = U.D, st = ST(), b = arr(st.batiments)[0], lib = {}; SPECS.forEach(function (s) { lib[s.id] = s.titre; }); var T0 = DC.usagesTable(D.usages), us = {}; Object.keys(D.usages || {}).forEach(function (k) { us[k] = true; });
    var svgs = {}; U.res.niveauxRes.forEach(function (n) { if (n.panneaux.length) { var d = DD.planNiveau(U.res, n.j, { W: 780, H: 460, valeurs: true }); svgs[n.j] = DD.autonome(d.svg); } });
    var proj = ''; try { proj = (G.PILOTAGE_PROJET && G.PILOTAGE_PROJET.nom) || (st.projet && st.projet.nom) || ''; } catch (e) { }
    return { res: U.res, struct: U.S, nom: D.nom, projet: proj, batiment: b ? b.nom : '', indice: D.indice || 0, date: new Date().toLocaleDateString('fr-FR'), valid: D.valid, saisis: DC.paramsSaisis(D), usagesSaisis: us, svgs: svgs, libValid: lib, sourceNom: sourceNom() };
  }
  function sourceNom() { var D = U.D, S0 = sources(); if (D.source.type === 'maquette') { var m = S0.maquettes.filter(function (x) { return x.id === D.source.id; })[0]; return m ? m.nom : 'toutes les maquettes'; } return (D.source.ids || []).length ? S0.plans.filter(function (p) { return (D.source.ids || []).indexOf(p.id) >= 0; }).map(function (p) { return p.nom; }).join(', ') : 'tous les plans traités'; }
  function signature() { var s = JSON.stringify([U.res.elements.map(function (e) { return [e.id, Math.round(e.pied.ELU * 100)]; }), DC.paramsSaisis(U.D), U.D.usages, U.D.valid && Object.keys(U.D.valid)]), h = 5381, i; for (i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return String(h); }
  function creerNote() {
    if (!U.res) { alertM(T('Lancez d’abord le calcul.')); return null; }
    var L = typeof G.pjDocsList === 'function' ? G.pjDocsList() : null; if (!L) { alertM(T('Les documents du projet ne sont pas disponibles.')); return null; }
    var D = U.D, sig = signature(), doc = L.filter(function (d) { return d.descenteId === D.id && d.docType === 'Note de calcul'; })[0];
    if (!doc) { doc = { id: (typeof G.uid === 'function' ? G.uid('D') : 'D-' + Date.now().toString(36)), docType: 'Note de calcul', nature: 'technique', ouvrageTaskId: null, discipline: 'Gros œuvre / Structure', niveau: '', numero: '', indice: '0', format: '', etat: 'emis', fichier: '', taille: 0, descenteId: D.id }; L.unshift(doc); D.indice = 0; }
    else if (doc.calcSig && doc.calcSig !== sig) { D.indice = (D.indice || 0) + 1; }
    doc.calcSig = sig; doc.indice = String(D.indice || 0); doc.nom = 'Note de calcul Descente de charge ' + D.nom; doc.ouvrage = 'Descente de charge ' + D.nom; doc.etat = 'emis'; doc.date = new Date().toISOString().slice(0, 10); doc.module = 'descente';
    doc.contenuHtml = DN.noteHtml(noteCtx()); D.docId = doc.id; sauver(); return doc;
  }
  function tout() { var l = Object.keys(U.open).filter(function (k) { return U.open[k]; }); return l.length >= 6; }
  function cmd(a) {
    if (a === 'calc') { if (!U.S) { feuilleSource(); return; } var ok = calculer(); if (ok) { U.calcule = true; U.open.resultat = true; rendre(); toast(T('Calcul terminé : ') + U.res.elements.length + ' ' + T('élément(s) descendus.')); } return; }
    if (a === 'src') { feuilleSource(); return; }
    if (a === 'valid') { validerTout(); return; }
    if (a === 'note') { var d = creerNote(); if (d) { rendre(); try { G.pjOpenDocContenu(d.id); } catch (e) { alertM(T('La note est enregistrée dans les documents du projet.')); } } return; }
    if (a === 'pdf') { var d2 = creerNote(); if (!d2) return; if (typeof G.ncExportPdf !== 'function') { alertM(T('L’export PDF n’est pas disponible.')); return; } toast(T('Création du PDF…')); G.ncExportPdf(d2, 'a4').then(function (r) { toast(T('PDF enregistré : ') + r.fn); }).catch(function (e) { alertM(T('Le PDF n’a pas pu être créé : ') + (e && e.message)); }); rendre(); return; }
    if (a === 'pot') { feuillePoteau(); return; }
    if (a === 'prn') { imprimer(); return; }
    if (a === 'tout') { var o = !tout(); ['source', 'structure', 'charges', 'avance', 'resultat', 'arbre', 'points', 'note'].forEach(function (k) { U.open[k] = o; }); rendre(); return; }
    if (a === 'plus') { feuillePlus(); return; }
    if (a === 'fermer') { fermer(); return; }
  }
  function imprimer() {
    var svg = U.cvSvg; if (!svg) { toast(T('Rien à imprimer.')); return; } var ifr = document.createElement('iframe'); ifr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'; document.body.appendChild(ifr); var d = ifr.contentWindow.document;
    d.open(); d.write('<!doctype html><meta charset="utf-8"><title>Descente de charge</title><style>body{margin:12mm;font-family:system-ui,sans-serif;color:#000}.dsSvg{color:#000;max-width:100%;height:auto}' + DD.CSS.replace(/var\(--panel,#fff\)/g, '#fff').replace(/var\(--ds-accent,#FFC400\)/g, '#d99a00') + '@page{size:A4 landscape;margin:10mm}</style><h3>Descente de charge ' + esc(U.D.nom) + ' — ' + esc(U.titreVue || '') + '</h3>' + svg); d.close();
    setTimeout(function () { try { ifr.contentWindow.focus(); ifr.contentWindow.print(); } catch (e) { alertM(T('L’impression n’est pas disponible ici.')); } setTimeout(function () { ifr.remove(); }, 4000); }, 300);
  }
  function feuillePoteau() {
    if (!U.res || !U.res.elements.length) { alertM(T('Lancez d’abord le calcul.')); return; }
    var st = ST(), ts = arr(st.tasks).filter(function (t) { return t.dimPT; }), L = typeof G.L_typesStructure === 'function' ? G.L_typesStructure() : [], tp = L.filter(function (x) { return x.nom === 'Poteaux & structures verticales'; })[0];
    var els = U.res.elements.filter(function (e) { return e.type === 'poteau' && U.res.bases.some(function (b) { return b.id === e.id; }); });
    if (!els.length) els = U.res.elements.filter(function (e) { return e.type === 'poteau'; });
    if (!els.length) { alertM(T('Aucun poteau à reporter : la descente ne contient que des voiles.')); return; }
    var h = '<h2>' + esc(T('Reporter la charge dans le module Poteau')) + '</h2><p class="dsNote">' + esc(T('N (en kN) de chaque poteau est reporté à la base du poteau, comme dans la descente de charges du module Poteau. Le ferraillage est à relancer ensuite.')) + '</p>';
    h += '<div class="dsScr"><table class="dsTb"><thead><tr><th>' + esc(T('Poteau')) + '</th><th class="n">N ELU (kN)</th><th>' + esc(T('Ouvrage Poteau')) + '</th></tr></thead><tbody>' + els.map(function (e, i) {
      var opt = '<option value="">' + esc(T('Ne pas reporter')) + '</option><option value="new">' + esc(T('Créer un ouvrage Poteau')) + '</option>' + ts.map(function (t) { return '<option value="' + esc(t.id) + '"' + ((t.quoi || '').toLowerCase().indexOf(String(e.nom).replace(/^.*— /, '').toLowerCase()) >= 0 ? ' selected' : '') + '>' + esc((t.quoi || t.id) + (t.niveau ? ' · ' + t.niveau : '')) + '</option>'; }).join('');
      return '<tr><td>' + esc(e.nom) + '<br><span class="dsNote">' + esc(e.nivNom) + '</span></td><td class="n">' + fr(e.pied.ELU, 1) + '</td><td><select class="dsIn" data-i="' + i + '" aria-label="' + esc(e.nom) + '">' + opt + '</select></td></tr>'; }).join('') + '</tbody></table></div>';
    h += '<div class="dsBtns">' + btnSh('x', 'Annuler') + btnSh('ok', 'Reporter', true) + '</div>';
    feuille(h, function (a, b, ov) {
      if (a !== 'ok') return; var n = 0, cre = 0;
      [].slice.call(ov.querySelectorAll('select[data-i]')).forEach(function (s) {
        var e = els[+s.dataset.i], v = s.value; if (!v) return; var t;
        if (v === 'new') { try { t = G.taskBase(G.nextTaskId(), 'Poteau ' + String(e.nom).replace(/^.*— /, ''), e.niv, { typeStructureId: tp ? tp.id : null, descenteIA: true }); st.tasks.unshift(t); cre++; } catch (er) { alertM(T('L’ouvrage Poteau n’a pas pu être créé.')); return; } } else t = arr(st.tasks).filter(function (x) { return x.id === v; })[0];
        if (!t || !G.DIM_DATA || !G.DIM_DATA.dimPT) return; var dp = G.DIM_DATA.dimPT(t); if (!dp) return;
        if (v === 'new') { dp.b_cm = Math.round(e.b * 1000) / 10; dp.h_cm = Math.round(e.h * 1000) / 10; dp.L_m = e.H; dp.nom = t.quoi; }
        dp.N_kN = Math.round(e.pied.ELU * 100) / 100; dp.poidsPropre = 'inclus'; delete dp.dcInfo; delete dp.dcGprim_kN; delete dp.dcDeg; dp.descenteCharge = { element: e.nom, niveau: e.nivNom, N_ELS_kN: Math.round(e.pied.ELS * 100) / 100, date: new Date().toISOString().slice(0, 10), descente: U.D.id }; n++;
      });
      ov.remove(); sauver(); try { G.renderAll(); } catch (er) { } toast(n ? ('✓ N reporté sur ' + n + ' poteau(x)' + (cre ? ' (' + cre + ' créé(s))' : '') + ' — relancer « Dimensionner » dans le module Poteau.') : T('Rien n’a été reporté.'));
    });
  }
  function proposerIA() {
    if (!U.S) { alertM(T('Choisissez d’abord une source.')); return; }
    var loc = function (txt) { U.prop = DC.usagesProposes(U.S, pieces(U.S)); var n = Object.keys(U.prop).length; apres(); toast((txt || '') + n + ' ' + T('usage(s) proposé(s) d’après les noms des pièces ; à valider.')); };
    var cfg = (G.PILOTAGE_CONFIG && G.PILOTAGE_CONFIG.fonctions) || {}, ok = !!cfg.descenteChargeServeur && typeof G.dimIaCall === 'function' && navigator.onLine !== false; if (!ok) { loc(T('L’assistant n’est pas disponible ici : table locale utilisée. ')); return; }
    var corps = { mode: 'descente_charge', niveaux: U.S.niveaux.map(function (n) { return n.id; }), usages: Object.keys(DC.usagesTable()), pieces: pieces(U.S).slice(0, 200).map(function (p) { return { niveau: p.niv, nom: p.nom }; }), manquants: U.S.elements.filter(function (e) { return e.estime && e.estime.length; }).slice(0, 100).map(function (e) { return { id: e.id, type: e.type, niveau: e.niv, champs: e.type === 'poteau' ? ['b', 'h', 'H'] : e.type === 'poutre' ? ['bw', 'hh'] : e.type === 'dalle' ? ['e'] : ['e', 'H'] }; }) };
    toast(T('Demande à l’assistant…'));
    Promise.resolve().then(function () { return G.dimIaCall(corps); }).then(function (x) { var j = x && x.j; if (!x || !x.resp || !x.resp.ok || !j || j.error || !j.data) { loc(T('L’assistant n’a pas répondu : table locale utilisée. ')); return; }
      var ids = DC.usagesTable(), ch = 0; arr(j.data.niveaux).forEach(function (q) { if (q && ids[q.usage] && U.S.niveaux.some(function (n) { return n.id === q.niveau; })) { U.D.usageNiveau[q.niveau] = q.usage; ch++; } }); var ne = 0; U.D.iaProp = U.D.iaProp || {}; arr(j.data.elements).forEach(function (q) { var e = U.S.elements.filter(function (x) { return x.id === q.id; })[0]; if (!e || !e.estime || !e.estime.length || !(q.valeur > 0.03 && q.valeur < 12) || ['b', 'h', 'H', 'e', 'bw', 'hh'].indexOf(q.champ) < 0) return; U.D.elements[q.id] = U.D.elements[q.id] || {}; U.D.elements[q.id][q.champ] = q.valeur; U.D.iaProp[q.id] = true; ne++; }); apres(); toast(ch + ' ' + T('niveau(x) et') + ' ' + ne + ' ' + T('dimension(s) proposé(s) par l’assistant, à valider.')); }).catch(function () { loc(T('L’assistant n’a pas répondu : table locale utilisée. ')); });
  }

  /* ---------- rendu ---------- */
  function secH(key, titre, badge, ko) { var o = !!U.open[key]; return '<button type="button" class="dsSecH' + (ko ? ' ko' : '') + '" data-ds="sec" data-arg="' + key + '" aria-expanded="' + o + '" aria-label="' + esc(T(o ? 'Replier' : 'Déplier') + ' : ' + T(titre)) + '">' + ic('arw', 18) + '<span>' + esc(T(titre)) + '</span>' + (badge ? '<span class="dsBadge">' + badge + '</span>' : '') + '</button>'; }
  function sec(key, titre, badge, ko, body) { return '<section class="dsSec" data-sec="' + key + '">' + secH(key, titre, badge, ko) + '<div class="dsSecB"' + (U.open[key] ? '' : ' hidden') + '>' + (U.open[key] ? body() : '') + '</div></section>'; }
  function tag(on) { return '<span class="dsTag' + (on ? ' on' : '') + '">' + esc(T(on ? 'saisi' : 'par défaut')) + '</span>'; }
  function secSource() { var D = U.D; return '<p>' + (U.S ? '<b>' + esc(D.source.type === 'document' ? T('Document') : T('Maquette')) + '</b> : ' + esc(sourceNom()) : esc(T('Aucune source choisie.'))) + '</p>' + (U.S ? '<p class="dsNote">' + U.S.niveaux.length + ' ' + esc(T('niveau(x)')) + ' · ' + esc(Object.keys(U.S.comptes).map(function (k) { return U.S.comptes[k] + ' ' + k; }).join(', ')) + '</p>' : '') + '<div class="dsRow"><button type="button" class="dsBtn" data-ds="cmd" data-arg="src" style="width:auto">' + ic('src') + '<span>' + esc(T('Choisir la source')) + '</span></button></div>' + (D.source.type === 'document' ? '<p class="dsNote">' + esc(T('Le plan ne montre pas les épaisseurs ni les poutres cachées : tout est une estimation à valider.')) + '</p>' : ''); }
  function dimsTxt(e) { return e.type === 'poteau' ? fr(e.b, 2) + ' × ' + fr(e.h, 2) : e.type === 'poutre' ? fr(e.bw, 2) + ' × ' + fr(e.hh, 2) + ', L ' + fr(e.L, 2) : e.type === 'voile' ? 'e ' + fr(e.e, 2) + ', L ' + fr(e.L, 2) : e.type === 'dalle' ? 'e ' + fr(e.e, 2) : e.type === 'murNP' ? 'e ' + fr(e.e, 2) + ', L ' + fr(e.L, 2) : ''; }
  var LT = { poteau: 'Poteau', voile: 'Voile', poutre: 'Poutre', dalle: 'Dalle', murNP: 'Mur non porteur', fondation: 'Fondation' };
  function secStructure() {
    var S = U.S; if (!S) return '<p class="dsNote">' + esc(T('Choisissez une source pour lire la structure.')) + '</p>';
    var h = '<p>' + esc(T('Éléments porteurs par niveau, avec leur origine. Tout est « à valider ».')) + '</p>', v = U.D.valid.ds_structure;
    h += '<div class="dsRow"><button type="button" class="dsBtn" data-ds="valid" data-arg="ds_structure" style="width:auto">' + ic('ok') + '<span>' + esc(T(v ? 'Validé le ' + fdate(v.date) : 'Valider la lecture')) + '</span></button></div>';
    S.niveaux.forEach(function (n) { var l = S.elements.filter(function (e) { return e.niv === n.id && e.type !== 'fondation'; }), k = 'niv:' + n.id, o = !!U.open[k]; if (!l.length) return;
      h += '<div class="dsSec"><button type="button" class="dsSecH" data-ds="sec" data-arg="' + esc(k) + '" aria-expanded="' + o + '" aria-label="' + esc(T(o ? 'Replier' : 'Déplier') + ' ' + n.nom) + '">' + ic('arw', 18) + '<span>' + esc(n.nom) + (n.cote != null ? ' · ' + fr(n.cote, 2) + ' m' : '') + '</span><span class="dsBadge">' + l.length + '</span></button>';
      if (o) h += '<div class="dsScr"><table class="dsTb"><tbody>' + l.map(function (e) { var ov = U.D.elements[e.id], sup = (e.estime && e.estime.length) || (ov && Object.keys(ov).length); return '<tr' + (U.sel === e.id ? ' class="sel"' : '') + '><td>' + esc(String(e.nom).replace(/^.*— /, '')) + '<br><span class="dsNote">' + esc(T(LT[e.type] || e.type)) + ' · ' + esc(e.origine || '') + '</span></td><td class="n">' + esc(dimsTxt(e)) + (sup ? '<br><span class="dsTag on">' + esc(T(ov && ov.exclu ? 'exclu' : (U.D.iaProp && U.D.iaProp[e.id] ? 'proposé par l’assistant' : (ov ? 'saisi' : 'estimé')))) + '</span>' : '') + '</td><td><button type="button" class="dsBtn" data-ds="edel" data-arg="' + esc(e.id) + '" aria-label="' + esc(T('Modifier') + ' ' + e.nom) + '" style="width:auto;min-width:28px;justify-content:center">✎</button></td></tr>'; }).join('') + '</tbody></table></div>';
      h += '</div>'; });
    return h;
  }
  function fdate(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : (iso || ''); }
  function secCharges() {
    var T0 = DC.usagesTable(U.D.usages), h = '<p>' + esc(T('Charges en kN/m². Par usage (table modifiable), proposées selon les pièces ; à valider.')) + '</p>', v = U.D.valid.ds_charges;
    h += '<div class="dsRow"><button type="button" class="dsBtn" data-ds="valid" data-arg="ds_charges" style="width:auto">' + ic('ok') + '<span>' + esc(T(v ? 'Validé le ' + fdate(v.date) : 'Valider les charges')) + '</span></button><button type="button" class="dsBtn" data-ds="ia" style="width:auto">' + ic('ia') + '<span>' + esc(T('Proposer par l’assistant')) + '</span></button></div>';
    h += '<div class="dsScr"><table class="dsTb"><thead><tr><th>' + esc(T('Usage')) + '</th><th class="n">' + esc(T('Finitions')) + '</th><th class="n">' + esc(T('Cloisons')) + '</th><th class="n">' + esc(T('Exploit.')) + '</th><th class="n">ψ0</th></tr></thead><tbody>' + Object.keys(T0).map(function (k) { var u = T0[k], ov = U.D.usages[k] || {}, c = function (f, d) { return '<input class="dsIn dsInS" inputmode="decimal" data-ds="usage" data-u="' + k + '" data-f="' + f + '" aria-label="' + esc(u.nom + ' ' + f) + '" value="' + String(u[f] != null ? u[f] : '').replace('.', ',') + '">' + (ov[f] != null ? '<br>' + tag(true) : ''); };
      return '<tr><td>' + esc(u.nom) + '</td><td class="n">' + c('gFin') + '</td><td class="n">' + c('gCloison') + '</td><td class="n">' + c('q') + '</td><td class="n">' + c('psi0') + '</td></tr>'; }).join('') + '</tbody></table></div>';
    if (U.S) h += '<h5>' + esc(T('Usage par niveau')) + '</h5>' + U.S.niveaux.map(function (n) { var cur = U.D.usageNiveau[n.id] || ''; return '<div class="dsRow"><label for="dsUN_' + esc(n.id) + '">' + esc(n.nom) + '</label><select class="dsIn" id="dsUN_' + esc(n.id) + '" data-ds="usageNiv" data-n="' + esc(n.id) + '"><option value="">' + esc(T('Selon les pièces (proposé)')) + '</option>' + Object.keys(T0).map(function (k) { return '<option value="' + k + '"' + (cur === k ? ' selected' : '') + '>' + esc(T0[k].nom) + '</option>'; }).join('') + '</select></div>'; }).join('') + '<p class="dsNote">' + esc(Object.keys(U.prop || {}).length + ' ' + T('dalle(s) ont un usage proposé d’après le nom des pièces.')) + '</p>';
    h += '<div class="dsRow"><button type="button" class="dsBtn" data-ds="rstu" style="width:auto">' + ic('undo') + '<span>' + esc(T('Rétablir les valeurs par défaut')) + '</span></button></div>';
    return h;
  }
  function paramRow(p) {
    var P = DC.paramsFusion(U.D), saisi = DC.paramsSaisis(U.D).indexOf(p.k) >= 0, v = P[p.k], err = (U.err || {})[p.k];
    return '<div class="dsRow"><label for="dsP_' + p.k + '">' + esc(T(p.lbl)) + '<br><span class="dsNote">' + esc(T(p.aide)) + ' ' + esc(T('Valeur par défaut')) + ' : ' + esc(p.def == null ? T('selon l’usage') : fr(p.def, 2).replace(/,00$/, '')) + (p.unit ? ' ' + esc(p.unit) : '') + '.</span></label><input class="dsIn" id="dsP_' + p.k + '" data-ds="param" data-k="' + p.k + '" inputmode="decimal" value="' + (v == null ? '' : String(v).replace('.', ',')) + '" placeholder="' + esc(p.def == null ? T('usage') : String(p.def).replace('.', ',')) + '"><span class="dsU">' + esc(p.unit && p.unit.indexOf('0 =') !== 0 ? p.unit : '') + '</span>' + tag(saisi) + (saisi ? '<button type="button" class="dsBtn" data-ds="rstp" data-arg="' + p.k + '" style="width:auto;min-width:28px" aria-label="' + esc(T('Rétablir')) + '">' + ic('undo', 16) + '</button>' : '') + (err ? '<p class="dsKo" role="alert" style="flex-basis:100%">' + esc(err) + '</p>' : '') + '</div>';
  }
  function selRow(k) { var c = DC.CHOIX[k], P = DC.paramsFusion(U.D), saisi = DC.paramsSaisis(U.D).indexOf(k) >= 0; return '<div class="dsRow"><label for="dsP_' + k + '">' + esc(T(c.aide)) + '</label><select class="dsIn" id="dsP_' + k + '" data-ds="choix" data-k="' + k + '">' + c.opts.map(function (o) { return '<option value="' + o[0] + '"' + (P[k] === o[0] ? ' selected' : '') + '>' + esc(T(o[1])) + '</option>'; }).join('') + '</select>' + tag(saisi) + (saisi ? '<button type="button" class="dsBtn" data-ds="rstp" data-arg="' + k + '" style="width:auto;min-width:28px" aria-label="' + esc(T('Rétablir')) + '">' + ic('undo', 16) + '</button>' : '') + '</div>'; }
  function secAvance() {
    var h = '<p class="dsNote">' + esc(T('Tout coefficient incertain est ici, avec sa valeur par défaut et son tag. Les valeurs hors bornes sont ignorées.')) + '</p>', grp = {}, ordre = [];
    DC.PARAMS.forEach(function (p) { if (!grp[p.grp]) { grp[p.grp] = []; ordre.push(p.grp); } grp[p.grp].push(p); });
    var spec = { 'Zones d’influence': 'ds_zones', 'Dégressivité': 'ds_degress', 'Continuité': 'ds_continuite' };
    ordre.forEach(function (g) { var k = 'g:' + g, o = !!U.open[k], sp = spec[g], v = sp && U.D.valid[sp];
      h += '<div class="dsSec"><button type="button" class="dsSecH" data-ds="sec" data-arg="' + esc(k) + '" aria-expanded="' + o + '" aria-label="' + esc(T(o ? 'Replier' : 'Déplier') + ' ' + g) + '">' + ic('arw', 18) + '<span>' + esc(T(g)) + '</span>' + (v ? '<span class="dsBadge">' + esc(T('validé')) + '</span>' : (sp ? '<span class="dsBadge">' + esc(T('à valider')) + '</span>' : '')) + '</button>';
      if (o) { h += '<div class="dsSecB">'; if (g === 'Zones d’influence') h += selRow('conventionPlancher') + selRow('conventionDefaut'); if (g === 'Dégressivité') h += selRow('degMode'); h += grp[g].map(paramRow).join(''); if (g === 'Dégressivité' && DC.paramsFusion(U.D).degMode === 'saisie' && U.S) h += '<h5>' + esc(T('Coefficient par niveau')) + '</h5>' + U.S.niveaux.map(function (n) { return '<div class="dsRow"><label for="dsA_' + esc(n.id) + '">' + esc(n.nom) + '</label><input class="dsIn" id="dsA_' + esc(n.id) + '" data-ds="alpha" data-n="' + esc(n.id) + '" inputmode="decimal" value="' + (U.D.alphaSaisi[n.id] != null ? String(U.D.alphaSaisi[n.id]).replace('.', ',') : '') + '" placeholder="1"></div>'; }).join('');
        if (sp) h += '<div class="dsRow"><button type="button" class="dsBtn" data-ds="valid" data-arg="' + sp + '" style="width:auto">' + ic('ok') + '<span>' + esc(T(v ? 'Validé le ' + fdate(v.date) : 'Valider cette règle')) + '</span></button></div>'; h += '</div>'; }
      h += '</div>'; });
    h += '<div class="dsRow"><button type="button" class="dsBtn" data-ds="rstall" style="width:auto">' + ic('undo') + '<span>' + esc(T('Rétablir les valeurs par défaut')) + '</span></button></div>';
    return h;
  }
  function secResultat() {
    var R = U.res; if (!R || !U.calcule) return '<p class="dsNote">' + esc(T('Appuyez sur « Calculer » pour obtenir les charges.')) + '</p>';
    var top = R.elements.slice().sort(function (a, b) { return b.pied.ELU - a.pied.ELU; })[0], h = '';
    h += '<p><b>' + R.elements.length + '</b> ' + esc(T('poteau(x) et voile(s) descendus sur')) + ' <b>' + R.niveaux.length + '</b> ' + esc(T('niveau(x)')) + (U.ms != null ? ' · ' + U.ms + ' ms' : '') + '</p>';
    if (top) h += '<p>' + esc(T('Charge maximale à la base')) + ' : <b>' + fr(top.pied.ELU, 1) + ' kN</b> (' + fr(top.pied.ELU / 10, 2) + ' t) — ' + esc(top.nom) + '</p>';
    h += '<div class="dsScr"><table class="dsTb"><thead><tr><th>' + esc(T('Élément (base)')) + '</th><th class="n">N ELU kN</th><th class="n">t</th><th class="n">N ELS kN</th></tr></thead><tbody>' + R.bases.map(function (b) { return '<tr' + (U.sel === b.id ? ' class="sel"' : '') + ' data-ds="pick" data-arg="' + esc(b.id) + '" style="cursor:pointer"><td>' + esc(String(b.nom).replace(/^.*— /, '')) + '<br><span class="dsNote">' + esc(b.niv) + (b.fondation ? ' · ' + esc(b.fondation.nom) : '') + '</span></td><td class="n">' + fr(b.N_ELU, 1) + '</td><td class="n">' + fr(b.N_ELU / 10, 2) + '</td><td class="n">' + fr(b.N_ELS, 1) + '</td></tr>'; }).join('') + '</tbody></table></div><p class="dsNote">1 t = 10 kN.</p>';
    return h;
  }
  function secArbre() {
    var R = U.res; if (!R || !U.calcule) return '<p class="dsNote">' + esc(T('Appuyez sur « Calculer » pour obtenir l’arbre de descente.')) + '</p>';
    return '<p class="dsNote">' + esc(T('Du dernier niveau aux fondations : chaque ligne donne la formule et les valeurs prises en compte.')) + '</p>' + R.elements.map(function (e) { var k = 'el:' + e.id, o = !!U.open[k];
      return '<div class="dsSec"><button type="button" class="dsSecH" data-ds="sec" data-arg="' + esc(k) + '" aria-expanded="' + o + '" aria-label="' + esc(T(o ? 'Replier' : 'Déplier') + ' ' + e.nom) + '">' + ic('arw', 18) + '<span>' + esc(String(e.nom).replace(/^.*— /, '')) + ' · ' + esc(e.nivNom) + '</span><span class="dsBadge">' + fr(e.pied.ELU, 0) + ' kN</span></button>' + (o ? '<div class="dsSecB"><div class="dsRow"><button type="button" class="dsBtn" data-ds="vue" data-arg="coupe:' + esc(e.id) + '" style="width:auto">' + ic('coupe') + '<span>' + esc(T('Coupe')) + '</span></button><button type="button" class="dsBtn" data-ds="vue" data-arg="arbre:' + esc(e.id) + '" style="width:auto">' + ic('arbre') + '<span>' + esc(T('Arbre')) + '</span></button><button type="button" class="dsBtn" data-ds="vue" data-arg="plan:' + esc(e.id) + '" style="width:auto">' + ic('plan') + '<span>' + esc(T('Plan')) + '</span></button></div><div class="dsScr">' + DN.descenteElement(R, e).replace(/<h5>[\s\S]*?<\/h5>/, '').replace('class="ncT"', 'class="dsTb"') + '</div></div>' : '') + '</div>'; }).join('');
  }
  function pointsListe() { if (!U.res) return []; return DN.points({ res: U.res, struct: U.S, valid: U.D.valid, saisis: DC.paramsSaisis(U.D) }); }
  function secPoints() {
    if (!U.res || !U.calcule) return '<p class="dsNote">' + esc(T('Appuyez sur « Calculer ».')) + '</p>'; var pts = pointsListe(), att = enAttente(), h = '';
    if (att.length) h += '<p>' + esc(T('À valider')) + ' (' + att.length + ') :</p>' + att.map(function (s) { return '<div class="dsRow"><button type="button" class="dsBtn" data-ds="valid" data-arg="' + s.id + '" style="width:auto">' + ic('ok') + '<span>' + esc(T(s.titre)) + '</span></button></div>'; }).join(''); else h += '<p class="dsOkT">' + esc(T('Tout a été validé.')) + '</p>';
    h += pts.map(function (p) { return '<div class="dsPt' + (p.bad ? ' bad' : '') + '"><b>' + esc(T(p.bad ? 'Bloquant : ' : 'À confirmer : ')) + '</b>' + esc(p.tx) + '</div>'; }).join('');
    return h;
  }
  function secNote() {
    var h = '<p class="dsNote">' + esc(T('Note de calcul au modèle des notes, enregistrée dans les documents du projet.')) + '</p>', doc = null; try { doc = arr(G.pjDocsList()).filter(function (d) { return d.descenteId === U.D.id; })[0]; } catch (e) { }
    h += '<div class="dsRow"><button type="button" class="dsBtn" data-ds="cmd" data-arg="note" style="width:auto"' + (U.calcule ? '' : ' disabled') + '>' + ic('note') + '<span>' + esc(T(doc ? 'Ouvrir la note (indice ' + (doc.indice || 0) + ')' : 'Créer la note de calcul')) + '</span></button><button type="button" class="dsBtn" data-ds="cmd" data-arg="pdf" style="width:auto"' + (U.calcule ? '' : ' disabled') + '>' + ic('pdf') + '<span>' + esc(T('Exporter en PDF')) + '</span></button><button type="button" class="dsBtn" data-ds="cmd" data-arg="pot" style="width:auto"' + (U.calcule ? '' : ' disabled') + '>' + ic('pot') + '<span>' + esc(T('Reporter dans Poteau')) + '</span></button></div>';
    return h;
  }
  function rendreSide() {
    var nAtt = U.S ? enAttente().length : 0, pts = U.calcule ? pointsListe() : [], bad = pts.some(function (p) { return p.bad; });
    return sec('source', 'Source et niveaux', U.S ? esc(U.D.source.type === 'document' ? 'document' : 'maquette') : '', false, secSource)
      + sec('structure', 'Structure lue', U.S ? U.S.elements.length + '' : '', false, secStructure)
      + sec('charges', 'Charges et usages', '', false, secCharges)
      + sec('avance', 'Paramètres avancés', DC.paramsSaisis(U.D).length ? DC.paramsSaisis(U.D).length + ' ' + T('saisi(s)') : '', false, secAvance)
      + sec('resultat', 'Résultat', U.calcule ? U.res.elements.length + '' : '', false, secResultat)
      + sec('arbre', 'Arbre de descente de charge', '', false, secArbre)
      + sec('points', 'Points à confirmer', U.calcule ? (nAtt + pts.length) + '' : '', bad, secPoints)
      + sec('note', 'Note de calcul', '', false, secNote);
  }
  function btn(act, ico, label, o) { o = o || {}; return '<button type="button" class="dsBtn' + (o.p ? ' p' : '') + (o.on ? ' on' : '') + '" data-ds="cmd" data-arg="' + act + '"' + (o.dis ? ' disabled' : '') + ' aria-label="' + esc(T(label)) + '">' + ic(ico) + '<span>' + esc(T(label)) + '</span>' + (o.n ? '<span class="dsN">' + o.n + '</span>' : '') + '</button>'; }
  function rendreRail() { var att = U.S ? enAttente().length : 0; return btn('calc', 'calc', U.calcule ? 'Recalculer' : 'Calculer', { p: true }) + '<div class="dsSp"></div>' + btn('src', 'src', 'Source') + btn('valid', 'ok', 'Valider', { n: att || '', dis: !U.S }) + btn('note', 'note', 'Note de calcul', { dis: !U.calcule }) + btn('pdf', 'pdf', 'Exporter en PDF', { dis: !U.calcule }) + btn('pot', 'pot', 'Reporter dans Poteau', { dis: !U.calcule }) + btn('prn', 'prn', 'Imprimer le schéma', { dis: !U.calcule && !U.S }) + '<div class="dsSp"></div>' + btn('tout', tout() ? 'co' : 'ex', tout() ? 'Tout replier' : 'Tout déplier') + '<div class="dsSp"></div>' + btn('fermer', 'back', 'Retour'); }
  function rendreBottom() { return btn('calc', 'calc', U.calcule ? 'Recalculer' : 'Calculer', { p: true }) + btn('note', 'note', 'Note', { dis: !U.calcule }) + btn('plus', 'more', 'Plus'); }

  /* ---------- schéma central ---------- */
  function cvTaille() { var cv = ROOT && ROOT.querySelector('.dsCv'); return cv ? { W: Math.max(300, cv.clientWidth), H: Math.max(240, cv.clientHeight) } : { W: 800, H: 520 }; }
  function dessiner() {
    var cv = ROOT && ROOT.querySelector('.dsCv'); if (!cv) return; var z = cvTaille(), R = U.res, h = '', leg = '';
    if (!U.S) { cv.innerHTML = '<div class="dsVide"><p>' + esc(T('Choisissez une source pour lire la structure : une maquette importée ou un document traité.')) + '</p><button type="button" class="dsBtn p" data-ds="cmd" data-arg="src" style="width:auto;border:1px solid var(--dn-line)">' + ic('src') + '<span>' + esc(T('Choisir la source')) + '</span></button></div>'; U.cvSvg = ''; ROOT.querySelector('.dsLeg').innerHTML = ''; return; }
    if (!R) { cv.innerHTML = '<div class="dsVide"><p>' + esc(T('Aucun résultat.')) + '</p></div>'; U.cvSvg = ''; return; }
    var svg = '', titre = '';
    if (U.vue === 'plan') { var d = DD.planNiveau(R, U.j, { W: z.W, H: z.H, vue: U.vueP && U.vueP.W === z.W && U.vueP.H === z.H && U.vueP.j === U.j ? U.vueP : null, sel: U.sel, valeurs: U.calcule, sansZones: !U.calcule }); svg = d.svg; if (d.vue) U.vueP = Object.assign({ j: U.j }, d.vue); titre = 'Plan : poteaux et voiles de ' + ((R.niveaux[U.j] || {}).nom || '') + ' et plancher porté'; leg = (d.supports || []).map(function (s) { return '<span><i style="background:' + s.c + '"></i>' + esc(String(s.nom).replace(/^.*— /, '')) + '</span>'; }).join(''); if (U.calcule) leg += '<span><i style="background:transparent;border-top:2px dashed currentColor;height:0"></i>' + esc(T('limites de coupure')) + '</span>'; }
    else if (U.vue === 'coupe') { if (!U.calcule) svg = ''; else svg = DD.coupe(R, U.sel, { W: z.W, H: Math.max(z.H, 420) }).svg; titre = 'Coupe : cheminement des charges'; }
    else { if (!U.calcule) svg = ''; else svg = DD.arbre(R, U.sel, { W: z.W }).svg; titre = 'Arbre de descente de charge'; }
    U.titreVue = titre; U.cvSvg = svg;
    if (!svg) { cv.innerHTML = '<div class="dsVide"><p>' + esc(T('Appuyez sur « Calculer » pour afficher ce schéma.')) + '</p></div>'; } else { cv.innerHTML = svg + (U.vue === 'plan' ? '<div class="dsZm"><button type="button" data-ds="zoom" data-arg="+" aria-label="' + esc(T('Agrandir')) + '">' + ic('plus') + '</button><button type="button" data-ds="zoom" data-arg="-" aria-label="' + esc(T('Réduire')) + '">' + ic('minus') + '</button><button type="button" data-ds="zoom" data-arg="0" aria-label="' + esc(T('Ajuster')) + '">' + ic('fit') + '</button></div>' : ''); if (U.vue !== 'plan') { var sv = cv.querySelector('svg'); sv.style.position = 'static'; sv.style.width = '100%'; sv.style.height = 'auto'; cv.style.overflow = 'auto'; } else cv.style.overflow = 'hidden'; }
    ROOT.querySelector('.dsLeg').innerHTML = leg;
  }
  function barre() {
    var R = U.res, nivs = R ? R.niveauxRes.filter(function (n) { return n.panneaux.length || R.elements.some(function (e) { return e.j === n.j; }); }) : [];
    var h = '<button type="button" class="dsTab' + (U.vue === 'plan' ? ' on' : '') + '" data-ds="vue" data-arg="plan" aria-pressed="' + (U.vue === 'plan') + '">' + ic('plan', 18) + '<span>' + esc(T('Plan')) + '</span></button><button type="button" class="dsTab' + (U.vue === 'coupe' ? ' on' : '') + '" data-ds="vue" data-arg="coupe" aria-pressed="' + (U.vue === 'coupe') + '">' + ic('coupe', 18) + '<span>' + esc(T('Coupe')) + '</span></button><button type="button" class="dsTab' + (U.vue === 'arbre' ? ' on' : '') + '" data-ds="vue" data-arg="arbre" aria-pressed="' + (U.vue === 'arbre') + '">' + ic('arbre', 18) + '<span>' + esc(T('Arbre')) + '</span></button>';
    if (R && U.vue === 'plan' && nivs.length) h += '<label class="dsNote" for="dsNiv">' + esc(T('Niveau')) + '</label><select class="dsSel" id="dsNiv" data-ds="niv">' + nivs.slice().sort(function (a, b) { return b.j - a.j; }).map(function (n) { return '<option value="' + n.j + '"' + (U.j === n.j ? ' selected' : '') + '>' + esc(n.niv.nom) + '</option>'; }).join('') + '</select>';
    if (R && U.calcule && U.vue !== 'plan') h += '<label class="dsNote" for="dsEl">' + esc(T('Élément')) + '</label><select class="dsSel" id="dsEl" data-ds="el">' + R.elements.map(function (e) { return '<option value="' + esc(e.id) + '"' + (U.sel === e.id ? ' selected' : '') + '>' + esc(String(e.nom).replace(/^.*— /, '') + ' · ' + e.nivNom) + '</option>'; }).join('') + '</select>';
    return h;
  }
  function rendre() {
    if (!ROOT) return; var sc = ROOT.querySelector('.dsSide'), top = sc ? sc.scrollTop : 0, pg = ROOT.scrollTop;
    ROOT.querySelector('.dsRail').innerHTML = rendreRail(); ROOT.querySelector('.dsBottom').innerHTML = rendreBottom(); ROOT.querySelector('.dsBar').innerHTML = barre(); sc.innerHTML = rendreSide();
    ROOT.querySelector('.dsTop h1').textContent = T('Descente de charge') + (U.D && U.D.nom ? ' — ' + U.D.nom : ''); ROOT.querySelector('.dsSub').textContent = U.S ? sourceNom() : '';
    dessiner(); sc.scrollTop = top; ROOT.scrollTop = pg;
  }
  function planifier() { if (RAF) return; RAF = requestAnimationFrame(function () { RAF = 0; dessiner(); }); }

  /* ---------- événements ---------- */
  function zoom(k, mx, my) { var v = U.vueP; if (!v) return; var z = cvTaille(); mx = mx == null ? z.W / 2 : mx; my = my == null ? z.H / 2 : my; v.ox = mx - (mx - v.ox) * k; v.oy = my - (my - v.oy) * k; v.s *= k; v.W = z.W; v.H = z.H; planifier(); }
  function surClic(e) {
    var b = e.target.closest('[data-ds]'); if (!b || !ROOT.contains(b)) { var el = e.target.closest && e.target.closest('[data-id]'); if (el && ROOT.contains(el)) { var id = el.getAttribute('data-id'); if (U.res && U.res.elements.some(function (x) { return x.id === id; })) { U.sel = id; dessiner(); rendreSideSel(); } } return; }
    var a = b.dataset.ds, arg = b.dataset.arg;
    if (a === 'cmd') { cmd(arg); return; }
    if (a === 'sec') { U.open[arg] = !U.open[arg]; var sc = ROOT.querySelector('.dsSide'), t0 = sc.scrollTop; sc.innerHTML = rendreSide(); sc.scrollTop = t0; var bt = ROOT.querySelector('.dsRail'); if (bt) bt.innerHTML = rendreRail(); return; }
    if (a === 'valid') { valider(arg); return; }
    if (a === 'edel') { feuilleElement(arg); return; }
    if (a === 'ia') { proposerIA(); return; }
    if (a === 'vue') { var p = String(arg).split(':'); U.vue = p[0]; if (p[1]) U.sel = p[1]; U.vueP = null; if (p[0] === 'plan' && p[1] && U.res) { var e = U.res.elements.filter(function (x) { return x.id === p[1]; })[0]; if (e) U.j = e.j; } ROOT.querySelector('.dsBar').innerHTML = barre(); dessiner(); return; }
    if (a === 'pick') { U.sel = arg; var e2 = U.res.elements.filter(function (x) { return x.id === arg; })[0]; if (e2 && U.vue === 'plan') U.j = e2.j; ROOT.querySelector('.dsBar').innerHTML = barre(); dessiner(); rendreSideSel(); return; }
    if (a === 'zoom') { if (arg === '0') { U.vueP = null; dessiner(); } else zoom(arg === '+' ? 1.3 : 1 / 1.3); return; }
    if (a === 'rstp') { delete U.D[arg]; if (arg === 'degMode') U.D.alphaSaisi = {}; apres(); return; }
    if (a === 'rstu') { U.D.usages = {}; U.D.usageNiveau = {}; U.D.usageDalle = {}; apres(); return; }
    if (a === 'rstall') { DC.PARAMS.forEach(function (p) { delete U.D[p.k]; }); Object.keys(DC.CHOIX).forEach(function (k) { delete U.D[k]; }); U.D.alphaSaisi = {}; U.err = {}; apres(); return; }
  }
  function rendreSideSel() { var sc = ROOT.querySelector('.dsSide'), t0 = sc.scrollTop; sc.innerHTML = rendreSide(); sc.scrollTop = t0; }
  function surChange(e) {
    var t = e.target, a = t.dataset && t.dataset.ds; if (!a) return;
    if (a === 'param') { var p = DC.PARAMS.filter(function (x) { return x.k === t.dataset.k; })[0], raw = t.value.trim().replace(',', '.'); U.err = U.err || {}; delete U.err[p.k]; if (raw === '') { delete U.D[p.k]; } else { var v = Number(raw); if (!isFinite(v) || v < p.min - 1e-12 || v > p.max + 1e-12) { U.err[p.k] = T('Valeur hors bornes') + ' (' + fr(p.min, 2).replace(/,00$/, '') + ' – ' + fr(p.max, 2).replace(/,00$/, '') + ') : ' + T('la valeur par défaut est utilisée.'); delete U.D[p.k]; } else if (v === p.def) delete U.D[p.k]; else U.D[p.k] = v; } apres(); return; }
    if (a === 'choix') { var k = t.dataset.k; if (t.value === DC.CHOIX[k].def) delete U.D[k]; else U.D[k] = t.value; apres(); return; }
    if (a === 'usage') { var raw2 = t.value.trim().replace(',', '.'), u = DC.usagesTable()[t.dataset.u], f = t.dataset.f; U.D.usages[t.dataset.u] = U.D.usages[t.dataset.u] || {}; if (raw2 === '' || !isFinite(Number(raw2)) || Number(raw2) < 0 || Number(raw2) > 50 || (f === 'psi0' && Number(raw2) > 1)) { delete U.D.usages[t.dataset.u][f]; alertM(T('Valeur non valide : un nombre positif est attendu.')); } else if (Number(raw2) === u[f]) delete U.D.usages[t.dataset.u][f]; else U.D.usages[t.dataset.u][f] = Number(raw2); if (!Object.keys(U.D.usages[t.dataset.u]).length) delete U.D.usages[t.dataset.u]; apres(); return; }
    if (a === 'usageNiv') { if (t.value) U.D.usageNiveau[t.dataset.n] = t.value; else delete U.D.usageNiveau[t.dataset.n]; apres(); return; }
    if (a === 'alpha') { var r3 = t.value.trim().replace(',', '.'); if (r3 === '') delete U.D.alphaSaisi[t.dataset.n]; else { var v3 = Number(r3); if (!isFinite(v3) || v3 < 0.3 || v3 > 1) { alertM(T('Le coefficient doit être compris entre 0,3 et 1.')); delete U.D.alphaSaisi[t.dataset.n]; } else U.D.alphaSaisi[t.dataset.n] = v3; } apres(); return; }
    if (a === 'niv') { U.j = +t.value; U.vueP = null; dessiner(); return; }
    if (a === 'el') { U.sel = t.value; dessiner(); rendreSideSel(); return; }
  }
  var geste = { p: {}, d: 0 };
  function pointeur(ev) {
    var cv = ev.target.closest && ev.target.closest('.dsCv'); if (!cv || U.vue !== 'plan' || !U.vueP) return;
    if (ev.type === 'wheel') { ev.preventDefault(); var r = cv.getBoundingClientRect(); zoom(ev.deltaY < 0 ? 1.15 : 1 / 1.15, ev.clientX - r.left, ev.clientY - r.top); return; }
    if (ev.target.closest('button,select')) return;
    if (ev.type === 'pointerdown') { geste.p[ev.pointerId] = { x: ev.clientX, y: ev.clientY, x0: ev.clientX, y0: ev.clientY }; try { cv.setPointerCapture(ev.pointerId); } catch (e) { } var ks = Object.keys(geste.p); if (ks.length === 2) geste.d = Math.hypot(geste.p[ks[0]].x - geste.p[ks[1]].x, geste.p[ks[0]].y - geste.p[ks[1]].y); cv.classList.add('pan'); }
    else if (ev.type === 'pointermove' && geste.p[ev.pointerId]) {
      var g = geste.p[ev.pointerId], ks2 = Object.keys(geste.p); if (ks2.length === 1) { U.vueP.ox += ev.clientX - g.x; U.vueP.oy += ev.clientY - g.y; planifier(); } else if (ks2.length === 2) { g.x = ev.clientX; g.y = ev.clientY; var a = geste.p[ks2[0]], b = geste.p[ks2[1]], d = Math.hypot(a.x - b.x, a.y - b.y), r2 = cv.getBoundingClientRect(); if (geste.d > 0 && d > 0) zoom(d / geste.d, (a.x + b.x) / 2 - r2.left, (a.y + b.y) / 2 - r2.top); geste.d = d; }
      g.x = ev.clientX; g.y = ev.clientY;
    } else if (ev.type === 'pointerup' || ev.type === 'pointercancel') { delete geste.p[ev.pointerId]; if (!Object.keys(geste.p).length) cv.classList.remove('pan'); geste.d = 0; }
  }
  function surClavier(e) { if (e.key === 'Escape' && !document.querySelector('.dsShOv,.dvOv,.dvOv,#overlay.open,#miniPromptOverlay[style*="flex"]')) { fermer(); } }

  /* ---------- ouverture / fermeture ---------- */
  function fermer() { if (!ROOT) return; sauver(); document.removeEventListener('keydown', surClavier, true); window.removeEventListener('resize', planifier); ROOT.remove(); ROOT = null; document.documentElement.style.overflow = ''; }
  function ouvrir(opts) {
    opts = opts || {}; css(); if (ROOT) ROOT.remove();
    var rec = records().slice().reverse()[0]; U = { D: null, S: null, res: null, calcule: false, vue: 'plan', j: null, sel: null, open: {}, vueP: null, err: {}, prop: {} };
    ROOT = document.createElement('div'); ROOT.className = 'dsPage'; ROOT.setAttribute('role', 'dialog'); ROOT.setAttribute('aria-label', 'Descente de charge');
    ROOT.innerHTML = '<div class="dsTop"><button type="button" class="dsBtn dsBack" data-ds="cmd" data-arg="fermer" aria-label="' + esc(T('Retour')) + '">' + ic('back') + '</button><h1></h1><span class="dsSub"></span><span class="dsGr"></span></div><div class="dsRail" role="toolbar" aria-label="' + esc(T('Commandes')) + '"></div><div class="dsMid"><div class="dsBar"></div><div class="dsCv" id="dsCv"></div><div class="dsLeg" aria-label="' + esc(T('Légende')) + '"></div></div><div class="dsSide"></div><div class="dsBottom" role="toolbar" aria-label="' + esc(T('Commandes')) + '"></div>';
    ROOT.addEventListener('click', surClic); ROOT.addEventListener('change', surChange); ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'].forEach(function (n) { ROOT.addEventListener(n, pointeur); }); ROOT.addEventListener('wheel', pointeur, { passive: false });
    document.body.appendChild(ROOT); document.addEventListener('keydown', surClavier, true); window.addEventListener('resize', planifier);
    if (rec && !opts.nouveau) { U.D = rec; try { lireStructure(); calculer(); } catch (e) { U.S = null; } } else { U.D = nouveau({ type: 'maquette', id: 'tout' }); }
    if (!rec || opts.nouveau) { var s0 = sources(); if (s0.maquettes.length === 1 && !s0.plans.length) { U.D.source = { type: 'maquette', id: s0.maquettes[0].id }; lireStructure(); records().push(U.D); calculer(); } }
    rendre(); if (!U.S) setTimeout(function () { if (ROOT && !U.S) feuilleSource(); }, 50);
    return ROOT;
  }
  G.DescenteUi = { ouvrir: ouvrir, fermer: fermer, _etat: function () { return U; }, _specs: SPECS };
  G.descenteUiPret = true;
})();
/*DESCENTE-UI-END*/
