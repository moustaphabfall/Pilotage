/* Page d'accueil de Been11 : première page vue par un visiteur non connecté.
   Aucun envoi de données, aucun traceur : uniquement du texte, des icônes dessinées ici et le logo local (assets/).
   Fournit window.BeenAccueil = { html(go, login), css, voir(), langue() }.
   Le branchement est dans supabase-adapter.js : le bouton « Demander une démo gratuite » et le lien « Se connecter » ouvrent l'écran de connexion existant. */
(function(){
  const T = s=>{ try{ return typeof window.dimT==='function' ? window.dimT(s) : s; }catch(e){ return s; } };
  const lang = ()=>{ try{ if(typeof window.dimLang==='function') return window.dimLang(); return localStorage.getItem('dim_lang')||'fr'; }catch(e){ return 'fr'; } };

  /* Faut-il montrer l'accueil ? Non pour les liens déjà utilisés (invitation, réinitialisation, retour de connexion, vérification d'appareil),
     pour ?connexion=1 (tests et liens directs) et pour l'application installée (les clients arrivent directement sur la connexion). */
  function permis(){
    try{
      if(/[?&#](type|code|access_token|refresh_token|error|error_code|error_description|invit|dv)=/.test((location.search||'')+(location.hash||''))) return false;
      if(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return false;
      if(window.navigator && window.navigator.standalone) return false;
    }catch(e){}
    return true;
  }
  function voir(){
    if(!permis()) return false;
    try{
      if(/[?&]connexion=1\b/.test(location.search||'') || /^#connexion\b/.test(location.hash||'')) return false;
      if(sessionStorage.getItem('be_acc_pass')==='1') return false;
    }catch(e){}
    return true;
  }
  function passe(){ try{ sessionStorage.setItem('be_acc_pass','1'); }catch(e){} }
  function oublie(){ try{ sessionStorage.removeItem('be_acc_pass'); }catch(e){} }

  /* icônes simples, sans cadre (traits jaunes sur fond noir, noirs sur fond blanc) */
  const IC = {
    plan:'<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path d="M6 12l12-4 12 4 12-4v28l-12 4-12-4-12 4z"/><path d="M18 8v28M30 12v28"/></svg>',
    lien:'<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path d="M20 28a8 8 0 0 0 11 0l7-7a8 8 0 0 0-11-11l-3 3"/><path d="M28 20a8 8 0 0 0-11 0l-7 7a8 8 0 0 0 11 11l3-3"/></svg>',
    planning:'<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path d="M6 12h22M6 24h30M6 36h18"/><path d="M34 10l4 4 6-7"/></svg>',
    calcul:'<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path d="M6 36h36"/><path d="M10 36V24h28v12"/><path d="M14 24V12h20v12"/></svg>',
    doc:'<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path d="M12 6h16l8 8v28H12z"/><path d="M28 6v8h8"/><circle cx="21" cy="30" r="3"/><path d="M16 40l6-6 4 4 4-5 4 5"/></svg>',
    appareils:'<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><rect x="4" y="10" width="26" height="18" rx="2"/><path d="M12 34h10M17 28v6"/><rect x="34" y="16" width="10" height="22" rx="2"/><path d="M38 34h2"/></svg>'
  };
  /* 4e élément : capture (fichier sans extension, largeur, hauteur, texte alternatif, légende) */
  const BENEF = [
    ['plan','Plans et maquettes lus tout seuls','Déposez vos plans et vos maquettes : Been11 les lit et en tire l’essentiel.',['espace-graphique',1600,1000,'Capture de l’espace graphique de Been11 : le plan d’un étage avec ses pièces colorées selon l’avancement et ses pastilles numérotées, la liste des pièces à gauche, les ouvrages par lot à droite.','L’espace graphique : les pièces à gauche, les ouvrages à droite.']],
    ['planning','Planning et avancement','Suivez l’avancement zone par zone et lot par lot, d’un coup d’œil.',['planning',1600,1000,'Capture du planning de Been11 : un diagramme avec les tâches de plusieurs lots rangées par niveau, leurs dates et leurs liens.','Le planning en diagramme, niveau par niveau.']],
    ['calcul','Dimensionnement de structure','Dimensionnez un élément et recevez la note de calcul, prête à partager.',['fiche-de-calcul',1600,858,'Capture du bureau d’études de Been11 : le plan de ferraillage coté d’une poutre en béton armé avec ses chiffres clés.','Le plan de ferraillage d’une poutre, avec ses chiffres clés.']],
    ['doc','Documents et photos réunis','Plans, notes, photos de chantier : tout est au même endroit, bien classé.',['fiche-ouvrage',1600,686,'Capture d’une fiche d’ouvrage de Been11 : son état, son emplacement et trois photos de chantier et son devis.','La fiche d’un ouvrage, avec ses photos.']],
    ['lien','Ouvrages et devis liés','Chaque ouvrage garde son devis et ses pièces. Rien ne se perd entre deux fichiers.'],
    ['appareils','Partout avec vous','Sur téléphone, sur tablette et sur ordinateur, avec la même simplicité.']
  ];
  const IMG = 'assets/accueil/';

  const css = `
#pgAuth.home{padding:0;display:block;background:#0E0E0E}
#pgAuth .bh{--bh-bg:#0E0E0E;--bh-ink:#FFFFFF;--bh-soft:#D4D4D4;--bh-acc:#FFC400;--bh-ic:#FFC400;--bh-btn:#FFC400;--bh-btn-ink:#0E0E0E;--bh-line:rgba(255,255,255,.2);--bh-card:#181818;--bh-frame:#000000;
  min-height:100%;background:var(--bh-bg);color:var(--bh-ink);font-family:'Baloo Bhaijaan 2','IBM Plex Sans',system-ui,sans-serif;font-size:18px;line-height:1.5;box-sizing:border-box;display:flex;flex-direction:column;padding-bottom:env(safe-area-inset-bottom)}
@media (prefers-color-scheme: light){html:not([data-theme="sombre"]) #pgAuth .bh{--bh-bg:#FFFFFF;--bh-ink:#0E0E0E;--bh-soft:#3D3D3D;--bh-ic:#0E0E0E;--bh-line:rgba(14,14,14,.28);--bh-card:#FFFFFF;--bh-frame:#0E0E0E}html:not([data-theme="sombre"]) #pgAuth.home{background:#FFFFFF}}
html[data-theme="blanc"] #pgAuth .bh{--bh-bg:#FFFFFF;--bh-ink:#0E0E0E;--bh-soft:#3D3D3D;--bh-ic:#0E0E0E;--bh-line:rgba(14,14,14,.28);--bh-card:#FFFFFF;--bh-frame:#0E0E0E}
html[data-theme="blanc"] #pgAuth.home{background:#FFFFFF}
#pgAuth .bh *{box-sizing:border-box}
#pgAuth .bh h1,#pgAuth .bh h2,#pgAuth .bh h3{text-align:left;border:0;padding:0;text-transform:none;font-family:inherit;color:inherit;letter-spacing:normal}
#pgAuth .bh p{margin:0;font-size:inherit;line-height:inherit}
#pgAuth .bh-fin h2,#pgAuth .bh-bientot h1,#pgAuth .bh-bientot p{text-align:center}
#pgAuth .bh-in{width:100%;max-width:1080px;margin:0 auto;padding:0 20px}
#pgAuth .bh-top{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-top:max(14px,env(safe-area-inset-top));padding-bottom:6px}
#pgAuth .bh-top img{display:block;height:40px;width:auto}
#pgAuth .bh-clair{display:none!important}
@media (prefers-color-scheme: light){html:not([data-theme="sombre"]) #pgAuth .bh .bh-sombre{display:none!important}html:not([data-theme="sombre"]) #pgAuth .bh .bh-clair{display:block!important}}
html[data-theme="blanc"] #pgAuth .bh .bh-sombre{display:none!important}html[data-theme="blanc"] #pgAuth .bh .bh-clair{display:block!important}
#pgAuth .bh button,#pgAuth .bh a{font-family:inherit}
#pgAuth .bh .bh-lien{box-shadow:none;display:inline-flex;align-items:center;justify-content:center;min-height:44px;min-width:44px;padding:0 14px;border:0;background:none;color:var(--bh-ink);font-size:16px;font-weight:600;text-decoration:underline;text-decoration-color:var(--bh-acc);text-decoration-thickness:3px;text-underline-offset:5px;cursor:pointer;border-radius:10px}
#pgAuth .bh .bh-lien:hover{background:var(--bh-card)}
#pgAuth .bh :focus-visible{outline:3px solid var(--bh-acc);outline-offset:3px}
html[data-theme="blanc"] #pgAuth .bh :focus-visible{outline-color:#0E0E0E}
@media (prefers-color-scheme: light){html:not([data-theme="sombre"]) #pgAuth .bh :focus-visible{outline-color:#0E0E0E}}
#pgAuth .bh-hero{padding:clamp(28px,7vw,76px) 0 clamp(28px,5vw,56px)}
#pgAuth .bh h1{margin:0 0 20px;font-size:clamp(25px,5.6vw,46px);line-height:1.18;font-weight:700;max-width:22em;letter-spacing:-.01em}
#pgAuth .bh h1 b{color:var(--bh-acc);font-weight:800}
@media (prefers-color-scheme: light){html:not([data-theme="sombre"]) #pgAuth .bh h1 b{color:#0E0E0E;background:linear-gradient(transparent 58%,#FFC400 58%);padding:0 4px}}
html[data-theme="blanc"] #pgAuth .bh h1 b{color:#0E0E0E;background:linear-gradient(transparent 58%,#FFC400 58%);padding:0 4px}
#pgAuth .bh .bh-sub{margin:0 0 28px;max-width:34em;color:var(--bh-soft);font-size:clamp(17px,2.4vw,20px)}
#pgAuth .bh-cta{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:56px;padding:0 30px;border:0;border-radius:16px;background:var(--bh-btn);color:var(--bh-btn-ink);font-size:20px;font-weight:700;cursor:pointer;max-width:100%;text-align:center;line-height:1.2;box-shadow:0 6px 22px rgba(0,0,0,.25)}
#pgAuth .bh-cta:hover{filter:brightness(1.07)}
#pgAuth .bh-cta:active{transform:translateY(1px)}
#pgAuth .bh .bh-note{margin:12px 0 0;font-size:16px;font-weight:600;color:var(--bh-soft)}
#pgAuth .bh h2{margin:0 0 22px;font-size:clamp(22px,3.6vw,30px)!important;line-height:1.25;font-weight:700}
#pgAuth .bh-grid{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:1fr;gap:14px}
@media (min-width:680px){#pgAuth .bh-grid{grid-template-columns:1fr 1fr}}
#pgAuth .bh-grid li{padding:20px;border-radius:18px;background:var(--bh-card);border:1px solid var(--bh-line)}
#pgAuth .bh-grid svg{display:block;width:44px;height:44px;margin:0 0 12px;fill:none;stroke:var(--bh-ic);stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}
#pgAuth .bh-grid h3{margin:0 0 6px;font-size:20px;line-height:1.25;font-weight:700}
#pgAuth .bh-grid p{margin:0;color:var(--bh-soft);font-size:17px;line-height:1.5}
#pgAuth .bh-grid li.bh-f{grid-column:1/-1;display:grid;grid-template-columns:1fr;gap:16px;align-items:center;padding:20px}
@media (min-width:820px){#pgAuth .bh-grid li.bh-f{grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:32px;padding:26px}#pgAuth .bh-grid li.bh-f.bh-r .bh-fig{order:-1}}
#pgAuth .bh-fig{margin:0;min-width:0}
#pgAuth .bh-fig .bh-zoom{display:block;width:100%;min-height:44px;padding:0;margin:0;border:0;background:none;cursor:zoom-in;border-radius:14px;box-shadow:none}
#pgAuth .bh-fig .bh-zoom picture,#pgAuth .bh-fig img{display:block;width:100%;height:auto}
#pgAuth .bh-fig img{border-radius:12px;border:1px solid var(--bh-line);background:#fff;box-shadow:0 8px 26px rgba(0,0,0,.28)}
#pgAuth .bh-fig figcaption{margin:8px 2px 0;font-size:15px;color:var(--bh-soft);line-height:1.4}
#pgAuth .bh-fin{padding:clamp(36px,6vw,64px) 0 clamp(28px,5vw,44px);text-align:center}
#pgAuth .bh-fin h2{margin-bottom:18px}
#pgAuth .bh-pied{margin-top:auto;border-top:1px solid var(--bh-line);padding:14px 0 18px;font-size:15px;color:var(--bh-soft)}
#pgAuth .bh-pied .bh-in{display:flex;flex-wrap:wrap;gap:4px 18px;align-items:center;justify-content:space-between}
#pgAuth .bh-pied a{color:var(--bh-ink);display:inline-flex;align-items:center;min-height:44px;text-decoration:underline;text-decoration-color:var(--bh-acc);text-decoration-thickness:2px;text-underline-offset:4px}
#pgAuth .bh-bientot{padding:clamp(40px,10vw,90px) 0;text-align:center}
#pgAuth .bh-bientot p{font-size:24px;font-weight:700;margin:0 0 20px}
@media (max-width:420px){#pgAuth .bh-cta{width:100%;padding:0 16px;font-size:19px}#pgAuth .bh-top img{height:34px}}
@media (prefers-reduced-motion:no-preference){#pgAuth .bh-cta{transition:filter .15s,transform .1s}}
#bhVis{position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.88);display:flex;align-items:center;justify-content:center;padding:max(56px,env(safe-area-inset-top)) 12px max(12px,env(safe-area-inset-bottom))}
#bhVis img{display:block;max-width:100%;max-height:100%;width:auto;height:auto;border-radius:10px;background:#fff;box-shadow:0 10px 40px rgba(0,0,0,.5)}
#bhVis .bh-x{position:absolute;top:max(8px,env(safe-area-inset-top));right:12px;width:48px;height:48px;min-width:48px;min-height:48px;padding:0;border:2px solid #FFC400;border-radius:14px;background:#0E0E0E;color:#FFC400;font-size:26px;line-height:1;cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:none;font-family:system-ui,sans-serif}
#bhVis .bh-x:focus-visible{outline:3px solid #FFFFFF;outline-offset:2px}
`;

  const E = s=>String(s).replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const LOGOS = '<img class="bh-sombre" src="assets/logo-been11-sombre.svg" alt="Been11" width="145" height="40"><img class="bh-clair" src="assets/logo-been11-clair.svg" alt="Been11" width="145" height="40">';

  function html(){
    const top = '<header class="bh-top">'+LOGOS+'<button type="button" class="bh-lien" data-bh="go">'+E(T('Se connecter'))+'</button></header>';
    if(lang()==='ar'){
      return '<div class="bh" lang="fr"><div class="bh-in">'+top+'<main class="bh-bientot"><h1>Been11</h1><p>'+E(T('Bientôt disponible'))+'</p><p lang="ar" dir="rtl">قريبًا</p></main></div></div>';
    }
    let nf = 0;
    const cards = BENEF.map(b=>{ const txt = IC[b[0]]+'<h3>'+E(T(b[1]))+'</h3><p>'+E(T(b[2]))+'</p>';
      if(!b[3]) return '<li>'+txt+'</li>';
      const g = b[3], fig = '<figure class="bh-fig"><button type="button" class="bh-zoom" data-bh-zoom="'+E(g[0])+'" data-bh-w="'+g[1]+'" data-bh-h="'+g[2]+'" aria-label="'+E(T('Agrandir la capture'))+' : '+E(T(g[4]))+'"><picture><source type="image/webp" srcset="'+IMG+g[0]+'.webp"><img src="'+IMG+g[0]+'.png" width="'+g[1]+'" height="'+g[2]+'" loading="lazy" decoding="async" alt="'+E(T(g[3]))+'"></picture></button><figcaption>'+E(T(g[4]))+'</figcaption></figure>';
      return '<li class="bh-f'+((nf++%2)?' bh-r':'')+'"><div class="bh-t">'+txt+'</div>'+fig+'</li>'; }).join('');
    return '<div class="bh" lang="fr"><div class="bh-in">'+top+'</div>'
      +'<main><div class="bh-in"><section class="bh-hero" aria-labelledby="bhH1"><h1 id="bhH1"><b>Been11</b>, '+E(T('l’outil de centralisation de données pour bureaux d’études, entreprises générales et entreprises qui gravitent autour de la construction'))+'</h1>'
      +'<p class="bh-sub">'+E(T('Vos plans, vos ouvrages, vos devis, votre planning et vos calculs : tout au même endroit, pour toute l’équipe.'))+'</p>'
      +'<button type="button" class="bh-cta" data-bh="go">'+E(T('Demander une démo gratuite'))+'</button><p class="bh-note">'+E(T('Essai gratuit d’un mois'))+'</p></section>'
      +'<section aria-labelledby="bhH2"><h2 id="bhH2">'+E(T('Ce que Been11 fait pour vous'))+'</h2><ul class="bh-grid">'+cards+'</ul></section>'
      +'<section class="bh-fin" aria-labelledby="bhH3"><h2 id="bhH3">'+E(T('Prêt à essayer ?'))+'</h2><button type="button" class="bh-cta" data-bh="go">'+E(T('Demander une démo gratuite'))+'</button><p class="bh-note">'+E(T('Essai gratuit d’un mois'))+'</p></section></div></main>'
      +'<footer class="bh-pied"><div class="bh-in"><span>© Been11</span><a href="confidentialite.html" target="_blank" rel="noopener">'+E(T('Confidentialité'))+'</a></div></footer></div>';
  }

  /* visionneuse : l'image s'ouvre en grand ; fermeture au clic extérieur, avec Échap ou avec le bouton */
  let vis = null, vOri = null;
  function fermer(){ if(!vis) return; vis.remove(); vis = null; document.removeEventListener('keydown', touche, true); try{ if(vOri&&vOri.focus) vOri.focus(); }catch(e){} vOri = null; }
  function touche(e){ if(e.key==='Escape'||e.key==='Esc'){ e.preventDefault(); e.stopPropagation(); fermer(); } else if(e.key==='Tab'&&vis){ e.preventDefault(); const x=vis.querySelector('.bh-x'); if(x) x.focus(); } }
  function ouvrir(btn){
    fermer(); vOri = btn; const im = btn.querySelector('img'), n = btn.getAttribute('data-bh-zoom');
    const d = document.createElement('div'); d.id = 'bhVis'; d.setAttribute('role','dialog'); d.setAttribute('aria-modal','true'); d.setAttribute('aria-label', im ? im.alt : '');
    d.innerHTML = '<button type="button" class="bh-x" aria-label="'+E(T('Fermer'))+'">&#10005;</button><picture><source type="image/webp" srcset="'+IMG+E(n)+'.webp"><img src="'+IMG+E(n)+'.png" alt="'+E(im?im.alt:'')+'"></picture>';
    d.addEventListener('click', e=>{ if(!e.target.closest('img')) fermer(); });
    document.body.appendChild(d); vis = d; document.addEventListener('keydown', touche, true);
    const x = d.querySelector('.bh-x'); if(x) x.focus();
  }
  document.addEventListener('click', e=>{ const b = e.target.closest && e.target.closest('[data-bh-zoom]'); if(b && document.getElementById('pgAuth')) ouvrir(b); });
  let st = null;
  function installeStyle(){ if(st) return; st = document.createElement('style'); st.id = 'beenAccueilCss'; st.textContent = css; document.head.appendChild(st); }
  window.BeenAccueil = { html:html, fermerVisionneuse:fermer, css:css, voir:voir, permis:permis, passe:passe, oublie:oublie, langue:lang, style:installeStyle };
})();
