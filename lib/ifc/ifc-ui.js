/*IFC-UI-BEGIN*/
/* Visionneuse et import IFC (écrans). Chargé à la demande par le bloc IFC de index.html.
   Le fichier IFC est lu sur l'appareil par un Web Worker : jamais envoyé à un serveur. Three.js (3D) est chargé à la demande, seulement pour l'onglet 3D. */
(function () {
  'use strict';
  var G = window, I = G.IfcImport, BASE = (function () { var s = document.currentScript; if (s && s.src) return s.src.replace(/[^/]*$/, ''); return 'lib/ifc/'; })();
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var T = function (s) { try { return G.dimT ? G.dimT(s) : s; } catch (e) { return s; } };
  var fr = function (v, d) { if (v == null || !isFinite(v)) return '—'; return (Math.round(v * Math.pow(10, d == null ? 2 : d)) / Math.pow(10, d == null ? 2 : d)).toString().replace('.', ','); };
  var CAT_COUL = { mur: '#8a8f94', dalle: '#b9b2a4', toit: '#a65c4a', porte: '#CC5F00', fenetre: '#2E86AB', poteau: '#5d6d7e', poutre: '#7f8c8d', escalier: '#8E44AD', rampe: '#16A085', revetement: '#C2185B', fondation: '#6b5b4a', 'garde-corps': '#27AE60', equipement: '#D4AC0D', proxy: '#9aa5a0', assemblage: '#7a8b2c', autre: '#9aa5a0' };
  var S = null, W = null, OV = null, RAF = 0;

  /* ---------- styles ---------- */
  var CSS = '.ifcOv{position:fixed;inset:0;z-index:9500;display:flex;flex-direction:column;background:var(--paper,#F3F5F2);color:var(--ink,#16232B);font-family:var(--font-ui,inherit);font-size:var(--fs-ui,15px)}' +
    '.ifcOv *{box-sizing:border-box}.ifcHd{display:flex;align-items:center;gap:10px;padding:8px 14px;border-bottom:1px solid var(--line,#D6DAD3);background:var(--panel,#fff)}.ifcHd h2{margin:0;font-size:1.05em;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.ifcB{min-height:44px;min-width:44px;padding:0 14px;border:1px solid var(--line,#D6DAD3);border-radius:10px;background:var(--panel,#fff);color:inherit;font:inherit;cursor:pointer}.ifcB.p{background:var(--blueprint,#CC5F00);border-color:var(--blueprint,#CC5F00);color:#fff;font-weight:600}.ifcB:disabled{opacity:.5;cursor:default}' +
    '.ifcBtns{display:flex;gap:8px;margin:10px 0}.ifcBtns>.ifcB{flex:1 1 0}.ifcBtns.un{justify-content:flex-end}.ifcBtns.un>.ifcB{flex:0 0 auto;min-width:160px}' +
    '.ifcBody{flex:1;min-height:0;display:flex}.ifcCol{display:flex;flex-direction:column;min-height:0;min-width:0}.ifcTreeW{width:min(380px,40%);border-right:1px solid var(--line,#D6DAD3);background:var(--panel,#fff)}.ifcMain{flex:1}' +
    '.ifcScroll{flex:1;overflow:auto;padding:6px 8px}.ifcTab{display:flex;gap:6px;padding:6px 10px;border-bottom:1px solid var(--line,#D6DAD3);background:var(--panel,#fff);flex-wrap:wrap;align-items:center}' +
    '.ifcRow{display:flex;align-items:center;gap:4px;min-height:36px;border-radius:8px;cursor:pointer;padding-right:6px}.ifcRow:hover{background:rgba(128,128,128,.12)}.ifcRow.sel{background:rgba(242,194,0,.35)}.ifcRow input{width:20px;height:20px;margin:0 4px}.ifcRow .n{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ifcRow small{opacity:.65;white-space:nowrap}' +
    '.ifcFl{width:44px;height:36px;border:0;background:transparent;color:inherit;font-size:1.1em;cursor:pointer;flex:0 0 auto}.ifcFl.ko{color:var(--rust,#B4432D)}' +
    '.ifcCv{flex:1;min-height:0;position:relative;background:#fff}.ifcCv>canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none}html[data-theme="sombre"] #ifc3Bar{background:#14130c!important;border-color:#F2C200!important}.ifcInfo{padding:8px 12px;border-top:1px solid var(--line,#D6DAD3);background:var(--panel,#fff);font-size:.93em;max-height:34%;overflow:auto}' +
    '.ifcCard{max-width:720px;margin:0 auto;padding:14px}.ifcCard h3{margin:14px 0 6px}.ifcBar{height:12px;border-radius:6px;background:rgba(128,128,128,.25);overflow:hidden}.ifcBar>i{display:block;height:100%;background:var(--blueprint,#CC5F00);transition:width .2s}' +
    '.ifcDlg{position:fixed;inset:0;z-index:9600;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;padding:12px}.ifcDlg>div{background:var(--panel,#fff);color:var(--ink,#16232B);border-radius:14px;max-width:680px;width:100%;max-height:92vh;overflow:auto;padding:16px}' +
    '.ifcOv table{border-collapse:collapse;width:100%}.ifcOv td,.ifcOv th{padding:6px 8px;text-align:left;border-bottom:1px solid var(--line,#D6DAD3);vertical-align:top}.ifcOv select,.ifcOv input[type=text],.ifcOv textarea{font:inherit;min-height:40px;padding:4px 8px;border:1px solid var(--line,#D6DAD3);border-radius:8px;background:var(--panel,#fff);color:inherit;max-width:100%}' +
    '.ifcNote{opacity:.8;font-size:.92em}.ifcWarn{background:rgba(242,194,0,.2);border-left:4px solid #F2C200;padding:6px 10px;margin:6px 0;border-radius:6px}.ifcKo{color:var(--rust,#B4432D)}.ifcChip{display:inline-block;padding:1px 8px;border-radius:10px;background:rgba(128,128,128,.2);font-size:.85em;margin-left:4px}' +
    'html[data-theme="sombre"] .ifcOv,html[data-theme="sombre"] .ifcDlg>div{background:#0b0b0b;color:#F5D86B}html[data-theme="sombre"] .ifcHd,html[data-theme="sombre"] .ifcTab,html[data-theme="sombre"] .ifcTreeW,html[data-theme="sombre"] .ifcInfo{background:#14130c;border-color:#F2C200}html[data-theme="sombre"] .ifcB{background:#14130c;border-color:#F2C200;color:#F5D86B}html[data-theme="sombre"] .ifcB.p{background:#F2C200;color:#111}html[data-theme="sombre"] .ifcCv{background:#14130c}html[data-theme="sombre"] .ifcOv select,html[data-theme="sombre"] .ifcOv input[type=text],html[data-theme="sombre"] .ifcOv textarea{background:#14130c;color:#F5D86B;border-color:#F2C200}' +
    '.ifcOv.ifcEmb{position:relative;inset:auto;z-index:auto;width:100%;height:100%;min-height:0;background:transparent}.ifcOv.ifcEmb.ifcPlein{position:fixed;inset:0;z-index:9500;background:var(--paper,#F3F5F2)}' +
    '.ifcEmbBar{position:absolute;right:8px;top:8px;z-index:4;display:flex;flex-direction:column;gap:6px}.ifcEmbBar .ifcB,.ifcEmbX .ifcB{background:var(--panel,#fff);box-shadow:0 2px 8px rgba(0,0,0,.18);display:flex;align-items:center;justify-content:center;padding:0 6px;font-size:18px}' +
    '.ifcOv.ifcPose .ifcCv{outline:3px solid #B4432D;outline-offset:-3px;cursor:crosshair}' +
    '.ifcEmbX{position:absolute;left:8px;top:8px;z-index:5}.ifcEmbX .ifcB{font-size:15px;padding:0 14px}' +
    '.ifcEmbCoupe{position:absolute;left:8px;right:60px;top:8px;z-index:4;background:var(--panel,#fff);border:1px solid var(--line,#D6DAD3);border-radius:12px;padding:6px 8px;display:flex;flex-direction:column;gap:4px}.ifcEmbCoupe[hidden]{display:none}.ifcEmbRow{display:flex;gap:6px;align-items:center}.ifcEmbRow>.ifcB{flex:1 1 0;padding:0 6px;font-size:14px}.ifcEmbRow>input{flex:1;height:44px}' +
    '.ifcEmbFiche{position:absolute;left:8px;bottom:8px;right:60px;max-width:440px;max-height:48%;overflow:auto;z-index:4;background:var(--panel,#fff);border:1px solid var(--line,#D6DAD3);border-radius:12px;padding:8px 12px;font-size:.93em}.ifcEmbFiche[hidden]{display:none}.ifcEmbFiche .ifcB{margin-top:6px}' +
    'html[data-theme="sombre"] .ifcEmbBar .ifcB,html[data-theme="sombre"] .ifcEmbX .ifcB,html[data-theme="sombre"] .ifcEmbCoupe,html[data-theme="sombre"] .ifcEmbFiche{background:#14130c;border-color:#F2C200;color:#F5D86B}html[data-theme="sombre"] .ifcOv.ifcEmb.ifcPlein{background:#0b0b0b}html[data-theme="sombre"] .ifcOv.ifcEmb{background:transparent}' +
    '@media (max-width:760px){.ifcBody{flex-direction:column}.ifcTreeW{width:100%;height:40%;border-right:0;border-bottom:1px solid var(--line,#D6DAD3)}.ifcB{padding:0 8px}}';
  function style() { if (document.getElementById('ifcCss')) return; var s = document.createElement('style'); s.id = 'ifcCss'; s.textContent = CSS; document.head.appendChild(s); }

  /* ---------- aides ---------- */
  function ar() { try { return G.dimLang && G.dimLang() === 'ar'; } catch (e) { return false; } }
  function btnRows(list) { var out = '', i; for (i = 0; i < list.length; i += 3) { var ch = list.slice(i, i + 3); out += '<div class="ifcBtns' + (ch.length === 1 ? ' un' : '') + '">' + ch.join('') + '</div>'; } return out; }
  function btn(act, label, o) { o = o || {}; return '<button type="button" class="ifcB' + (o.p ? ' p' : '') + '" data-ifc="' + act + '"' + (o.arg != null ? ' data-arg="' + esc(o.arg) + '"' : '') + (o.dis ? ' disabled' : '') + '>' + esc(T(label)) + '</button>'; }
  function fl(open, key, ko) { return '<button type="button" class="ifcFl' + (ko ? ' ko' : '') + '" data-ifc="fl" data-arg="' + esc(key) + '" aria-expanded="' + (open ? 'true' : 'false') + '" aria-label="' + esc(T(open ? 'Replier' : 'Déplier')) + '">' + (open ? '▾' : '▸') + '</button>'; }
  function alertM(m) { try { G.miniAlert(m); } catch (e) { alert(m); } }
  function ST() { try { return (typeof state !== 'undefined' && state) ? state : G.state; } catch (e) { return G.state; } }
  function nomCat(c) { return (I.PLUR && I.PLUR[c]) || c; }
  function root() { return OV; }
  function arr0(a) { return Array.isArray(a) ? a : []; }

  /* ---------- point d'entrée ---------- */
  G.ifcUi = {
    ouvrir: function (file) {
      if (ar()) { alertM(T('Bientôt disponible') + ' — قريبًا'); return; }
      if (S && S.emb) embDetruire();
      style(); if (!OV) { OV = document.createElement('div'); OV.className = 'ifcOv'; OV.setAttribute('role', 'dialog'); OV.setAttribute('aria-modal', 'true'); OV.setAttribute('aria-label', 'Maquette IFC'); document.body.appendChild(OV); OV.addEventListener('click', clic); OV.addEventListener('change', chg); }
      S = { etape: 'choix', M: null, geo: null, ouvert: {}, coche: null, sel: null, nivSel: null, cats: {}, vue: '2d', fichier: null, hist: null, detail3d: 'auto', coupes: [], cote2d: null, ouv: { actif: false, lots: {}, estompe: true, pts: [], data: null } };
      if (file) lireFichier(file); else dessiner();
    },
    fermer: fermer,
    _t3: function () { return T3; }, _etat: function () { return S; }
  };
  function fermer() { if (S && S.emb) { embDetruire(); return; } if (W) { try { W.terminate(); } catch (e) { } W = null; } stop3d(); if (OV) { OV.remove(); OV = null; } S = null; }

  /* ---------- lecture dans le worker ---------- */
  function lireFichier(file, options) {
    if (W) { try { W.terminate(); } catch (e) { } }
    S.etape = 'lecture'; S.fichier = file; S.prog = { pc: 0, etape: 'Chargement du lecteur' }; S.t0 = Date.now(); dessiner();
    var dwfx = /\.dwfx?$/i.test(file.name || ''); try { W = new Worker(BASE + (dwfx ? '../dwfx/dwfx-worker.js' : 'ifc-worker.js')); } catch (e) { S.etape = 'erreur'; S.err = 'Votre navigateur ne permet pas la lecture en arrière-plan : impossible de lire ce fichier ici.'; dessiner(); return; }
    W.onmessage = function (ev) {
      var d = ev.data; if (!S) return;
      if (d.type === 'prog') { S.prog = { pc: d.pc, etape: d.etape }; majProg(); }
      else if (d.type === 'fin') { try { W.terminate(); } catch (e) { } W = null; S.M = d.modele; S.geo = d.geo3d; S.ms = d.ms; S.etape = 'vue'; preparer(); dessiner(); }
      else if (d.type === 'erreur') { try { W.terminate(); } catch (e) { } W = null; S.etape = 'erreur'; S.err = d.message; dessiner(); }
    };
    W.onerror = function () { if (!S) return; try { W.terminate(); } catch (e) { } W = null; S.etape = 'erreur'; S.err = 'La lecture a échoué (fichier trop lourd ou lecteur indisponible hors connexion). Réessayez, ou exportez un IFC plus léger.'; dessiner(); };
    W.postMessage({ type: 'lire', fichier: file, nom: file.name, options: options || {} });
  }
  function majProg() { var b = OV && OV.querySelector('#ifcPb'), t = OV && OV.querySelector('#ifcPt'); if (b) b.style.width = S.prog.pc + '%'; if (t) t.textContent = S.prog.etape + ' — ' + S.prog.pc + ' %'; }

  /* ---------- préparation du modèle pour l'affichage ---------- */
  function preparer() {
    var M = S.M; S.parId = { el: {}, esp: {}, niv: {} };
    M.elements.forEach(function (e) { S.parId.el[e.id] = e; }); M.espaces.forEach(function (e) { S.parId.esp[e.id] = e; }); M.niveaux.forEach(function (n) { S.parId.niv[n.id] = n; });
    S.nivSel = (M.niveaux.find(function (n) { return n.vec && (n.vec.murs.length || n.vec.pieces.length || (n.vec.dessin && n.vec.dessin.length > 20)); }) || M.niveaux[0] || {}).id;
    M.elements.forEach(function (e) { S.cats[e.cat] = (S.cats[e.cat] || 0) + 1; });
    S.visCats = {}; Object.keys(S.cats).forEach(function (c) { S.visCats[c] = true; });
    var gros = M.elements.length > 500; S.importCats = {}; Object.keys(S.cats).forEach(function (c) { S.importCats[c] = !(c === 'autre' || c === 'assemblage' || (gros && (c === 'equipement' || c === 'proxy'))); });
    S.excluEl = {}; S.excluEsp = {}; S.nivCoche = {}; M.niveaux.forEach(function (n) { S.nivCoche[n.id] = true; });
    S.ouvert = {}; S.limite = {}; S.nivVis = null;
    var mp = {}; if (S.geo) { S.geo.parts.forEach(function (p, i) { mp[p.id] = i; }); } S.partDe = mp;
  }

  /* ---------- rendu général ---------- */
  function dessiner() {
    if (!OV) return; stop3d();
    var h = '<div class="ifcHd"><h2>' + esc(S.M ? (S.M.fichier.nom || 'Maquette IFC') : 'Maquette IFC') + '</h2>' + btn('fermer', 'Fermer') + '</div>';
    if (S.etape === 'choix') h += vueChoix();
    else if (S.etape === 'lecture') h += '<div class="ifcCard"><h3>Lecture du fichier</h3><p class="ifcNote">Le fichier est lu sur cet appareil. Rien n’est envoyé à un serveur.</p><div class="ifcBar"><i id="ifcPb" style="width:' + S.prog.pc + '%"></i></div><p id="ifcPt">' + esc(S.prog.etape) + ' — ' + S.prog.pc + ' %</p>' + btnRows([btn('annuler-lecture', 'Annuler la lecture')]) + '</div>';
    else if (S.etape === 'erreur') h += '<div class="ifcCard"><h3 class="ifcKo">Lecture impossible</h3><p>' + esc(S.err) + '</p>' + btnRows([btn('retour', 'Choisir un autre fichier', { p: true })]) + '</div>';
    else if (S.etape === 'vue') h += vueModele();
    else if (S.etape === 'resultat') h += vueResultat();
    else if (S.etape === 'reimport') h += vueReimport();
    OV.innerHTML = h; if (S.etape === 'vue') { dessiner2d(); if (S.vue === '3d') { var zb = OV.querySelector('#ifc3Bar'); if (zb) zb.style.display = 'block'; ouvrir3d(); majBarre3d(); } }
  }
  function vueChoix() {
    var st = ST(), imps = (st.ifcImports || []).slice().reverse(), h = '<div class="ifcCard"><h3>Lire une maquette (IFC ou DWFX)</h3><p>Choisissez un fichier IFC (IFC2x3, IFC4 ou IFC4x3) ou un fichier DWFX exporté de Revit. Vous pourrez le <b>visualiser</b>, puis l’<b>importer</b> dans le projet. Tout est lu sur votre appareil. <span class="ifcNote">DWF = Design Web Format d’Autodesk ; DWFX = le même contenu emballé au format XPS de Microsoft : une archive zip lisible, contrairement au DWF classique (binaire, non pris en charge).</span></p>' +
      '<input type="file" id="ifcFile" accept=".ifc,.IFC,.dwfx,.DWFX,.dwf" style="display:none">' + btnRows([btn('choisir', 'Choisir un fichier IFC ou DWFX', { p: true })]) + '<p class="ifcNote" id="ifcDrop">Vous pouvez aussi déposer le fichier ici.</p>';
    if (imps.length) { h += '<h3>Maquettes déjà importées</h3><table>' + imps.map(function (r) { return '<tr><td>' + esc(r.fichier.nom) + '<br><small class="ifcNote">Indice ' + esc(r.indice) + ' · ' + esc(r.date) + ' · ' + (r.statut === 'valide' ? 'validée' : 'à valider') + '</small></td><td style="width:1%;white-space:nowrap">' + btn('reimport', 'Réimporter une version', { arg: r.id }) + '</td></tr>'; }).join('') + '</table>'; }
    return h + '</div>';
  }

  /* ---------- vue du modèle : arbre + plan 2D / 3D ---------- */
  function vueModele() {
    var M = S.M, nbAv = M.avertissements.length;
    if (M.source === 'dwfx' && S.lienEtat == null) { var Ix = I.indexer(ST()), nx = 0; M.elements.forEach(function (e) { if (Ix.el[e.guid] || (e.idRevit && Ix.revit[e.idRevit])) nx++; }); S.lienEtat = nx; }
    var h = '<div class="ifcTab"><span><b>' + esc(M.projet.nom) + '</b> · ' + esc(M.schema) + ' · ' + M.stats.niveaux + (M.source === 'dwfx' ? ' feuille(s) de plan · ' : ' niveau(x) · ' + M.stats.espaces + ' pièce(s) · ') + M.stats.elements + ' élément(s)' + (M.source === 'dwfx' ? ' (' + M.stats.avecIfcGuid + ' avec identifiant IFC)' : '') + ' · lu en ' + fr((S.ms || 0) / 1000, 1) + ' s' + (M.source === 'dwfx' && S.lienEtat ? ' · <b>' + S.lienEtat + '</b> déjà dans le projet (importés depuis l’IFC) : le DWFX les complète sans doublon' : '') + (S.lien ? ' · relié à l’IFC : <b>' + S.lien.lies + '</b> sur ' + S.lien.total : '') + '</span></div>';
    if (nbAv) h += '<div class="ifcScroll" style="flex:0 0 auto;max-height:22%">' + M.avertissements.map(function (a) { return '<div class="ifcWarn">' + esc(a) + '</div>'; }).join('') + (M.propositions.length ? M.propositions.map(function (p) { return '<div class="ifcWarn">' + esc(p.texte) + btnRows([btn('deduire', 'Déduire les pièces des murs', { p: true })]) + '</div>'; }).join('') : '') + '</div>';
    h += '<div class="ifcBody"><div class="ifcCol ifcTreeW"><div class="ifcScroll" id="ifcTree">' + arbreHtml() + '</div></div><div class="ifcCol ifcMain">' + barreVue() + '<div class="ifcCv" id="ifcCv"><canvas id="ifcC2"></canvas><div id="ifc3Bar" style="display:none;position:absolute;top:8px;right:8px;width:min(330px,72%);max-height:88%;overflow:auto;z-index:3;background:var(--panel,#fff);border:1px solid var(--line,#D6DAD3);border-radius:12px;padding:4px 8px"></div></div><div class="ifcInfo" id="ifcInfo">' + infoHtml() + '</div></div></div>';
    h += '<div class="ifcTab" style="border-top:1px solid var(--line,#D6DAD3);border-bottom:0;justify-content:flex-end"><span class="ifcNote" style="flex:1">' + nbCoches() + '</span>' + (M.source === 'dwfx' ? btn('lier-ifc', 'Relier à un IFC') : '') + btn('dlg-import', 'Importer dans le projet', { p: true }) + '</div>';
    return h;
  }
  function nbCoches() { var f = filtreImport(), r = I.filtrer(S.M, f); return r.elements.length + ' élément(s) et ' + r.espaces.length + ' pièce(s) cochés pour l’import.'; }
  function barreVue() {
    var M = S.M, o = '<div class="ifcTab"><label>Niveau <select data-ifc-sel="niv">' + M.niveaux.map(function (n) { return '<option value="' + n.id + '"' + (n.id === S.nivSel ? ' selected' : '') + '>' + esc(n.nom) + ' (' + fr(n.cote, 2) + ' m)</option>'; }).join('') + '<option value="tous"' + (S.nivSel === 'tous' ? ' selected' : '') + '>Tous les niveaux (3D)</option></select></label>' +
      btn('vue', 'Plan 2D', { arg: '2d', p: S.vue === '2d' }) + (M.source === 'dwfx' ? '' : btn('vue', 'Vue 3D', { arg: '3d', p: S.vue === '3d' })) + fl(S.ouvert['filtres'], 'filtres') + '<span>Classes</span></div>';
    o += '<div class="ifcTab"><button type="button" class="ifcB' + (S.ouv.actif ? ' p' : '') + '" data-ifc="ouv-sw" role="switch" aria-checked="' + (S.ouv.actif ? 'true' : 'false') + '" title="Afficher ou masquer les ouvrages créés dans Bina, par-dessus la maquette">' + (S.ouv.actif ? 'Masquer les ouvrages' : 'Afficher les ouvrages de Bina') + '</button>' + (S.ouv.actif ? '<button type="button" class="ifcB' + (S.ouv.estompe ? ' p' : '') + '" data-ifc="est-sw" role="switch" aria-checked="' + (S.ouv.estompe ? 'true' : 'false') + '">Maquette estompée</button>' : '') + (S.ouv.actif ? '<span class="ifcNote">' + S.ouv.pts.length + ' ouvrage(s) liés à cette maquette</span>' : '') + '</div>';
    if (S.ouv.actif && S.ouv.data) { o += '<div class="ifcTab" style="flex-direction:column;align-items:stretch"><div style="display:flex;align-items:center;gap:4px">' + fl(S.ouvert['lots'] !== false, 'lots') + '<b>Vue : lots</b></div>' + (S.ouvert['lots'] !== false ? (S.ouv.data.lots.length ? S.ouv.data.lots.map(function (L) { var on = S.ouv.lots[L.id] !== false; return '<div style="display:flex;align-items:center;gap:8px;min-height:44px"><span style="width:12px;height:12px;border-radius:6px;background:' + L.couleur + ';display:inline-block"></span><span style="flex:1">' + esc(L.nom) + ' <small class="ifcNote">' + L.ids.length + '</small></span><button type="button" class="ifcB' + (on ? ' p' : '') + '" role="switch" aria-checked="' + (on ? 'true' : 'false') + '" data-ifc="lot-sw" data-arg="' + esc(L.id) + '" style="min-width:110px">' + (on ? 'Masquer' : 'Afficher') + '</button></div>'; }).join('') : '<span class="ifcNote">Aucun ouvrage de Bina ne se trouve dans cette maquette (un ouvrage doit être posé dans une pièce ou un niveau de la maquette importée).</span>') : '') + '</div>'; }
    if (S.vue === '2d' && S.nivSel !== 'tous') { var nn = nivCourant(), z0 = nn ? (nn.zMonde != null ? nn.zMonde : nn.cote) : 0, zc = S.cote2d != null ? S.cote2d : null; o += '<div class="ifcTab"><label style="display:flex;align-items:center;gap:8px;flex:1;min-width:240px"><span>Coupe du plan à la cote</span><input type="range" id="ifcCote2d" min="' + r2(z0) + '" max="' + r2(z0 + Math.max(3, (nn && nn.hauteur) || 3)) + '" step="0.05" value="' + (zc != null ? zc : z0 + 1.2) + '" style="flex:1;height:44px" aria-label="Cote de coupe du plan"><b id="ifcCote2dV">' + (zc != null ? fr(zc, 2) : 'aucune') + ' m</b></label>' + (zc != null ? btn('cote2d-off', 'Sans coupe') : '') + '</div>'; }
    if (S.ouvert['filtres']) o += '<div class="ifcTab">' + Object.keys(S.cats).map(function (c) { return '<label style="display:flex;align-items:center;gap:4px;min-height:36px"><input type="checkbox" data-ifc-cat="' + esc(c) + '"' + (S.visCats[c] ? ' checked' : '') + '> <span style="width:10px;height:10px;background:' + (CAT_COUL[c] || '#999') + ';display:inline-block"></span>' + esc(nomCat(c)) + ' <small>' + S.cats[c] + '</small></label>'; }).join('') + '</div>';
    return o;
  }
  /* arbre Projet > Bâtiment > Niveau > Espace > Éléments, tout replié par défaut, flèches, cases à cocher */
  function ligne(key, niveauIndent, nom, sous, o) {
    o = o || {}; var open = S.ouvert[key], sel = S.sel === key;
    return '<div class="ifcRow' + (sel ? ' sel' : '') + '" style="padding-left:' + (niveauIndent * 14) + 'px" data-ifc="sel" data-arg="' + esc(key) + '">' + (o.enfants ? fl(open, key) : '<span style="width:44px;flex:0 0 auto"></span>') + (o.coche !== undefined ? '<input type="checkbox" data-ifc-coche="' + esc(key) + '"' + (o.coche ? ' checked' : '') + (o.indet ? ' data-indet="1"' : '') + ' aria-label="Importer">' : '') + '<span class="n" title="' + esc(nom) + '">' + esc(nom) + '</span><small>' + esc(sous || '') + '</small></div>';
  }
  function arbreHtml() {
    var M = S.M, o = '', bats = M.batiments;
    o += ligne('p', 0, M.projet.nom, 'projet', { enfants: true }); if (!S.ouvert['p'] && S.ouvert['p'] !== false) S.ouvert['p'] = false;
    if (!S.ouvert['p']) return o;
    bats.forEach(function (b) {
      var kb = 'b' + b.id, nivs = M.niveaux.filter(function (n) { return n.batimentId === b.id; });
      o += ligne(kb, 1, b.nom, nivs.length + ' niveau(x)', { enfants: true }); if (!S.ouvert[kb]) return;
      nivs.slice().sort(function (a, c) { return a.cote - c.cote; }).forEach(function (n) {
        var kn = 'n' + n.id, esps = M.espaces.filter(function (s) { return s.niveauId === n.id && s.parentEspaceId == null; }), nb = n.elements.length;
        o += ligne(kn, 2, n.nom, fr(n.cote, 2) + ' m · ' + esps.length + ' pièce(s) · ' + nb + ' élém.', { enfants: true, coche: S.nivCoche[n.id] }); if (!S.ouvert[kn]) return;
        esps.forEach(function (s) { o += arbreEspace(s, 3); });
        var hors = n.elements.map(function (i) { return S.parId.el[i]; }).filter(function (e) { return e && e.espaceId == null; });
        if (hors.length) { var kh = 'h' + n.id; o += ligne(kh, 3, 'Éléments du niveau (hors pièce)', hors.length + '', { enfants: true }); if (S.ouvert[kh]) o += groupesCat(hors, 4, kh); }
      });
    });
    return o;
  }
  function arbreEspace(s, lv) {
    var M = S.M, ks = 's' + s.id, fils = M.espaces.filter(function (x) { return x.parentEspaceId === s.id; }), els = M.elements.filter(function (e) { return e.espaceId === s.id; });
    var o = ligne(ks, lv, s.nom, (s.surface != null ? fr(s.surface, 1) + ' m²' : 'sans contour') + ' · ' + els.length + ' élém.', { enfants: fils.length + els.length > 0, coche: !S.excluEsp[s.id] });
    if (S.ouvert[ks]) { fils.forEach(function (f) { o += arbreEspace(f, lv + 1); }); o += groupesCat(els, lv + 1, ks); }
    return o;
  }
  function groupesCat(els, lv, kp) {
    var g = {}, o = ''; els.forEach(function (e) { (g[e.cat] = g[e.cat] || []).push(e); });
    Object.keys(g).sort().forEach(function (c) {
      var k = 'c' + kp + ':' + c, ex = g[c].filter(function (e) { return !S.excluEl[e.id]; }).length;
      o += ligne(k, lv, nomCat(c), g[c].length + '', { enfants: true, coche: ex > 0, indet: ex > 0 && ex < g[c].length }); if (!S.ouvert[k]) return;
      var lim = S.limite[k] || 200; g[c].slice(0, lim).forEach(function (e) { o += ligne('e' + e.id, lv + 1, e.nom, e.typeNom || e.classe, { coche: !S.excluEl[e.id] }); });
      if (g[c].length > lim) o += '<div class="ifcRow" style="padding-left:' + ((lv + 1) * 14) + 'px">' + btn('plus', 'Afficher la suite (' + (g[c].length - lim) + ')', { arg: k }) + '</div>';
    });
    return o;
  }
  function majArbre() { var t = OV && OV.querySelector('#ifcTree'); if (!t) return; var sc = t.scrollTop; t.innerHTML = arbreHtml(); t.scrollTop = sc; t.querySelectorAll('[data-indet]').forEach(function (i) { i.indeterminate = true; }); var b = OV.querySelector('.ifcTab:last-child .ifcNote'); if (b) b.textContent = nbCoches(); }
  function filtreImport() { var nv = {}; Object.keys(S.nivCoche).forEach(function (k) { nv[k] = S.nivCoche[k]; }); return { categories: S.importCats, niveaux: nv, excluEl: S.excluEl, excluEsp: S.excluEsp }; }

  /* ---------- informations sur l'objet sélectionné ---------- */
  function infoHtml() {
    var k = S.sel, M = S.M; if (k && k[0] === 'o') { var ot = S.ouv.pts.find(function (q) { return 'o' + q.id === k; }); if (ot) { var tk2 = (ST().tasks || []).find(function (t) { return t.id === ot.id; }) || {}, lm = tk2.liaisonMaquette || {}; return '<b>' + esc(ot.nom) + '</b> <span class="ifcChip">ouvrage de Bina</span><br>Lot : ' + esc((S.ouv.data.lots.find(function (L) { return L.id === ot.lot; }) || {}).nom || '—') + '<br>Position dans la maquette : x ' + fr(ot.x, 3) + ' m · y ' + fr(ot.y, 3) + ' m · z ' + fr(lm.zRel || 0, 3) + ' m au-dessus du niveau <span class="ifcNote">(' + esc(ot.source || '') + ')</span><br>' + (lm.hoteGuid ? 'Mur hôte : ' + esc(lm.hoteGuid) : '<span class="ifcNote">Pas de mur hôte trouvé à moins de 3 m.</span>'); } }
    if (!k) return '<span class="ifcNote">Touchez un élément dans l’arbre ou sur la vue pour voir ses informations.</span>';
    var o = null, kind = k[0], id = +k.slice(1); if (kind === 'e') o = S.parId.el[id]; else if (kind === 's') o = S.parId.esp[id]; else if (kind === 'n') o = S.parId.niv[id];
    if (!o) return '<span class="ifcNote">Sélection : ' + esc(k) + '</span>';
    var h = '<b>' + esc(o.nom) + '</b>' + (o.classe ? ' <span class="ifcChip">' + esc(o.classe) + '</span>' : '') + '<br><span class="ifcNote">GUID ' + esc(o.guid || '—') + '</span><br>';
    if (kind === 'e' && S.M.source === 'dwfx') { h += (o.famille ? 'Famille : ' + esc(o.famille) + (o.typeNom ? ' · Type : ' + esc(o.typeNom.replace(/^[^:]*:/, '')) : '') + '<br>' : '') + 'Id Revit ' + esc(o.idRevit) + ' · Guid ' + esc(o.guidRevit || '—') + (o.ifcGuid ? '<br>Identifiant IFC ' + esc(o.ifcGuid) : '') + '<br>Catégorie : <b>' + esc(nomCat(o.cat)) + (o.sousCat ? ' (' + esc(o.sousCat) + ')' : '') + '</b> <span class="ifcNote">déduite des propriétés : ' + esc(o.catRaison || '') + '</span><br>' + (o.niveauNom ? 'Niveau (propriété) : ' + esc(o.niveauNom) + '<br>' : '') + ((o.feuilles || []).length ? 'Feuilles : ' + o.feuilles.map(function (i) { var f = S.M.feuilles[i]; return esc(f ? f.titre : i); }).join(' ; ') + '<br>' : '') + (function () { var q = I.qteMaquette(o); return '<b>' + I.LIB_QTE + '</b> : ' + fr(q.principale.v) + ' ' + q.principale.u + ' <span class="ifcNote">(' + esc(q.origine) + ')</span><br>'; })() + (o.lienIfc ? '<span class="ifcChip">relié à l’IFC par ' + (o.lienIfc.par === 'guid' ? 'GUID' : 'Id Revit') + '</span>' + (o.lienIfc.conflit ? ' <span class="ifcKo">catégorie IFC différente : ' + esc(nomCat(o.lienIfc.conflit.ifc)) + '</span>' : '') + '<br>' : ''); h += '';
    }
    if (kind === 'e' && S.M.source !== 'dwfx') {
      h += (o.typeNom ? 'Type : ' + esc(o.typeNom) + '<br>' : '') + (o.niveauId != null && S.parId.niv[o.niveauId] ? 'Niveau : ' + esc(S.parId.niv[o.niveauId].nom) + '<br>' : '') + (o.espaceId != null && S.parId.esp[o.espaceId] ? 'Pièce : ' + esc(S.parId.esp[o.espaceId].nom) + (o.espaceDeduit ? ' (déduite de la position)' : '') + '<br>' : '');
      var q = I.qteMaquette(o), v = q.valeurs; h += '<b>' + I.LIB_QTE + '</b> : ' + fr(q.principale.v) + ' ' + q.principale.u + ' <span class="ifcNote">(' + esc(q.origine) + ')</span><br>';
      var det = []; ['longueur', 'largeur', 'epaisseur', 'hauteur', 'surface', 'volume'].forEach(function (c) { if (v[c] != null) det.push(c + ' ' + fr(v[c]) + (c === 'surface' ? ' m²' : c === 'volume' ? ' m³' : ' m')); }); if (det.length) h += '<span class="ifcNote">' + det.join(' · ') + '</span><br>';
      if (o.materiau) h += 'Matériau : ' + esc(o.materiau.nom) + (o.materiau.couches && o.materiau.couches.length > 1 ? ' <span class="ifcNote">(' + o.materiau.couches.map(function (c) { return esc(c.nom) + (c.epaisseur ? ' ' + fr(c.epaisseur * 100, 1) + ' cm' : ''); }).join(' + ') + ')</span>' : '') + '<br>';
      if (o.classification) h += 'Classement du fichier : ' + o.classification.map(function (c) { return esc((c.systeme ? c.systeme + ' ' : '') + c.code + (c.nom ? ' — ' + c.nom : '')); }).join(' ; ') + '<br>';
    } else if (kind === 's') { h += 'Surface : ' + fr(o.surface) + ' m² <span class="ifcNote">(' + esc(o.surfaceSource || '—') + ')</span>' + (o.hauteur ? ' · hauteur ' + fr(o.hauteur) + ' m' : '') + (o.ecartAire != null ? '<br><span class="ifcKo">Écart de ' + fr(o.ecartAire * 100, 1) + ' % entre le contour et la surface du fichier.</span>' : '') + '<br>'; }
    else if (kind === 'n') { h += 'Cote : ' + fr(o.cote) + ' m' + (o.hauteur ? ' · hauteur ' + fr(o.hauteur) + ' m' : '') + '<br>'; }
    var defs = (o.defs || []).map(function (i) { return M.defs[i]; }).filter(function (d) { return d && !d.vide; });
    if (defs.length) h += '<div style="margin-top:4px">' + defs.slice(0, 12).map(function (d) { return '<details><summary>' + esc(d.n) + '</summary><table>' + Object.keys(d.v).slice(0, 40).map(function (k2) { var x = d.v[k2]; return '<tr><td>' + esc(k2) + '</td><td>' + esc(typeof x.v === 'boolean' ? (x.v ? 'oui' : 'non') : (typeof x.v === 'number' ? fr(x.v, 3) : x.v)) + (x.u ? ' ' + esc(x.u) : '') + '</td></tr>'; }).join('') + '</table></details>'; }).join('') + '</div>';
    return h;
  }
  function majInfo() { if (S && S.emb) { embFiche(); return; } var i = OV && OV.querySelector('#ifcInfo'); if (i) i.innerHTML = infoHtml(); }

  /* ---------- plan 2D (canvas) ---------- */
  var C2 = { cx: 0, cy: 0, k: 1, drag: null, pts: {} };
  function nivCourant() { return S.parId.niv[S.nivSel]; }
  function visibleEl(e) { return S.visCats[e.cat] !== false && (!S.emb || embOk(e)); }
  function dessinOk(it) { return S.visCats[it.cat] !== false && (!S.emb || embOkId(it.eid)); }
  function ajuster2d() {
    var n = nivCourant(), cv = OV.querySelector('#ifcC2'); if (!cv || !n) return; var b = boite2d(n); if (!b) { C2.k = 1; return; }
    var r = cv.getBoundingClientRect(), w = Math.max(10, r.width), h = Math.max(10, r.height), W2 = b[2] - b[0] || 1, H2 = b[3] - b[1] || 1; C2.k = Math.min(w / W2, h / H2) * 0.9; C2.cx = (b[0] + b[2]) / 2; C2.cy = (b[1] + b[3]) / 2;
  }
  function boite2d(n) {
    var pts = []; if (n.vec && n.vec.dessin && n.vec.dessin.length) { n.vec.dessin.forEach(function (it) { if (!dessinOk(it)) return; it.polys.forEach(function (pl) { pl.pts.forEach(function (p) { pts.push(p); }); }); }); if (pts.length) { var xs = pts.map(function (p) { return p[0]; }).sort(function (a, b) { return a - b; }), ys = pts.map(function (p) { return p[1]; }).sort(function (a, b) { return a - b; }), k0 = Math.floor(pts.length * 0.01), k1 = Math.ceil(pts.length * 0.99) - 1; return [xs[k0], ys[k0], xs[k1], ys[k1]]; /* cadrage sans les rares objets très éloignés */ } } S.M.elements.forEach(function (e) { if (e.niveauId === n.id && e.contour && visibleEl(e)) e.contour.forEach(function (p) { pts.push(p); }); }); S.M.espaces.forEach(function (s) { if (s.niveauId === n.id && s.poly) s.poly.forEach(function (p) { pts.push(p); }); S.M.espaces.forEach(function () { }); if (s.niveauId === n.id && s.pt) pts.push(s.pt); });
    S.M.elements.forEach(function (e) { if (e.niveauId === n.id && !e.contour && e.pt) pts.push(e.pt); }); if (!pts.length) return null; return G.IfcGeom ? G.IfcGeom.boite(pts) : (function () { var x0 = 1e18, y0 = 1e18, x1 = -1e18, y1 = -1e18; pts.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }); return [x0, y0, x1, y1]; })();
  }
  function hl2Has(id) { return !!(S && S.hl2 && S.hl2.indexOf('e' + id) >= 0); }
  function dessiner2d(garder) {
    var cv = OV && OV.querySelector('#ifcC2'); if (!cv) return; var r = cv.parentNode.getBoundingClientRect(), dpr = window.devicePixelRatio || 1; cv.width = Math.max(10, r.width) * dpr; cv.height = Math.max(10, r.height) * dpr;
    var g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); var sombre = document.documentElement.getAttribute('data-theme') === 'sombre'; g.fillStyle = sombre ? '#14130c' : '#fff'; g.fillRect(0, 0, r.width, r.height);
    if (S.vue !== '2d') return; var n = nivCourant(); if (!n) { g.fillStyle = '#888'; g.fillText('Aucun niveau', 20, 30); return; }
    if (!garder && !C2.init) { ajuster2d(); C2.init = true; } if (!garder) { ajuster2d(); }
    var X = function (x) { return r.width / 2 + (x - C2.cx) * C2.k; }, Y = function (y) { return r.height / 2 - (y - C2.cy) * C2.k; };
    var ink = sombre ? '#F5D86B' : '#2b2f33', sel = S.sel, selId = sel ? +sel.slice(1) : null, selK = sel ? sel[0] : '';
    var polyPath = function (pts) { g.beginPath(); pts.forEach(function (p, i) { if (i) g.lineTo(X(p[0]), Y(p[1])); else g.moveTo(X(p[0]), Y(p[1])); }); g.closePath(); };
    S.M.espaces.forEach(function (s) { if (s.niveauId !== n.id) return; if (s.poly) { polyPath(s.poly); g.fillStyle = (selK === 's' && selId === s.id) ? 'rgba(242,194,0,.55)' : (sombre ? 'rgba(242,194,0,.12)' : '#eef3f7'); g.fill(); g.strokeStyle = sombre ? '#F2C200' : '#9fb3c2'; g.lineWidth = 1; g.stroke(); var c = G.IfcGeom ? G.IfcGeom.centroide(s.poly) : s.poly[0]; if (C2.k > 8) { g.fillStyle = ink; g.font = '12px sans-serif'; g.textAlign = 'center'; g.fillText(s.nom, X(c[0]), Y(c[1])); } } else if (s.pt) { g.fillStyle = (selK === 's' && selId === s.id) ? '#F2C200' : '#9fb3c2'; g.beginPath(); g.arc(X(s.pt[0]), Y(s.pt[1]), 6, 0, 7); g.fill(); g.fillStyle = ink; g.font = '12px sans-serif'; g.textAlign = 'left'; g.fillText(s.nom, X(s.pt[0]) + 9, Y(s.pt[1]) + 4); } });
    if (n.vec && n.vec.dessin && n.vec.dessin.length) {
      n.vec.dessin.forEach(function (it) {
        if (!dessinOk(it)) return; var on = (selK === 'e' && selId === it.eid) || hl2Has(it.eid), col = on ? '#F2C200' : (CAT_COUL[it.cat] || '#999'); g.strokeStyle = col; g.fillStyle = col; g.lineWidth = on ? 2.5 : 1; g.lineJoin = 'round';
        it.polys.forEach(function (pl) { if (pl.pts.length < 2) return; g.beginPath(); pl.pts.forEach(function (p, i) { if (i) g.lineTo(X(p[0]), Y(p[1])); else g.moveTo(X(p[0]), Y(p[1])); }); if (pl.closed) { g.closePath(); g.globalAlpha = on ? 0.6 : 0.22; g.fill(); g.globalAlpha = 1; } g.stroke(); });
      });
      return;
    }
    S.M.elements.forEach(function (e) {
      if (e.niveauId !== n.id || !visibleEl(e)) return; var on = (selK === 'e' && selId === e.id) || hl2Has(e.id); var hors = S.cote2d != null && e.zmin != null && (e.zmax < S.cote2d - 0.001 || e.zmin > S.cote2d + 0.001); g.globalAlpha = hors ? 0.18 : 1; g.fillStyle = on ? '#F2C200' : (CAT_COUL[e.cat] || '#999'); g.strokeStyle = on ? '#F2C200' : (CAT_COUL[e.cat] || '#999');
      if (e.cat === 'mur' && e.axe && e.rempli >= 0.75) { g.lineWidth = Math.max(1.5, e.axe.W * C2.k); g.lineCap = 'butt'; g.strokeStyle = on ? '#F2C200' : ink; g.beginPath(); g.moveTo(X(e.axe.a[0]), Y(e.axe.a[1])); g.lineTo(X(e.axe.b[0]), Y(e.axe.b[1])); g.stroke(); }
      else if ((e.cat === 'porte' || e.cat === 'fenetre') && e.axe) { g.lineWidth = Math.max(3, 0.12 * C2.k); g.beginPath(); g.moveTo(X(e.axe.a[0]), Y(e.axe.a[1])); g.lineTo(X(e.axe.b[0]), Y(e.axe.b[1])); g.stroke(); }
      else if (e.contour) { polyPath(e.contour); if (e.cat === 'dalle' || e.cat === 'toit' || e.cat === 'revetement') { g.globalAlpha = on ? .6 : .12; g.fill(); g.globalAlpha = 1; g.lineWidth = 1; g.stroke(); } else { g.globalAlpha = on ? 1 : .85; g.fill(); g.globalAlpha = 1; } }
      else if (e.pt) { g.beginPath(); g.arc(X(e.pt[0]), Y(e.pt[1]), 4, 0, 7); g.fill(); }
      g.globalAlpha = 1;
    });
    if (S.ouv.actif) {
      if (S.ouv.estompe) { g.globalAlpha = 0.62; g.fillStyle = sombre ? '#14130c' : '#ffffff'; g.fillRect(0, 0, r.width, r.height); g.globalAlpha = 1; }
      ouvVisibles().forEach(function (p) { if (S.nivSel !== 'tous' && p.niveauId !== n.id) return; var on = S.sel === 'o' + p.id; g.beginPath(); g.arc(X(p.x), Y(p.y), on ? 9 : 6, 0, 7); g.fillStyle = p.couleur; g.fill(); g.lineWidth = on ? 3 : 1.5; g.strokeStyle = on ? '#F2C200' : '#ffffff'; g.stroke(); });
    }
    if (!S.M.espaces.length && !S.M.elements.some(function (e) { return e.niveauId === n.id; })) { g.fillStyle = '#888'; g.font = '14px sans-serif'; g.textAlign = 'left'; g.fillText('Rien à dessiner sur ce niveau (le fichier ne contient pas de géométrie).', 16, 28); }
  }
  function toWorld(ev) { var cv = OV.querySelector('#ifcC2'), r = cv.getBoundingClientRect(); return [C2.cx + (ev.clientX - r.left - r.width / 2) / C2.k, C2.cy - (ev.clientY - r.top - r.height / 2) / C2.k]; }
  function pick2d(p) {
    if (S.ouv.actif) { var oh = null, od = 12 / C2.k, nn0 = nivCourant(); ouvVisibles().forEach(function (q) { if (S.nivSel !== 'tous' && nn0 && q.niveauId !== nn0.id) return; var d = Math.hypot(p[0] - q.x, p[1] - q.y); if (d < od) { od = d; oh = 'o' + q.id; } }); if (oh) return oh; }
    var n = nivCourant(), best = null, bd = 12 / C2.k, Gm = G.IfcGeom; if (!n || !Gm) return null;
    if (n.vec && n.vec.dessin && n.vec.dessin.length) { n.vec.dessin.forEach(function (it) { if (!dessinOk(it)) return; var d = 1e9; it.polys.forEach(function (pl) { if (pl.closed && pl.pts.length >= 3 && Gm.dansPoly(p, pl.pts)) d = Math.min(d, 0); for (var i = 1; i < pl.pts.length; i++) d = Math.min(d, segDist(p, pl.pts[i - 1], pl.pts[i])); }); if (d < bd) { bd = d; best = 'e' + it.eid; } }); return best; }
    S.M.elements.forEach(function (e) { if (e.niveauId !== n.id || !visibleEl(e)) return; var d = 1e9; if (e.axe && (e.cat === 'mur' || e.cat === 'porte' || e.cat === 'fenetre') && e.rempli >= 0.75) { d = segDist(p, e.axe.a, e.axe.b) - e.axe.W / 2; } else if (e.contour) { d = Gm.dansPoly(p, e.contour) ? 0 : Gm.distancePoly(p, e.contour); if (d === 0 && (e.cat === 'dalle' || e.cat === 'toit' || e.cat === 'revetement')) d = bd * 0.9; } else if (e.pt) d = Math.hypot(p[0] - e.pt[0], p[1] - e.pt[1]); if (d < bd) { bd = d; best = 'e' + e.id; } });
    if (!best) S.M.espaces.forEach(function (s) { if (s.niveauId === n.id && s.poly && Gm.dansPoly(p, s.poly)) best = 's' + s.id; });
    return best;
  }
  function segDist(p, a, b) { var dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, t = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0; return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); }
  function souris2d(e) {
    var cv = e.target; if (e.type === 'wheel') { e.preventDefault(); var f = e.deltaY < 0 ? 1.15 : 1 / 1.15, w0 = toWorld(e); C2.k *= f; var w1 = toWorld(e); C2.cx += w0[0] - w1[0]; C2.cy += w0[1] - w1[1]; dessiner2d(true); return; }
    if (e.type === 'pointerdown') { C2.pts[e.pointerId] = [e.clientX, e.clientY]; C2.drag = { x: e.clientX, y: e.clientY, cx: C2.cx, cy: C2.cy, moved: false, d0: pinch() }; try { cv.setPointerCapture(e.pointerId); } catch (x) { } return; }
    if (e.type === 'pointermove' && C2.drag && C2.pts[e.pointerId]) { C2.pts[e.pointerId] = [e.clientX, e.clientY]; var ks = Object.keys(C2.pts); if (ks.length === 2) { var d = pinch(); if (C2.drag.d0 && d) { C2.k *= d / C2.drag.d0; C2.drag.d0 = d; dessiner2d(true); } return; } var dx = e.clientX - C2.drag.x, dy = e.clientY - C2.drag.y; if (Math.abs(dx) + Math.abs(dy) > 4) C2.drag.moved = true; C2.cx = C2.drag.cx - dx / C2.k; C2.cy = C2.drag.cy + dy / C2.k; dessiner2d(true); return; }
    if (e.type === 'pointerup' || e.type === 'pointercancel') { var mv = C2.drag && C2.drag.moved; delete C2.pts[e.pointerId]; if (!Object.keys(C2.pts).length) { if (e.type === 'pointerup' && !mv) { if (S && S.emb && S.emb.pose) { var cr = cv.getBoundingClientRect(), wp = toWorld(e); embPose({ x: Math.round((e.clientX - cr.left) / cr.width * 1000) / 10, y: Math.round((e.clientY - cr.top) / cr.height * 1000) / 10, vue: 'plan', point: [r2(wp[0]), r2(wp[1])], niveau: S.nivSel }); } else { var k = pick2d(toWorld(e)); choisir(k, true); } } C2.drag = null; } }
  }
  function pinch() { var ks = Object.keys(C2.pts); if (ks.length < 2) return 0; var a = C2.pts[ks[0]], b = C2.pts[ks[1]]; return Math.hypot(a[0] - b[0], a[1] - b[1]); }

  /* sélection arbre <-> vue */
  function choisir(k, depuisVue) {
    S.hl2 = null; S.sel = k; if (k && k[0] !== 'o') { var kind = k[0], id = +k.slice(1), o = kind === 'e' ? S.parId.el[id] : kind === 's' ? S.parId.esp[id] : null; if (o && o.niveauId != null && S.nivSel !== 'tous' && o.niveauId !== S.nivSel) { S.nivSel = o.niveauId; } if (depuisVue && o) { ouvrirChemin(o, kind); } }
    majArbre(); majInfo(); if (S.vue === '2d') dessiner2d(true); else maj3dSel();
    if (S.emb && S.emb.onSel) { try { S.emb.onSel(k); } catch (e) { } }
    if (depuisVue) { var r = OV.querySelector('.ifcRow.sel'); if (r && r.scrollIntoView) r.scrollIntoView({ block: 'nearest' }); }
  }
  function ouvrirChemin(o, kind) {
    S.ouvert['p'] = true; var n = S.parId.niv[o.niveauId]; if (n) { S.ouvert['b' + n.batimentId] = true; S.ouvert['n' + n.id] = true; }
    if (kind === 's') { var s = o; while (s && s.parentEspaceId != null) { s = S.parId.esp[s.parentEspaceId]; if (s) S.ouvert['s' + s.id] = true; } }
    if (kind === 'e') { if (o.espaceId != null) { var sp = S.parId.esp[o.espaceId], ks = 's' + o.espaceId; while (sp) { S.ouvert['s' + sp.id] = true; sp = sp.parentEspaceId != null ? S.parId.esp[sp.parentEspaceId] : null; } S.ouvert['c' + ks + ':' + o.cat] = true; } else if (n) { S.ouvert['h' + n.id] = true; S.ouvert['ch' + n.id + ':' + o.cat] = true; } }
  }

  /* ---------- vue 3D (Three.js chargé à la demande) : détail adaptatif, plans de coupe ---------- */
  var T3 = null;
  function stop3d() { if (T3) { try { cancelAnimationFrame(T3.raf); T3.renderer.dispose(); if (T3.geo) T3.geo.dispose(); if (T3.cv && T3.cv.parentNode) T3.cv.parentNode.removeChild(T3.cv); } catch (e) { } T3 = null; } }
  function ouvrir3d() {
    var cvw = OV && OV.querySelector('#ifcCv'); if (!cvw) return; var c2 = OV.querySelector('#ifcC2'); if (c2) c2.style.display = 'none';
    if (!S.geo) { cvw.insertAdjacentHTML('beforeend', '<div class="ifcCard ifcNote">Ce fichier ne contient pas de géométrie en 3D : la vue 3D n’est pas disponible (le plan 2D reste disponible).</div>'); return; }
    cvw.insertAdjacentHTML('beforeend', '<div id="ifc3Msg" class="ifcCard ifcNote">Chargement de la vue 3D…</div>');
    import(BASE + 'three.module.min.js').then(function (TH) { if (!OV || S.vue !== '3d') return; var m = OV.querySelector('#ifc3Msg'); if (m) m.remove(); init3d(TH); }).catch(function () { var m = OV && OV.querySelector('#ifc3Msg'); if (m) m.textContent = 'La vue 3D n’a pas pu être chargée (hors connexion avant la première utilisation ?). Le plan 2D reste disponible.'; });
  }
  /* mesure rapide de la capacité de l'appareil : rendu logiciel, peu de mémoire ou peu de cœurs = appareil faible */
  function capacite(gl) {
    var faible = false, raison = ''; try { var ext = gl.getExtension('WEBGL_debug_renderer_info'), r = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : ''; if (/swiftshader|llvmpipe|software|basic render/i.test(r)) { faible = true; raison = 'rendu graphique logiciel (pas de carte graphique)'; } } catch (e) { }
    if (!faible && navigator.deviceMemory && navigator.deviceMemory <= 2) { faible = true; raison = 'peu de mémoire'; } if (!faible && navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2) { faible = true; raison = 'peu de cœurs de calcul'; }
    return { faible: faible, raison: raison };
  }
  function detailEffectif() { return S.detail3d === 'boites' ? 'boites' : (S.detail3d === 'complet' ? 'complet' : (T3 && T3.auto === 'boites' ? 'boites' : 'complet')); }
  function init3d(TH) {
    var cvw = OV.querySelector('#ifcCv'), r = cvw.getBoundingClientRect(), canvas = document.createElement('canvas'); cvw.appendChild(canvas);
    var rd; try { rd = new TH.WebGLRenderer({ canvas: canvas, antialias: true }); } catch (e) { canvas.remove(); cvw.insertAdjacentHTML('beforeend', '<div class="ifcCard ifcNote">Votre appareil ne permet pas l’affichage 3D. Le plan 2D reste disponible.</div>'); return; }
    var sombre = document.documentElement.getAttribute('data-theme') === 'sombre'; rd.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); rd.setClearColor(sombre ? 0x14130c : 0xffffff, 1); rd.localClippingEnabled = true;
    var sc = new TH.Scene(), cam = new TH.PerspectiveCamera(45, r.width / r.height, 0.1, 5000); sc.add(new TH.HemisphereLight(0xffffff, 0x666666, 1.1)); var dl = new TH.DirectionalLight(0xffffff, 0.8); dl.position.set(50, 100, 30); sc.add(dl);
    T3 = { TH: TH, renderer: rd, scene: sc, cam: cam, cv: canvas, rot: [0.7, 0.9], dist: 50, cible: new TH.Vector3(), group: new TH.Group(), raf: 0, drag: null, planes: [], helpers: [], fps: { n: 0, t: 0, v: null }, cap: capacite(rd.getContext()) };
    T3.auto = (S.detail3d === 'auto' && T3.cap.faible) ? 'boites' : 'complet'; if (T3.auto === 'boites') S.msg3d = 'Vue simplifiée en boîtes : ' + T3.cap.raison + '. Vous pouvez choisir le détail complet.';
    T3.group.rotation.x = -Math.PI / 2; sc.add(T3.group); construire3d(); cadrer3d(); embRestaurer(); majCoupes(); majBarre3d();
    canvas.addEventListener('pointerdown', function (e) { T3.drag = { x: e.clientX, y: e.clientY, r: T3.rot.slice(), moved: false, shift: e.shiftKey || e.button === 2 || e.button === 1, c: T3.cible.clone() }; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', function (e) { var d = T3.drag; if (!d) return; var dx = e.clientX - d.x, dy = e.clientY - d.y; if (Math.abs(dx) + Math.abs(dy) > 4) d.moved = true; if (d.shift) { var k = T3.dist * 0.0015, ca = Math.cos(T3.rot[1]), sa = Math.sin(T3.rot[1]); T3.cible.x = d.c.x - (dx * ca) * k; T3.cible.z = d.c.z - (dx * sa) * k; T3.cible.y = d.c.y + dy * k; } else { T3.rot[1] = d.r[1] - dx * 0.008; T3.rot[0] = Math.max(-1.5, Math.min(1.5, d.r[0] + dy * 0.008)); } });
    canvas.addEventListener('pointerup', function (e) { var d = T3 && T3.drag; T3.drag = null; if (d && !d.moved) pick3d(e); });
    canvas.addEventListener('wheel', function (e) { e.preventDefault(); T3.dist *= e.deltaY > 0 ? 1.1 : 0.9; }, { passive: false });
    /* pincement à deux doigts : zoom (les glisser à un doigt font tourner la vue) */
    var pp = {}, pdist = function () { var k = Object.keys(pp); return k.length === 2 ? Math.hypot(pp[k[0]][0] - pp[k[1]][0], pp[k[0]][1] - pp[k[1]][1]) : 0; };
    canvas.addEventListener('pointerdown', function (e) { pp[e.pointerId] = [e.clientX, e.clientY]; if (Object.keys(pp).length === 2) { T3.drag = null; T3.pd = pdist(); } });
    canvas.addEventListener('pointermove', function (e) { if (!pp[e.pointerId]) return; pp[e.pointerId] = [e.clientX, e.clientY]; if (Object.keys(pp).length === 2) { var d = pdist(); T3.drag = null; if (T3.pd && d) T3.dist *= T3.pd / d; T3.pd = d; } });
    var finP = function (e) { delete pp[e.pointerId]; if (T3) T3.pd = 0; }; canvas.addEventListener('pointerup', finP); canvas.addEventListener('pointercancel', finP);
    (function boucle() {
      if (!T3) return; var c = T3.cam, d = T3.dist; c.position.set(T3.cible.x + d * Math.cos(T3.rot[0]) * Math.sin(T3.rot[1]), T3.cible.y + d * Math.sin(T3.rot[0]), T3.cible.z + d * Math.cos(T3.rot[0]) * Math.cos(T3.rot[1])); c.lookAt(T3.cible);
      var rr = cvw.getBoundingClientRect(); if (canvas.width !== Math.floor(rr.width * rd.getPixelRatio())) { rd.setSize(rr.width, rr.height, false); c.aspect = rr.width / rr.height; c.updateProjectionMatrix(); }
      var t = performance.now(); rd.render(sc, c);
      /* images par seconde : mesurées sur 1,5 s ; en mode automatique et en détail complet, trop lent = bascule en boîtes */
      var F = T3.fps; if (!F.t) { F.t = t; F.n = 0; } F.n++; if (t - F.t > 1500) { F.v = Math.round(F.n * 1000 / (t - F.t) * 10) / 10; if (S.detail3d === 'auto' && T3.auto === 'complet' && F.v < 18 && !T3.bascule) { T3.bascule = true; T3.auto = 'boites'; S.msg3d = 'Appareil trop lent pour le détail complet (' + fr(F.v, 0) + ' images par seconde) : vue simplifiée en boîtes. Vous pouvez forcer le détail complet.'; construire3d(); majCoupes(); } F.t = t; F.n = 0; majBarre3d(); }
      T3.raf = requestAnimationFrame(boucle);
    })();
  }
  function partsVisibles() {
    var n = S.nivSel === 'tous' ? null : nivCourant(), g = S.geo, out = [];
    g.parts.forEach(function (p, i) { var e = S.parId.el[p.id]; if (!e || !visibleEl(e)) return; if (n && e.niveauId !== n.id) return; out.push(i); });
    return out;
  }
  function construire3d() {
    var TH = T3.TH, g = S.geo, vis = partsVisibles(), boites = detailEffectif() === 'boites', o = g.origine || [0, 0, 0];
    var nV = 0, nT = 0; vis.forEach(function (i) { var p = g.parts[i]; if (boites && !p.boite) { nV += 8; nT += 12; } else { nV += p.nV; nT += p.nT; } });
    var pos = new Float32Array(nV * 3), col = new Float32Array(nV * 3), idx = new Uint32Array(nT * 3), vo = 0, io = 0; T3.ordre = []; T3.fin = []; T3.partPos = {};
    var CUBE = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7];
    vis.forEach(function (i) {
      var p = g.parts[i], e = S.parId.el[p.id], c = new TH.Color(CAT_COUL[e.cat] || '#999999'), base = vo;
      if (boites && !p.boite && e.bbox) { var b = e.bbox, x0 = b[0] - o[0], y0 = b[1] - o[1], z0 = b[2] - o[2], x1 = b[3] - o[0], y1 = b[4] - o[1], z1 = b[5] - o[2], v8 = [x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0, x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1]; pos.set(v8, vo * 3); for (var k = 0; k < 8; k++) { col[(vo + k) * 3] = c.r; col[(vo + k) * 3 + 1] = c.g; col[(vo + k) * 3 + 2] = c.b; } for (k = 0; k < 36; k++) idx[io + k] = CUBE[k] + vo; vo += 8; io += 36; T3.partPos[p.id] = [base, 8, io - 36, 12]; }
      else { pos.set(g.pos.subarray(p.pos * 3, (p.pos + p.nV) * 3), vo * 3); for (var k2 = 0; k2 < p.nV; k2++) { col[(vo + k2) * 3] = c.r; col[(vo + k2) * 3 + 1] = c.g; col[(vo + k2) * 3 + 2] = c.b; } for (var k3 = 0; k3 < p.nT * 3; k3++) idx[io + k3] = g.idx[p.idx + k3] - p.pos + vo; T3.partPos[p.id] = [base, p.nV, io, p.nT]; vo += p.nV; io += p.nT * 3; }
      T3.ordre.push(i); T3.fin.push(io / 3);
    });
    if (T3.mesh) { T3.group.remove(T3.mesh); T3.mesh.geometry.dispose(); }
    var geom = new TH.BufferGeometry(); geom.setAttribute('position', new TH.BufferAttribute(pos, 3)); geom.setAttribute('color', new TH.BufferAttribute(col, 3)); geom.setIndex(new TH.BufferAttribute(idx, 1)); geom.computeVertexNormals(); geom.computeBoundingSphere(); T3.pos = pos; T3.idx = idx;
    T3.geo = geom; T3.mesh = new TH.Mesh(geom, new TH.MeshLambertMaterial({ vertexColors: true, side: TH.DoubleSide })); T3.group.add(T3.mesh); maj3dSel(); majCoupes(); majOuvrages3d();
  }
  function maj3dSel() {
    if (!T3 || !T3.mesh) return; var TH = T3.TH; if (T3.hl) { T3.group.remove(T3.hl); T3.hl.geometry.dispose(); T3.hl = null; }
    var ks = (S.hl2 && S.hl2.length) ? S.hl2 : (S.sel ? [S.sel] : []), segs = [], tot = 0; ks.forEach(function (k) { if (k && k[0] === 'e') { var pq = T3.partPos[+k.slice(1)]; if (pq) { var sb = T3.idx.subarray(pq[2], pq[2] + pq[3] * 3); segs.push(sb); tot += sb.length; } } }); if (!segs.length) return; var hi = new T3.idx.constructor(tot), po = 0; segs.forEach(function (sb) { hi.set(sb, po); po += sb.length; }); var g = new TH.BufferGeometry(); g.setAttribute('position', new TH.BufferAttribute(T3.pos, 3)); g.setIndex(new TH.BufferAttribute(hi, 1));
    T3.hl = new TH.Mesh(g, new TH.MeshBasicMaterial({ color: 0xF2C200, transparent: true, opacity: 0.9, depthTest: false, side: TH.DoubleSide })); T3.hl.renderOrder = 5; T3.group.add(T3.hl); majCoupes();
  }
  function cadrer3d() { var g = T3.geo; if (!g || !g.boundingSphere) return; var s = g.boundingSphere; T3.cible.set(s.center.x, s.center.z, -s.center.y); T3.dist = Math.max(5, s.radius * 2.6); }
  function pick3d(e) {
    var TH = T3.TH, rr = T3.cv.getBoundingClientRect(), v = new TH.Vector2(((e.clientX - rr.left) / rr.width) * 2 - 1, -((e.clientY - rr.top) / rr.height) * 2 + 1), ray = new TH.Raycaster(); ray.setFromCamera(v, T3.cam);
    var hs = ray.intersectObject(T3.mesh, false), h = null, i;
    if (S && S.emb && S.emb.pose) { for (i = 0; i < hs.length; i++) { if (!T3.planes.some(function (pl) { return pl.distanceToPoint(hs[i].point) < 0; })) { h = hs[i]; break; } } if (h) { var og = (S.geo && S.geo.origine) || [0, 0, 0], pt = h.point; embPose({ x: Math.round((e.clientX - rr.left) / rr.width * 1000) / 10, y: Math.round((e.clientY - rr.top) / rr.height * 1000) / 10, vue: S.emb.vue === 'coupe' ? 'coupe' : '3d', point: [r2(pt.x + og[0]), r2(-pt.z + og[1]), r2(pt.y + og[2])] }); } return; } for (i = 0; i < hs.length; i++) { if (!T3.planes.some(function (pl) { return pl.distanceToPoint(hs[i].point) < 0; })) { h = hs[i]; break; } } /* un point coupé n'est pas cliquable */
    if (!h || h.faceIndex == null) { choisir(null, false); return; }
    var lo = 0, hi = T3.fin.length - 1; while (lo < hi) { var mid = (lo + hi) >> 1; if (T3.fin[mid] > h.faceIndex) hi = mid; else lo = mid + 1; }
    var part = S.geo.parts[T3.ordre[lo]]; choisir('e' + part.id, true);
  }
  /* ---- plans de coupe (clipping planes de Three.js) : horizontal à une cote, vertical selon X ou Y, ou par niveau ; plusieurs plans, côté inversable, déplacés en direct ---- */
  function bornes() {
    if (S.bornes) return S.bornes; var b = [1e18, 1e18, 1e18, -1e18, -1e18, -1e18]; S.M.elements.forEach(function (e) { if (!e.bbox) return; for (var k = 0; k < 3; k++) { if (e.bbox[k] < b[k]) b[k] = e.bbox[k]; if (e.bbox[k + 3] > b[k + 3]) b[k + 3] = e.bbox[k + 3]; } });
    if (b[0] > b[3]) b = [0, 0, 0, 10, 10, 10]; S.bornes = { x: [b[0], b[3]], y: [b[1], b[4]], z: [b[2], b[5]] }; return S.bornes;
  }
  function nouvelleCoupe(type, niv) {
    var B = bornes(), v; S.coupes = S.coupes || []; if (S.coupes.length >= 4) { alertM('Quatre plans de coupe au plus.'); return; } var id = (S.coupeId = (S.coupeId || 0) + 1);
    if (type === 'x') v = (B.x[0] + B.x[1]) / 2; else if (type === 'y') v = (B.y[0] + B.y[1]) / 2; else if (type === 'niveau') { var n = niv != null ? S.parId.niv[niv] : nivCourant(); v = (n ? (n.zMonde != null ? n.zMonde : n.cote) : B.z[0]) + 1.2; type = 'h'; S.coupes.push({ id: id, type: 'h', val: v, inv: false, actif: true, niveau: n ? n.nom : '' }); majBarre3d(); majCoupes(); return; } else v = (B.z[0] + B.z[1]) / 2;
    S.coupes.push({ id: id, type: type, val: v, inv: false, actif: true }); majBarre3d(); majCoupes();
  }
  function majCoupes() {
    if (!T3 || !T3.mesh) { return; } var TH = T3.TH, o = (S.geo && S.geo.origine) || [0, 0, 0], B = bornes(), list = (S.coupes || []).filter(function (c) { return c.actif; }), pl = [];
    T3.helpers.forEach(function (hh) { T3.group.remove(hh); if (hh.geometry) hh.geometry.dispose(); }); T3.helpers = [];
    list.forEach(function (c) {
      /* repère du groupe (axes du fichier, centré sur l'origine du maillage) : la coupe se définit dans ce repère puis suit la rotation du groupe */
      var nrm = c.type === 'h' ? new TH.Vector3(0, 0, -1) : (c.type === 'x' ? new TH.Vector3(-1, 0, 0) : new TH.Vector3(0, -1, 0)), val = c.val - (c.type === 'h' ? o[2] : (c.type === 'x' ? o[0] : o[1]));
      if (c.inv) { nrm.negate(); val = -val; }
      var p = new TH.Plane(nrm.clone(), val); p.applyMatrix4(T3.group.matrixWorld.clone().identity().copy(new TH.Matrix4().makeRotationX(-Math.PI / 2))); pl.push(p);
      /* mise en évidence de la section : plan translucide jaune et contour */
      var tailleX = B.x[1] - B.x[0], tailleY = B.y[1] - B.y[0], tailleZ = B.z[1] - B.z[0], gx, gy, w, h, quad = new TH.Mesh(new TH.PlaneGeometry(1, 1), new TH.MeshBasicMaterial({ color: 0xF2C200, transparent: true, opacity: 0.18, side: TH.DoubleSide, depthWrite: false })), cx = (B.x[0] + B.x[1]) / 2 - o[0], cy = (B.y[0] + B.y[1]) / 2 - o[1], cz = (B.z[0] + B.z[1]) / 2 - o[2];
      if (c.type === 'h') { quad.scale.set(tailleX * 1.05, tailleY * 1.05, 1); quad.position.set(cx, cy, c.val - o[2]); } else if (c.type === 'x') { quad.scale.set(tailleY * 1.05, tailleZ * 1.05, 1); quad.rotation.y = Math.PI / 2; quad.position.set(c.val - o[0], cy, cz); } else { quad.scale.set(tailleX * 1.05, tailleZ * 1.05, 1); quad.rotation.x = Math.PI / 2; quad.position.set(cx, c.val - o[1], cz); }
      var cadre = new TH.LineSegments(new TH.EdgesGeometry(new TH.PlaneGeometry(1, 1)), new TH.LineBasicMaterial({ color: 0xF2C200 })); quad.add(cadre); quad.renderOrder = 6; T3.group.add(quad); T3.helpers.push(quad);
    });
    T3.planes = pl; [T3.mesh, T3.hl].forEach(function (m) { if (m) { m.material.clippingPlanes = pl.length ? pl : null; m.material.needsUpdate = true; } }); if (T3.ouvG) T3.ouvG.children.forEach(function (m) { m.material.clippingPlanes = pl.length ? pl : null; m.material.needsUpdate = true; });
  }
  function majBarre3d() {
    if (S && S.emb) { embFiche(); return; }
    var z = OV && OV.querySelector('#ifc3Bar'); if (!z) return; var B = bornes();
    var o = '<div style="display:flex;align-items:center;gap:4px">' + fl(S.ouvert['coupes'] !== false, 'coupes') + '<b>Coupes</b> <span class="ifcNote">' + ((S.coupes || []).length ? (S.coupes.length + ' plan(s)') : 'aucune') + '</span></div>';
    if (S.ouvert['coupes'] !== false) {
      o += btnRows([btn('cp-new', 'Coupe horizontale', { arg: 'h' }), btn('cp-new', 'Coupe verticale X', { arg: 'x' }), btn('cp-new', 'Coupe verticale Y', { arg: 'y' }), btn('cp-new', 'Coupe par niveau', { arg: 'niveau' })]);
      (S.coupes || []).forEach(function (c) {
        var ax = c.type === 'h' ? B.z : (c.type === 'x' ? B.x : B.y), nom = c.type === 'h' ? ('Horizontale' + (c.niveau ? ' (niveau ' + c.niveau + ')' : '')) : (c.type === 'x' ? 'Verticale selon X' : 'Verticale selon Y');
        o += '<div class="ifcCoupe" style="border-top:1px solid var(--line,#D6DAD3);padding:6px 0"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><label style="display:flex;align-items:center;gap:6px;min-height:44px"><input type="checkbox" data-ifc-cp-actif="' + c.id + '"' + (c.actif ? ' checked' : '') + '> ' + esc(nom) + '</label><span class="ifcChip" id="ifcCpV' + c.id + '">' + fr(c.val, 2) + ' m</span></div>' +
          '<input type="range" class="ifcCpR" data-ifc-cp-val="' + c.id + '" min="' + r2(ax[0]) + '" max="' + r2(ax[1]) + '" step="0.05" value="' + c.val + '" style="width:100%;height:44px" aria-label="Position de la coupe">' + btnRows([btn('cp-inv', c.inv ? 'Côté inversé' : 'Inverser le côté', { arg: c.id, p: c.inv }), btn('cp-del', 'Supprimer la coupe', { arg: c.id })]) + '</div>';
      });
    }

        var d = '<div class="ifcNote" style="border-top:1px solid var(--line,#D6DAD3);margin-top:6px;padding-top:6px">Détail : <b>' + (detailEffectif() === 'boites' ? 'boîtes simplifiées' : 'complet') + '</b>' + (T3 && T3.fps.v != null ? ' · ' + fr(T3.fps.v, 0) + ' images par seconde' : '') + (S.detail3d === 'auto' ? ' (choix automatique)' : '') + '</div>' + btnRows([btn('detail', 'Auto', { arg: 'auto', p: S.detail3d === 'auto' }), btn('detail', 'Détail complet', { arg: 'complet', p: S.detail3d === 'complet' }), btn('detail', 'Boîtes', { arg: 'boites', p: S.detail3d === 'boites' })]);
    o += d + (S.msg3d ? '<div class="ifcWarn" style="font-size:.85em">' + esc(S.msg3d) + '</div>' : '');
    z.innerHTML = o;
  }
  function r2(v) { return Math.round(v * 100) / 100; }

  /* ---------- liaison DWFX <-> IFC du même modèle : clé double GUID IFC + Id Revit ---------- */
  function lireModeleIfc(file) {
    return new Promise(function (ok, ko) { var w; try { w = new Worker(BASE + 'ifc-worker.js'); } catch (e) { ko(e); return; } w.onmessage = function (ev) { var d = ev.data; if (d.type === 'fin') { w.terminate(); ok(d.modele); } else if (d.type === 'erreur') { w.terminate(); ko(new Error(d.message)); } else if (d.type === 'prog' && S) { var i = OV && OV.querySelector('#ifcInfo'); if (i) i.innerHTML = '<span class="ifcNote">Lecture de l’IFC pour le recoupement : ' + esc(d.etape) + ' ' + d.pc + ' %</span>'; } }; w.onerror = function () { w.terminate(); ko(new Error('lecture impossible')); }; w.postMessage({ type: 'lire', fichier: file, nom: file.name, options: { geometrie3D: 'aucune' } }); });
  }
  function lierIfc(file) {
    var chain = G.DwfxLecteur ? Promise.resolve() : scriptCharge(BASE + '../dwfx/dwfx-lecteur.js');
    chain.then(function () { return lireModeleIfc(file); }).then(function (Mi) {
      var D = G.DwfxLecteur, res = D.relier(S.M, D.indexIfc(Mi)); S.lien = res; S.recalages = {}; var par = {}; res.paires.forEach(function (p) { if (p.f != null) (par[p.f] = par[p.f] || []).push(p); });
      Object.keys(par).forEach(function (k) { var T = D.recaler(par[k]); if (T) S.recalages[k] = T; });
      S.M.avertissements = S.M.avertissements.filter(function (a) { return !/Relié à l’IFC/.test(a); }); S.M.avertissements.push('Relié à l’IFC « ' + file.name + ' » : ' + res.lies + ' objet(s) sur ' + res.total + ' (' + res.parGuid + ' par identifiant IFC, ' + res.parTag + ' par Id Revit).');
      dessiner(); dlgLien(res, Mi);
    }).catch(function (e) { alertM('Le recoupement avec l’IFC a échoué : ' + (e && e.message)); });
  }
  function dlgLien(res, Mi) {
    var cats = Object.keys(res.parCategorie).map(function (c) { var r = res.parCategorie[c]; return '<tr><td>' + esc(nomCat(c)) + '</td><td>' + r.n + '</td><td>' + r.lies + '</td><td>' + r.accord + '</td></tr>'; }).join('');
    var rec = Object.keys(S.recalages || {}).map(function (k) { var T = S.recalages[k], f = S.M.feuilles[k]; return '<tr><td>' + esc(f ? f.titre : k) + '</td><td>' + T.n + ' / ' + T.sur + '</td><td>' + fr(T.rms, 2) + ' m</td><td>' + fr(T.angle * 180 / Math.PI, 1) + '°</td></tr>'; }).join('');
    var nv = Object.keys(res.niveauxLies || {}).map(function (k) { var n = S.parId.niv[k], l = res.niveauxLies[k]; return '<tr><td>' + esc(n ? n.nom : k) + '</td><td>' + esc(l.nom) + '</td><td>' + Math.round(l.part * 100) + ' %</td></tr>'; }).join('');
    dlg('<h3 style="margin-top:0">Recoupement avec l’IFC du même modèle</h3><p><b>' + res.lies + '</b> objets sur ' + res.total + ' sont reliés : ' + res.parGuid + ' par identifiant IFC (clé 1), ' + res.parTag + ' par Id Revit (clé 2). <b>' + res.sans + '</b> sans correspondance. ' + res.conflits + ' désaccord(s) de catégorie entre les propriétés du DWFX et la classe de l’IFC (rien n’est changé : à vous de trancher à l’import).</p><table><tr><th>Catégorie (propriétés)</th><th>Objets</th><th>Reliés</th><th>Même classe</th></tr>' + cats + '</table>' +
      (rec ? '<h3>Position des feuilles dans le repère de l’IFC</h3><p class="ifcNote">Les feuilles sont dessinées dans leur propre repère. En comparant les objets reliés, on retrouve la rotation et le décalage qui les placent dans le repère de l’IFC ; l’écart est la distance moyenne entre les centres.</p><table><tr><th>Feuille</th><th>Objets utilisés</th><th>Écart</th><th>Rotation</th></tr>' + rec + '</table>' : '') +
      (nv ? '<h3>Niveaux : correspondance proposée</h3><p class="ifcNote">Indication seulement : aucune feuille n’est fusionnée avec un niveau de l’IFC sans votre accord (le nom d’une vue et celui d’un niveau ne coïncident pas toujours).</p><table><tr><th>Feuille</th><th>Niveau de l’IFC le plus fréquent</th><th>Part</th></tr>' + nv + '</table>' : '') + btnRows([btn('x', 'Fermer', { p: true })]).replace(/data-ifc="x"/g, 'data-d="fermer"'), function (a) { if (a === 'fermer') return 'fermer'; });
  }

  /* ---------- ouvrages de Bina par-dessus la maquette : liaison, lots, estompage ---------- */
  function chargerOuvrages() {
    var st = ST(), r = I.lierOuvragesBina(st, { today: G.todayISO }); if (r.lies) { try { G.persist(); } catch (e) { } }
    var d = I.lotsOuvrages(st), guidNiv = {}; S.M.niveaux.forEach(function (n) { guidNiv[n.guid || ('projet:' + S.M.projet.guid + ':niveau:' + n.nom + ':' + n.cote)] = n; }); var pts = [], tk = {}; st.tasks.forEach(function (t) { tk[t.id] = t; });
    d.lots.forEach(function (L) { L.ids = L.ids.filter(function (id) { var t = tk[id], n = t && guidNiv[t.liaisonMaquette.niveauGuid]; if (!n) return false; pts.push({ id: id, nom: t.quoi, lot: L.id, x: t.liaisonMaquette.x, y: t.liaisonMaquette.y, z: (n.zMonde != null ? n.zMonde : n.cote) + (t.liaisonMaquette.zRel || 0), niveauId: n.id, couleur: L.couleur, source: t.liaisonMaquette.source }); return true; }); }); d.lots = d.lots.filter(function (L) { return L.ids.length; });
    S.ouv.data = d; S.ouv.pts = pts; S.ouv.liaison = r;
  }
  function ouvVisibles() { return S.ouv.actif ? S.ouv.pts.filter(function (p) { return S.ouv.lots[p.lot] !== false; }) : []; }
  function majOuvrages() { if (S.vue === '3d' && T3 && T3.mesh) majOuvrages3d(); }
  function majOuvrages3d() {
    var TH = T3.TH; if (T3.ouvG) { T3.group.remove(T3.ouvG); T3.ouvG.traverse(function (o) { if (o.geometry) o.geometry.dispose(); }); T3.ouvG = null; }
    T3.mesh.material.transparent = !!(S.ouv.actif && S.ouv.estompe); T3.mesh.material.opacity = (S.ouv.actif && S.ouv.estompe) ? 0.28 : 1; T3.mesh.material.depthWrite = !(S.ouv.actif && S.ouv.estompe); T3.mesh.material.needsUpdate = true;
    var L = ouvVisibles(); if (!L.length) return; var o = (S.geo && S.geo.origine) || [0, 0, 0], r = T3.geo && T3.geo.boundingSphere ? T3.geo.boundingSphere.radius : 20, rad = Math.max(0.15, r * 0.006), g = new TH.Group(), geo = new TH.SphereGeometry(rad, 12, 8), mats = {};
    L.forEach(function (p) { var m = mats[p.couleur] || (mats[p.couleur] = new TH.MeshBasicMaterial({ color: p.couleur, clippingPlanes: T3.planes.length ? T3.planes : null })); var me = new TH.Mesh(geo, m); me.position.set(p.x - o[0], p.y - o[1], p.z - o[2] + rad); me.userData.ouvId = p.id; g.add(me); }); T3.ouvG = g; T3.group.add(g);
  }

  /* ---------- pièces déduites des murs (lib/planvec.js + ifc-pieces.js, chargés à la demande) ---------- */
  function scriptCharge(src) { return new Promise(function (ok, ko) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { ko(new Error(src)); }; document.head.appendChild(s); }); }
  function deduirePieces() {
    var M = S.M; var info = OV.querySelector('#ifcInfo'); if (info) info.innerHTML = '<span class="ifcNote">Déduction des pièces à partir des murs…</span>';
    (G.IfcPieces && G.PlanVec ? Promise.resolve() : scriptCharge(BASE + '../planvec.js').then(function () { return scriptCharge(BASE + 'ifc-pieces.js'); })).then(function () {
      var r = G.IfcPieces.deduire(M, {}); M.propositions = []; if (r.ajout) M.avertissements = M.avertissements.filter(function (a) { return !/aucune pièce/.test(a); }); M.avertissements.push(r.ajout ? r.ajout + ' pièce(s) déduite(s) des murs, avec une confiance inférieure à 100 % : elles arrivent « à valider ».' : 'Aucune pièce fermée n’a pu être déduite des murs de ce fichier.');
      preparer(); dessiner();
    }).catch(function () { alertM('La déduction des pièces n’a pas pu démarrer (fichiers du lecteur indisponibles hors connexion avant la première utilisation).'); });
  }

  /* ---------- clics et changements ---------- */
  function clic(ev) {
    var t = ev.target, b = t.closest && t.closest('[data-ifc]'); if (!b) return; var a = b.getAttribute('data-ifc'), arg = b.getAttribute('data-arg');
    if (a === 'sel') { if (t.closest('.ifcFl') || t.tagName === 'INPUT') return; choisir(arg, false); return; }
    ev.stopPropagation();
    if (a === 'fl') { S.ouvert[arg] = !S.ouvert[arg]; if (S.etape === 'vue') { if (arg === 'filtres') dessiner(); else if (arg === 'coupes') { S.ouvert['coupes'] = (S.ouvert['coupes'] === false); majBarre3d(); } else majArbre(); } else dessiner(); return; }
    if (a === 'fermer') { fermer(); return; }
    if (a === 'retour') { S.etape = 'choix'; dessiner(); return; }
    if (a === 'choisir') { var inp = OV.querySelector('#ifcFile'); if (inp) inp.click(); return; }
    if (a === 'annuler-lecture') { if (W) { try { W.terminate(); } catch (e) { } W = null; } S.etape = 'choix'; dessiner(); return; }
    if (a === 'vue') { S.vue = arg; C2.init = false; dessiner(); return; }
    if (a === 'plus') { S.limite[arg] = (S.limite[arg] || 200) + 400; majArbre(); return; }
    if (a === 'detail') { S.detail3d = arg; S.msg3d = ''; if (T3) { T3.bascule = false; T3.fps = { n: 0, t: 0, v: null }; T3.auto = (arg === 'auto' && T3.cap.faible) ? 'boites' : 'complet'; construire3d(); } majBarre3d(); return; }
    if (a === 'ouv-sw') { S.ouv.actif = !S.ouv.actif; if (S.ouv.actif) chargerOuvrages(); majOuvrages(); dessiner(); return; }
    if (a === 'est-sw') { S.ouv.estompe = !S.ouv.estompe; majOuvrages(); dessiner(); return; }
    if (a === 'lot-sw') { S.ouv.lots[arg] = S.ouv.lots[arg] === false; majOuvrages(); dessiner(); return; }
    if (a === 'cp-new') { nouvelleCoupe(arg === 'niveau' ? 'niveau' : arg); return; }
    if (a === 'cp-inv') { var c1 = (S.coupes || []).find(function (c) { return String(c.id) === arg; }); if (c1) c1.inv = !c1.inv; majBarre3d(); majCoupes(); return; }
    if (a === 'cp-del') { S.coupes = (S.coupes || []).filter(function (c) { return String(c.id) !== arg; }); majBarre3d(); majCoupes(); return; }
    if (a === 'cote2d-off') { S.cote2d = null; dessiner(); return; }
    if (a === 'dlg-import') { dlgImport(); return; }
    if (a === 'deduire') { deduirePieces(); return; }
    if (a === 'lier-ifc') { var inp3 = document.createElement('input'); inp3.setAttribute('data-ifc-ok', '1'); inp3.type = 'file'; inp3.accept = '.ifc'; inp3.onchange = function () { if (inp3.files[0]) lierIfc(inp3.files[0]); }; inp3.click(); return; }
    if (a === 'valider-pieces') { var n3 = I.valider(ST(), { piecesSeules: true }); fin(n3); return; }
    if (a === 'reimport') { S.hist = arg; var inp2 = document.createElement('input'); inp2.setAttribute('data-ifc-ok', '1'); inp2.type = 'file'; inp2.accept = '.ifc'; inp2.onchange = function () { if (inp2.files[0]) { S.modeReimport = arg; lireFichier(inp2.files[0]); } }; inp2.click(); return; }
    if (a === 'valider-niveau') { var n = I.valider(ST(), { niveau: arg }); fin(n); return; }
    if (a === 'valider-tout') { var n2 = I.valider(ST(), {}); fin(n2); return; }
    if (a === 'annuler-import') { var r = S.rap && S.rap.annuler ? S.rap.annuler() : { ok: false, raison: 'Rien à annuler.' }; if (r.ok) { try { G.persist(); G.persistFlush(); G.renderAll(); } catch (e) { } S.etape = 'vue'; S.rap = null; dessiner(); alertM('L’import est annulé : le projet est revenu à son état d’avant.'); } else alertM(r.raison); return; }
    if (a === 'fermer-resultat') { fermer(); return; }
  }
  function fin(n) { try { G.persist(); G.persistFlush(); G.renderAll(); } catch (e) { } try { G.clipToast('Validé : ' + n.pieces + ' pièce(s), ' + n.elements + ' ouvrage(s).'); } catch (e) { } dessiner(); }
  function chg(ev) {
    var t = ev.target;
    if (t.id === 'ifcFile') { if (t.files && t.files[0]) lireFichier(t.files[0]); return; }
    if (t.getAttribute('data-ifc-sel') === 'niv') { S.nivSel = t.value === 'tous' ? 'tous' : +t.value; C2.init = false; if (S.vue === '3d' && T3) { construire3d(); cadrer3d(); } else dessiner2d(); return; }
    var ca = t.getAttribute('data-ifc-cp-actif'); if (ca) { var cc = (S.coupes || []).find(function (q) { return String(q.id) === ca; }); if (cc) cc.actif = t.checked; majCoupes(); return; }
    var c = t.getAttribute('data-ifc-cat'); if (c) { S.visCats[c] = t.checked; if (S.vue === '3d' && T3) construire3d(); else dessiner2d(true); return; }
    var k = t.getAttribute('data-ifc-coche'); if (k) { cocher(k, t.checked); majArbre(); return; }
  }
  function cocher(k, v) {
    var M = S.M; if (k[0] === 'e') { if (v) delete S.excluEl[+k.slice(1)]; else S.excluEl[+k.slice(1)] = true; return; }
    if (k[0] === 's') { var id = +k.slice(1); (v ? function (i) { delete S.excluEsp[i]; } : function (i) { S.excluEsp[i] = true; })(id); M.elements.forEach(function (e) { if (e.espaceId === id) { if (v) delete S.excluEl[e.id]; else S.excluEl[e.id] = true; } }); return; }
    if (k[0] === 'n') { var nid = +k.slice(1); S.nivCoche[nid] = v; return; }
    if (k[0] === 'c') { var m = /^c(.+):([^:]+)$/.exec(k), kp = m[1], cat = m[2]; M.elements.forEach(function (e) { if (e.cat !== cat) return; var ok = kp[0] === 's' ? e.espaceId === +kp.slice(1) : (kp[0] === 'h' ? (e.espaceId == null && e.niveauId === +kp.slice(1)) : false); if (ok) { if (v) delete S.excluEl[e.id]; else S.excluEl[e.id] = true; } }); }
  }
  /* curseur de coupe : mouvement en direct, sans reconstruire l'écran */
  document.addEventListener('input', function (e) {
    var t = e.target; if (!OV || !S || !t.getAttribute) return; var id = t.getAttribute('data-ifc-cp-val');
    if (id) { var c = (S.coupes || []).find(function (q) { return String(q.id) === id; }); if (c) { c.val = parseFloat(t.value); var lab = OV.querySelector('#ifcCpV' + id); if (lab) lab.textContent = fr(c.val, 2) + ' m'; majCoupes(); } return; }
    if (t.id === 'ifcCote2d') { S.cote2d = parseFloat(t.value); var l2 = OV.querySelector('#ifcCote2dV'); if (l2) l2.textContent = fr(S.cote2d, 2) + ' m'; dessiner2d(true); }
  });
  document.addEventListener('pointerdown', function (e) { if (e.target && e.target.id === 'ifcC2') souris2d(e); });
  document.addEventListener('pointermove', function (e) { if (e.target && e.target.id === 'ifcC2') souris2d(e); });
  document.addEventListener('pointerup', function (e) { if (e.target && e.target.id === 'ifcC2') souris2d(e); });
  document.addEventListener('pointercancel', function (e) { if (e.target && e.target.id === 'ifcC2') souris2d(e); });
  document.addEventListener('wheel', function (e) { if (e.target && e.target.id === 'ifcC2') souris2d(e); }, { passive: false });
  document.addEventListener('dragover', function (e) { if (OV && S && S.etape === 'choix') e.preventDefault(); });
  document.addEventListener('drop', function (e) { if (OV && S && S.etape === 'choix' && e.dataTransfer && e.dataTransfer.files[0]) { e.preventDefault(); lireFichier(e.dataTransfer.files[0]); } });
  window.addEventListener('resize', function () { if (OV && S && S.etape === 'vue' && S.vue === '2d') dessiner2d(true); });

  /* ---------- fenêtre d'import : validation des règles, filtres, paramètres avancés ---------- */
  function dlg(html, onclick) {
    var d = document.createElement('div'); d.className = 'ifcDlg'; d.innerHTML = '<div role="dialog" aria-modal="true">' + html + '</div>'; document.body.appendChild(d);
    d.addEventListener('click', function (e) { if (e.target === d) { d.remove(); return; } var b = e.target.closest('[data-d]'); if (b) { var r = onclick(b.getAttribute('data-d'), b.getAttribute('data-arg'), d); if (r === 'fermer') d.remove(); } });
    return d;
  }
  function typesChoix(cur) { var st = ST(), l = [{ id: 'ft-base-murs', nom: 'Murs' }, { id: 'ft-base-sols', nom: 'Sols' }, { id: 'ft-base-plafonds', nom: 'Plafonds' }]; Object.keys(I.REGLES_DEFAUT).forEach(function (k) { var d = I.REGLES_DEFAUT[k]; if (!d.base && !l.some(function (x) { return x.id === d.ftId; })) l.push({ id: d.ftId, nom: d.nom }); }); (st.familleTypes || []).forEach(function (f) { if (!l.some(function (x) { return x.id === f.id; })) l.push({ id: f.id, nom: f.nom }); }); if (cur && !l.some(function (x) { return x.id === cur; })) l.push({ id: cur, nom: cur }); return l; }
  function dlgImport() {
    var st = ST(), f = filtreImport(), calc = I.calculer(S.M, st, f), regles = calc.regles, incert = regles.filter(function (r) { return !r.sure; }), ch = { sel: {}, mode: 'accepte', desc: '', adv: false, ouvert: false };
    regles.forEach(function (r) { ch.sel[r.cle] = r.ftId; });
    function html() {
      var o = '<h3 style="margin-top:0">Importer dans le projet</h3><p>Voici ce qui sera créé : <b>' + calc.resume.ajout + '</b> ajout(s)' + (calc.resume.modif ? ', <b>' + calc.resume.modif + '</b> modification(s)' : '') + (calc.resume.suppr ? ', <b>' + calc.resume.suppr + '</b> suppression(s) proposée(s)' : '') + '. Tout arrive <b>« à valider »</b> : rien n’est validé automatiquement, rien n’est perdu.</p>';
      if (!calc.premiereFois) o += '<div class="ifcWarn">Cette maquette est déjà (en partie) dans le projet : le rapprochement se fait par identifiant. Vous choisirez ensuite chaque différence.</div>';
      if (incert.length) {
        o += '<h3>Voici ce qui est à valider</h3><p><b>Voici la méthode utilisée :</b> chaque famille d’objets du fichier est rangée dans un type d’ouvrage selon sa classe IFC. Elle suppose que la classe du fichier dit la vérité ; elle ignore l’usage réel (une dalle peut être un sol, un plafond ou une toiture) ; elle ne convient pas si le fichier utilise des objets génériques pour tout.</p><table><tr><th>Famille</th><th>Objets</th><th>Rangée dans</th></tr>' + incert.map(function (r) { return '<tr><td>' + esc(r.cle) + '<br><small class="ifcNote">' + esc(r.classes.join(', ')) + '</small></td><td>' + r.n + '</td><td>' + (ch.mode === 'modifie' ? '<select data-r="' + esc(r.cle) + '">' + typesChoix(ch.sel[r.cle]).map(function (t) { return '<option value="' + esc(t.id) + '"' + (t.id === ch.sel[r.cle] ? ' selected' : '') + '>' + esc(t.nom) + '</option>'; }).join('') + '</select>' : esc(nomType(ch.sel[r.cle], r))) + '<br><small class="ifcNote">' + esc(r.aide) + '</small></td></tr>'; }).join('') + '</table>';
        o += btnRowsD([['accepte', "J'accepte", ch.mode === 'accepte'], ['modifie', 'Je modifie', ch.mode === 'modifie'], ['methode', 'Je décris ma méthode', ch.mode === 'methode']]);
        if (ch.mode === 'methode') o += '<p class="ifcNote">Décrivez en une phrase où ranger quelle famille (par exemple « les dalles vont dans Plafonds, les équipements dans Équipements »). Elle sera transformée en choix, que vous vérifiez avant de continuer. Méthode décrite par vous, non vérifiée par un moteur.</p><textarea id="ifcMeth" rows="3" style="width:100%">' + esc(ch.desc) + '</textarea>' + btnRowsD([['interpreter', 'Transformer en choix', false]]) + (ch.msg ? '<p class="ifcNote">' + esc(ch.msg) + '</p>' : '');
      }
      o += '<div style="display:flex;align-items:center;gap:4px">' + dfl(ch.adv, 'adv') + '<b>Paramètres avancés</b></div>';
      if (ch.adv) o += '<div class="ifcNote" style="padding:0 8px">Seuil des cloisons (un mur plus mince est classé cloison, son épaisseur exacte est gardée) : <input type="text" inputmode="decimal" id="ifcSeuil" value="' + esc(String(Math.round(((st.ifcRegles && st.ifcRegles.params && st.ifcRegles.params.seuil_cloison_m != null) ? st.ifcRegles.params.seuil_cloison_m : I.PARAMS_DEFAUT.seuil_cloison_m) * 1000) / 10).replace('.', ',')) + '" style="width:70px"> cm <span class="ifcChip">par défaut</span></div>';
      if (ch.adv) o += '<div class="ifcNote" style="padding:0 8px">Tolérance de comparaison à un réimport : <input type="text" inputmode="decimal" id="ifcTol" value="' + esc(String(st.ifcRegles && st.ifcRegles.params ? st.ifcRegles.params.tolerance_m : I.PARAMS_DEFAUT.tolerance_m).replace('.', ',')) + '" style="width:80px"> m <span class="ifcChip">par défaut</span></div>';
      /* copie du fichier dans le projet (stockage en ligne par morceaux) : facultative, jamais automatique */
      var f0 = S.fichier, lim = (f0 && G.pgFichierLimite) ? G.pgFichierLimite(f0) : null, stockage = !!G.PILOTAGE_BLOBS;
      o += '<label style="display:flex;align-items:flex-start;gap:8px;min-height:44px;margin:8px 0"><input type="checkbox" id="ifcGarder"' + (ch.garder ? ' checked' : '') + (stockage && lim && lim.ok ? '' : ' disabled') + ' style="margin-top:3px"><span>Garder une copie du fichier dans le projet<br><small class="ifcNote">' + (!stockage ? 'Indisponible : pas de stockage en ligne. Le fichier reste lu sur cet appareil, sans copie.' : (lim && !lim.ok ? esc(lim.message) : 'Taille : ' + (f0 ? fr(f0.size / 1048576, 1) : '—') + ' Mo (limite : 100 Mo pour une maquette). La copie reste dans le projet ; la lecture, elle, se fait toujours sur cet appareil.')) + '</small></span></label>';
      o += btnRowsD([['annuler', 'Annuler', false], ['importer', 'Importer', true]]);
      return o;
    }
    function nomType(id, r) { var t = typesChoix(id).find(function (x) { return x.id === id; }); return t ? t.nom : r.nom; }
    function dfl(open, key) { return '<button type="button" class="ifcFl" data-d="fl" data-arg="' + key + '" aria-expanded="' + open + '" aria-label="' + (open ? 'Replier' : 'Déplier') + '">' + (open ? '▾' : '▸') + '</button>'; }
    function btnRowsD(list) { var out = '', i; for (i = 0; i < list.length; i += 3) { var c = list.slice(i, i + 3); out += '<div class="ifcBtns' + (c.length === 1 ? ' un' : '') + '">' + c.map(function (b) { return '<button type="button" class="ifcB' + (b[2] ? ' p' : '') + '" data-d="' + b[0] + '">' + esc(T(b[1])) + '</button>'; }).join('') + '</div>'; } return out; }
    var d = dlg(html(), function (a, arg, el) {
      var box = el.firstChild; function lire() { box.querySelectorAll('select[data-r]').forEach(function (s) { ch.sel[s.getAttribute('data-r')] = s.value; }); var m = box.querySelector('#ifcMeth'); if (m) ch.desc = m.value; var tol = box.querySelector('#ifcTol'); if (tol) ch.tol = parseFloat(String(tol.value).replace(',', '.')); var gd = box.querySelector('#ifcGarder'); if (gd) ch.garder = gd.checked; var se = box.querySelector('#ifcSeuil'); if (se) ch.seuil = parseFloat(String(se.value).replace(',', '.')) / 100; }
      lire();
      if (a === 'annuler') return 'fermer';
      if (a === 'fl') { ch.adv = !ch.adv; box.innerHTML = html(); return; }
      if (a === 'modifie' || a === 'methode') { ch.mode = a; box.innerHTML = html(); return; }
      if (a === 'accepte') { ch.mode = 'accepte'; a = 'importer'; } /* « J'accepte » = accepter la méthode proposée et importer tout de suite */
      if (a === 'interpreter') { ch.msg = 'Interprétation en cours…'; box.innerHTML = html(); interpreterServeur(ch.desc, regles, ch.sel).then(function (pr) { ch.msg = pr.n ? pr.n + ' choix compris (' + pr.source + ') : vérifiez-les puis touchez « Je modifie » pour les ajuster, ou « Importer ».' : 'Je n’ai pas pu transformer cette description en choix. Rien n’est changé : les propositions restent celles ci-dessus.'; if (pr.n) { ch.sel = pr.sel; } if (box.isConnected) box.innerHTML = html(); }); return; }
      if (a === 'importer') { var regl = {}; regles.forEach(function (r) { if (ch.sel[r.cle] !== r.defaut) { var t = typesChoix(ch.sel[r.cle]).find(function (x) { return x.id === ch.sel[r.cle]; }); var def = ch.sel[r.cle]; var base = /^ft-base-/.test(def); regl[r.cle] = { ftId: def, nom: t ? t.nom : r.nom, base: base, fam: base ? def : null, cl: base ? { 'ft-base-murs': 'mur', 'ft-base-sols': 'sol', 'ft-base-plafonds': 'plafond' }[def] : undefined }; } });
        var opts = { garder: !!ch.garder, regles: regl, validation: { choix: incert.length ? (ch.mode === 'accepte' ? 'accepte' : (ch.mode === 'methode' ? 'methode' : 'modifie')) : 'accepte', texte: ch.mode === 'methode' ? ch.desc : undefined }, params: (ch.tol > 0 || ch.seuil > 0) ? Object.assign({}, ch.tol > 0 ? { tolerance_m: ch.tol } : {}, ch.seuil > 0 ? { seuil_cloison_m: ch.seuil } : {}) : undefined };
        el.remove(); if (calc.premiereFois) executer(opts, null); else { S.optsImport = opts; S.calc = null; S.etape = 'reimport'; S.calc = I.calculer(S.M, ST(), filtreImport()); dessiner(); } return; }
    });
    return d;
  }
  /* lecture simple d'une description : famille ou classe citée + nom de type cité */
  function interpreter(texte, regles, sel) {
    var t = String(texte || '').toLowerCase(), out = Object.assign({}, sel), n = 0, types = typesChoix();
    t.split(/[.;\n]|,(?=\s*(?:les|le|la|l'))/).forEach(function (frag) {
      regles.forEach(function (r) { var mots = [r.cle.replace('-', ' '), (I.PLUR[r.cle] || '').toLowerCase()].concat(r.classes.map(function (c) { return c.toLowerCase(); })); if (!mots.some(function (m) { return m && frag.indexOf(m) >= 0; })) return; var pos = -1; mots.forEach(function (m) { var i = m ? frag.indexOf(m) : -1; if (i >= 0 && i > pos) pos = i; }); var apres = frag.slice(pos), best = null; types.forEach(function (ty) { var nm = ty.nom.toLowerCase().replace(/ \(maquette\)/, ''); if (nm.length > 2 && apres.indexOf(nm) > 0 && (!best || nm.length > best.l)) best = { id: ty.id, l: nm.length }; }); if (!best) { if (/\bsol/.test(apres.slice(4))) best = { id: 'ft-base-sols' }; else if (/plafond/.test(apres.slice(4))) best = { id: 'ft-base-plafonds' }; else if (/\bmur/.test(apres.slice(4)) && r.cle !== 'mur') best = { id: 'ft-base-murs' }; } if (best && out[r.cle] !== best.id) { out[r.cle] = best.id; n++; } });
    });
    return { sel: out, n: n };
  }

  /* « Je décris ma méthode » avec l'assistant du serveur (fonction fiche-ia, mode « regle_ifc »), PRÉPARÉ MAIS DÉSACTIVÉ tant que la fonction n'est pas déployée et autorisée
     (drapeau fonctions.ifcRegleServeur de config.js). Le serveur ne reçoit que la phrase et les noms de familles/types (aucune donnée du fichier). Sa réponse n'est jamais exécutée :
     elle est réduite à des couples {famille connue -> type connu}, vérifiés ici. Au moindre problème (hors ligne, refus, fonction absente, réponse invalide) : lecteur local. */
  function serveurActif() { try { var c = G.PILOTAGE_CONFIG && G.PILOTAGE_CONFIG.fonctions; return !!(c && c.ifcRegleServeur) && typeof G.dimIaCall === 'function' && navigator.onLine !== false; } catch (e) { return false; } }
  function validerReglesServeur(data, regles, sel) {
    var out = Object.assign({}, sel), n = 0, cles = {}, types = {}; regles.forEach(function (r) { cles[r.cle] = 1; }); typesChoix().forEach(function (t) { types[t.id] = 1; });
    if (data && Array.isArray(data.regles)) data.regles.forEach(function (r) { if (r && cles[r.cle] && types[r.type_id] && out[r.cle] !== r.type_id) { out[r.cle] = r.type_id; n++; } });
    return { sel: out, n: n };
  }
  function interpreterServeur(texte, regles, sel) {
    var local = function () { var r = interpreter(texte, regles, sel); r.source = 'interprétée sur cet appareil'; return r; };
    if (!serveurActif()) return Promise.resolve(local());
    var corps = { mode: 'regle_ifc', message: String(texte || '').slice(0, 1500), contexte: { familles: regles.map(function (r) { return { cle: r.cle, nom: I.PLUR[r.cle] || r.cle, classes: r.classes, n: r.n }; }), types: typesChoix().map(function (t) { return { id: t.id, nom: t.nom }; }) } };
    return Promise.resolve().then(function () { return G.dimIaCall(corps); }).then(function (x) {
      var j = x && x.j; if (!x || !x.resp || !x.resp.ok || !j || j.error || j.code || !j.data) return local();
      var v = validerReglesServeur(j.data, regles, sel); if (!v.n) return local(); v.source = 'interprétée par l’assistant, à vérifier'; return v;
    }).catch(function () { return local(); });
  }
  G.ifcUi._regleServeur = { actif: serveurActif, valider: validerReglesServeur, interpreter: interpreterServeur };

  /* Bureau d'études : un ouvrage appartient TOUJOURS à une mission (logique de beOuvrageMarquerMission). Mission sûre (fiche Mission, mission courante, mission unique) ou import refusé ; hors BE rien ne change. */
  function missionImportBE() {
    if (!(typeof G.beOuvrageEstBE === 'function' && G.beOuvrageEstBE())) return { ok: true, M: null };
    var M = null; try { M = G.beMissionPourOuvrage({ missionId: G.ifcMissionCourante }); } catch (e) { }
    return M ? { ok: true, M: M } : { ok: false, M: null };
  }
  var MSG_MISSION = 'En bureau d’études, les ouvrages importés appartiennent à une mission : lancez l’import depuis la fiche de la mission (bouton « Importer un IFC »), ou créez d’abord une mission.';
  function rattacherImport(st, M) {
    if (!M || typeof G.beOuvrageMarquerMission !== 'function') return 0;
    var imp = (st.ifcImports || []).slice(-1)[0], n = 0; if (!imp) return 0;
    (st.tasks || []).forEach(function (t) { if (t && t.ifcImport === imp.id && !G.beOuvrageMissionDe(t)) { G.beOuvrageMarquerMission(t, M); n++; } });
    return n;
  }
  /* ---------- exécution de l'import ---------- */
  function executer(opts, choix) {
    var mb = missionImportBE(); if (!mb.ok) { alertM(MSG_MISSION); return; }
    var st = ST(); try { G.persistFlush(); } catch (e) { } var f = filtreImport(), calc = S.calc && S.etape === 'reimport' ? I.calculer(S.M, st, f) : I.calculer(S.M, st, f), rap;
    try { rap = I.appliquer(st, S.M, calc, choix, Object.assign({}, opts, { H: { uid: G.uid, nextTaskId: G.nextTaskId, taskBase: G.taskBase, ensureZoneFamille: G.ensureZoneFamille, today: G.todayISO, me: G.pilotageMe } })); }
    catch (e) { alertM('L’import a échoué : ' + (e && e.message) + '. Rien n’a été perdu (utilisez « Annuler » si besoin).'); return; }
    try { rattacherImport(st, mb.M); } catch (e) { }
    try { if (G.nbApplyOrder) G.nbApplyOrder(); G.persist(); G.persistFlush(); G.renderAll(); } catch (e) { }
    S.rap = rap; S.etape = 'resultat'; dessiner();
    if (opts && opts.garder && S.fichier && G.PILOTAGE_BLOBS) {
      G.PILOTAGE_BLOBS.upload(S.fichier).then(function (u) { var row = (st.ged || []).find(function (g) { return g.id === rap.gedId; }); if (row) { row.fichier = { id: u.id, name: S.fichier.name, type: S.fichier.type || '', size: S.fichier.size }; try { G.persist(); } catch (e) { } try { G.gedRedraw && G.gedRedraw(); } catch (e) { } } if (u.local) return; try { G.clipToast('Copie du fichier gardée dans le projet.'); } catch (e) { } })
        .catch(function (e) { if (e && e.code === 'annule') return; alertM('La copie du fichier n’a pas été gardée : ' + (G.pgErreurEnvoi ? G.pgErreurEnvoi(e) : 'envoi impossible') + ' L’import, lui, est terminé.'); });
    }
  }
  function vueResultat() {
    var st = ST(), r = S.rap, a = I.arbre(st), h = '<div class="ifcScroll"><div class="ifcCard"><h3>Import terminé</h3>' + (r.nomenclature && r.nomenclature.lignes ? '<p>Nomenclature complète enregistrée : <b>' + r.nomenclature.lignes + '</b> objet(s) de la maquette, <b>' + r.nomenclature.groupes + '</b> groupe(s) (Vue globale, Projet, vue « Nomenclature »).</p>' : (r.nomenclature && r.nomenclature.erreur ? '<p class="ifcWarn">La nomenclature n’a pas pu être enregistrée : ' + esc(r.nomenclature.erreur) + '.</p>' : '')) + ((r.ajoutes.niveaux + r.ajoutes.pieces + r.ajoutes.elements + r.modifies.pieces + r.modifies.elements + r.modifies.niveaux + r.supprimes.pieces + r.supprimes.elements + r.retires.pieces + r.retires.elements) === 0 ? '<p><b>Cette maquette était déjà dans le projet : aucun changement.</b> Le projet contient <b>' + a.total.elements + '</b> ouvrage(s) et <b>' + a.total.pieces + '</b> pièce(s) issus de la maquette (dépliez un niveau pour les voir).</p>' : '<p>Au total, le projet contient <b>' + a.total.elements + '</b> ouvrage(s) de la maquette.</p>') + '<p>Ajouté : <b>' + r.ajoutes.niveaux + '</b> niveau(x), <b>' + r.ajoutes.pieces + '</b> pièce(s), <b>' + r.ajoutes.elements + '</b> ouvrage(s). Modifié : <b>' + (r.modifies.pieces + r.modifies.elements + r.modifies.niveaux) + '</b>. Retiré de la maquette : <b>' + (r.supprimes.pieces + r.supprimes.elements + r.retires.pieces + r.retires.elements) + '</b>. La ligne « Maquette IFC » (indice ' + esc(r.indice) + ') est dans la GED.</p><div class="ifcWarn">Tout est <b>« à valider »</b>. Validez par niveau, ou tout d’un coup, quand vous avez vérifié.</div>';
    h += btnRows([btn('valider-tout', 'Valider tout', { p: true, dis: !a.total.aValider }), btn('valider-pieces', 'Valider toutes les pièces', { dis: !arr0(st.zonesChantier).some(function (z) { return z.ifcGuid && z.ifcStatut === 'a_valider'; }) }), btn('annuler-import', 'Annuler cet import'), btn('fermer-resultat', 'Fermer')]);
    h += '<h3>Synthèse (' + a.total.aValider + ' à valider)</h3>';
    a.batiments.forEach(function (b) { h += '<div class="ifcRow" style="cursor:default">' + fl(S.ouvert['rb' + b.id] !== false, 'rb' + b.id) + '<b class="n">' + esc(b.nom) + '</b></div>'; if (S.ouvert['rb' + b.id] === false) return; b.niveaux.forEach(function (n) { var k = 'rn' + b.id + n.nom; h += '<div class="ifcRow" style="padding-left:20px;cursor:default">' + fl(S.ouvert[k], k) + '<span class="n">' + esc(n.nom) + ' <small>' + fr(n.cote) + ' m · ' + n.pieces.length + ' pièce(s)</small></span>' + (n.nbAValider ? btn('valider-niveau', 'Valider le niveau', { arg: n.nom }) : '<span class="ifcChip">validé</span>') + '</div>'; if (!S.ouvert[k]) return; n.pieces.forEach(function (p) { h += '<div class="ifcRow" style="padding-left:56px;cursor:default"><span class="n">' + esc(p.z.nom) + '</span><small>' + p.elements.length + ' ouvrage(s) · ' + (p.z.ifcStatut === 'valide' ? 'validé' : 'à valider') + '</small></div>'; }); if (n.sansPiece.length) h += '<div class="ifcRow" style="padding-left:56px;cursor:default"><span class="n">Hors pièce</span><small>' + n.sansPiece.length + ' ouvrage(s)</small></div>'; }); });
    return h + '</div></div>';
  }

  /* ---------- réimport : ajouté / modifié / supprimé, choix pour chaque différence ---------- */
  function vueReimport() {
    var c = S.calc || (S.calc = I.calculer(S.M, ST(), filtreImport())), h = '<div class="ifcScroll"><div class="ifcCard"><h3>Différences avec le projet</h3><p>Voici ce qui a changé depuis le dernier import : <b>' + c.resume.ajout + '</b> ajouté(s), <b>' + c.resume.modif + '</b> modifié(s), <b>' + c.resume.suppr + '</b> supprimé(s), <b>' + c.resume.identique + '</b> inchangé(s). Cochez ce que vous acceptez : les suppressions ne sont pas cochées par défaut, et rien de ce que vous avez saisi n’est écrasé.</p>';
    if (!S.choixDiff) { S.choixDiff = {}; c.diff.forEach(function (d) { S.choixDiff[d.cle] = d.op !== 'suppr'; }); }
    [['ajout', 'Ajoutés'], ['modif', 'Modifiés'], ['suppr', 'Supprimés de la maquette']].forEach(function (g) {
      var L = c.diff.filter(function (d) { return d.op === g[0] && d.type !== 'batiment'; }); if (!L.length) return; var k = 'df' + g[0], lim = S.limite[k] || 100;
      h += '<div class="ifcRow" style="cursor:default">' + fl(S.ouvert[k], k) + '<b class="n">' + g[1] + ' (' + L.length + ')</b><small><label><input type="checkbox" data-df-all="' + g[0] + '"' + (L.every(function (d) { return S.choixDiff[d.cle]; }) ? ' checked' : '') + '> tout</label></small></div>';
      if (S.ouvert[k]) { L.slice(0, lim).forEach(function (d) { h += '<div class="ifcRow" style="padding-left:30px;cursor:default"><input type="checkbox" data-df="' + esc(d.cle) + '"' + (S.choixDiff[d.cle] ? ' checked' : '') + '><span class="n">' + esc(d.nom) + '</span><small>' + (d.type === 'piece' ? 'pièce' : d.type === 'element' ? 'ouvrage' : d.type) + (d.champs ? ' · ' + esc(d.champs.join(', ')) : '') + '</small></div>'; }); if (L.length > lim) h += '<div style="padding-left:30px">' + btn('plus', 'Afficher la suite (' + (L.length - lim) + ')', { arg: k }) + '</div>'; }
    });
    h += btnRows([btn('retour-vue', 'Retour'), btn('appliquer-diff', 'Appliquer mes choix', { p: true })]);
    return h + '</div></div>';
  }
  var _clic = clic; clic = function (ev) { var b = ev.target.closest && ev.target.closest('[data-ifc]'); if (b) { var a = b.getAttribute('data-ifc'); if (a === 'retour-vue') { ev.stopPropagation(); S.etape = 'vue'; S.choixDiff = null; dessiner(); return; } if (a === 'appliquer-diff') { ev.stopPropagation(); var ch = S.choixDiff, o = S.optsImport; S.choixDiff = null; executer(o || {}, ch); return; } } _clic(ev); };
  var _chg = chg; chg = function (ev) { var t = ev.target, k = t.getAttribute && t.getAttribute('data-df'); if (k) { S.choixDiff[k] = t.checked; return; } var all = t.getAttribute && t.getAttribute('data-df-all'); if (all) { S.calc.diff.forEach(function (d) { if (d.op === all) S.choixDiff[d.cle] = t.checked; }); dessiner(); return; } _chg(ev); };
  /* après lecture en mode « réimport » : directement la comparaison */
  var _dessiner = dessiner; dessiner = function () { if (S && S.etape === 'vue' && S.modeReimport) { S.modeReimport = null; S.optsImport = S.optsImport || {}; S.calc = null; S.choixDiff = null; S.etape = 'reimport'; } _dessiner(); if (OV && S && !OV._lie) { OV._lie = 1; OV.removeEventListener('click', _clic); OV.removeEventListener('change', _chg); OV.addEventListener('click', clic); OV.addEventListener('change', chg); } };

  /* ---------- Vue globale : lecture directe, enregistrement direct et lecteur intégré au cadre Projet ----------
     Même lecteur (worker, three.js, plan 2D), mêmes données importées (I.calculer / I.appliquer) que l'écran plein écran ; aucune nouvelle clé, rien n'est envoyé à un serveur. */
  var EMB_RO = null;
  function embOkId(id) { var e = S.parId.el[id]; return !e || embOk(e); }
  function embOk(e) {
    var E = S.emb; if (!E) return true;
    if (S.batSel != null) { var nv = S.parId.niv[e.niveauId]; if (!nv || nv.batimentId !== S.batSel) return false; }
    if (E.filtre) { try { if (!E.filtre(e)) return false; } catch (x) { } }
    return true;
  }
  function embNivs() { return S.M.niveaux.filter(function (n) { return S.batSel == null || n.batimentId === S.batSel; }); }
  function embSauve() {
    var E = S.emb, et = E.etat; if (!et) return;
    if (T3) { et.rot = T3.rot.slice(); et.dist = T3.dist; et.cible = [T3.cible.x, T3.cible.y, T3.cible.z]; }
    et.c2 = { cx: C2.cx, cy: C2.cy, k: C2.k, niv: S.nivSel };
  }
  var PT_ROT = { haut: [1.5, 0], sud: [0, 0], nord: [0, Math.PI], est: [0, Math.PI / 2], ouest: [0, -Math.PI / 2] };
  function embPt(recadrer) { var pt = S && S.emb && S.emb.pt; if (!T3 || !pt || !PT_ROT[pt]) return false; if (recadrer) cadrer3d(); T3.rot = PT_ROT[pt].slice(); return true; }
  function embRestaurer() {
    if (S && S.emb && S.vue === '3d' && embPt(true)) return;
    var et = S && S.emb && S.emb.etat; if (!et || !et.rot || !T3 || S.emb.reset3d) return;
    T3.rot = et.rot.slice(); T3.dist = et.dist; T3.cible.set(et.cible[0], et.cible[1], et.cible[2]);
  }
  function embDetruire() {
    if (!S || !S.emb) return; try { embSauve(); } catch (e) { }
    if (EMB_RO) { try { EMB_RO.disconnect(); } catch (e) { } EMB_RO = null; }
    stop3d(); var h = OV; if (h) { h.innerHTML = ''; h.classList.remove('ifcOv', 'ifcEmb', 'ifcPlein'); } OV = null; S = null;
  }
  function embMarkup() {
    OV.innerHTML = '<div class="ifcCv" id="ifcCv"><canvas id="ifcC2"></canvas></div>' +
      '<div class="ifcEmbX" id="ifcEmbX" hidden><button type="button" class="ifcB" data-emb="plein">Fermer</button></div>' +
      '<div class="ifcEmbBar" id="ifcEmbBar"><button type="button" class="ifcB" data-emb="plus" aria-label="Zoom avant" title="Zoom avant">+</button><button type="button" class="ifcB" data-emb="moins" aria-label="Zoom arrière" title="Zoom arrière">−</button><button type="button" class="ifcB" data-emb="cadrer" aria-label="Recadrer la vue" title="Recadrer la vue">⌂</button><button type="button" class="ifcB" data-emb="plein" id="ifcEmbPlein" aria-label="Plein écran" title="Plein écran">⛶</button></div>' +
      '<div class="ifcEmbCoupe" id="ifcEmbCoupe" hidden></div><div class="ifcEmbFiche" id="ifcInfo" hidden></div>';
  }
  function embCoupeBarre() {
    var z = OV && OV.querySelector('#ifcEmbCoupe'); if (!z) return; var E = S.emb;
    if (E.vue !== 'coupe' || S.vue !== '3d') { z.hidden = true; z.innerHTML = ''; return; }
    var c = (S.coupes || [])[0]; if (!c) { z.hidden = true; return; } var B = bornes(), ax = c.type === 'h' ? B.z : (c.type === 'x' ? B.x : B.y);
    z.hidden = false;
    z.innerHTML = '<div class="ifcEmbRow">' + [['x', 'Coupe X'], ['y', 'Coupe Y'], ['h', 'Horizontale']].map(function (b) { return '<button type="button" class="ifcB' + (c.type === b[0] ? ' p' : '') + '" data-emb="cp" data-arg="' + b[0] + '" aria-pressed="' + (c.type === b[0]) + '">' + b[1] + '</button>'; }).join('') + '</div>' +
      '<div class="ifcEmbRow"><input type="range" data-ifc-cp-val="' + c.id + '" min="' + r2(ax[0]) + '" max="' + r2(ax[1]) + '" step="0.05" value="' + c.val + '" aria-label="Position de la coupe"><button type="button" class="ifcB' + (c.inv ? ' p' : '') + '" data-emb="cpinv" aria-pressed="' + !!c.inv + '">Inverser</button></div>';
  }
  function embCoupe(type) {
    var B = bornes(), o = (S.geo && S.geo.origine) || [0, 0, 0], v;
    if (type === 'x') v = (B.x[0] + B.x[1]) / 2; else if (type === 'y') v = (B.y[0] + B.y[1]) / 2; else { var n = S.nivSel !== 'tous' ? nivCourant() : null; v = n ? ((n.zMonde != null ? n.zMonde : n.cote) + 1.2) : (B.z[0] + B.z[1]) / 2; }
    S.coupes = [{ id: 1, type: type, val: v, inv: false, actif: true }]; majCoupes(); embCoupeBarre();
  }
  function embFiche() {
    var z = OV && OV.querySelector('#ifcInfo'); if (!z) return; var k = S.sel, h = '';
    if (k && (k[0] === 'e' || k[0] === 's')) {
      var o = k[0] === 'e' ? S.parId.el[+k.slice(1)] : S.parId.esp[+k.slice(1)];
      if (o) {
        h = '<b>' + esc(o.nom) + '</b>' + (k[0] === 'e' ? ' <span class="ifcChip">' + esc(nomCat(o.cat)) + '</span>' : ' <span class="ifcChip">Pièce</span>') + '<br>';
        var nv = S.parId.niv[o.niveauId]; if (nv) h += 'Niveau : ' + esc(S.emb.nomNiv && S.emb.nomNiv[nv.id] || nv.nom) + '<br>';
        if (k[0] === 'e') { if (o.espaceId != null && S.parId.esp[o.espaceId]) h += 'Pièce : ' + esc(S.parId.esp[o.espaceId].nom) + '<br>'; try { var q = I.qteMaquette(o); h += I.LIB_QTE + ' : ' + fr(q.principale.v) + ' ' + q.principale.u + '<br>'; } catch (x) { } if (o.materiau && o.materiau.nom) h += 'Matériau : ' + esc(o.materiau.nom) + '<br>'; if (S.emb.infoEl) { try { var inf = S.emb.infoEl(o); if (inf) h += esc(inf) + '<br>'; } catch (x) { } } }
        else h += 'Surface : ' + fr(o.surface) + ' m²<br>';
        h += '<button type="button" class="ifcB" data-emb="desel">Fermer</button>';
      }
    }
    if (!h && S.emb.noteP) h = '<span class="ifcNote"><b>Pose d’une observation</b> : touchez la maquette à l’endroit voulu.</span>';
    if (!h && S.emb.pt && PT_ROT[S.emb.pt] && S.vue === '3d' && S.emb.vue === '3d') h = '<span class="ifcNote">Le nord est le haut du plan (l’orientation du projet n’est pas indiquée dans le fichier).</span>';
    if (!h && S.msg3d && S.vue === '3d') h = '<span class="ifcNote">' + esc(S.msg3d) + '</span>';
    if (z.getAttribute('data-h') === h) return; z.setAttribute('data-h', h); z.hidden = !h; z.innerHTML = h;
  }
  function embRegler(o) {
    var E = S.emb, M = S.M, avant = { niv: S.nivSel, bat: S.batSel, vue: S.vue, pt: E.pt };
    if (o) ['bat', 'niv', 'vue', 'filtre', 'onSel', 'nomNiv', 'infoEl', 'pt'].forEach(function (k) { if (k in o) E[k] = o[k]; });
    var vue = E.vue || '3d'; S.batSel = (E.bat == null || !M.batiments.some(function (b) { return b.id === E.bat; })) ? null : E.bat;
    var nivs = embNivs(), niv = (E.niv != null && S.parId.niv[E.niv] && nivs.indexOf(S.parId.niv[E.niv]) >= 0) ? E.niv : null;
    if (vue === '2d') { if (niv == null) niv = (nivs.filter(function (n) { return n.vec && (n.vec.murs.length || n.vec.pieces.length || (n.vec.dessin && n.vec.dessin.length > 20)); })[0] || nivs[0] || {}).id; S.nivSel = niv; }
    else S.nivSel = niv == null ? 'tous' : niv;
    var v3 = vue !== '2d'; S.vue = v3 ? '3d' : '2d'; var chg = avant.niv !== S.nivSel || avant.bat !== S.batSel;
    if (!OV.querySelector('#ifcCv')) { embMarkup(); avant.vue = null; }
    if (S.sel) { var kk = S.sel, ob = kk[0] === 'e' ? S.parId.el[+kk.slice(1)] : null; if (ob && !embOk(ob)) S.sel = null; }
    if (v3) {
      if (vue === 'coupe') { if (!S.coupes || !S.coupes.length) { S.coupes = [{ id: 1, type: 'x', val: 0, inv: false, actif: true }]; var B = bornes(); S.coupes[0].val = (B.x[0] + B.x[1]) / 2; } } else S.coupes = [];
      var c2 = OV.querySelector('#ifcC2'); if (c2) c2.style.display = 'none';
      if (T3) { construire3d(); if (chg) cadrer3d(); if (E.pt !== avant.pt || chg) embPt(chg); majCoupes(); } else ouvrir3d();
    } else {
      stop3d(); S.coupes = []; var c2b = OV.querySelector('#ifcC2'); if (c2b) c2b.style.display = '';
      var et = E.etat && E.etat.c2; C2.init = false; dessiner2d();
      if (et && et.niv === S.nivSel && avant.vue == null && et.k) { C2.cx = et.cx; C2.cy = et.cy; C2.k = et.k; dessiner2d(true); }
    }
    embCoupeBarre(); embFiche();
    if (!EMB_RO && window.ResizeObserver) { EMB_RO = new ResizeObserver(function () { if (S && S.emb && S.vue === '2d') dessiner2d(true); }); EMB_RO.observe(OV); }
  }
  function embPose(d) { var cb = S && S.emb && S.emb.pose; if (!cb) return; try { cb(d); } catch (e) { } }
  function embClic(ev) {
    var b = ev.target.closest && ev.target.closest('[data-emb]'); if (!b || !S || !S.emb) return; var a = b.getAttribute('data-emb'), arg = b.getAttribute('data-arg');
    if (a === 'plus' || a === 'moins') { var f = a === 'plus' ? 1.25 : 0.8; if (S.vue === '3d' && T3) T3.dist /= f; else { C2.k *= f; dessiner2d(true); } return; }
    if (a === 'cadrer') { if (S.vue === '3d' && T3) cadrer3d(); else { ajuster2d(); dessiner2d(true); } return; }
    if (a === 'plein') { var on = OV.classList.toggle('ifcPlein'); var x = OV.querySelector('#ifcEmbX'); if (x) x.hidden = !on; var pb = OV.querySelector('#ifcEmbPlein'); if (pb) pb.hidden = on; setTimeout(function () { if (S && S.vue === '2d') { ajuster2d(); dessiner2d(true); } }, 60); return; }
    if (a === 'desel') { choisir(null, false); return; }
    if (a === 'cp') { embCoupe(arg); return; }
    if (a === 'cpinv') { var c = (S.coupes || [])[0]; if (c) { c.inv = !c.inv; majCoupes(); embCoupeBarre(); } return; }
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && S && S.emb && OV && OV.classList.contains('ifcPlein')) { e.stopPropagation(); embClic({ target: { closest: function () { return OV.querySelector('#ifcEmbX button'); } } }); } });
  function lireVg(file, h) {
    var w, fini = false; try { w = new Worker(BASE + 'ifc-worker.js'); } catch (e) { setTimeout(function () { h.erreur({ code: 'worker', message: 'Votre navigateur ne permet pas la lecture en arrière-plan : impossible de lire ce fichier ici.' }); }, 0); return { annuler: function () { } }; }
    w.onmessage = function (ev) {
      var d = ev.data; if (fini) return;
      if (d.type === 'prog') { if (h.prog) h.prog(d.pc, d.etape); }
      else if (d.type === 'fin') { fini = true; try { w.terminate(); } catch (e) { } h.fin(d.modele, d.geo3d, d.ms); }
      else if (d.type === 'erreur') { fini = true; try { w.terminate(); } catch (e) { } h.erreur({ code: d.code, message: d.message }); }
    };
    w.onerror = function () { if (fini) return; fini = true; try { w.terminate(); } catch (e) { } h.erreur({ code: 'worker', message: 'La lecture a échoué (fichier trop lourd ou lecteur indisponible hors connexion). Réessayez, ou exportez un IFC plus léger.' }); };
    w.postMessage({ type: 'lire', fichier: file, nom: file.name, options: {} });
    return { annuler: function () { if (!fini) { fini = true; try { w.terminate(); } catch (e) { } } } };
  }
  function importerVg(M, file, o) {
    o = o || {}; var Sv = S, st = ST(), calc, choix = null, rap;
    var mb = missionImportBE(); if (!mb.ok) throw new Error(MSG_MISSION);
    S = { etape: 'vue', M: M, geo: null, ouvert: {}, sel: null, nivSel: null, cats: {}, vue: '2d', coupes: [], ouv: { actif: false, lots: {}, estompe: true, pts: [], data: null } };
    try {
      preparer(); try { G.persistFlush(); } catch (e) { }
      calc = I.calculer(M, st, filtreImport());
      if (!calc.premiereFois) { choix = {}; calc.diff.forEach(function (d) { choix[d.cle] = true; }); }
      rap = I.appliquer(st, M, calc, choix, { garder: !!o.garder, validation: { choix: 'accepte' }, H: { uid: G.uid, nextTaskId: G.nextTaskId, taskBase: G.taskBase, ensureZoneFamille: G.ensureZoneFamille, today: G.todayISO, me: G.pilotageMe } });
    } finally { S = Sv; }
    try { rattacherImport(st, mb.M); } catch (e) { }
    var ged = (st.ged || []).find(function (g) { return g.id === rap.gedId; });
    if (ged && o.lot) { ged.lots = [o.lot]; if (o.corps) ged.corpsEtat = o.corps; }
    try { if (G.nbApplyOrder) G.nbApplyOrder(); G.persist(); G.persistFlush(); G.renderAll(); } catch (e) { }
    var copie = null;
    if (o.garder && file && G.PILOTAGE_BLOBS) {
      copie = G.PILOTAGE_BLOBS.upload(file).then(function (u) { var row = (st.ged || []).find(function (g) { return g.id === rap.gedId; }); if (row) { row.fichier = { id: u.id, name: file.name, type: file.type || '', size: file.size }; try { G.persist(); } catch (e) { } try { G.gedRedraw && G.gedRedraw(); } catch (e) { } } return u; });
    }
    return { rap: rap, copie: copie };
  }
  G.ifcUi.vg = {
    lire: lireVg, importer: importerVg,
    carte: function (M) {
      var st = ST(), ix = I.indexer(st), r = { bat: {}, niv: {}, tache: function (e) { return ix.el[e.guid] || null; } }, pg = (M.projet && M.projet.guid) || '';
      M.batiments.forEach(function (b) { var g = b.guid || ('projet:' + pg + ':batiment'), ex = ix.bat[g]; r.bat[b.id] = ex ? ex.nom : b.nom; });
      M.niveaux.forEach(function (n) { var g = n.guid || ('projet:' + pg + ':niveau:' + n.nom + ':' + n.cote), ex = ix.niv[g]; r.niv[n.id] = ex ? ex.nom : n.nom; });
      return r;
    },
    integrer: function (host, o) {
      style(); if (S && S.emb && OV !== host) embDetruire(); else if (OV && OV !== host) fermer();
      var neuf = !(S && S.emb && OV === host && S.M === o.M);
      if (neuf) {
        if (S && S.emb) embDetruire();
        OV = host; host.classList.add('ifcOv', 'ifcEmb'); host.setAttribute('aria-label', 'Maquette');
        S = { etape: 'vue', M: o.M, geo: o.geo || null, ouvert: {}, coche: null, sel: null, nivSel: null, cats: {}, vue: '3d', fichier: null, hist: null, detail3d: 'auto', coupes: [], cote2d: null, ouv: { actif: false, lots: {}, estompe: true, pts: [], data: null }, emb: { etat: o.etat || {}, reset3d: false } };
        preparer(); if (!host._ifcEmb) { host._ifcEmb = 1; host.addEventListener('click', embClic); } host.innerHTML = '';
      }
      embRegler(o);
    },
    pose: function (cb) { if (!S || !S.emb) return false; S.emb.pose = cb || null; if (OV) OV.classList.toggle('ifcPose', !!cb); S.emb.noteP = !!cb; var z = OV && OV.querySelector('#ifcInfo'); if (z) z.removeAttribute('data-h'); embFiche(); return true; },
    regler: function (o) { if (S && S.emb) embRegler(o); },
    detruire: embDetruire,
    actif: function () { return !!(S && S.emb); },
    selection: function () { return S && S.emb ? S.sel : null; },
    /* surbrillance pilotée de l'extérieur (arborescence de la fiche de calcul) : une ou plusieurs clés 'e<id>' ; ne déclenche pas onSel */
    surbrillance: function (cles) {
      if (!S || !S.emb) return false; var l = (cles || []).filter(function (k) { return k && k[0] === 'e'; });
      S.hl2 = l.length > 1 ? l : null; S.sel = l.length === 1 ? l[0] : null;
      if (l.length === 1) { var o = S.parId.el[+l[0].slice(1)]; if (o && o.niveauId != null && S.nivSel !== 'tous' && o.niveauId !== S.nivSel) S.nivSel = o.niveauId; }
      majArbre(); majInfo(); if (S.vue === '2d') dessiner2d(true); else maj3dSel(); return true;
    }
  };
  G.ifcUiPret = true;
})();
/*IFC-UI-END*/
