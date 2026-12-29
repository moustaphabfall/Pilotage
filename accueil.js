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
    devis:'<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path d="M12 6h24v36l-4-3-4 3-4-3-4 3-4-3-4 3z"/><path d="M18 16h12M18 24h12"/></svg>',
    appareils:'<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><rect x="4" y="10" width="26" height="18" rx="2"/><path d="M12 34h10M17 28v6"/><rect x="34" y="16" width="10" height="22" rx="2"/><path d="M38 34h2"/></svg>'
  };

  /* contenu : le texte vient d'ici, jamais d'un fichier source */
  const IMG = 'assets/accueil/';
  /* captures : [fichier sans extension, largeur, hauteur, texte alternatif, légende] (les quatre premières viennent de la v588) */
  const CAP = {
    graphique:['espace-graphique',1600,1000,'Capture de l’espace graphique de Been11 : le plan d’un étage avec ses pièces colorées selon l’avancement et ses pastilles numérotées, la liste des pièces à gauche, les ouvrages par lot à droite.','L’espace graphique : les zones à gauche, les ouvrages à droite.'],
    planning:['planning',1600,1000,'Capture du planning de Been11 : un diagramme avec les tâches de plusieurs lots rangées par niveau, leurs dates et leurs liens.','Le planning en diagramme, niveau par niveau.'],
    calcul:['fiche-de-calcul',1600,858,'Capture du bureau d’études de Been11 : le plan de ferraillage coté d’une poutre en béton armé avec ses chiffres clés.','Le plan de ferraillage d’une poutre, avec ses chiffres clés.'],
    ouvrage:['fiche-ouvrage',1600,686,'Capture d’une fiche d’ouvrage de Been11 : son état, son emplacement et trois photos de chantier et son devis.','La fiche d’un ouvrage, avec ses photos.'],
    devis:['outil-devis',1140,728,'Capture des devis de Been11 : le montant des devis, des situations et des factures dans le temps, avec la liste de chaque devis et de chaque situation.','Les devis, les situations et les factures au même endroit.']
  };
  const figure = g=>'<figure class="bh-fig"><button type="button" class="bh-zoom" data-bh-zoom="'+E(g[0])+'" data-bh-w="'+g[1]+'" data-bh-h="'+g[2]+'" aria-label="'+E(T('Agrandir la capture'))+' : '+E(T(g[4]))+'"><picture><source type="image/webp" srcset="'+IMG+g[0]+'.webp"><img src="'+IMG+g[0]+'.png" width="'+g[1]+'" height="'+g[2]+'" loading="lazy" decoding="async" alt="'+E(T(g[3]))+'"></picture></button><figcaption>'+E(T(g[4]))+'</figcaption></figure>';
  const LIEN_TXT = 'Vous créez vos zones et placez vos ouvrages. Chaque ouvrage est associé aux prestations correspondantes du devis et aux tâches correspondantes du planning : quand il avance, tout se met à jour. Aucune ressaisie.';
  const ESPACES = [
    ['Entreprise générale','Suit le chantier avec la bibliothèque de projet : plans, devis, planning.',1],
    ['Bureau d’études','Dimensionne la structure et produit les notes de calcul.',0],
    ['Entreprise de nettoyage','Prépare et suit ses interventions sur le chantier.',0]
  ];
  const FONCTIONS = [
    {id:'plans', ic:'plan', nom:'Plans et maquettes', carte:'Déposez vos plans, créez vos zones, placez vos ouvrages.',
     titre:'Créez vos zones, <b>placez vos ouvrages.</b>',
     sous:'C’est simple : déposez vos plans, créez vos zones, placez vos ouvrages. Ensuite, chaque ouvrage est associé aux prestations correspondantes du devis et aux tâches correspondantes du planning.',
     etapes:[['Déposez','Vos plans et vos maquettes.'],['Créez vos zones','Sur le plan, une zone par endroit.'],['Placez vos ouvrages','Dans chaque zone, simplement.']],
     puces:['<b>Les zones</b> d’un plan, avec le nombre d’ouvrages.','<b>L’avancement</b> de chaque zone, en couleur.','<b>Les lots</b> avec leur pourcentage.'],
     figs:['graphique'],
     det:[['Lecture automatique du plan','Been11 propose les ouvrages, vous validez.'],['Maquettes','Les maquettes se déposent comme les plans.'],['Sur téléphone et tablette','Même outil, boutons faciles à toucher.']]},
    {id:'devis', ic:'devis', nom:'Devis', carte:'Des prestations de devis associées à vos ouvrages.',
     titre:'Vos prestations de devis, <b>reliées aux ouvrages.</b>',
     sous:'Déposez vos devis et vos CCTP : chaque prestation du devis est associée aux ouvrages correspondants, placés sur vos plans.',
     puces:['<b>Les devis</b>, les situations et les factures au même endroit.','<b>Les montants</b> suivis dans le temps.','<b>L’avancement</b> des ouvrages repris directement dans les devis.'],
     figs:['devis','ouvrage'],
     det:[['Dépôt d’un devis','Déposez le fichier, Been11 en lit les prestations.'],['CCTP','Le CCTP reste lié au devis et aux ouvrages.'],['Situations','Elles se calculent à partir de l’avancement réel.']]},
    {id:'planning', ic:'planning', nom:'Planning', carte:'Des tâches associées à vos ouvrages.',
     titre:'Un planning <b>qui suit vos ouvrages.</b>',
     sous:'Chaque tâche est associée aux ouvrages correspondants et suit leur avancement. Pas de tableur à refaire.',
     puces:['<b>Le Gantt</b> du projet, du bâtiment jusqu’à l’ouvrage.','<b>Les dépendances</b> entre les tâches.','<b>Les dates</b> de début et de fin.'],
     figs:['planning'],
     det:[['Dépendances','Une tâche attend celle qui la précède.'],['Échelle','Jours, semaines ou mois.'],['Sur téléphone et tablette','Le même planning, partout.']]}
  ];

  const css = `
#pgAuth.home{padding:0;display:block;background:#0E0E0E}
#pgAuth .bh{--bh-bg:#0E0E0E;--bh-ink:#FFFFFF;--bh-soft:#D4D4D4;--bh-acc:#FFC400;--bh-ic:#FFC400;--bh-btn:#FFC400;--bh-btn-ink:#0E0E0E;--bh-line:rgba(255,255,255,.2);--bh-card:#181818;--bh-frame:#000000;--bh-bar:#FFC400;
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
#pgAuth .bh .bh-lien{box-shadow:none;display:inline-flex;align-items:center;justify-content:center;min-height:44px;min-width:44px;padding:0 14px;border:0;background:none;color:var(--bh-ink);font-size:16px;font-weight:600;text-decoration:underline;text-decoration-color:var(--bh-acc);text-decoration-thickness:2px;text-underline-offset:5px;cursor:pointer;border-radius:10px}
#pgAuth .bh .bh-lien:hover{background:var(--bh-card)}
#pgAuth .bh :focus-visible{outline:3px solid var(--bh-acc);outline-offset:3px}
html[data-theme="blanc"] #pgAuth .bh :focus-visible{outline-color:#0E0E0E}
@media (prefers-color-scheme: light){html:not([data-theme="sombre"]) #pgAuth .bh :focus-visible{outline-color:#0E0E0E}}
/* vues : l'accueil et une page par fonction ; une seule est visible */
#pgAuth .bh-vue{display:none}
#pgAuth .bh:not([data-vue]) .bh-vue[data-v="accueil"],#pgAuth .bh[data-vue="accueil"] .bh-vue[data-v="accueil"],#pgAuth .bh[data-vue="plans"] .bh-vue[data-v="plans"],#pgAuth .bh[data-vue="devis"] .bh-vue[data-v="devis"],#pgAuth .bh[data-vue="planning"] .bh-vue[data-v="planning"]{display:block}
#pgAuth .bh-hero{padding:clamp(28px,7vw,76px) 0 clamp(28px,5vw,56px);display:grid;grid-template-columns:1fr;gap:32px;align-items:center}
@media (min-width:900px){#pgAuth .bh-hero{grid-template-columns:minmax(0,.9fr) minmax(0,1.3fr)}}
#pgAuth .bh-vis{position:relative;min-width:0}
#pgAuth .bh-pt{position:absolute;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;background:var(--bh-acc);pointer-events:none}
/* téléphone en paysage : le bouton de démo doit rester visible sans défiler */
@media (max-height:480px){#pgAuth .bh-hero{padding:10px 0 20px;gap:18px}#pgAuth .bh h1{font-size:30px;margin-bottom:10px}#pgAuth .bh .bh-sub{font-size:16px;margin-bottom:14px}#pgAuth .bh-cta{min-height:48px}}
#pgAuth .bh h1,#pgAuth .bh .bh-titre{margin:0 0 20px;font-size:clamp(28px,6vw,52px);line-height:1.1;font-weight:800;letter-spacing:-.01em}
#pgAuth .bh h1 b,#pgAuth .bh .bh-titre b{color:var(--bh-acc);font-weight:800}
@media (prefers-color-scheme: light){html:not([data-theme="sombre"]) #pgAuth .bh h1 b,html:not([data-theme="sombre"]) #pgAuth .bh .bh-titre b{color:#0E0E0E;background:linear-gradient(transparent 58%,#FFC400 58%);padding:0 4px}}
html[data-theme="blanc"] #pgAuth .bh h1 b,html[data-theme="blanc"] #pgAuth .bh .bh-titre b{color:#0E0E0E;background:linear-gradient(transparent 58%,#FFC400 58%);padding:0 4px}
#pgAuth .bh .bh-sub{margin:0 0 28px;max-width:34em;color:var(--bh-soft);font-size:clamp(17px,2.4vw,20px)}
#pgAuth .bh-cta{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:56px;padding:0 30px;border:0;border-radius:999px;background:var(--bh-btn);color:var(--bh-btn-ink);font-size:20px;font-weight:700;cursor:pointer;max-width:100%;text-align:center;line-height:1.2}
#pgAuth .bh-cta:hover{filter:brightness(1.07)}
#pgAuth .bh-cta:active{transform:translateY(1px)}
#pgAuth .bh .bh-note{margin:12px 0 0;font-size:16px;font-weight:600;color:var(--bh-soft)}
/* planning animé : les barres se construisent puis se défont */
#pgAuth .bh-gantt{border:1px solid var(--bh-line);border-radius:18px;padding:22px;display:grid;gap:14px;background:var(--bh-card)}
#pgAuth .bh-gantt i{display:block;height:14px;border-radius:7px;background:var(--bh-bar);transform-origin:left}
#pgAuth .bh-gantt i:nth-child(1){width:40%}
#pgAuth .bh-gantt i:nth-child(2){margin-left:18%;width:50%;opacity:.8}
#pgAuth .bh-gantt i:nth-child(3){margin-left:46%;width:44%;opacity:.6}
#pgAuth .bh-gantt i:nth-child(4){margin-left:30%;width:30%;opacity:.45}
#pgAuth .bh h2{margin:0 0 22px;font-size:clamp(22px,3.6vw,32px)!important;line-height:1.25;font-weight:800}
#pgAuth .bh-sec{padding:clamp(28px,5vw,48px) 0;border-top:1px solid var(--bh-line)}
#pgAuth .bh-lienbloc{padding:20px;border:1px solid var(--bh-acc);border-radius:18px;display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px}
#pgAuth .bh-lienbloc .bh-p{padding:6px 14px;border-radius:999px;border:1px solid var(--bh-line)}
#pgAuth .bh-lienbloc .bh-f{color:var(--bh-ic);font-weight:800}
#pgAuth .bh-lienbloc p{flex-basis:100%;color:var(--bh-soft);font-size:17px}
#pgAuth .bh-esp{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:1fr;gap:14px}
@media (min-width:820px){#pgAuth .bh-esp{grid-template-columns:repeat(3,1fr)}}
#pgAuth .bh-esp li{padding:20px;border-radius:18px;background:var(--bh-card);border:1px solid var(--bh-line)}
#pgAuth .bh-esp li.bh-ici{border-color:var(--bh-acc)}
#pgAuth .bh-esp h3{margin:0 0 6px;font-size:20px;font-weight:700}
#pgAuth .bh-esp p{color:var(--bh-soft);font-size:17px}
#pgAuth .bh-grid{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:1fr;gap:14px}
@media (min-width:680px){#pgAuth .bh-grid{grid-template-columns:1fr 1fr}}
@media (min-width:1100px){#pgAuth .bh-grid{grid-template-columns:1fr 1fr 1fr;gap:18px}}
#pgAuth .bh-grid li{padding:0;border-radius:18px;background:var(--bh-card);border:1px solid var(--bh-line)}
#pgAuth .bh-carte{display:block;width:100%;text-align:left;min-height:44px;padding:20px;background:none;border:0;border-radius:18px;color:inherit;cursor:pointer}
#pgAuth .bh-grid li:hover{border-color:var(--bh-acc)}
#pgAuth .bh-grid svg{display:block;width:44px;height:44px;margin:0 0 12px;fill:none;stroke:var(--bh-ic);stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
#pgAuth .bh-grid h3{margin:0 0 6px;font-size:20px;line-height:1.25;font-weight:700}
#pgAuth .bh-grid p{margin:0;color:var(--bh-soft);font-size:17px;line-height:1.5}
#pgAuth .bh-grid .bh-go{display:inline-block;margin-top:12px;color:var(--bh-ic);font-weight:700}
#pgAuth .bh-retour{display:inline-flex;align-items:center;min-height:44px;margin-top:8px;padding:0 6px;border:0;background:none;color:var(--bh-ic);font-size:17px;font-weight:700;cursor:pointer}
#pgAuth .bh-etapes{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:1fr;gap:14px}
@media (min-width:820px){#pgAuth .bh-etapes{grid-template-columns:repeat(3,1fr)}}
#pgAuth .bh-etapes li{padding:18px 20px;border:1px solid var(--bh-line);border-radius:18px}
#pgAuth .bh-etapes li::before{content:attr(data-n);display:block;color:var(--bh-ic);font-weight:800;font-size:28px;line-height:1.1}
#pgAuth .bh-etapes b{display:block}#pgAuth .bh-etapes span{color:var(--bh-soft)}
#pgAuth .bh-deux{display:grid;grid-template-columns:1fr;gap:24px;align-items:center}
@media (min-width:820px){#pgAuth .bh-deux{grid-template-columns:1fr 1.3fr;gap:32px}}
#pgAuth .bh-puces{list-style:none;margin:0;padding:0;display:grid;gap:10px;color:var(--bh-soft)}
#pgAuth .bh-puces li{padding-left:28px;position:relative}
#pgAuth .bh-puces li::before{content:"";position:absolute;left:4px;top:.6em;width:12px;height:6px;border-left:2px solid var(--bh-ic);border-bottom:2px solid var(--bh-ic);transform:rotate(-45deg)}
#pgAuth .bh-puces b{color:var(--bh-ink)}
#pgAuth .bh-figs{display:grid;gap:18px;min-width:0}
#pgAuth .bh-figbe{margin-top:20px}
#pgAuth .bh-fig{margin:0;min-width:0}
#pgAuth .bh-fig .bh-zoom{display:block;width:100%;min-height:44px;padding:0;margin:0;border:0;background:none;cursor:zoom-in;border-radius:14px;box-shadow:none}
#pgAuth .bh-fig .bh-zoom picture,#pgAuth .bh-fig img{display:block;width:100%;height:auto}
#pgAuth .bh-fig img{border-radius:12px;border:1px solid var(--bh-line);background:#fff;box-shadow:0 8px 26px rgba(0,0,0,.28)}
#pgAuth .bh-fig figcaption{margin:8px 2px 0;font-size:15px;color:var(--bh-soft);line-height:1.4}
@media (min-width:820px){#pgAuth .bh-figbe .bh-fig{max-width:760px}}
#pgAuth .bh-plier{display:flex;gap:10px;flex-wrap:wrap;margin:0 0 12px}
#pgAuth .bh-plier button{min-height:44px;padding:0 18px;border-radius:999px;background:none;border:1px solid var(--bh-line);color:var(--bh-ink);font-size:16px;cursor:pointer}
#pgAuth .bh details{border-top:1px solid var(--bh-line)}
#pgAuth .bh details:last-of-type{border-bottom:1px solid var(--bh-line)}
#pgAuth .bh summary{list-style:none;cursor:pointer;min-height:56px;display:flex;align-items:center;justify-content:space-between;font-weight:700;font-size:19px}
#pgAuth .bh summary::-webkit-details-marker{display:none}
#pgAuth .bh summary::after{content:"";width:10px;height:10px;border-right:2px solid var(--bh-ic);border-bottom:2px solid var(--bh-ic);transform:rotate(45deg);margin-right:6px}
#pgAuth .bh details[open] summary::after{transform:rotate(-135deg)}
#pgAuth .bh details p{color:var(--bh-soft);margin:0 0 16px}
#pgAuth .bh-fin{padding:clamp(36px,6vw,64px) 0 clamp(28px,5vw,44px);text-align:center;border-top:1px solid var(--bh-line)}
#pgAuth .bh-fin h2{margin-bottom:18px}
#pgAuth .bh-pied{margin-top:auto;border-top:1px solid var(--bh-line);padding:14px 0 18px;font-size:15px;color:var(--bh-soft)}
#pgAuth .bh-pied .bh-in{display:flex;flex-wrap:wrap;gap:4px 18px;align-items:center;justify-content:space-between}
#pgAuth .bh-pied a{color:var(--bh-ink);display:inline-flex;align-items:center;min-height:44px;text-decoration:underline;text-underline-offset:4px}
#pgAuth .bh-bientot{padding:clamp(40px,10vw,90px) 0;text-align:center}
#pgAuth .bh-bientot p{font-size:24px;font-weight:700;margin:0 0 20px}
@media (max-width:420px){#pgAuth .bh-cta{width:100%;padding:0 16px;font-size:19px}#pgAuth .bh-top img{height:34px}}
#bhVis{position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.88);display:flex;align-items:center;justify-content:center;padding:max(56px,env(safe-area-inset-top)) 12px max(12px,env(safe-area-inset-bottom))}
#bhVis img{display:block;max-width:100%;max-height:100%;width:auto;height:auto;border-radius:10px;background:#fff;box-shadow:0 10px 40px rgba(0,0,0,.5)}
#bhVis .bh-x{position:absolute;top:max(8px,env(safe-area-inset-top));right:12px;width:48px;height:48px;min-width:48px;min-height:48px;padding:0;border:2px solid #FFC400;border-radius:14px;background:#0E0E0E;color:#FFC400;font-size:26px;line-height:1;cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:none;font-family:system-ui,sans-serif}
#bhVis .bh-x:focus-visible{outline:3px solid #FFFFFF;outline-offset:2px}
@media (prefers-reduced-motion:no-preference){
#pgAuth .bh-cta{transition:filter .15s,transform .1s}
#pgAuth .bh-grid li{transition:transform .25s,border-color .25s}#pgAuth .bh-grid li:hover{transform:translateY(-4px)}
#pgAuth .bh-hero>div:first-child{animation:bhAp .7s both}
#pgAuth .bh-pt{animation:bhPl 2.4s ease-out infinite}#pgAuth .bh-pt:nth-of-type(2){animation-delay:.8s}#pgAuth .bh-pt:nth-of-type(3){animation-delay:1.6s}
@keyframes bhPl{0%{box-shadow:0 0 0 0 rgba(255,196,0,.7)}100%{box-shadow:0 0 0 16px rgba(255,196,0,0)}}
#pgAuth .bh-gantt i{animation:bhG 4s ease-in-out infinite}
#pgAuth .bh-gantt i:nth-child(2){animation-delay:.3s}#pgAuth .bh-gantt i:nth-child(3){animation-delay:.6s}#pgAuth .bh-gantt i:nth-child(4){animation-delay:.9s}
#pgAuth .bh-vue{animation:bhAp .5s both}
@keyframes bhAp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
@keyframes bhG{0%{transform:scaleX(0)}30%,80%{transform:scaleX(1)}100%{transform:scaleX(0)}}
}
`;

  const E = s=>String(s).replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const LOGOS = '<img class="bh-sombre" src="assets/logo-been11-sombre.svg" alt="Been11" width="145" height="40"><img class="bh-clair" src="assets/logo-been11-clair.svg" alt="Been11" width="145" height="40">';
  const GANTT = '<div class="bh-gantt" aria-hidden="true"><i></i><i></i><i></i><i></i></div>';
  const CTA = '<button type="button" class="bh-cta" data-bh="go">'+'@DEMO@'+'</button><p class="bh-note">'+'@ESSAI@'+'</p>';
  const lienBloc = ()=>'<div class="bh-lienbloc"><span class="bh-p">'+E(T('Plans et ouvrages'))+'</span><span class="bh-f" aria-hidden="true">⇄</span><span class="bh-p">'+E(T('Devis et CCTP'))+'</span><span class="bh-f" aria-hidden="true">⇄</span><span class="bh-p">'+E(T('Planning'))+'</span><p>'+E(T(LIEN_TXT))+'</p></div>';
  /* grande capture de l'espace graphique en tête de page : chargée tout de suite (pas paresseuse), taille déclarée donc aucun décalage ; les pastilles qui pulsent sont décoratives */
  const heroVis = ()=>{ const g = CAP.graphique, f = figure(g).replace('loading="lazy" decoding="async"','loading="eager" fetchpriority="high" decoding="async"');
    return '<div class="bh-vis">'+f+'<span class="bh-pt" style="left:21%;top:31%" aria-hidden="true"></span><span class="bh-pt" style="left:56%;top:27%" aria-hidden="true"></span><span class="bh-pt" style="left:43%;top:62%" aria-hidden="true"></span></div>'; };
  const cta = ()=>CTA.replace('@DEMO@',E(T('Demander une démo gratuite'))).replace('@ESSAI@',E(T('Essai gratuit d’un mois')));
  /* une page par fonction : titre, capture de l'outil, lien avec le reste, rubriques repliées (Tout déplier / Tout replier) */
  function vueFonction(f){
    const etapes = f.etapes ? '<section class="bh-sec"><ol class="bh-etapes">'+f.etapes.map((e,i)=>'<li data-n="0'+(i+1)+'"><b>'+E(T(e[0]))+'</b><span>'+E(T(e[1]))+'</span></li>').join('')+'</ol></section>' : '';
    return '<div class="bh-vue" data-v="'+f.id+'"><div class="bh-in"><button type="button" class="bh-retour" data-bh="vue:accueil">← '+E(T('Bibliothèque de projet'))+'</button>'
      +'<section class="bh-hero"><div><h2 class="bh-titre" tabindex="-1" style="font-size:clamp(28px,6vw,52px)!important">'+f.titre+'</h2><p class="bh-sub">'+E(T(f.sous))+'</p>'+cta()+'</div>'+GANTT+'</section>'
      +etapes
      +'<section class="bh-sec"><div class="bh-deux"><div><h2>'+E(T('Ce que vous voyez'))+'</h2><ul class="bh-puces">'+f.puces.map(p=>'<li>'+p+'</li>').join('')+'</ul></div>'
      +'<div class="bh-figs">'+f.figs.map(k=>figure(CAP[k])).join('')+'</div></div></section>'
      +'<section class="bh-sec"><h2>'+E(T('Relié au reste'))+'</h2>'+lienBloc()+'</section>'
      +'<section class="bh-sec"><h2>'+E(T('En détail'))+'</h2><div class="bh-plier"><button type="button" data-bh="deplier">'+E(T('Tout déplier'))+'</button><button type="button" data-bh="replier">'+E(T('Tout replier'))+'</button></div>'
      +f.det.map(d=>'<details><summary>'+E(T(d[0]))+'</summary><p>'+E(T(d[1]))+'</p></details>').join('')+'</section></div></div>';
  }

  function html(){
    const top = '<header class="bh-top">'+LOGOS+'<button type="button" class="bh-lien" data-bh="go">'+E(T('Se connecter'))+'</button></header>';
    if(lang()==='ar'){
      return '<div class="bh" lang="fr"><div class="bh-in">'+top+'<main class="bh-bientot"><h1>Been11</h1><p>'+E(T('Bientôt disponible'))+'</p><p lang="ar" dir="rtl">قريبًا</p></main></div></div>';
    }
    const cartes = FONCTIONS.map(f=>'<li><button type="button" class="bh-carte" data-bh="vue:'+f.id+'">'+IC[f.ic]+'<h3>'+E(T(f.nom))+'</h3><p>'+E(T(f.carte))+'</p><span class="bh-go">'+E(T('Découvrir'))+' →</span></button></li>').join('');
    const esp = ESPACES.map(e=>'<li'+(e[2]?' class="bh-ici"':'')+'><h3>'+E(T(e[0]))+'</h3><p>'+E(T(e[1]))+'</p></li>').join('');
    const accueil = '<div class="bh-vue" data-v="accueil"><div class="bh-in"><section class="bh-hero" aria-labelledby="bhH1"><div><h1 id="bhH1" tabindex="-1">'+E(T('Votre chantier,'))+' <b>'+E(T('suivi sur le plan.'))+'</b></h1>'
      +'<p class="bh-sub">'+E(T('Pour les bureaux d’études, les entreprises générales et les entreprises de nettoyage : placez vos ouvrages sur le plan, le devis et le planning suivent leur avancement.'))+'</p>'+cta()+'</div>'+heroVis()+'</section>'
      +'<section class="bh-sec" aria-labelledby="bhH0"><h2 id="bhH0">'+E(T('Tout est lié'))+'</h2>'+lienBloc()+'</section>'
      +'<section class="bh-sec" aria-labelledby="bhH4"><h2 id="bhH4">'+E(T('Trois espaces, déjà disponibles'))+'</h2><ul class="bh-esp">'+esp+'</ul><div class="bh-figbe">'+figure(CAP.calcul)+'</div></section>'
      +'<section class="bh-sec" aria-labelledby="bhH2"><h2 id="bhH2">'+E(T('Bibliothèque de projet'))+'</h2><p class="bh-sub" style="margin-bottom:20px">'+E(T('Pour l’entreprise générale : trois piliers, une page pour chacun.'))+'</p><ul class="bh-grid">'+cartes+'</ul></section>'
      +'<section class="bh-fin" aria-labelledby="bhH3"><h2 id="bhH3">'+E(T('Prêt à essayer ?'))+'</h2>'+cta()+'</section></div></div>';
    return '<div class="bh" lang="fr"><div class="bh-in">'+top+'</div><main>'+accueil+FONCTIONS.map(vueFonction).join('')+'</main>'
      +'<footer class="bh-pied"><div class="bh-in"><span>© Been11</span><a href="confidentialite.html" target="_blank" rel="noopener">'+E(T('Confidentialité'))+'</a></div></footer></div>';
  }

  /* navigation interne (accueil <-> pages de fonction) et rubriques : un seul écouteur, aucun envoi de données */
  function clic(ev){
    const b = ev.target && ev.target.closest && ev.target.closest('#pgAuth .bh [data-bh]'); if(!b) return;
    const a = b.getAttribute('data-bh'), bh = b.closest('.bh');
    if(a.indexOf('vue:')===0){
      bh.setAttribute('data-vue', a.slice(4));
      const s = document.getElementById('pgAuth'); if(s) s.scrollTop = 0;
      try{ window.scrollTo(0,0); }catch(e){}
      const cur = bh.querySelector('.bh-vue[data-v="'+a.slice(4)+'"] '+(a.slice(4)==='accueil'?'h1':'.bh-titre')); if(cur) try{ cur.focus({preventScroll:true}); }catch(e){}
    } else if(a==='deplier' || a==='replier'){
      b.closest('.bh-vue').querySelectorAll('details').forEach(d=>{ d.open = (a==='deplier'); });
    }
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
  function installeStyle(){ if(st) return; st = document.createElement('style'); st.id = 'beenAccueilCss'; st.textContent = css; document.head.appendChild(st); document.addEventListener('click', clic); }
  window.BeenAccueil = { html:html, fermerVisionneuse:fermer, css:css, voir:voir, permis:permis, passe:passe, oublie:oublie, langue:lang, style:installeStyle };
})();
