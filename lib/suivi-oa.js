/* Been11 — Espace Suivi (mission de suivi d'un projet d'ingénierie)
   Reprend la maquette « Relevé OA » : Ouvrages (liste) → fiche signalétique (base de travail + visite) → Rapports.
   Étape 1 : liste, fiche (informations générales, plans associés, vues générales, sections 1 à 4, structure,
   appuis, observations), validation, rapports. À venir : carte de situation, pastilles sur les plans, annotations.
   Données rangées dans l'état du workspace (state.suiviOA), donc sauvegardées et synchronisées avec lui. */
(function () {
  'use strict';
  var TYPES = {
    maconnerie: { label: 'Pont en maçonnerie', elements: ['Élévation – amont', 'Élévation – aval', 'Intrados / voûte', 'Tympans', 'Bandeaux'] },
    mixte: { label: 'Pont mixte', elements: ['Élévation – amont', 'Élévation – aval', 'Intrados / hourdis', 'Poutres – principales', 'Poutres – longitudinales / longerons', 'Entretoises', 'Encorbellements'] }
  };
  var CULEE = ['Mur de front', 'Sommier', 'Mur garde-grève', 'Appareils d’appui – amont', 'Appareils d’appui – aval'];
  function pileEls(prev, next) { return ['Fût', 'Chevêtre', 'Avant-bec / arrière-bec', 'Appareils d’appui – face ' + prev, 'Appareils d’appui – face ' + next]; }
  var PLAN_TYPES = ['Légende', 'Élévation', 'Vue en plan', 'Intrados', 'Extrados', 'Culée', 'Pile', 'Coupe transversale', 'Autre'];
  var IG_VIEWS = ['Vue générale élévation amont', 'Vue générale élévation aval', 'Vue générale extrados depuis rive gauche', 'Vue générale extrados depuis rive droite'];
  function sec(n, id, title, short, rows, addable) { return { n: n, id: id, title: title, short: short, rows: rows, addable: !!addable }; }
  var SECS = [
    sec('1', 'sec-1', 'Zone d’influence, abords et accès', 'Abords et accès', ['Talus – amont rive gauche', 'Talus – amont rive droite', 'Talus – aval rive gauche', 'Talus – aval rive droite', 'Berges', 'Accès – Chaussée', 'Accès – Trottoirs et bordures', 'Évacuation des eaux aux abords', 'Signalisation permanente', 'Ouvrages annexes', 'Constatations diverses', 'Réseaux']),
    sec('2', 'sec-2', 'Équipements sur l’ouvrage', 'Équipements sur', ['Profil en long général', 'Chaussée et revêtement du tablier', 'Trottoirs et bordures – amont', 'Trottoirs et bordures – aval', 'Dispositif de retenue – amont', 'Dispositif de retenue – aval', 'Corniches – amont', 'Corniches – aval', 'Dispositifs d’évacuation des eaux', 'Joints – de chaussée', 'Joints – de trottoir amont', 'Joints – de trottoir aval'], true),
    sec('3', 'sec-3', 'Équipements sous l’ouvrage (si existants)', 'Équipements sous', ['Profil en long général', 'Chaussée et revêtement', 'Trottoirs et bordures', 'Dispositif de retenue sous ouvrage', 'Dispositifs d’évacuation des eaux'], true),
    sec('4', 'sec-4', 'Éléments de protection', 'Protection', ['Étanchéité (infiltrations, humidité au droit des joints et en intrados)', 'Perré / ¼ de cône'])
  ];
  var IG_FIELDS = [
    ['voieFr', 'Voie franchie', 'text', 'Cours d’eau, route, voie ferrée…'],
    ['date', 'Date de visite', 'date', ''],
    ['moyens', 'Moyens de visite', 'text', 'Nacelle, échelle, à pied…'],
    ['equipe', 'Équipe d’inspection', 'text', 'Noms des inspecteurs'],
    ['meteo', 'Conditions atmosphériques', 'text', 'Ensoleillé, pluie…'],
    ['prec', 'Précédent rapport (année / bureau / note IQOA)', 'text', '2023 / … / 2'],
    ['c0', 'Repérage : C0 = rive', 'text', 'gauche / droite'],
    ['amont', 'Repérage : amont = côté', 'text', '…']
  ];
  var IQOA = ['À définir', '1', '2', '2E', '3', '3U', 'NE'];
  var RAP_ST = { redaction: 'En rédaction', valide: 'Validé', diffuse: 'Diffusé' };

  function cap(x) { return x.charAt(0).toUpperCase() + x.slice(1); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function S() { var st = (typeof state !== 'undefined') ? state : window.state; if (!st) return null; st.suiviOA = st.suiviOA || { ouvrages: [], rapports: [] }; st.suiviOA.ouvrages = st.suiviOA.ouvrages || []; st.suiviOA.rapports = st.suiviOA.rapports || []; return st.suiviOA; }
  function save() { try { if (typeof window.persist === 'function') window.persist(); } catch (e) {} }
  function nouvelOuvrage() { var L = S().ouvrages, k = 1; while (L.some(function (o) { return o.id === 'OA-' + String(k).padStart(3, '0'); })) k++;
    return { id: 'OA-' + String(k).padStart(3, '0'), nom: 'Nouvel ouvrage', commune: '', voie: '', type: 'maconnerie', n: 1, aOver: null, status: 'brouillon', iqoa: 'À définir', dom: {}, plans: [], photos: {}, del: {}, added: {}, obs: {}, struct: {}, appui: {}, observations: '', cree: new Date().toISOString() }; }
  function toData(fl, maxPx, cb) {
    if (!fl || !/^image\//.test(fl.type)) { var r = new FileReader(); r.onload = function () { cb(r.result); }; r.onerror = function () { cb(''); }; r.readAsDataURL(fl); return; }
    var u = URL.createObjectURL(fl), im = new Image();
    im.onload = function () { try { var k = Math.min(1, maxPx / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); cb(c.toDataURL('image/jpeg', 0.72)); } catch (e) { cb(''); } URL.revokeObjectURL(u); };
    im.onerror = function () { cb(''); }; im.src = u;
  }

  var V = { view: 'list', cur: null, q: '', open: {}, sub: {} };

  function css() {
    if (document.getElementById('soaCss')) return;
    var st = document.createElement('style'); st.id = 'soaCss';
    st.textContent = [
      '#soaWrap{--sa:#F2A900;--sa-soft:rgba(242,169,0,.14);--sline:var(--line,#E3E1DA);--smut:var(--ink-soft,#787774);--sok:#2F7D4F;--sok-soft:#E5F3EA;--swarn:#7A5A1E;--swarn-soft:#FBF3DB;max-width:1180px;margin:0 auto;padding:18px 16px 60px;font-size:14px}',
      '#soaWrap .soa-tabs{display:flex;gap:6px;margin:0 0 18px}',
      '#soaWrap .soa-tab{height:40px;border:1px solid var(--sline);border-radius:999px;background:transparent;padding:0 16px;font:inherit;font-weight:600;cursor:pointer;color:inherit}',
      '#soaWrap .soa-tab.on{background:var(--sa);border-color:var(--sa);color:#16232B}',
      '#soaWrap .soa-h{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:14px;margin-bottom:14px}',
      '#soaWrap h1{margin:0;font-size:30px;letter-spacing:-.01em} #soaWrap .soa-sub{margin:4px 0 0;color:var(--smut);font-size:13.5px}',
      '#soaWrap .soa-btn{min-height:44px;border:0;border-radius:10px;background:var(--sa);color:#16232B;padding:0 18px;font:inherit;font-weight:600;cursor:pointer}',
      '#soaWrap .soa-gh{min-height:40px;border:1px solid var(--sline);border-radius:10px;background:transparent;color:inherit;padding:0 14px;font:inherit;cursor:pointer}',
      '#soaWrap .soa-gh:hover,#soaWrap .soa-tab:hover{border-color:var(--sa)}',
      '#soaWrap .soa-fld{width:100%;box-sizing:border-box;min-height:40px;border:1px solid var(--sline);border-radius:8px;padding:8px 10px;font:inherit;background:transparent;color:inherit}',
      '#soaWrap .soa-tbl{width:100%;border-collapse:separate;border-spacing:0;min-width:760px}',
      '#soaWrap .soa-tbl th{font-weight:600;color:var(--smut);font-size:12px;text-align:left;padding:6px 10px;border-bottom:1px solid var(--sline);white-space:nowrap}',
      '#soaWrap .soa-tbl td,#soaWrap .soa-tbl tbody th{padding:10px;border-bottom:1px solid var(--sline);text-align:left;font-weight:400}',
      '#soaWrap .soa-tbl tbody tr{cursor:pointer} #soaWrap .soa-tbl tbody tr:hover td,#soaWrap .soa-tbl tbody tr:hover th{background:rgba(127,127,127,.06)}',
      '#soaWrap .soa-scroll{overflow-x:auto}',
      '#soaWrap .soa-st{display:inline-block;border-radius:6px;padding:2px 8px;font-size:12.5px}',
      '#soaWrap .st-br{background:var(--swarn-soft);color:var(--swarn)} #soaWrap .st-ok{background:var(--sok-soft);color:var(--sok)}',
      '#soaWrap .soa-chip{display:inline-block;border:1px solid var(--sline);border-radius:999px;padding:1px 8px;font-size:12px;color:var(--smut)}',
      '#soaWrap .soa-back{border:0;background:none;color:var(--smut);font:inherit;cursor:pointer;padding:6px 0;min-height:40px}',
      '#soaWrap .soa-tag{font-size:11.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--smut);font-weight:600}',
      '#soaWrap .soa-som{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0 16px}',
      '#soaWrap .soa-som button{border:1px solid var(--sline);border-radius:999px;background:transparent;color:inherit;padding:5px 12px;font:inherit;font-size:13px;cursor:pointer;min-height:34px}',
      '#soaWrap .soa-card{border:1px solid var(--sline);border-radius:12px;margin:0 0 12px;overflow:hidden}',
      '#soaWrap .soa-ch{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;min-height:52px;border:0;background:transparent;color:inherit;font:inherit;font-weight:600;font-size:15px;padding:0 16px;cursor:pointer;text-align:left}',
      '#soaWrap .soa-ch small{font-weight:400;color:var(--smut);font-size:12.5px}',
      '#soaWrap .soa-ch .chev{transition:transform .15s;color:var(--smut)} #soaWrap .soa-ch[aria-expanded=true] .chev{transform:rotate(90deg)}',
      '#soaWrap .soa-cb{padding:4px 16px 16px;border-top:1px solid var(--sline)}',
      '#soaWrap .soa-ig{display:flex;align-items:center;justify-content:space-between;width:100%;min-height:44px;border:0;border-bottom:1px solid var(--sline);background:transparent;color:inherit;font:inherit;font-weight:600;cursor:pointer;padding:0;text-align:left}',
      '#soaWrap .soa-row{display:grid;grid-template-columns:minmax(160px,260px) 1fr;gap:10px;align-items:center;padding:6px 0}',
      '#soaWrap .soa-row .cl{color:var(--smut);font-size:13px}',
      '#soaWrap .soa-el{border-bottom:1px solid var(--sline);padding:8px 0}',
      '#soaWrap .soa-el-h{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
      '#soaWrap .soa-el-h b{font-weight:500;flex:1;min-width:180px}',
      '#soaWrap .soa-el textarea{margin-top:6px}',
      '#soaWrap .soa-ok{white-space:nowrap;display:inline-flex;align-items:center;gap:6px;font-size:12.5px;color:var(--smut)}',
      '#soaWrap .soa-x{border:0;background:transparent;color:var(--smut);cursor:pointer;font-size:16px;min-width:32px;min-height:32px;border-radius:6px}',
      '#soaWrap .soa-x:hover{background:rgba(127,127,127,.12)}',
      '#soaWrap .soa-fam{font-weight:600;font-size:13px;margin:12px 0 2px;color:var(--smut)}',
      '#soaWrap .soa-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:12px;margin-top:8px}',
      '#soaWrap .soa-pc{border:1px solid var(--sline);border-radius:10px;padding:8px;display:flex;flex-direction:column;gap:6px;font-size:12.5px}',
      '#soaWrap .soa-pc img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:6px;background:rgba(127,127,127,.08)}',
      '#soaWrap .soa-pc .ph0{width:100%;aspect-ratio:4/3;border-radius:6px;background:rgba(127,127,127,.08);display:grid;place-items:center;color:var(--smut);font-size:12px;text-align:center;padding:6px;box-sizing:border-box}',
      '#soaWrap .soa-add{border:1px dashed var(--sa);border-radius:10px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-height:120px;cursor:pointer;color:inherit;font-weight:600;text-align:center;padding:8px}',
      '#soaWrap .soa-add small{font-weight:400;color:var(--smut)} #soaWrap .soa-add input{display:none}',
      '#soaWrap .soa-sub{border:1px solid var(--sline);border-radius:10px;margin:8px 0;overflow:hidden}',
      '#soaWrap .soa-note{background:var(--swarn-soft);color:var(--swarn);border-radius:8px;padding:8px 10px;font-size:12.5px;margin:8px 0}',
      '#soaWrap .soa-empty{padding:16px;text-align:center;color:var(--smut);border:1px dashed var(--sline);border-radius:10px}',
      '@media (max-width:640px){#soaWrap .soa-row{grid-template-columns:1fr}#soaWrap h1{font-size:24px}}',
      '@media print{body.soa-print *{visibility:hidden}body.soa-print #soaPrint,body.soa-print #soaPrint *{visibility:visible}body.soa-print #soaPrint{position:absolute;inset:0}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function page() {
    var pg = document.getElementById('page-suivi');
    if (!pg) {
      var host = document.getElementById('page-dashboard'); if (!host) return null;
      pg = document.createElement('div'); pg.className = 'page'; pg.id = 'page-suivi'; pg.innerHTML = '<div id="soaWrap"></div>';
      host.parentNode.insertBefore(pg, host.nextSibling);
    }
    if (!document.querySelector('.tab[data-page="suivi"]')) {
      var dash = document.querySelector('.tab[data-page="dashboard"]');
      if (dash) { var b = document.createElement('button'); b.className = 'tab'; b.dataset.page = 'suivi'; b.textContent = '🔎 Suivi'; b.hidden = true; b.style.display = 'none'; b.setAttribute('onclick', "showPage('suivi')"); dash.parentNode.insertBefore(b, dash.nextSibling); }
    }
    css(); return pg;
  }

  function cur() { var L = S().ouvrages; return L.filter(function (o) { return o.id === V.cur; })[0] || null; }
  function patch(fn) { var o = cur(); if (!o) return; fn(o); save(); }
  function fold(k, def) { return V.open[k] == null ? !!def : !!V.open[k]; }
  function chev() { return '<span class="chev" aria-hidden="true">›</span>'; }

  function render() {
    var w = document.getElementById('soaWrap'); if (!w || !S()) return;
    var tabs = '<div class="soa-tabs" role="tablist"><button type="button" class="soa-tab' + (V.view !== 'rapports' ? ' on' : '') + '" data-go="list">Ouvrages</button><button type="button" class="soa-tab' + (V.view === 'rapports' ? ' on' : '') + '" data-go="rapports">Rapports</button></div>';
    var h = V.view === 'rapports' ? rapports() : (V.view === 'fiche' && cur() ? fiche() : liste());
    w.innerHTML = tabs + h; bind(w);
  }

  function liste() {
    var q = (V.q || '').toLowerCase(), L = S().ouvrages.filter(function (o) { return !q || (o.id + ' ' + o.nom + ' ' + o.commune).toLowerCase().indexOf(q) >= 0; });
    return '<div class="soa-h"><div><h1>Ouvrages</h1><p class="soa-sub">Cliquez sur un ouvrage pour ouvrir sa fiche signalétique.</p></div><button type="button" class="soa-btn" data-a="new">Nouvel ouvrage</button></div>'
      + '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:12px;margin-bottom:12px"><input class="soa-fld" data-a="q" type="search" style="max-width:320px" placeholder="Rechercher (identifiant, nom, commune)" value="' + esc(V.q) + '"><span class="soa-sub" style="margin:0">' + L.length + ' ouvrage' + (L.length > 1 ? 's' : '') + '</span></div>'
      + (S().ouvrages.length ? '<div class="soa-scroll"><table class="soa-tbl"><thead><tr><th>Identifiant</th><th>Nom</th><th>Commune</th><th>Voie portée</th><th>Type de structure</th><th>Travées</th><th>Plans</th><th>Fiche</th></tr></thead><tbody>'
        + L.map(function (o) { return '<tr data-open="' + esc(o.id) + '"><td>' + esc(o.id) + '</td><th scope="row">' + esc(o.nom) + '</th><td>' + esc(o.commune) + '</td><td>' + esc(o.voie) + '</td><td>' + esc(TYPES[o.type].label) + '</td><td>' + o.n + '</td><td><span class="soa-chip">' + o.plans.length + ' plan' + (o.plans.length > 1 ? 's' : '') + '</span></td><td>' + (o.status === 'valide' ? '<span class="soa-st st-ok">Validée</span>' : '<span class="soa-st st-br">Brouillon</span>') + '</td></tr>'; }).join('')
        + '</tbody></table></div>' : '<p class="soa-empty">Aucun ouvrage pour l’instant. « Nouvel ouvrage » crée sa fiche signalétique.</p>');
  }

  function rows(o, key, labels, opts) {
    opts = opts || {}; var lk = o.status === 'valide', out = '', fam = null;
    labels.forEach(function (l) {
      var p = l.split(' – '), t = p.length > 1 ? p[0] : null;
      if (t && t !== fam) { out += '<div class="soa-fam">' + esc(t) + '</div>'; } fam = t;
      var ob = o.obs[key + '|' + l] || {};
      out += '<div class="soa-el"><div class="soa-el-h"><b>' + esc(t ? p.slice(1).join(' – ') : l) + '</b>'
        + '<label class="soa-ok"><input type="checkbox" data-ok="' + esc(key + '|' + l) + '"' + (ob.ok ? ' checked' : '') + (lk ? ' disabled' : '') + '> Sans désordre</label>'
        + (lk || !opts.del ? '' : '<button type="button" class="soa-x" title="Retirer l’élément" aria-label="Retirer l’élément" data-del="' + esc(key) + '" data-l="' + esc(l) + '">✕</button>') + '</div>'
        + '<textarea class="soa-fld" rows="2" placeholder="Constatation (désordres observés)" data-obs="' + esc(key + '|' + l) + '"' + (lk ? ' disabled' : '') + '>' + esc(ob.t || '') + '</textarea></div>';
    });
    return out || '<p class="soa-empty" style="margin:8px 0">Aucun élément.</p>';
  }
  function photos(o, key, views) {
    var st = o.photos[key] || {}, lk = o.status === 'valide';
    return '<div class="soa-grid">' + views.map(function (v) { var p = st[v];
      return '<div class="soa-pc">' + (p && p.url ? '<a href="' + esc(p.url) + '" target="_blank" rel="noopener"><img src="' + esc(p.url) + '" alt="' + esc(v) + '"></a>' : '<div class="ph0">Pas encore de photo</div>') + '<span>' + esc(v) + '</span>'
        + (lk ? '' : '<label class="soa-gh" style="display:inline-flex;align-items:center;justify-content:center">' + (p ? 'Modifier la photo' : 'Prendre une photo') + '<input type="file" accept="image/*" capture="environment" hidden data-ph="' + esc(key) + '" data-v="' + esc(v) + '"></label>') + '</div>'; }).join('') + '</div>';
  }
  function card(k, title, sub, body, def) { var op = fold(k, def);
    return '<section class="soa-card" id="soa-' + esc(k) + '"><button type="button" class="soa-ch" data-fold="' + esc(k) + '" aria-expanded="' + op + '"><span>' + title + (sub ? ' <small>' + esc(sub) + '</small>' : '') + '</span>' + chev() + '</button>' + (op ? '<div class="soa-cb">' + body() + '</div>' : '') + '</section>'; }
  function subFold(k, title, body) { var op = fold(k, false); return '<div class="soa-sub"><button type="button" class="soa-ch" style="font-size:14px;min-height:46px" data-fold="' + esc(k) + '" aria-expanded="' + op + '"><span>' + title + '</span>' + chev() + '</button>' + (op ? '<div class="soa-cb">' + body() + '</div>' : '') + '</div>'; }
  function addSel(key, opts, kind) { return '<select class="soa-fld" style="max-width:360px;margin-top:8px" data-addel="' + esc(key) + '" data-kind="' + kind + '"><option value="">＋ Ajouter un élément</option>' + opts.map(function (x) { return '<option>' + esc(x) + '</option>'; }).join('') + '</select>'; }
  function nAppuis(o) { return o.aOver || (o.n + 1); }

  function fiche() {
    var o = cur(), lk = o.status === 'valide', dis = lk ? ' disabled' : '';
    var nA = nAppuis(o);
    var h = '<button type="button" class="soa-back" data-go="list">‹ Ouvrages</button>'
      + '<div class="soa-h"><div><span class="soa-tag">Fiche signalétique · ' + esc(o.id) + '</span><h1>' + esc(o.nom) + '</h1><div style="margin-top:6px">' + (lk ? '<span class="soa-st st-ok">Validée</span> <small class="soa-sub" style="display:inline">Lecture seule</small>' : '<span class="soa-st st-br">Brouillon</span> <small class="soa-sub" style="display:inline">En cours de saisie, enregistrement automatique</small>') + '</div></div>'
      + (lk ? '<button type="button" class="soa-gh" data-a="reopen">Repasser en brouillon</button>' : '<button type="button" class="soa-btn" data-a="valider">Valider la fiche</button>') + '</div>'
      + '<nav class="soa-som" aria-label="Sections de la fiche"><button type="button" data-to="ig">Informations générales</button>' + SECS.map(function (z) { return '<button type="button" data-to="' + z.id + '">' + z.n + '. ' + esc(z.short) + '</button>'; }).join('') + '<button type="button" data-to="f5">5. Structure</button><button type="button" data-to="f6">6. Appuis</button><button type="button" data-to="f7">7. Observations</button></nav>';
    h += card('ig', 'Informations générales et vues générales', 'base de travail', function () {
      var b = '';
      b += subFold('ig-info', 'Informations générales', function () {
        return '<div class="soa-row"><span class="cl">Identifiant</span><input class="soa-fld" data-f="id" value="' + esc(o.id) + '"' + dis + '></div>'
          + '<div class="soa-row"><span class="cl">Nom de l’ouvrage</span><input class="soa-fld" data-f="nom" value="' + esc(o.nom) + '"' + dis + '></div>'
          + '<div class="soa-row"><span class="cl">Commune</span><input class="soa-fld" data-f="commune" value="' + esc(o.commune) + '"' + dis + '></div>'
          + '<div class="soa-row"><span class="cl">Type de structure</span><select class="soa-fld" data-f="type"' + dis + '>' + Object.keys(TYPES).map(function (k) { return '<option value="' + k + '"' + (o.type === k ? ' selected' : '') + '>' + TYPES[k].label + '</option>'; }).join('') + '</select></div>'
          + '<div class="soa-row"><span class="cl">Voie portée / PR</span><input class="soa-fld" data-f="voie" value="' + esc(o.voie) + '"' + dis + '></div>'
          + IG_FIELDS.map(function (x) { return '<div class="soa-row"><span class="cl">' + esc(x[1]) + '</span><input class="soa-fld" type="' + x[2] + '" data-dom="' + x[0] + '" placeholder="' + esc(x[3]) + '" value="' + esc(o.dom[x[0]] || '') + '"' + dis + '></div>'; }).join('')
          + '<div class="soa-row"><span class="cl">Note IQOA proposée</span><select class="soa-fld" data-f="iqoa"' + dis + '>' + IQOA.map(function (v) { return '<option' + (o.iqoa === v ? ' selected' : '') + '>' + v + '</option>'; }).join('') + '</select></div>'
          + '<div class="soa-row"><span class="cl">Remarques particulières</span><textarea class="soa-fld" rows="2" data-dom="rem"' + dis + '>' + esc(o.dom.rem || '') + '</textarea></div>'
          + '<div class="soa-row"><span class="cl">Nombre de travées</span><input class="soa-fld" type="number" min="1" max="20" data-f="n" value="' + o.n + '"' + dis + ' style="max-width:120px"></div>'
          + '<div class="soa-row"><span class="cl">Nombre d’appuis</span><span><input class="soa-fld" type="number" min="2" max="21" data-f="aOver" value="' + nA + '"' + dis + ' style="max-width:120px"> <small class="soa-sub" style="display:inline">calculé : travées + 1' + (o.aOver ? ' · modifié' : '') + '</small></span></div>';
      });
      b += subFold('ig-plans', 'Plans associés <small>' + o.plans.length + ' plan' + (o.plans.length > 1 ? 's' : '') + '</small>', function () {
        return '<div class="soa-grid">' + o.plans.map(function (p, i) { var img = /^data:image\//.test(p.url);
          return '<div class="soa-pc">' + (img ? '<a href="' + esc(p.url) + '" target="_blank" rel="noopener"><img src="' + esc(p.url) + '" alt="Plan : ' + esc(p.type) + '"></a>' : '<div class="ph0">' + esc((p.name.split('.').pop() || '').toUpperCase()) + '</div>') + '<span>' + esc(p.name) + '</span>'
            + '<select class="soa-fld" data-ptype="' + i + '"' + dis + '>' + PLAN_TYPES.map(function (v) { return '<option' + (p.type === v ? ' selected' : '') + '>' + v + '</option>'; }).join('') + '</select>'
            + (lk ? '' : '<button type="button" class="soa-gh" data-pdel="' + i + '">Retirer</button>') + '</div>'; }).join('')
          + (lk ? '' : '<label class="soa-add">Déposer des plans<small>PDF, DWG, DXF ou image</small><input type="file" multiple accept=".pdf,.dwg,.dxf,image/*" data-a="plans"></label>') + '</div>';
      });
      b += subFold('ig-ph', 'Vues générales (photos)', function () { return photos(o, 'ig', IG_VIEWS); });
      b += '<p class="soa-note">Situation de l’ouvrage (carte, localisation GPS, annotations) : étape suivante.</p>';
      return b;
    }, true);
    SECS.forEach(function (z) {
      var labels = z.rows.filter(function (l) { return (o.del[z.id] || []).indexOf(l) < 0; }).concat(o.added[z.id] || []);
      h += card(z.id, z.n + '. ' + esc(z.title), labels.length + ' éléments', function () {
        return rows(o, z.id, labels, { del: true }) + (z.addable && !lk ? addSel(z.id, z.rows, 'added') : '')
          + subFold(z.id + '-ph', 'Photos', function () { return photos(o, z.id, labels.concat(['Autre vue'])); });
      });
    });
    h += card('f5', '5. Structure', TYPES[o.type].label + ' · ' + o.n + ' travée' + (o.n > 1 ? 's' : ''), function () {
      var b = '<p class="soa-sub" style="margin:8px 0">Pour chaque travée, ajoutez les éléments un par un, puis saisissez les constatations.</p>';
      for (var i = 1; i <= o.n; i++) { (function (i) { var key = 't' + i, L = o.struct[key] || [];
        b += subFold('f5-' + key, '5.' + i + ' Structure – Travée T' + i + ' <small>' + L.length + ' élément' + (L.length > 1 ? 's' : '') + '</small>', function () {
          return rows(o, key, L, { del: true }) + (lk ? '' : addSel(key, TYPES[o.type].elements, 'struct')) + subFold('f5-' + key + '-ph', 'Photos', function () { return photos(o, key, ['Vue générale'].concat(L).concat(['Autre vue'])); });
        }); })(i); }
      return b;
    });
    h += card('f6', '6. Appuis', nA + ' appuis', function () {
      var b = '', last = nA - 1, nm = function (k) { return (k === 0 || k === last ? 'C' : 'P') + k; };
      for (var j = 0; j <= last; j++) { (function (j) { var culee = j === 0 || j === last, key = 'a' + j, L = o.appui[key] || [], els = culee ? CULEE : pileEls(nm(j - 1), nm(j + 1));
        b += subFold('f6-' + key, '6.' + (j + 1) + ' Appuis – ' + (culee ? 'Culée ' : 'Pile ') + nm(j) + ' <small>' + L.length + ' élément' + (L.length > 1 ? 's' : '') + '</small>', function () {
          return rows(o, key, L, { del: true }) + (lk ? '' : addSel(key, els, 'appui')) + subFold('f6-' + key + '-ph', 'Photos', function () { return photos(o, key, ['Vue générale'].concat(L).concat(['Autre vue'])); });
        }); })(j); }
      return b;
    });
    h += card('f7', '7. Observations complémentaires', '', function () { return '<textarea class="soa-fld" rows="5" data-f="observations" placeholder="Observations complémentaires"' + dis + '>' + esc(o.observations || '') + '</textarea>'; });
    return h;
  }

  function rapports() {
    var R = S().rapports, O = S().ouvrages, val = O.filter(function (o) { return o.status === 'valide'; });
    return '<div class="soa-h"><div><h1>Rapports</h1><p class="soa-sub">Rapports d’inspection générés depuis les fiches signalétiques validées.</p></div>'
      + (val.length ? '<label style="display:flex;gap:8px;align-items:center"><select class="soa-fld" data-a="rapOa" style="max-width:260px">' + val.map(function (o) { return '<option value="' + esc(o.id) + '">' + esc(o.id + ' · ' + o.nom) + '</option>'; }).join('') + '</select><button type="button" class="soa-btn" data-a="newRap">Nouveau rapport</button></label>' : '<span class="soa-sub">Validez une fiche pour créer un rapport.</span>') + '</div>'
      + (R.length ? '<div class="soa-scroll"><table class="soa-tbl"><thead><tr><th>Référence</th><th>Ouvrage</th><th>Date de visite</th><th>Équipe d’inspection</th><th>Note IQOA</th><th>Statut</th><th></th></tr></thead><tbody>'
        + R.map(function (r, i) { var o = O.filter(function (x) { return x.id === r.oa; })[0] || {}; var d = o.dom || {};
          return '<tr><td>' + esc(r.ref) + '</td><th scope="row">' + esc(r.oa + ' · ' + (o.nom || '')) + '</th><td>' + esc(d.date || '') + '</td><td>' + esc(d.equipe || '') + '</td><td>' + esc(o.iqoa || 'À définir') + '</td>'
            + '<td><select class="soa-fld" data-rst="' + i + '" style="min-width:140px">' + Object.keys(RAP_ST).map(function (k) { return '<option value="' + k + '"' + (r.statut === k ? ' selected' : '') + '>' + RAP_ST[k] + '</option>'; }).join('') + '</select></td>'
            + '<td><button type="button" class="soa-gh" data-print="' + i + '">Imprimer</button></td></tr>'; }).join('')
        + '</tbody></table></div>' : '<p class="soa-empty">Aucun rapport pour l’instant.</p>');
  }

  function printRap(i) {
    var r = S().rapports[i]; if (!r) return; var o = S().ouvrages.filter(function (x) { return x.id === r.oa; })[0]; if (!o) return;
    var d = o.dom || {}, line = function (k, v) { return v ? '<tr><th style="text-align:left;padding:4px 10px 4px 0;color:#555;font-weight:500">' + esc(k) + '</th><td>' + esc(v) + '</td></tr>' : ''; };
    var obs = Object.keys(o.obs).filter(function (k) { return (o.obs[k].t || '').trim() || o.obs[k].ok; }).map(function (k) { var p = k.split('|'); return '<li><b>' + esc(p.slice(1).join('|')) + '</b> : ' + (o.obs[k].ok ? 'sans désordre. ' : '') + esc(o.obs[k].t || '') + '</li>'; }).join('');
    var box = document.getElementById('soaPrint'); if (box) box.remove(); box = document.createElement('div'); box.id = 'soaPrint'; box.style.cssText = 'background:#fff;color:#111;padding:24px;font:13px/1.5 system-ui,sans-serif';
    box.innerHTML = '<h1 style="margin:0 0 4px">Rapport d’inspection ' + esc(r.ref) + '</h1><p style="margin:0 0 14px;color:#555">' + esc(o.id + ' · ' + o.nom) + ' — ' + esc(RAP_ST[r.statut]) + '</p><table>'
      + line('Commune', o.commune) + line('Voie portée', o.voie) + line('Voie franchie', d.voieFr) + line('Type de structure', TYPES[o.type].label) + line('Travées', String(o.n)) + line('Date de visite', d.date) + line('Moyens de visite', d.moyens) + line('Équipe d’inspection', d.equipe) + line('Conditions', d.meteo) + line('Note IQOA proposée', o.iqoa) + '</table>'
      + '<h2 style="font-size:16px;margin:18px 0 6px">Constatations</h2>' + (obs ? '<ul>' + obs + '</ul>' : '<p>Aucune constatation saisie.</p>')
      + (o.observations ? '<h2 style="font-size:16px;margin:18px 0 6px">Observations complémentaires</h2><p>' + esc(o.observations) + '</p>' : '') + (d.rem ? '<h2 style="font-size:16px;margin:18px 0 6px">Remarques particulières</h2><p>' + esc(d.rem) + '</p>' : '');
    document.body.appendChild(box); document.body.classList.add('soa-print');
    setTimeout(function () { try { window.print(); } catch (e) {} document.body.classList.remove('soa-print'); box.remove(); }, 50);
  }

  function bind(w) {
    w.querySelectorAll('[data-go]').forEach(function (b) { b.onclick = function () { V.view = b.dataset.go; render(); window.scrollTo(0, 0); }; });
    w.querySelectorAll('[data-open]').forEach(function (r) { r.onclick = function () { V.view = 'fiche'; V.cur = r.dataset.open; render(); window.scrollTo(0, 0); }; });
    w.querySelectorAll('[data-fold]').forEach(function (b) { b.onclick = function () { var k = b.dataset.fold; V.open[k] = !fold(k, k === 'ig'); render(); }; });
    w.querySelectorAll('[data-to]').forEach(function (b) { b.onclick = function () { var k = b.dataset.to; V.open[k] = true; render(); var el = document.getElementById('soa-' + k); if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' }); }; });
    var q = w.querySelector('[data-a="q"]'); if (q) q.oninput = function () { V.q = q.value; var p = q.selectionStart; render(); var n = document.querySelector('#soaWrap [data-a="q"]'); if (n) { n.focus(); try { n.setSelectionRange(p, p); } catch (e) {} } };
    var nb = w.querySelector('[data-a="new"]'); if (nb) nb.onclick = function () { var o = nouvelOuvrage(); S().ouvrages.push(o); save(); V.view = 'fiche'; V.cur = o.id; V.open = { ig: true, 'ig-info': true }; render(); };
    var va = w.querySelector('[data-a="valider"]'); if (va) va.onclick = function () { patch(function (o) { o.status = 'valide'; }); render(); };
    var ro = w.querySelector('[data-a="reopen"]'); if (ro) ro.onclick = function () { patch(function (o) { o.status = 'brouillon'; }); render(); };
    w.querySelectorAll('[data-f]').forEach(function (el) { el.onchange = function () { var k = el.dataset.f, v = el.value;
      patch(function (o) { if (k === 'n') { var n = parseInt(v, 10); if (n >= 1) o.n = Math.min(20, n); } else if (k === 'aOver') { var a = parseInt(v, 10); o.aOver = a >= 2 && a !== o.n + 1 ? Math.min(21, a) : null; }
        else if (k === 'id') { var nv = v.trim(); if (nv && !S().ouvrages.some(function (x) { return x !== o && x.id === nv; })) { S().rapports.forEach(function (r) { if (r.oa === o.id) r.oa = nv; }); o.id = nv; V.cur = nv; } } else o[k] = v; });
      if (k !== 'observations') render(); }; });
    w.querySelectorAll('[data-dom]').forEach(function (el) { el.onchange = function () { patch(function (o) { o.dom[el.dataset.dom] = el.value; }); }; });
    w.querySelectorAll('[data-obs]').forEach(function (el) { el.onchange = function () { patch(function (o) { var k = el.dataset.obs; o.obs[k] = Object.assign({}, o.obs[k], { t: el.value }); }); }; });
    w.querySelectorAll('[data-ok]').forEach(function (el) { el.onchange = function () { patch(function (o) { var k = el.dataset.ok; o.obs[k] = Object.assign({}, o.obs[k], { ok: el.checked }); }); }; });
    w.querySelectorAll('[data-del]').forEach(function (b) { b.onclick = function () { var key = b.dataset.del, l = b.dataset.l;
      patch(function (o) { if (/^sec-/.test(key)) { if ((o.added[key] || []).indexOf(l) >= 0) o.added[key] = o.added[key].filter(function (x) { return x !== l; }); else o.del[key] = (o.del[key] || []).concat([l]); }
        else { var M = /^t/.test(key) ? o.struct : o.appui; M[key] = (M[key] || []).filter(function (x) { return x !== l; }); } }); render(); }; });
    w.querySelectorAll('[data-addel]').forEach(function (s) { s.onchange = function () { var v = s.value, key = s.dataset.addel, kind = s.dataset.kind; if (!v) return;
      patch(function (o) { var M = o[kind]; var cur0 = M[key] || [], all = kind === 'added' ? SECS.filter(function (z) { return z.id === key; })[0].rows.filter(function (l) { return (o.del[key] || []).indexOf(l) < 0; }).concat(cur0) : cur0, n = 1;
        while (all.indexOf(n === 1 ? v : v + ' (' + n + ')') >= 0) n++; M[key] = cur0.concat([n === 1 ? v : v + ' (' + n + ')']); }); render(); }; });
    w.querySelectorAll('[data-ph]').forEach(function (inp) { inp.onchange = function () { var fl = (inp.files || [])[0]; if (!fl) return; var key = inp.dataset.ph, v = inp.dataset.v;
      toData(fl, 1400, function (u) { if (!u) return; patch(function (o) { var m = o.photos[key] = o.photos[key] || {}; m[v] = { name: fl.name, url: u }; }); render(); }); }; });
    var pl = w.querySelector('[data-a="plans"]'); if (pl) pl.onchange = function () { Array.prototype.slice.call(pl.files || []).forEach(function (fl) { toData(fl, 2400, function (u) { if (!u) return; patch(function (o) { o.plans.push({ name: fl.name, url: u, type: 'Autre' }); }); render(); }); }); };
    w.querySelectorAll('[data-ptype]').forEach(function (s) { s.onchange = function () { patch(function (o) { o.plans[+s.dataset.ptype].type = s.value; }); }; });
    w.querySelectorAll('[data-pdel]').forEach(function (b) { b.onclick = function () { patch(function (o) { o.plans.splice(+b.dataset.pdel, 1); }); render(); }; });
    var nr = w.querySelector('[data-a="newRap"]'); if (nr) nr.onclick = function () { var sel = w.querySelector('[data-a="rapOa"]'); if (!sel || !sel.value) return; var R = S().rapports, k = R.length + 1; while (R.some(function (r) { return r.ref === 'RAP-' + String(k).padStart(3, '0'); })) k++;
      R.push({ ref: 'RAP-' + String(k).padStart(3, '0'), oa: sel.value, statut: 'redaction', cree: new Date().toISOString() }); save(); render(); };
    w.querySelectorAll('[data-rst]').forEach(function (s) { s.onchange = function () { S().rapports[+s.dataset.rst].statut = s.value; save(); }; });
    w.querySelectorAll('[data-print]').forEach(function (b) { b.onclick = function () { printRap(+b.dataset.print); }; });
  }

  window.BeenSuivi = { ouvrir: function () { if (!page()) return; try { window.showPage('suivi'); } catch (e) {} }, render: function () { if (page()) render(); }, _v: V, TYPES: TYPES, SECS: SECS };
  /* showPage('suivi') affiche l'espace */
  (function hook() { var sp = window.showPage; if (typeof sp !== 'function') { setTimeout(hook, 300); return; } if (sp.__soa) return;
    var g = function (p) { if (p === 'suivi') page(); var r = sp.apply(this, arguments); if (p === 'suivi') render(); return r; }; g.__soa = 1; window.showPage = g; })();
})();
