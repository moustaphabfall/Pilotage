/* Page d'accueil de Been11 : première page vue par un visiteur non connecté.
   Aucun traceur. Tout est local (assets/, fonts/). Seul envoi : le formulaire de démonstration, traité par supabase-adapter.js.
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

  const css = `
@font-face{font-family:Inter;font-style:normal;font-weight:100 900;font-display:swap;src:url(fonts/inter-latin.woff2) format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}@font-face{font-family:Inter;font-style:normal;font-weight:100 900;font-display:swap;src:url(fonts/inter-latin-ext.woff2) format('woff2');unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF}
#pgAuth.home{padding:0;display:block;background:#FFFFFF}
#pgAuth .bh{--bg:#FFFFFF;--ink:#271D11;--soft:#5C5146;--gold:#8A5A00;--line:#EFE7D6;--line2:#D9CCB0;--tint:#FAF6EC;--sand:#FDEBB8;--band:#271D11;
 font-family:Inter,system-ui,sans-serif;color:var(--ink);background:var(--bg);overflow-x:clip;min-height:100%;font-size:16px;line-height:normal;text-align:left}
html[data-theme="sombre"] #pgAuth .bh{--bg:#15100A;--ink:#F6EEDD;--soft:#C9BCA6;--gold:#F0B433;--line:#3A2F1E;--line2:#55462C;--tint:#1E180F;--sand:#2B2213;--band:#271D11}html[data-theme="sombre"] #pgAuth.home{background:#15100A}
@media (prefers-color-scheme: dark){html:not([data-theme="blanc"]) #pgAuth .bh{--bg:#15100A;--ink:#F6EEDD;--soft:#C9BCA6;--gold:#F0B433;--line:#3A2F1E;--line2:#55462C;--tint:#1E180F;--sand:#2B2213;--band:#271D11}html:not([data-theme="blanc"]) #pgAuth.home{background:#15100A}}
#pgAuth .bh *{box-sizing:border-box}#pgAuth .bh [hidden]{display:none!important}
#pgAuth .bh h1,#pgAuth .bh h2,#pgAuth .bh h3{font-family:inherit;text-transform:none;border:0;padding:0;color:inherit;text-align:inherit;letter-spacing:inherit}
#pgAuth .bh a,#pgAuth .bh button{font-family:inherit}
#pgAuth .bh header a,#pgAuth .bh footer a{min-height:44px;display:inline-flex;align-items:center}
#pgAuth .bh .bh-nu{display:block;min-height:44px;padding:0;border:0;border-radius:0;background:none;box-shadow:none;cursor:pointer}
#pgAuth .bh .bh-burger{background:var(--bg)!important;color:var(--ink);box-shadow:none;min-width:48px}
#pgAuth .bh .bh-logo img{height:34px;width:auto}
#pgAuth .bh .bh-logo .bh-clair{display:block}#pgAuth .bh .bh-logo .bh-sombre{display:none}
html[data-theme="sombre"] #pgAuth .bh .bh-logo .bh-clair{display:none}html[data-theme="sombre"] #pgAuth .bh .bh-logo .bh-sombre{display:block}
@media (prefers-color-scheme: dark){html:not([data-theme="blanc"]) #pgAuth .bh .bh-logo .bh-clair{display:none}html:not([data-theme="blanc"]) #pgAuth .bh .bh-logo .bh-sombre{display:block}}
#pgAuth .bh .bh-plier{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:28px}
#pgAuth .bh .bh-plier button{min-height:44px;padding:0 18px;border-radius:999px;border:1px solid var(--line2);background:none;color:var(--ink);box-shadow:none;font-size:15px;cursor:pointer}
#pgAuth .bh input,#pgAuth .bh select{min-height:48px;margin:0}
#pgAuth .bh .bh-msg{margin:0;font-weight:600;font-size:15px}#pgAuth .bh .bh-msg:empty{display:none}#pgAuth .bh .bh-msg.ko{color:#C0392B}
#pgAuth .bh button[type=submit]{min-height:56px;box-shadow:none}#pgAuth .bh button[type=submit]:disabled{opacity:.6}
#pgAuth .bh :focus-visible{outline:3px solid #E29502;outline-offset:3px}
#pgAuth .bh section{scroll-margin-top:8px}
@media (max-width:420px){#pgAuth .bh header>div{padding-left:16px!important;padding-right:16px!important;gap:8px!important}#pgAuth .bh .bh-logo img{height:28px}}
@media (max-width:700px){#pgAuth .bh main>section,#pgAuth .bh main>section>div{padding-left:20px!important;padding-right:20px!important}#pgAuth .bh main>section>div{padding-left:0!important;padding-right:0!important}#pgAuth .bh form{padding:22px!important}#pgAuth .bh .chipL{left:-12px!important}#pgAuth .bh .chipR{right:-8px!important}}
@media (max-height:480px){#pgAuth .bh .hero{padding-top:14px!important}#pgAuth .bh header>div{padding-top:8px!important;padding-bottom:8px!important}#pgAuth .bh h1{font-size:34px!important}}

#pgAuth .bh a{color:var(--ink)}
#pgAuth .bh .bh-essai{position:fixed;inset:0;z-index:50;background:rgba(14,14,14,.72);overflow-y:auto;padding:16px;display:flex}
#pgAuth .bh .bh-essai .es-boite{margin:auto;width:100%;max-width:460px;background:#FFFFFF;color:#0E0E0E;border-top:8px solid #FFC400;border-radius:18px;padding:16px 20px 24px}
#pgAuth .bh .bh-essai .es-tete{display:flex;justify-content:space-between;align-items:center;gap:12px}#pgAuth .bh .bh-essai .es-etape{margin:0;font-size:14px;font-weight:600}
#pgAuth .bh .bh-essai h2{margin:8px 0 20px;font-size:28px!important;line-height:1.15!important;font-weight:700!important;color:#0E0E0E}
#pgAuth .bh .bh-essai form{margin:0;padding:0!important;background:none;border:0;box-shadow:none;border-radius:0;width:auto;max-width:none;display:block}
#pgAuth .bh .bh-essai .es-1,#pgAuth .bh .bh-essai .es-2{display:flex;flex-direction:column;gap:12px}#pgAuth .bh .bh-essai p{margin:0}
#pgAuth .bh .bh-essai label{display:flex;flex-direction:column;gap:6px;margin:0;font-size:15px;font-weight:600;color:#0E0E0E}
#pgAuth .bh .bh-essai input{width:100%;padding:12px 14px;border:1.5px solid #0E0E0E;border-radius:10px;background:#fff;color:#0E0E0E;font:400 16px Inter,system-ui,sans-serif}
#pgAuth .bh .bh-essai button{width:auto;min-height:44px;margin:0;padding:10px 16px;border-radius:10px;border:1.5px solid #0E0E0E;background:#fff;color:#0E0E0E;box-shadow:none;font:600 16px Inter,system-ui,sans-serif;cursor:pointer}
#pgAuth .bh .bh-essai .es-choix{min-height:60px;text-align:left}#pgAuth .bh .bh-essai .es-choix:hover{background:#FFC400}
#pgAuth .bh .bh-essai .es-ok{background:#FFC400;border-color:#FFC400;min-height:56px}#pgAuth .bh .bh-essai .es-retour,#pgAuth .bh .bh-essai .es-fermer{border:0;background:none;text-decoration:underline}
#pgAuth .bh .bh-essai .es-note{font-size:14px;line-height:1.5}
html[data-theme="sombre"] #pgAuth .bh .bh-essai .es-boite{background:#0E0E0E;color:#fff;border:1px solid #444;border-top:8px solid #FFC400}
html[data-theme="sombre"] #pgAuth .bh .bh-essai h2,html[data-theme="sombre"] #pgAuth .bh .bh-essai label,html[data-theme="sombre"] #pgAuth .bh .bh-essai .es-retour,html[data-theme="sombre"] #pgAuth .bh .bh-essai .es-fermer,html[data-theme="sombre"] #pgAuth .bh .bh-essai .es-choix{color:#fff;background:none}
html[data-theme="sombre"] #pgAuth .bh .bh-essai .es-choix{border-color:#FFC400}html[data-theme="sombre"] #pgAuth .bh .bh-essai .es-choix:hover{background:#FFC400;color:#0E0E0E}
@media (prefers-color-scheme: dark){html:not([data-theme="blanc"]) #pgAuth .bh .bh-essai .es-boite{background:#0E0E0E;color:#fff;border:1px solid #444;border-top:8px solid #FFC400}html:not([data-theme="blanc"]) #pgAuth .bh .bh-essai h2,html:not([data-theme="blanc"]) #pgAuth .bh .bh-essai label,html:not([data-theme="blanc"]) #pgAuth .bh .bh-essai .es-retour,html:not([data-theme="blanc"]) #pgAuth .bh .bh-essai .es-fermer,html:not([data-theme="blanc"]) #pgAuth .bh .bh-essai .es-choix{color:#fff;background:none}html:not([data-theme="blanc"]) #pgAuth .bh .bh-essai .es-choix{border-color:#FFC400}html:not([data-theme="blanc"]) #pgAuth .bh .bh-essai .es-choix:hover{background:#FFC400;color:#0E0E0E}}
@keyframes up{from{opacity:0;transform:translateY(28px)}to{opacity:1;transform:none}}
@keyframes phone{from{opacity:0;transform:translateY(80px) rotate(10deg)}to{opacity:1;transform:rotate(-4deg)}}
@keyframes shot{from{opacity:0;transform:translateY(70px) scale(.95)}to{opacity:1;transform:none}}
.hin{animation:up .9s cubic-bezier(.2,.7,.2,1) both}
.d1{animation-delay:.12s}.d2{animation-delay:.24s}.d3{animation-delay:.36s}
.phone{animation:phone 1.3s .4s cubic-bezier(.2,.7,.2,1) both}
@supports (animation-timeline: view()){.rv{animation:up linear both;animation-timeline:view();animation-range:entry 0% cover 30%}.shot{animation:shot linear both;animation-timeline:view();animation-range:entry 0% cover 40%}}
.card{transition:transform .35s ease}.card:hover{transform:translateY(-6px)}
@keyframes word{from{opacity:0;filter:blur(10px);transform:translateY(18px)}to{opacity:1;filter:none;transform:none}}
.w{display:inline-block;animation:word .8s cubic-bezier(.2,.7,.2,1) both}
@keyframes float{0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}}
@keyframes bar{0%,8%{width:0}35%,100%{width:100%}}
@keyframes pop{0%,38%{opacity:0;transform:translateY(10px) scale(.9)}46%,90%{opacity:1;transform:none}100%{opacity:0}}
@keyframes flow{to{stroke-dashoffset:-24}}
@keyframes glow{0%,60%,100%{box-shadow:0 0 0 0 rgba(226,149,2,0)}30%{box-shadow:0 0 0 8px rgba(226,149,2,.25)}}
.float{animation:float 6s ease-in-out infinite}.bar{animation:bar 5s ease-in-out infinite}.pop{animation:pop 5s ease-in-out infinite}
.flow{stroke-dasharray:6 6;animation:flow 1s linear infinite}.glow{animation:glow 3s ease-in-out infinite}
.bh .hero{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);grid-template-areas:"txt ph" "cta ph";column-gap:56px;align-items:center}
@media (max-width: 860px){.bh .hero{grid-template-columns:minmax(0,1fr);grid-template-areas:"txt" "ph" "cta"}.chipL{left:-24px!important;top:200px!important}.chipR{right:-16px!important}}
.bh details summary{cursor:pointer;list-style:none;min-height:44px;display:flex;align-items:center}.bh details summary::-webkit-details-marker{display:none}
@media (prefers-reduced-motion: reduce){.hin,.phone,.shot,.rv,.w,.float,.bar,.pop,.flow,.glow{animation:none!important}.bar{width:100%}.pop{opacity:1}.card,.card:hover{transition:none;transform:none}}
`;
  const LOGOS = '<img class="bh-sombre" src="assets/logo-been11-sombre.svg" alt="Been11" width="124" height="34"><img class="bh-clair" src="assets/logo-been11-clair.svg" alt="Been11" width="124" height="34">';
  const PAGE = `
<div class="bh" lang="fr">
<header style="border-bottom: 1px solid var(--line); background: var(--bg)">
<div style="max-width: 1200px; margin: 0 auto; padding: 18px 32px; display: flex; align-items: center; justify-content: space-between; gap: 16px">
<span class="bh-logo">@LOGOS@</span>
<div style="display: flex; align-items: center; gap: 12px">
<a href="#essai" data-bh="essai" style="text-decoration: none; white-space: nowrap; background: var(--band); color: #FDEBB8; padding: 12px 18px; border-radius: 999px; font-size: 15px; font-weight: 600">Essai gratuit</a>
<button type="button" data-bh="menu" class="bh-burger" aria-label="Ouvrir le menu" aria-expanded="false" style="width: 48px; height: 48px; border-radius: 999px; border: 1.5px solid var(--ink); background: var(--bg); display: flex; align-items: center; justify-content: center; cursor: pointer; padding: 0">
<span class="bh-icoX" hidden><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 4l12 12M16 4L4 16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></span>
<span class="bh-icoM"><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 6h14M3 10h14M3 14h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></span>
</button>
</div>
</div>
<nav class="bh-menu" hidden aria-label="Menu principal" style="border-top: 1px solid var(--line)">
<div style="max-width: 1200px; margin: 0 auto; padding: 24px 32px 32px; display: flex; flex-direction: column; gap: 6px; font-size: 24px; font-weight: 600">
<a href="#solution" data-bh="ancre:solution" data-close style="text-decoration: none; padding: 10px 0">La solution</a>
<a href="#metiers" data-bh="ancre:metiers" data-close style="text-decoration: none; padding: 10px 0">Pour qui</a>
<a href="#faq" data-bh="ancre:faq" data-close style="text-decoration: none; padding: 10px 0">Questions fréquentes</a>
<button type="button" class="bh-nu" data-bh="go" style="padding: 10px 0; color: var(--gold); text-align: left; font-size: 24px; font-weight: 600">Se connecter</button>
</div>
</nav>
</header>
<main><section class="hero" style="max-width: 1200px; margin: 0 auto; padding: 88px 32px 96px">
<div style="grid-area: txt; min-width: 0">
<h1 style="margin: 0; font-size: clamp(42px, 5.6vw, 78px) !important; line-height: 1.04 !important; font-weight: 700 !important; letter-spacing: -0.03em !important"><span class="w" style="animation-delay: 0.08s">Plateforme</span> <span class="w" style="animation-delay: 0.17s">collaborative</span> <span class="w" style="animation-delay: 0.26s">de</span> <span class="w" style="animation-delay: 0.35s">suivi</span> <span class="w" style="animation-delay: 0.44s">de</span> <span class="w" style="animation-delay: 0.53s">chantier</span></h1>
<p class="hin d2" style="margin: 28px 0 0; font-size: clamp(22px, 2.3vw, 29px); line-height: 1.3; font-weight: 600; color: var(--gold)">Tous les intervenants du chantier, sur les mêmes données.</p>
<p class="hin d3" style="margin: 18px 0 0; max-width: 560px; font-size: 19px; line-height: 1.55; color: var(--soft)">Plans, avancement, devis et planning réunis au même endroit. Chaque avancement saisi sur le terrain est visible par tous, sans ressaisie.</p>
</div>
<div class="hin d3" style="grid-area: cta; min-width: 0; margin-top: 36px; display: flex; flex-wrap: wrap; gap: 14px">
<a href="#essai" data-bh="essai" style="text-decoration: none; background: #E29502; color: #1C140B; padding: 17px 30px; border-radius: 999px; font-size: 17px; font-weight: 600">Essayer gratuitement pendant un mois</a>
<a href="#demo" data-bh="ancre:demo" style="text-decoration: none; border: 1.5px solid var(--ink); padding: 16px 30px; border-radius: 999px; font-size: 17px; font-weight: 600">Demander une démonstration</a>
</div>
<div style="grid-area: ph; min-width: 0; display: flex; justify-content: center; padding: 40px 0">
<div class="phone" style="position: relative">
<div class="float">
<div style="color: #271D11; width: 280px; background: #271D11; border-radius: 46px; padding: 12px; box-shadow: 0 30px 60px rgba(39,29,17,.22)">
<div style="background: #FFFFFF; border-radius: 35px; overflow: hidden">
<div style="padding: 22px 20px 14px; display: flex; align-items: center; justify-content: space-between">
<div><p style="margin: 0; font-size: 12px; font-weight: 600; color: #8A5A00">R+0 · Faux plafonds</p><p style="margin: 4px 0 0; font-size: 17px; font-weight: 700">Pointer l'avancement</p></div>
<img src="assets/logo-been11-clair.svg" alt="" width="58" height="16" style="height: 16px; width: auto">
</div>
<img src="assets/accueil/telephone.webp" width="740" height="794" decoding="async" alt="Pointage de l'avancement des ouvrages depuis le téléphone : à faire, en cours, fait ou en pourcentage" style="display: block; width: 100%; height: auto">
<div style="padding: 16px 18px 22px"><div style="background: #E29502; color: #271D11; text-align: center; padding: 13px; border-radius: 999px; font-size: 14px; font-weight: 700">Envoyer le reporting</div></div>
</div>
</div>
</div>
<div aria-hidden="true" class="chipL" style="position: absolute; left: -70px; top: 230px; width: 210px; background: var(--bg); border: 1px solid var(--line); border-radius: 16px; padding: 14px 16px; box-shadow: 0 16px 36px rgba(39,29,17,.14)">
<p style="margin: 0; font-size: 12px; font-weight: 600; color: var(--gold)">T-004 · Plafond</p>
<p style="margin: 4px 0 10px; font-size: 14px; font-weight: 700">Avancement saisi</p>
<div style="height: 8px; background: var(--line); border-radius: 99px; overflow: hidden"><div class="bar" style="height: 100%; background: #E29502; border-radius: 99px"></div></div>
</div>
<div aria-hidden="true" class="pop chipR" style="position: absolute; right: -60px; bottom: 150px; display: flex; align-items: center; gap: 10px; background: var(--band); color: #FDEBB8; border-radius: 999px; padding: 12px 18px; font-size: 14px; font-weight: 600; box-shadow: 0 16px 36px rgba(39,29,17,.2)">
<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="9" fill="#E29502"/><path d="M5 9.5l2.5 2.5L13 6.5" fill="none" stroke="#271D11" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>Devis et planning à jour
</div>
</div>
</div>
</section>
<section style="background: var(--tint)">
<div style="max-width: 1200px; margin: 0 auto; padding: 104px 32px">
<p class="rv" style="margin: 0 0 16px; font-size: 14px; font-weight: 600; letter-spacing: 0.1em; text-transform: uppercase; color: var(--gold)">Le constat</p>
<h2 class="rv" style="margin: 0; font-size: clamp(30px, 3.8vw, 50px) !important; line-height: 1.08 !important; font-weight: 700 !important; letter-spacing: -0.02em !important; max-width: 900px">Sur un chantier, l'information se perd entre le terrain et le bureau.</h2>
<div class="rv" style="margin-top: 56px; display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 40px">
<div style="border-top: 2px solid var(--ink); padding-top: 24px"><h3 style="margin: 0; font-size: 22px !important; font-weight: 700 !important">Les avancements se ressaisissent</h3><p style="margin: 12px 0 0; font-size: 17px; line-height: 1.55; color: var(--soft)">Pointés sur le terrain, puis recopiés au bureau pour le suivi et la situation de fin de mois.</p></div>
<div style="border-top: 2px solid var(--ink); padding-top: 24px"><h3 style="margin: 0; font-size: 22px !important; font-weight: 700 !important">Chacun travaille sur sa version</h3><p style="margin: 12px 0 0; font-size: 17px; line-height: 1.55; color: var(--soft)">Plans, devis et planning vivent dans des fichiers séparés, rarement à jour en même temps.</p></div>
<div style="border-top: 2px solid var(--ink); padding-top: 24px"><h3 style="margin: 0; font-size: 22px !important; font-weight: 700 !important">Les documents se refont à la main</h3><p style="margin: 12px 0 0; font-size: 17px; line-height: 1.55; color: var(--soft)">Reportings, devis et notes de calcul se reconstruisent à chaque étape du projet.</p></div>
</div>
</div>
</section>
<section style="background: var(--band); color: #FDEBB8">
<div style="max-width: 980px; margin: 0 auto; padding: 112px 32px">
<p class="rv" style="margin: 0 0 16px; font-size: 14px; font-weight: 600; letter-spacing: 0.1em; text-transform: uppercase; color: var(--gold); color: #E29502">Ce que ça coûte</p>
<h2 class="rv" style="margin: 0; font-size: clamp(30px, 3.8vw, 50px) !important; line-height: 1.08 !important; font-weight: 700 !important; letter-spacing: -0.02em !important">Et chaque ressaisie se paie.</h2>
<div style="margin-top: 48px">
<p class="rv" style="margin: 0; padding: 26px 0; border-top: 1px solid rgba(253,235,184,.22); font-size: clamp(20px, 2vw, 26px); line-height: 1.4; font-weight: 600">Des heures perdues, chaque fin de mois, à reconstituer ce qui a été fait.</p>
<p class="rv" style="margin: 0; padding: 26px 0; border-top: 1px solid rgba(253,235,184,.22); font-size: clamp(20px, 2vw, 26px); line-height: 1.4; font-weight: 600">Des décisions prises sur des chiffres déjà dépassés.</p>
<p class="rv" style="margin: 0; padding: 26px 0; border-top: 1px solid rgba(253,235,184,.22); font-size: clamp(20px, 2vw, 26px); line-height: 1.4; font-weight: 600">Des écarts entre ce qui est réalisé, ce qui est prévu et ce qui est facturé.</p>
</div>
</div>
</section>
<section id="solution" style="max-width: 1200px; margin: 0 auto; padding: 112px 32px 104px; text-align: center">
<p class="rv" style="margin: 0 0 16px; font-size: 14px; font-weight: 600; letter-spacing: 0.1em; text-transform: uppercase; color: var(--gold)">La solution</p>
<h2 class="rv" style="margin: 0; font-size: clamp(30px, 3.8vw, 50px) !important; line-height: 1.08 !important; font-weight: 700 !important; letter-spacing: -0.02em !important; max-width: 920px; margin-left: auto; margin-right: auto">Been11 réunit tout le chantier dans une seule plateforme, à jour en temps réel.</h2>
<p class="rv" style="margin: 24px auto 0; max-width: 700px; font-size: 20px; line-height: 1.55; color: var(--soft)">Le plan devient le point de départ commun. Dès qu'un avancement est saisi, chaque intervenant voit la même information, au bureau comme sur le chantier.</p>
<div class="shot" style="margin: 64px auto 0; max-width: 1080px; border-radius: 22px; padding: 10px; background: var(--band)">
<img src="assets/accueil/plateforme.webp" width="1600" height="846" decoding="async" alt="Plateforme Been11 : plan d'un niveau avec l'avancement de chaque ouvrage par corps d'état" style="display: block; width: 100%; height: auto; border-radius: 14px">
</div>
<div class="rv" style="margin-top: 88px; display: flex; flex-direction: column; align-items: center; gap: 14px">
<h3 style="margin: 0 0 12px; font-size: clamp(24px, 2.4vw, 32px) !important; font-weight: 700 !important">Un ouvrage avance, tout se met à jour.</h3>
<div class="glow" style="background: var(--band); color: #FDEBB8; padding: 16px 26px; border-radius: 999px; font-size: 18px; font-weight: 600; animation-delay: 0s">L'ouvrage, pointé sur le plan</div>
<svg width="28" height="44" viewBox="0 0 28 44" aria-hidden="true"><path class="flow" d="M14 2v32" fill="none" stroke="#E29502" stroke-width="3" stroke-linecap="round"/><path d="M5 31l9 10 9-10" fill="none" stroke="#E29502" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>
<div style="display: flex; flex-wrap: wrap; justify-content: center; gap: 14px"><div class="glow" style="border: 1.5px solid var(--ink); padding: 16px 26px; border-radius: 999px; font-size: 18px; font-weight: 600; animation-delay: 0.6s">Devis et CCTP</div><div class="glow" style="border: 1.5px solid var(--ink); padding: 16px 26px; border-radius: 999px; font-size: 18px; font-weight: 600; animation-delay: 0.9s">Planning</div><div class="glow" style="border: 1.5px solid var(--ink); padding: 16px 26px; border-radius: 999px; font-size: 18px; font-weight: 600; animation-delay: 1.2s">Reporting</div></div>
<p style="margin: 18px 0 0; max-width: 620px; font-size: 18px; line-height: 1.55; color: var(--soft)">Chaque ouvrage est relié à sa ligne de devis et à sa tâche de planning. Quand il avance, le reste suit.</p>
</div>
</section>
<section style="border-top: 1px solid var(--line)">
<div style="max-width: 1200px; margin: 0 auto; padding: 96px 32px">
<p class="rv" style="margin: 0 0 16px; font-size: 14px; font-weight: 600; letter-spacing: 0.1em; text-transform: uppercase; color: var(--gold)">Comment ça marche</p>
<h2 class="rv" style="margin: 0; font-size: clamp(30px, 3.8vw, 50px) !important; line-height: 1.08 !important; font-weight: 700 !important; letter-spacing: -0.02em !important">Trois étapes, sans rien ressaisir.</h2>
<div style="margin-top: 48px; display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 40px">
<div class="rv"><p style="margin: 0; font-size: 44px; font-weight: 700; color: #E29502">1</p><h3 style="margin: 8px 0 0; font-size: 22px !important; font-weight: 700 !important">Déposez le plan</h3><p style="margin: 10px 0 0; font-size: 17px; line-height: 1.55; color: var(--soft)">Importez votre plan, ou dessinez directement les pièces, les zones et les ouvrages.</p></div>
<div class="rv"><p style="margin: 0; font-size: 44px; font-weight: 700; color: #E29502">2</p><h3 style="margin: 8px 0 0; font-size: 22px !important; font-weight: 700 !important">Suivez sur le terrain</h3><p style="margin: 10px 0 0; font-size: 17px; line-height: 1.55; color: var(--soft)">Chacun voit ce qu'il a à faire et met à jour l'avancement en un geste, même sans réseau.</p></div>
<div class="rv"><p style="margin: 0; font-size: 44px; font-weight: 700; color: #E29502">3</p><h3 style="margin: 8px 0 0; font-size: 22px !important; font-weight: 700 !important">Générez le document</h3><p style="margin: 10px 0 0; font-size: 17px; line-height: 1.55; color: var(--soft)">Reporting, devis ou note de calcul : le document se crée à partir de ce qui a été saisi.</p></div>
</div>
</div>
</section>
<section id="metiers" style="background: var(--sand)">
<div style="max-width: 1200px; margin: 0 auto; padding: 104px 32px">
<p class="rv" style="margin: 0 0 16px; font-size: 14px; font-weight: 600; letter-spacing: 0.1em; text-transform: uppercase; color: var(--gold)">Pour qui</p>
<h2 class="rv" style="margin: 0; font-size: clamp(30px, 3.8vw, 50px) !important; line-height: 1.08 !important; font-weight: 700 !important; letter-spacing: -0.02em !important">Un espace pour chaque métier du chantier.</h2>
<p class="rv" style="margin: 18px 0 0; max-width: 600px; font-size: 19px; line-height: 1.5; color: var(--soft)">Chacun retrouve les outils de son métier, et tous partagent les mêmes données.</p>
<div class="rv" style="margin-top: 48px; display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 24px">
<a href="#demo" data-bh="ancre:demo" data-metier="entreprise_generale" class="card" style="text-decoration: none; background: var(--bg); border-radius: 22px; overflow: hidden; display: flex; flex-direction: column">
<img src="assets/accueil/plateforme.webp" width="1600" height="846" decoding="async" alt="Suivi d'avancement des ouvrages sur le plan" style="display: block; width: 100%; height: 190px; object-fit: cover; object-position: left top">
<div style="padding: 28px; display: flex; flex-direction: column; gap: 10px; flex-grow: 1">
<p style="margin: 0; font-size: 14px; font-weight: 600; color: var(--gold)">Entreprise générale, conducteur de travaux</p>
<h3 style="margin: 0; font-size: 24px !important; line-height: 1.2 !important; font-weight: 700 !important">Vous pilotez des chantiers</h3>
<p style="margin: 0; font-size: 17px; line-height: 1.5; color: var(--soft); flex-grow: 1">Suivez l'avancement de chaque ouvrage et gardez plans, devis et planning à jour.</p>
<span style="margin-top: 8px; font-size: 16px; font-weight: 600">Découvrir cet espace →</span>
</div>
</a>
<a href="#demo" data-bh="ancre:demo" data-metier="bureau_etudes" class="card" style="text-decoration: none; background: var(--bg); border-radius: 22px; overflow: hidden; display: flex; flex-direction: column">
<img src="assets/accueil/poutre.webp" width="1600" height="644" decoding="async" alt="Calcul d'une poutre en béton armé saisi sur le schéma" style="display: block; width: 100%; height: 190px; object-fit: cover; object-position: center top">
<div style="padding: 28px; display: flex; flex-direction: column; gap: 10px; flex-grow: 1">
<p style="margin: 0; font-size: 14px; font-weight: 600; color: var(--gold)">Bureau d'études structure</p>
<h3 style="margin: 0; font-size: 24px !important; line-height: 1.2 !important; font-weight: 700 !important">Vous dimensionnez des structures</h3>
<p style="margin: 0; font-size: 17px; line-height: 1.5; color: var(--soft); flex-grow: 1">Dimensionnez la structure et produisez notes de calcul et plans de ferraillage.</p>
<span style="margin-top: 8px; font-size: 16px; font-weight: 600">Découvrir cet espace →</span>
</div>
</a>
<a href="#demo" data-bh="ancre:demo" data-metier="nettoyage" class="card" style="text-decoration: none; background: var(--bg); border-radius: 22px; overflow: hidden; display: flex; flex-direction: column">
<img src="assets/accueil/nettoyage.webp" width="1482" height="561" decoding="async" alt="Liste des demandes d'intervention de nettoyage" style="display: block; width: 100%; height: 190px; object-fit: cover; object-position: left top">
<div style="padding: 28px; display: flex; flex-direction: column; gap: 10px; flex-grow: 1">
<p style="margin: 0; font-size: 14px; font-weight: 600; color: var(--gold)">Société de nettoyage</p>
<h3 style="margin: 0; font-size: 24px !important; line-height: 1.2 !important; font-weight: 700 !important">Vous organisez des interventions</h3>
<p style="margin: 0; font-size: 17px; line-height: 1.5; color: var(--soft); flex-grow: 1">Organisez vos interventions et suivez la présence de vos agents.</p>
<span style="margin-top: 8px; font-size: 16px; font-weight: 600">Découvrir cet espace →</span>
</div>
</a>
</div>
</div>
</section>
<section style="max-width: 1200px; margin: 0 auto; padding: 104px 32px">
<p class="rv" style="margin: 0 0 16px; font-size: 14px; font-weight: 600; letter-spacing: 0.1em; text-transform: uppercase; color: var(--gold)">Tout en un</p>
<h2 class="rv" style="margin: 0; font-size: clamp(30px, 3.8vw, 50px) !important; line-height: 1.08 !important; font-weight: 700 !important; letter-spacing: -0.02em !important; max-width: 820px">Ce que vous gériez dans plusieurs outils, au même endroit.</h2>
<div class="rv" style="margin-top: 48px; display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 36px">
<div style="border-top: 2px solid #E29502; padding-top: 22px; display: flex; flex-direction: column; gap: 8px"><h3 style="margin: 0 0 6px; font-size: 22px !important; font-weight: 700 !important">Piloter</h3><p style="margin: 0; font-size: 16px; line-height: 1.5; color: var(--soft)">Plans, zones et ouvrages</p><p style="margin: 0; font-size: 16px; line-height: 1.5; color: var(--soft)">Avancement en un geste</p><p style="margin: 0; font-size: 16px; line-height: 1.5; color: var(--soft)">Tableau de bord réalisé / prévu</p></div>
<div style="border-top: 2px solid #E29502; padding-top: 22px; display: flex; flex-direction: column; gap: 8px"><h3 style="margin: 0 0 6px; font-size: 22px !important; font-weight: 700 !important">Chiffrer</h3><p style="margin: 0; font-size: 16px; line-height: 1.5; color: var(--soft)">Devis et CCTP reliés aux ouvrages</p><p style="margin: 0; font-size: 16px; line-height: 1.5; color: var(--soft)">Planning relié à l'avancement</p></div>
<div style="border-top: 2px solid #E29502; padding-top: 22px; display: flex; flex-direction: column; gap: 8px"><h3 style="margin: 0 0 6px; font-size: 22px !important; font-weight: 700 !important">Produire</h3><p style="margin: 0; font-size: 16px; line-height: 1.5; color: var(--soft)">Reporting PDF par mail ou SMS</p><p style="margin: 0; font-size: 16px; line-height: 1.5; color: var(--soft)">Notes de calcul Eurocode 2 et BAEL</p><p style="margin: 0; font-size: 16px; line-height: 1.5; color: var(--soft)">Plans de ferraillage, export A4 à A0</p></div>
<div style="border-top: 2px solid #E29502; padding-top: 22px; display: flex; flex-direction: column; gap: 8px"><h3 style="margin: 0 0 6px; font-size: 22px !important; font-weight: 700 !important">Organiser</h3><p style="margin: 0; font-size: 16px; line-height: 1.5; color: var(--soft)">Pointage des équipes</p><p style="margin: 0; font-size: 16px; line-height: 1.5; color: var(--soft)">Documents classés par indice et par lot</p></div>
</div>
</section>
<section style="background: var(--band); color: #FDEBB8">
<div style="max-width: 1200px; margin: 0 auto; padding: 64px 32px; display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 32px; text-align: center">
<div><p style="margin: 0; font-size: 34px; font-weight: 700; color: #E29502">1 mois</p><p style="margin: 6px 0 0; font-size: 17px">d'essai gratuit</p></div><div><p style="margin: 0; font-size: 34px; font-weight: 700; color: #E29502">3 écrans</p><p style="margin: 6px 0 0; font-size: 17px">ordinateur, tablette et téléphone</p></div><div><p style="margin: 0; font-size: 34px; font-weight: 700; color: #E29502">Hors réseau</p><p style="margin: 6px 0 0; font-size: 17px">l'application se rouvre sur chantier</p></div><div><p style="margin: 0; font-size: 34px; font-weight: 700; color: #E29502">A4 à A0</p><p style="margin: 6px 0 0; font-size: 17px">exports PDF prêts pour l'exécution</p></div>
</div>
</section>
<section style="max-width: 1200px; margin: 0 auto; padding: 104px 32px 0">
<div style="display: flex; flex-wrap: wrap; gap: 56px; align-items: center">
<div style="flex: 1 1 460px; min-width: 0">
<p class="rv" style="margin: 0 0 16px; font-size: 14px; font-weight: 600; letter-spacing: 0.1em; text-transform: uppercase; color: var(--gold)">Qui est derrière Been11</p>
<h2 class="rv" style="margin: 0; font-size: clamp(30px, 3.8vw, 50px) !important; line-height: 1.08 !important; font-weight: 700 !important; letter-spacing: -0.02em !important">Conçu par un ingénieur, pour le terrain.</h2>
<p class="rv" style="margin: 22px 0 0; font-size: 19px; line-height: 1.6; color: var(--soft)">Been11 a été conçu par un ingénieur en génie civil, à partir des situations rencontrées sur les chantiers.</p>
<p class="rv" style="margin: 18px 0 0; font-size: 15px; line-height: 1.5; color: var(--gold)">Les résultats de calcul sont à faire valider par un ingénieur structure avant exécution.</p>
</div>
</div>
</section>
<section id="faq" style="max-width: 860px; margin: 0 auto; padding: 104px 32px 0">
<h2 class="rv" style="margin: 0; font-size: clamp(30px, 3.8vw, 50px) !important; line-height: 1.08 !important; font-weight: 700 !important; letter-spacing: -0.02em !important; text-align: center">Questions fréquentes</h2>
<div class="bh-plier"><button type="button" data-bh="deplier">Tout déplier</button><button type="button" data-bh="replier">Tout replier</button></div>
<div style="margin-top: 16px; border-top: 1px solid var(--line)">
<details class="rv" style="border-bottom: 1px solid var(--line); padding: 24px 0"><summary style="font-size: 20px; font-weight: 600">À qui s'adresse Been11 ?</summary><p style="margin: 14px 0 0; font-size: 17px; line-height: 1.6; color: var(--soft)">Aux entreprises générales et conducteurs de travaux, aux bureaux d'études structure et aux sociétés de nettoyage. Chaque métier dispose de son propre espace sur la plateforme.</p></details>
<details class="rv" style="border-bottom: 1px solid var(--line); padding: 24px 0"><summary style="font-size: 20px; font-weight: 600">Peut-on l'essayer avant de s'abonner ?</summary><p style="margin: 14px 0 0; font-size: 17px; line-height: 1.6; color: var(--soft)">Oui, un essai gratuit d'un mois est proposé.</p></details>
<details class="rv" style="border-bottom: 1px solid var(--line); padding: 24px 0"><summary style="font-size: 20px; font-weight: 600">Faut-il du réseau sur le chantier ?</summary><p style="margin: 14px 0 0; font-size: 17px; line-height: 1.6; color: var(--soft)">Non. L'application se rouvre sans réseau sur le chantier, sur ordinateur, tablette ou téléphone.</p></details>
</div>
</section>
<section id="demo" style="max-width: 1200px; margin: 0 auto; padding: 104px 32px">
<div style="display: flex; flex-wrap: wrap; gap: 56px; align-items: flex-start">
<div style="flex: 1 1 380px; min-width: 0">
<p class="rv" style="margin: 0 0 16px; font-size: 14px; font-weight: 600; letter-spacing: 0.1em; text-transform: uppercase; color: var(--gold)">Démonstration</p>
<h2 class="rv" style="margin: 0; font-size: clamp(30px, 3.8vw, 50px) !important; line-height: 1.08 !important; font-weight: 700 !important; letter-spacing: -0.02em !important">Voyez Been11 sur votre métier.</h2>
<p class="rv" style="margin: 22px 0 0; font-size: 19px; line-height: 1.6; color: var(--soft)">Laissez vos coordonnées : nous vous recontactons pour vous présenter la plateforme.</p>
</div>
<form data-bh-demo class="rv" style="flex: 1 1 460px; min-width: 0; background: var(--tint); border-radius: 24px; padding: 36px; display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 18px">
<label for="bh-prenom" style="display: flex; flex-direction: column; gap: 8px; font-size: 15px; font-weight: 600">Prénom<input id="bh-prenom" name="prenom" autocomplete="given-name" maxlength="40" required type="text" style="width: 100%; box-sizing: border-box; padding: 15px 16px; border: 1.5px solid var(--line2); border-radius: 12px; font-size: 16px; font-family: inherit; color: var(--ink); background: var(--bg)"></label>
<label for="bh-nom" style="display: flex; flex-direction: column; gap: 8px; font-size: 15px; font-weight: 600">Nom<input id="bh-nom" name="nom" autocomplete="family-name" maxlength="40" required type="text" style="width: 100%; box-sizing: border-box; padding: 15px 16px; border: 1.5px solid var(--line2); border-radius: 12px; font-size: 16px; font-family: inherit; color: var(--ink); background: var(--bg)"></label>
<label for="bh-entreprise" style="display: flex; flex-direction: column; gap: 8px; font-size: 15px; font-weight: 600">Entreprise<input id="bh-entreprise" name="entreprise" autocomplete="organization" maxlength="60" type="text" style="width: 100%; box-sizing: border-box; padding: 15px 16px; border: 1.5px solid var(--line2); border-radius: 12px; font-size: 16px; font-family: inherit; color: var(--ink); background: var(--bg)"></label>
<label for="bh-metier" style="display: flex; flex-direction: column; gap: 8px; font-size: 15px; font-weight: 600">Votre métier<select id="bh-metier" name="type" style="width: 100%; box-sizing: border-box; padding: 15px 16px; border: 1.5px solid var(--line2); border-radius: 12px; font-size: 16px; font-family: inherit; color: var(--ink); background: var(--bg)"><option value="entreprise_generale">Entreprise générale, conduite de travaux</option><option value="bureau_etudes">Bureau d'études structure</option><option value="nettoyage">Société de nettoyage</option></select></label>
<label for="bh-tel" style="display: flex; flex-direction: column; gap: 8px; font-size: 15px; font-weight: 600">Téléphone<input id="bh-tel" name="telephone" autocomplete="tel" maxlength="40" type="tel" style="width: 100%; box-sizing: border-box; padding: 15px 16px; border: 1.5px solid var(--line2); border-radius: 12px; font-size: 16px; font-family: inherit; color: var(--ink); background: var(--bg)"></label>
<label for="bh-email" style="display: flex; flex-direction: column; gap: 8px; font-size: 15px; font-weight: 600; grid-column: 1 / -1">E-mail professionnel<input id="bh-email" name="email" autocomplete="email" maxlength="160" required type="email" style="width: 100%; box-sizing: border-box; padding: 15px 16px; border: 1.5px solid var(--line2); border-radius: 12px; font-size: 16px; font-family: inherit; color: var(--ink); background: var(--bg)"></label>
<p class="bh-msg" role="status" style="grid-column: 1 / -1"></p>
<button type="submit" style="grid-column: 1 / -1; margin-top: 6px; border: 0; cursor: pointer; background: #E29502; color: #1C140B; padding: 18px 24px; border-radius: 999px; font-size: 17px; font-weight: 600; font-family: inherit">Demander ma démonstration</button>
</form>
</div>
</section>
</main>
<footer style="background: var(--band); color: #FDEBB8">
<div style="max-width: 1200px; margin: 0 auto; padding: 48px 32px; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 24px; font-size: 15px">
<img src="assets/logo-been11-sombre.svg" alt="Been11" width="109" height="30" style="height: 30px; width: auto">
<div style="display: flex; flex-wrap: wrap; gap: 24px">
<a href="confidentialite.html" target="_blank" rel="noopener" style="color: #FDEBB8; display: inline-flex; align-items: center; min-height: 44px">Confidentialité</a>
</div>
</div>
</footer>
<div class="bh-essai" role="dialog" aria-modal="true" aria-labelledby="bh-essai-t" hidden>
<div class="es-boite">
<div class="es-tete"><p class="es-etape" aria-live="polite">Étape 1 sur 2</p><button type="button" class="es-fermer" data-bh="essai-fermer">Fermer</button></div>
<h2 id="bh-essai-t">1 mois d’essai gratuit</h2>
<form data-bh-essai>
<input type="hidden" name="type" value="">
<div class="es-1"><p>Quel est votre métier ?</p>
<button type="button" class="es-choix" data-bh="essai-metier" data-v="entreprise_generale">Entreprise générale, conduite de travaux</button>
<button type="button" class="es-choix" data-bh="essai-metier" data-v="bureau_etudes">Bureau d’études structure</button>
<button type="button" class="es-choix" data-bh="essai-metier" data-v="nettoyage">Société de nettoyage</button></div>
<div class="es-2" hidden>
<label>Prénom<input name="prenom" autocomplete="given-name" maxlength="40" required></label>
<label>Nom<input name="nom" autocomplete="family-name" maxlength="40" required></label>
<label>Entreprise<input name="entreprise" autocomplete="organization" maxlength="60"></label>
<label>E-mail professionnel<input name="email" type="email" autocomplete="email" maxlength="160" required></label>
<label>Téléphone<input name="telephone" type="tel" autocomplete="tel" maxlength="40"></label>
<p class="bh-msg" role="status"></p>
<button type="submit" class="es-ok">Demander mon essai gratuit</button>
<button type="button" class="es-retour" data-bh="essai-retour">‹ Changer de métier</button>
<p class="es-note">Nous validons chaque demande, puis nous vous envoyons le lien d’accès par e-mail.</p></div>
</form>
</div>
</div>

</div>
`;
  function html(){
    if(lang()==='ar') return '<div class="bh" lang="fr"><main style="padding:60px 20px;text-align:center"><span class="bh-logo" style="display:flex;justify-content:center">'+LOGOS+'</span><h1>Been11</h1><p>'+T('Bientôt disponible')+'</p><p lang="ar" dir="rtl">قريبًا</p><button type="button" class="bh-nu" data-bh="go" style="margin:20px auto;text-decoration:underline;color:var(--ink)">'+T('Se connecter')+'</button></main></div>';
    return PAGE.replace('@LOGOS@', LOGOS);
  }

  /* menu, liens internes et questions : un seul écouteur, aucun envoi de données */
  function menu(bh, ouvert){
    const m=bh.querySelector('.bh-menu'), b=bh.querySelector('.bh-burger'); if(!m||!b) return;
    m.hidden=!ouvert; bh.querySelector('.bh-icoM').hidden=ouvert; bh.querySelector('.bh-icoX').hidden=!ouvert;
    b.setAttribute('aria-expanded', ouvert?'true':'false'); b.setAttribute('aria-label', ouvert?'Fermer le menu':'Ouvrir le menu');
  }
  function etape(bh,n){
    const w=bh.querySelector('.bh-essai');
    w.querySelector('.es-1').hidden=n!==1; w.querySelector('.es-2').hidden=n!==2; w.querySelector('.es-etape').textContent='Étape '+n+' sur 2';
    w.querySelector(n===1?'.es-choix':'[name=prenom]').focus();
  }
  let retour=null;
  function essai(bh,ouvert){
    const w=bh.querySelector('.bh-essai'); if(!w) return;
    if(ouvert) retour=document.activeElement;
    w.hidden=!ouvert;
    if(ouvert) etape(bh,1); else if(retour && retour.focus) retour.focus();
  }
  function touche(ev){ if(ev.key!=='Escape') return; const w=document.querySelector('.bh .bh-essai'); if(w && !w.hidden) essai(w.closest('.bh'),false); }
  function clic(ev){
    const b = ev.target && ev.target.closest && ev.target.closest('.bh [data-bh]'); if(!b) return;
    const a = b.getAttribute('data-bh'), bh = b.closest('.bh');
    if(a==='menu'){ menu(bh, bh.querySelector('.bh-menu').hidden); }
    else if(a.indexOf('ancre:')===0){
      ev.preventDefault(); menu(bh,false);
      const m=b.getAttribute('data-metier'), s=bh.querySelector('select[name=type]'); if(m&&s) s.value=m;
      const c=bh.querySelector('#'+a.slice(6)); if(c) c.scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
    }
    else if(a==='essai'){ ev.preventDefault(); menu(bh,false); essai(bh,true); }
    else if(a==='essai-fermer'){ essai(bh,false); }
    else if(a==='essai-metier'){ bh.querySelector('[data-bh-essai] [name=type]').value=b.getAttribute('data-v'); etape(bh,2); }
    else if(a==='essai-retour'){ etape(bh,1); }
    else if(a==='deplier' || a==='replier'){ bh.querySelectorAll('details').forEach(d=>{ d.open = (a==='deplier'); }); }
  }

  let st = null;
  function installeStyle(){ if(st) return; st = document.createElement('style'); st.id = 'beenAccueilCss'; st.textContent = css; document.head.appendChild(st); document.addEventListener('click', clic); document.addEventListener('keydown', touche); }
  window.BeenAccueil = { html:html, css:css, voir:voir, permis:permis, passe:passe, oublie:oublie, langue:lang, style:installeStyle };
})();
