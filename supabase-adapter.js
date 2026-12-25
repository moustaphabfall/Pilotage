/* Adaptateur Supabase de l'Artefact de pilotage : connexion par utilisateur, stockage partagé, signature des modifications.
   Actif seulement si config.js est renseigné. Fournit window.PILOTAGE_SB (stockage), window.PILOTAGE_USER (auteur) et window.PILOTAGE_RO (lecture seule). */
(function(){
  const cfg = window.PILOTAGE_CONFIG || {};
  if(!cfg.url || !cfg.anonKey || !window.supabase){ console.info('Pilotage : mode local (Supabase non configuré)'); return; }
    /* lien reçu par e-mail (invitation, réinitialisation) : repéré avant que la bibliothèque n'efface l'adresse */
  const RET = /[#&?]type=(invite|recovery|signup|magiclink)/.exec(location.hash+location.search);
  const DV = new URLSearchParams(location.search).get('dv');   // appareil à valider (lien de vérification reçu par e-mail)
  let DEV = null; try{ DEV = localStorage.getItem('pg_device'); if(!DEV){ DEV = (crypto.randomUUID?crypto.randomUUID():String(Math.random()).slice(2)+Date.now())+'-'+Math.random().toString(36).slice(2); localStorage.setItem('pg_device', DEV); } }catch(e){ DEV = 'tmp-'+Math.random().toString(36).slice(2)+Date.now(); }
  const sb = window.supabase.createClient(cfg.url, cfg.anonKey, {auth:{persistSession:true, autoRefreshToken:true, detectSessionInUrl:true}});
  let me = null, ready = null, lastTs = null, PJ = null, store = null;

  /* logo Been11 (fichiers locaux assets/) : version foncée sur la carte claire, version crème sur la carte sombre (choix par le thème) */
  const LOGO = '<span class="lgo" role="img" aria-label="Been11"><img class="lgo-c" src="assets/logo-been11-clair.svg" alt="" width="145" height="40"><img class="lgo-s" src="assets/logo-been11-sombre.svg" alt="" width="145" height="40"></span>';
  const T = s=>{ try{ return typeof window.dimT==='function' ? window.dimT(s) : s; }catch(e){ return s; } };
  const css = document.createElement('style');
  css.textContent = '#pgAuth{--bg:#fff;--ink:#0E0E0E;--soft:#4a4a4a;--line:#767676;--gold:#F2A900;--gold2:#FFC400;--err:#B4432D;--ok:#2a7a3b;position:fixed;inset:0;z-index:99999;background:#0E0E0E;display:flex;align-items:flex-start;justify-content:center;padding:max(16px,env(safe-area-inset-top)) 16px max(16px,env(safe-area-inset-bottom));font-family:system-ui,-apple-system,"Segoe UI",sans-serif;overflow-y:auto;box-sizing:border-box;-webkit-overflow-scrolling:touch}';
  css.textContent += 'html[data-theme="sombre"] #pgAuth{--bg:#181818;--ink:#FFFFFF;--soft:#D4D4D4;--line:rgba(255,255,255,.5);--err:#ff9b87;--ok:#8fd19a}';
  css.textContent += '#pgAuth form,#pgAuth .box{margin:auto;background:var(--bg);color:var(--ink);border:1.5px solid var(--gold);border-radius:22px;padding:24px 20px;width:100%;max-width:380px;box-sizing:border-box;display:flex;flex-direction:column;gap:12px}';
  css.textContent += '#pgAuth .lgo{display:block;width:170px;max-width:70%;margin:0 auto 6px}#pgAuth .lgo img{display:block;width:100%;height:auto}#pgAuth .lgo-s{display:none!important}html[data-theme="sombre"] #pgAuth .lgo-s{display:block!important}html[data-theme="sombre"] #pgAuth .lgo-c{display:none!important}';
  css.textContent += '#pgAuth h1,#pgAuth h2{margin:0;font-size:22px;line-height:1.25;text-align:center;font-weight:700}#pgAuth p{margin:0;font-size:15px;line-height:1.45}';
  css.textContent += '#pgAuth label{display:block;font-size:14px;font-weight:600;margin:0 0 6px;color:var(--ink)}';
  css.textContent += '#pgAuth input,#pgAuth select{display:block;width:100%;padding:10px 12px;border:1px solid var(--line);border-radius:12px;background:transparent;color:var(--ink);font:inherit;font-size:16px;min-height:48px;box-sizing:border-box;max-width:100%}#pgAuth input::placeholder{color:var(--soft);opacity:.8}#pgAuth select option{color:#16232B;background:#fff}';
  css.textContent += '#pgAuth input:focus,#pgAuth select:focus{outline:2px solid var(--ink);outline-offset:3px;border-color:var(--gold);box-shadow:0 0 0 2px var(--gold)}#pgAuth input[aria-invalid=true]{border-color:var(--err)}';
  css.textContent += '#pgAuth button{display:flex;align-items:center;justify-content:center;gap:8px;padding:12px 16px;border:1.5px solid var(--gold);border-radius:14px;background:var(--gold2);color:#0E0E0E;font:inherit;font-size:16px;font-weight:700;min-height:48px;min-width:44px;cursor:pointer}#pgAuth button:hover{filter:brightness(.96)}#pgAuth button:focus-visible,#pgAuth a:focus-visible{outline:3px solid var(--ink);outline-offset:2px}#pgAuth button:disabled{opacity:.6;cursor:default}';
  css.textContent += '#pgAuth button.l{background:transparent;color:var(--ink);border-color:var(--gold);font-weight:600}';
  css.textContent += '#pgAuth button.lk{background:none;border:0;min-height:44px;padding:0 6px;font-weight:600;font-size:15px;color:var(--ink);text-decoration:underline;text-decoration-color:var(--gold);text-decoration-thickness:2px;text-underline-offset:4px;display:inline-flex}#pgAuth button.lk.d{font-weight:500;font-size:14px;color:var(--soft);align-self:center}';
  css.textContent += '#pgAuth .e{color:var(--err);font-size:14px;line-height:1.4;min-height:0}#pgAuth .e:empty{display:none}#pgAuth .e.ok{color:var(--ok)}#pgAuth small{color:var(--soft);font-size:13px;line-height:1.4;text-align:center}#pgAuth .alt{text-align:center;color:var(--soft);font-size:15px;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:2px 4px}';
  css.textContent += '#pgAuth .pw{position:relative}#pgAuth .pw input{padding-inline-end:52px}#pgAuth .pw button.eye{position:absolute;inset-inline-end:2px;top:2px;width:44px;height:44px;min-height:44px;padding:0;border:0;background:none;color:var(--ink);border-radius:10px}';
  css.textContent += '#pgAuth .tst{align-self:center;background:#0E0E0E;color:#FFC400;font:700 11px/1 system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;padding:6px 10px;border-radius:999px}';
  css.textContent += '#pgAuth .pf-fs{border:1.5px solid var(--gold);border-radius:14px;padding:8px 12px 10px;margin:0;display:grid;gap:6px}#pgAuth .pf-fs legend{padding:0 6px;font-weight:700}#pgAuth .pf-fs small{opacity:.7}#pgAuth .pf-mg{display:grid;gap:4px}#pgAuth .pf-mg[hidden],#pgAuth .pf-mh[hidden]{display:none}#pgAuth .pf-ch{display:flex;flex-wrap:wrap;gap:6px}#pgAuth .pf-ch label{display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:0 12px;border:1px solid var(--gold);border-radius:999px;cursor:pointer;font-size:14px}#pgAuth .pf-ch input{display:inline-block;width:16px;height:16px;min-height:0;padding:0;margin:0;accent-color:#F2A900}#pgAuth .pf-ch label{margin:0;font-weight:500}#pgAuth .pf-ch label:has(input:checked){background:#F2A900;color:#0E0E0E}#pgAuth form{max-height:calc(100dvh - 32px);overflow:auto}';
  css.textContent += '@media (max-height:540px){#pgAuth .lgo{width:120px}#pgAuth form,#pgAuth .box{padding:16px;gap:10px}}';
  document.head.appendChild(css);
  try{ if(window.BeenAccueil) window.BeenAccueil.style(); }catch(e){}

  /* œil : afficher le mot de passe temporairement (se remasque seul après 8 s, à l'envoi et en quittant le champ) */
  function eyes(d){
    d.querySelectorAll('input[type=password]').forEach(inp=>{
      const w = document.createElement('div'); w.className = 'pw'; inp.parentNode.insertBefore(w, inp); w.appendChild(inp);
      const b = document.createElement('button'); b.type = 'button'; b.className = 'eye l';
      const OPEN = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
      const SHUT = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10c2.5 4.5 5.5 6.5 9 6.5s6.5-2 9-6.5"/><path d="M12 16.5V19M6.6 14.7l-1.8 2.2M17.4 14.7l1.8 2.2"/></svg>';
      let t = null;
      const paint = shown=>{ b.innerHTML = shown ? OPEN : SHUT; b.setAttribute('aria-pressed', shown?'true':'false'); const lab = T(shown?'Masquer le mot de passe':'Afficher le mot de passe'); b.setAttribute('aria-label', lab); b.title = lab; };
      const hide = ()=>{ clearTimeout(t); inp.type = 'password'; paint(false); };   /* œil fermé = mot de passe masqué */
      paint(false);
      b.onmousedown = e=>e.preventDefault();
      b.onclick = ()=>{ if(inp.type==='password'){ inp.type = 'text'; paint(true); clearTimeout(t); t = setTimeout(hide, 8000); } else hide(); };
      w.appendChild(b); const f = inp.form; if(f) f.addEventListener('submit', hide);
    });
  }
  function screen(html){ let d = document.getElementById('pgAuth'); if(!d){ d = document.createElement('div'); d.id = 'pgAuth'; document.body.appendChild(d); } d.innerHTML = html; try{ eyes(d); }catch(e){} return d; }
  function close(){ const d = document.getElementById('pgAuth'); if(d) d.remove(); }

  /* Connexion par un autre service (Google / Gmail, Microsoft / Outlook / compte professionnel) : proposée si activée côté serveur. */
  const SOCIAL = {google:'Continuer avec Google (Gmail)', azure:'Continuer avec Microsoft (Outlook / pro)'};
  async function socialList(){
    if(cfg.oauth===false) return [];
    try{ const r = await fetch(cfg.url+'/auth/v1/settings', {headers:{apikey:cfg.anonKey}}); const j = await r.json(); const ext = j.external||{};
      return Object.keys(SOCIAL).filter(k=>ext[k] && (!Array.isArray(cfg.oauth) || cfg.oauth.includes(k))); }catch(e){ return []; }
  }
  function loginUI(banner, skipHome){
    return new Promise(async res=>{
      const HOMEOK = !banner && !skipHome && !!window.BeenAccueil && window.BeenAccueil.permis(), ACC = HOMEOK && window.BeenAccueil.voir();   /* page d'accueil d'abord pour un visiteur non connecté */
      let social = []; const sp = socialList().then(r=>{ social = r; });   /* l'accueil s'affiche tout de suite ; les services de connexion se chargent en arrière-plan */
      if(!ACC) await sp;
      let mode = ACC ? 'home' : 'in', lastEmail = '';
      const TST = '';   /* mention d'essai retirée de la fenêtre de connexion ; la logique d'essai (autres écrans) est inchangée */
      const TY_OPTS = [['architecte','ARC (Architecte)'],['bureau_etudes','BE (Bureau d’études)'],['entreprise_generale','EG (Entreprise générale)'],['ces','CES (Corps d’état secondaire)'],['nettoyage','NET (Nettoyage industriel)']];
      const reqUI = (err, good)=>{
        const d = screen(`<form>${LOGO}<h1>${T('Demander un accès')}</h1>
          <div><label for="rqNom">${T('Nom')}</label><input id="rqNom" name="nom" type="text" required autocomplete="name" maxlength="80"></div>
          <div><label for="rqEm">${T('Adresse e-mail')}</label><input id="rqEm" name="email" type="email" inputmode="email" autocapitalize="none" spellcheck="false" required autocomplete="email" value="${esc(lastEmail)}" maxlength="160"></div>
          <div><label for="rqTy">${T('Type d’espace souhaité')}</label><select id="rqTy" name="type" required><option value="" disabled selected>${T('Choisir…')}</option>${TY_OPTS.map(o=>'<option value="'+o[0]+'">'+o[1]+'</option>').join('')}</select></div>
          <div class="e${good?' ok':''}" role="alert">${err||''}</div>
          <button type="submit" id="rqGo">${T('Demander un accès')}</button>
          <button type="button" class="lk d" id="pgBk">‹ ${T('Retour à la connexion')}</button></form>`);
        d.querySelector('#pgBk').onclick = ()=>{ mode = 'in'; draw(); };
        d.querySelector('form').onsubmit = async ev=>{
          ev.preventDefault(); const f = new FormData(ev.target), btn = d.querySelector('#rqGo'); btn.disabled = true; btn.setAttribute('aria-busy','true'); btn.textContent = T('Envoi…');
          lastEmail = String(f.get('email')||'').trim();
          try{
            const r = await fetch(cfg.url+'/functions/v1/acces', {method:'POST', headers:{'Content-Type':'application/json', apikey:cfg.anonKey, Authorization:'Bearer '+cfg.anonKey}, body:JSON.stringify({action:'demande', email:lastEmail, nom:String(f.get('nom')||'').trim(), type:String(f.get('type')||'').trim(), redirectTo:location.origin+location.pathname})});
            const j = await r.json().catch(()=>({})); if(!r.ok || j.error) throw new Error(j.error||'Envoi impossible');
            const d2 = screen(`<div class="box">${TST}<h2>${T('Demande envoyée')}</h2><p>${j.existe?'Un compte existe déjà avec cette adresse : connectez-vous.':'Votre demande a été envoyée. Merci de vérifier votre boîte de réception (ou vos spams) : vous recevrez un lien d’inscription pour valider votre adresse et avoir accès à votre espace.'}</p><button id="rqOk">${T('Retour à la connexion')}</button></div>`);
            d2.querySelector('#rqOk').onclick = ()=>{ mode = 'in'; draw(); };
          }catch(e){ reqUI(e.message||'Erreur', false); }
        };
      };
      const draw = (err, good)=>{
        const msg = `<div class="e${good?' ok':''}" role="alert" id="pgMsg">${err||''}</div>`;
        if(mode==='home'){
          const d = screen(window.BeenAccueil.html()); d.classList.add('home'); d.scrollTop = 0;
          d.querySelectorAll('[data-bh=go]').forEach(b=>b.onclick = async ()=>{ window.BeenAccueil.passe(); await Promise.race([sp, new Promise(r=>setTimeout(r,1500))]); mode = 'in'; draw(); });
          return;
        }
        { const pa = document.getElementById('pgAuth'); if(pa) pa.classList.remove('home'); }
        if(mode==='req'){ reqUI(err, good); return; }
        const d = mode==='in'
          ? screen(`<form>${LOGO}<h1>${T('Connexion')}</h1>
          <div><label for="pgEm">${T('E-mail')}</label><input id="pgEm" name="email" type="email" inputmode="email" autocapitalize="none" spellcheck="false" required autocomplete="username" value="${esc(lastEmail)}"></div>
          <div><label for="pgPw">${T('Mot de passe')}</label><input id="pgPw" name="pw" type="password" minlength="8" required autocomplete="current-password" aria-describedby="pgMsg">${msg}</div>
          ${social.length?social.map(k=>'<button type="button" class="l" data-oa="'+k+'">'+T(SOCIAL[k])+'</button>').join('')+'<small>'+T('ou avec votre identifiant :')+'</small>':''}
          <button type="submit" id="pgGo">${T('Se connecter')}</button>
          <button type="button" class="lk d" id="pgFg">${T('Mot de passe oublié ?')}</button>
          <p class="alt"><span>${T('Pas encore de compte ?')}</span><button type="button" class="lk" id="pgReq">${T('Demander un accès')}</button></p>
          <small>${T('L’accès se fait sur invitation : demandez-le à votre administrateur.')}</small>${HOMEOK?`<button type="button" class="lk d" id="pgHome">‹ ${T('Retour à l’accueil')}</button>`:''}</form>`)
          : screen(`<form>${LOGO}<h1>${T('Mot de passe oublié ?')}</h1>
          <p>${T('Saisissez votre e-mail : vous recevrez un lien pour choisir un nouveau mot de passe.')}</p>
          <div><label for="pgEm">${T('E-mail')}</label><input id="pgEm" name="email" type="email" inputmode="email" autocapitalize="none" spellcheck="false" required autocomplete="username" value="${esc(lastEmail)}" aria-describedby="pgMsg">${msg}</div>
          <button type="submit" id="pgGo">${T('Envoyer le lien')}</button>
          <button type="button" class="lk d" id="pgBk">‹ ${T('Retour à la connexion')}</button></form>`);
        d.querySelectorAll('[data-oa]').forEach(b=>b.onclick = async ()=>{ const {error} = await sb.auth.signInWithOAuth({provider:b.dataset.oa, options:{redirectTo:location.origin+location.pathname, scopes:b.dataset.oa==='azure'?'email':undefined}}); if(error) draw(error.message); });
        const rq = d.querySelector('#pgReq'); if(rq) rq.onclick = ()=>{ lastEmail = (d.querySelector('input[name=email]').value||'').trim(); mode = 'req'; draw(); };
        const fg = d.querySelector('#pgFg'); if(fg) fg.onclick = ()=>{ lastEmail = (d.querySelector('input[name=email]').value||'').trim(); mode = 'fg'; draw(); };
        const hm = d.querySelector('#pgHome'); if(hm) hm.onclick = ()=>{ window.BeenAccueil.oublie(); mode = 'home'; draw(); };
        const bk = d.querySelector('#pgBk'); if(bk) bk.onclick = ()=>{ lastEmail = (d.querySelector('input[name=email]').value||'').trim(); mode = 'in'; draw(); };
        d.querySelector('form').onsubmit = async ev=>{
          ev.preventDefault(); const f = new FormData(ev.target), email = f.get('email');
          const go = d.querySelector('#pgGo'); if(go){ go.disabled = true; go.setAttribute('aria-busy','true'); go.textContent = T(mode==='fg'?'Envoi…':'Connexion…'); }
          if(mode==='fg'){ lastEmail = email; const {error} = await sb.auth.resetPasswordForEmail(email, {redirectTo:location.origin+location.pathname}); draw(error?error.message:'Si cette adresse a un accès, votre demande a été envoyée : vérifiez votre boîte de réception (ou vos spams) et cliquez sur le lien pour choisir un nouveau mot de passe.', !error); return; }
          const pw = f.get('pw');
          try{
            const {error} = await sb.auth.signInWithPassword({email, password:pw}); if(error) throw error;
            if(!(await verifAppareil(email, pw))){ draw('Connexion annulée.'); return; }
            res();
          }catch(e){ draw(e.message==='Email not confirmed' ? 'Confirmez votre e-mail (lien reçu), puis reconnectez-vous.' : (e.message==='Invalid login credentials' ? 'E-mail ou mot de passe incorrect.' : (e.message||'Erreur'))); }
        };
      };
      draw(banner, !!banner);
    });
  }

  /* Vérification de l'appareil : au premier appareil et à chaque nouvel appareil, un lien est envoyé à l'adresse e-mail de la personne ; l'accès n'est ouvert qu'après le clic. */
  async function verifAppareil(email, pw){
    if(cfg.verifAppareil===false) return true;   /* vérification de l'appareil désactivée (config.js : verifAppareil:false) : le mot de passe suffit à chaque reconnexion */
    const {data:{session}} = await sb.auth.getSession(); const uid = session && session.user.id;
    if(cfg.verifAdmin!==true && uid){ try{ const {data:pf} = await sb.from('profiles').select('role').eq('id', uid).maybeSingle(); if(pf && pf.role==='admin') return true; }catch(e){} }   /* administrateur général exempté : évite un blocage tant que l'envoi d'e-mails n'est pas réglé */
    try{ const {data:ok} = await sb.rpc('appareil_ok', {p_email:email, p_dev:DEV}); if(ok===true) return true; }catch(e){}
    await sb.auth.signOut();
    const send = async()=>{ const {error} = await sb.auth.signInWithOtp({email, options:{shouldCreateUser:false, emailRedirectTo:location.origin+location.pathname+'?dv='+encodeURIComponent(DEV)}}); return error; };
    const err0 = await send();
    if(err0){ /* envoi d'e-mail impossible (SMTP non réglé) : on ne bloque pas la personne, le mot de passe suffit */ const {error:e2} = await sb.auth.signInWithPassword({email, password:pw}); if(!e2) return true; }
    return new Promise(res=>{
      let timer = null;
      const d = screen('<div class="box"><div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;opacity:.7">Been11</div><h2>Vérifiez votre identité</h2><p>Pour protéger votre compte <b>Been11</b>, un e-mail de vérification a été envoyé à <b>'+esc(email)+'</b>. Cliquez sur le lien qu’il contient : l’accès s’ouvre ensuite automatiquement.</p><small>Nécessaire à la première connexion et à chaque nouvel appareil.</small><div class="e" id="pgVe">'+(err0?esc(err0.message):'')+'</div><button class="l" id="pgVr">Renvoyer l’e-mail</button><button class="l" id="pgVb">Retour</button></div>');
      d.querySelector('#pgVr').onclick = async ()=>{ const e = await send(); d.querySelector('#pgVe').textContent = e ? e.message : 'E-mail renvoyé.'; };
      d.querySelector('#pgVb').onclick = ()=>{ clearInterval(timer); res(false); };
      timer = setInterval(async()=>{ try{ const {data:ok} = await sb.rpc('appareil_ok', {p_email:email, p_dev:DEV}); if(ok===true){ clearInterval(timer); const {error} = await sb.auth.signInWithPassword({email, password:pw}); if(error){ d.querySelector('#pgVe').textContent = error.message; return; } res(true); } }catch(e){} }, 3000);
    });
  }


  /* lien d'invitation Been11 (?invit=…) : valable 24 h tant que le mot de passe n'est pas choisi, puis inutilisable */
  async function invitUI(tok){
    const call = async body=>{ const r = await fetch(cfg.url+'/functions/v1/acces', {method:'POST', headers:{'Content-Type':'application/json', apikey:cfg.anonKey, Authorization:'Bearer '+cfg.anonKey}, body:JSON.stringify(body)}); const j = await r.json().catch(()=>({})); return {ok:r.ok && !j.error, j}; };
    let info; try{ info = await call({action:'invit_info', token:tok}); }catch(e){ info = {ok:false, j:{error:'Connexion impossible. Réessayez avec du réseau.'}}; }
    if(!info.ok) return new Promise(res=>{ const d = screen('<div class="box"><div class="tst">Version d’essai</div><h2>🔗 Lien d’invitation</h2><p>'+esc(info.j.error||'Lien invalide')+'</p><button id="ivGo">Aller à la connexion</button></div>'); d.querySelector('#ivGo').onclick = ()=>res(''); });
    const mail = info.j.email||'', par = info.j.par||'';
    return new Promise(res=>{
      const draw = err=>{
        const d = screen('<form><div class="tst">Version d’essai</div><h2>🔐 Créez votre compte</h2><p>'+(par?'<b>'+esc(par)+'</b> vous a invité(e) à rejoindre <b>Been11</b>.':'Vous avez été invité(e) à rejoindre <b>Been11</b>.')+'</p><small>Identifiant : '+esc(mail)+'</small><small>Choisissez votre mot de passe (8 caractères minimum).</small>'
          +'<input name="p1" type="password" placeholder="Nouveau mot de passe" minlength="8" required autocomplete="new-password"><input name="p2" type="password" placeholder="Confirmer le mot de passe" minlength="8" required autocomplete="new-password"><div class="e">'+esc(err||'')+'</div><button type="submit" id="ivOk">Enregistrer et continuer</button></form>');
        d.querySelector('form').onsubmit = async ev=>{ ev.preventDefault(); const f = new FormData(ev.target), a = f.get('p1'), b2 = f.get('p2');
          if(a!==b2){ draw('Les deux mots de passe ne sont pas identiques.'); return; }
          const bt = d.querySelector('#ivOk'); bt.disabled = true; bt.textContent = 'Enregistrement…';
          try{ const r = await call({action:'invit_set', token:tok, password:a}); if(!r.ok){ draw(r.j.error||'Erreur'); return; }
            res('Mot de passe enregistré. Connectez-vous avec '+mail+' et votre nouveau mot de passe.'); }
          catch(e){ draw('Connexion impossible. Réessayez.'); } };
      };
      draw('');
    });
  }

  /* arrivée par le lien de l'e-mail : l'adresse est ainsi vérifiée ; la personne choisit son mot de passe et complète son nom */
  async function passwordUI(){
    let md = {}, mail = ''; try{ const g = await sb.auth.getSession(); const u = g.data && g.data.session && g.data.session.user; md = (u && u.user_metadata) || {}; mail = (u && u.email) || ''; }catch(e){}
    const H = t=>String(t||'').replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
    const profil = md.role_label || '';
    const who = (md.invite_par ? '<b>'+H(md.invite_par)+'</b> vous invite à rejoindre le workspace'+(md.projet?' <b>'+H(md.projet)+'</b>':'') : 'Vous avez été invité(e) à rejoindre le workspace'+(md.projet?' <b>'+H(md.projet)+'</b>':''))+'. Veuillez compléter le formulaire ci-dessous pour avoir accès à votre espace'+(profil?' en tant que <b>'+H(profil)+'</b>':'')+'.';
    const nomActuel = String(md.nom||'').trim();
    return new Promise(res=>{
      const draw = err=>{
        const d = screen('<form><div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;opacity:.7">Been11</div><h2>🔐 Créez votre compte</h2><p>'+who+'</p>'+(mail?'<small>Identifiant : '+H(mail)+'</small><br>':'')
          +'<input name="prenom" type="text" placeholder="Prénom" required autocomplete="given-name" maxlength="60" value="'+H(nomActuel.split(/\s+/)[0]||'')+'"><input name="nom" type="text" placeholder="Nom" required autocomplete="family-name" maxlength="60" value="'+H(nomActuel.split(/\s+/).slice(1).join(' '))+'">'
          +'<input name="societe" type="text" placeholder="Nom de ma société" required autocomplete="organization" maxlength="80" value="'+H(md.societe||'')+'">'
          +'<small>Votre adresse e-mail est vérifiée. Choisissez maintenant votre mot de passe (8 caractères minimum) : personne d’autre ne le verra, pas même l’administrateur.</small>'
          +'<input name="p1" type="password" placeholder="Nouveau mot de passe" minlength="8" required autocomplete="new-password"><input name="p2" type="password" placeholder="Confirmer le mot de passe" minlength="8" required autocomplete="new-password"><div class="e">'+(err||'')+'</div><button type="submit">Enregistrer et entrer</button></form>');
        d.querySelector('form').onsubmit = async ev=>{ ev.preventDefault(); const f = new FormData(ev.target), a = f.get('p1'), b = f.get('p2');
          if(a!==b){ draw('Les deux mots de passe ne sont pas identiques.'); return; }
          const fullName = (String(f.get('prenom')||'').trim()+' '+String(f.get('nom')||'').trim()).trim();
          const {error} = await sb.auth.updateUser({password:a, data:{nom:fullName, prenom:String(f.get('prenom')||'').trim(), nom_famille:String(f.get('nom')||'').trim(), societe:String(f.get('societe')||'').trim()}}); if(error){ draw(error.message); return; }
          try{ await sb.rpc('pg_set_my_name', {p_nom: fullName}); }catch(e){}   /* au mieux : si la base n'a pas encore la fonction, le compte reste utilisable, seul le nom restera celui saisi par l'administrateur */
          try{ history.replaceState(null,'',location.pathname); }catch(e){}
          await sb.auth.signOut();   /* la personne se connecte ensuite elle-même avec son nouveau mot de passe */
          res(); };
      };
      draw();
    });
  }
  async function ACC(body){
    const {data:{session}} = await sb.auth.getSession();
    const r = await fetch(cfg.url+'/functions/v1/acces', {method:'POST', headers:{'Content-Type':'application/json', apikey:cfg.anonKey, Authorization:'Bearer '+(session?session.access_token:cfg.anonKey)}, body:JSON.stringify(body)});
    const j = await r.json().catch(()=>({})); if(!r.ok || j.error) throw new Error(j.error||('Erreur '+r.status)); return j;
  }
  async function profile(user){
    for(;;){
      /* version d'essai : un mois à partir de la première connexion ; au-delà, seul l'administrateur général peut rouvrir le compte */
      let st = null; try{ const r = await sb.rpc('pj_essai_statut'); if(!r.error) st = r.data; }catch(e){}
      if(st && st.expire){
        await new Promise(()=>{ const d = screen('<div class="box"><div class="tst">Version d’essai</div><h2>⌛ Période d’essai terminée</h2><p>Votre accès à la version d’essai s’est terminé le '+esc(st.fin)+'. Merci pour vos retours : l’administrateur peut rouvrir votre compte.</p><button class="l" id="pgOut">Se déconnecter</button></div>'); d.querySelector('#pgOut').onclick = async ()=>{ await sb.auth.signOut(); location.reload(); }; });
      }
      window.PILOTAGE_ESSAI = (st && st.essai) ? st : null;
      const {data, error} = await sb.from('profiles').select('nom,role,approuve').eq('id', user.id).maybeSingle();
      if(!error && data && data.approuve){ me = {id:user.id, nom:data.nom||user.email, role:data.role}; await profilComplet(user); return; }
      await new Promise(res=>{
        const d = screen(`<div class="box"><h2>⏳ Accès en attente</h2><p>Votre compte (${user.email}) doit être validé par un administrateur du chantier.</p><button id="pgRe">Vérifier</button><button class="l" id="pgOut">Se déconnecter</button></div>`);
        d.querySelector('#pgRe').onclick = ()=>res(); d.querySelector('#pgOut').onclick = async ()=>{ await sb.auth.signOut(); location.reload(); };
        setTimeout(res, 15000);
      });
    }
  }

  /* Profil de l'utilisateur (étape 0 du .pro) : prénom, nom, e-mail et nom de sa société.
     Obligatoire à la première connexion : tant qu'il n'est pas complet, on ne peut rien faire d'autre (seulement se déconnecter).
     Rangé dans les métadonnées du compte (aucune table à créer) ; le nom complet reste aussi dans « profiles » via pg_set_my_name. */
  function profilVals(u){
    const md = (u && u.user_metadata) || {}, base = String(me && me.nom && !/@/.test(me.nom) ? me.nom : (md.nom||'')).trim().split(/\s+/).filter(Boolean);
    return {miss:(md.missions&&typeof md.missions==='object')?md.missions:{}, cli:(md.clients&&typeof md.clients==='object')?md.clients:{}, prenom:String(md.prenom||base[0]||'').trim(), nomF:String(md.nom_famille||base.slice(1).join(' ')||'').trim(), soc:String(md.societe||'').trim(), email:(u&&u.email)||'', acts:Array.isArray(md.activites)?md.activites.filter(a=>PF_ACT[a]):[], mets:Array.isArray(md.metiers)?md.metiers.map(String):[], inv:(md.metiers_invites&&typeof md.metiers_invites==='object')?md.metiers_invites:{}};
  }
  /* v622 : activité et métier dans le profil (le menu Been11 en découle) */
  const PF_ACT = {ing:'Ingénierie', con:'Construction'};
  /* libellé du métier « Ingénieur d’affaires » (FR / EN) : une seule constante, reprise par la liste des métiers ci-dessous ; l'arabe reste « Bientôt disponible » */
  const MET_AFFAIRES = {fr:'Ingénieur d’affaires', en:'Business engineer'};
  window.PILOTAGE_METIER_AFFAIRES = MET_AFFAIRES;
  const PF_MET = {ing:['Ingénieur bâtiment','Ingénieur structure','Ingénieur fluides','Ingénieur électricité','Ingénieur VRD','Ingénieur géotechnicien','Ingénieur ouvrages d’art',MET_AFFAIRES.fr,'Économiste de la construction'],
                  con:['Directeur de travaux','Conducteur de travaux','Chef de chantier','Maître compagnon','Chef d’équipe','Compagnon']};
  window.PILOTAGE_METIERS_LISTE = PF_MET; window.PILOTAGE_ACTIVITES_LISTE = PF_ACT;
  function profilApply(v){
    me.prenom = v.prenom; me.nomFamille = v.nomF; me.societe = v.soc; me.email = v.email;
    if(v.prenom || v.nomF) me.nom = (v.prenom+' '+v.nomF).trim();
    me.activites = v.acts||[]; me.metiers = v.mets||[]; me.metiersInvites = v.inv||me.metiersInvites||{};
    me.missions = v.miss||me.missions||{}; me.clients = v.cli||me.clients||{};
    window.PILOTAGE_USER = Object.assign(window.PILOTAGE_USER||{}, {id:me.id, nom:me.nom, prenom:me.prenom, nomFamille:me.nomFamille, societe:me.societe, email:me.email, activites:me.activites, metiers:me.metiers, missions:me.missions||{}, clients:me.clients||{}});
  }
  /* v623 : type de mission (conception, suivi) et client de chaque projet d'ingénierie, rangés dans le profil */
  window.PILOTAGE_SET_MISSION = async function(pid, types, client){
    const U = window.PILOTAGE_USER = window.PILOTAGE_USER||{};
    const miss = Object.assign({}, me.missions||U.missions||{}, {[pid]:(types||[]).filter(t=>t==='conception'||t==='suivi')});
    const cli = Object.assign({}, me.clients||U.clients||{}); if(client!=null){ const c=String(client).trim(); if(c) cli[pid]=c; else delete cli[pid]; }
    me.missions = miss; me.clients = cli; U.missions = miss; U.clients = cli;
    const {error} = await sb.auth.updateUser({data:{missions:miss, clients:cli}}); if(error) throw error;
  };
  function profilOk(v){ return !!(v.prenom && v.nomF && v.soc && (v.acts||[]).length && (v.mets||[]).length); }
  function profilForm(u, v, oblig){
    const H = t=>String(t||'').replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
    return new Promise(res=>{
      const draw = err=>{
        const d = screen('<form novalidate><div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;opacity:.7">Been11</div><h2>👤 Mon profil</h2>'
          +(oblig?'<p>Avant de commencer, complétez votre profil. Vos saisies seront signées avec ces informations.</p>':'')
          +'<input name="prenom" type="text" placeholder="Prénom" aria-label="Prénom" required autocomplete="given-name" maxlength="60" value="'+H(v.prenom)+'">'
          +'<input name="nom" type="text" placeholder="Nom" aria-label="Nom" required autocomplete="family-name" maxlength="60" value="'+H(v.nomF)+'">'
          +'<input name="email" type="email" aria-label="Adresse e-mail" value="'+H(v.email)+'" readonly title="L’adresse e-mail est celle du compte" style="opacity:.7">'
          +'<input name="societe" type="text" placeholder="Nom de ma société" aria-label="Nom de ma société" required autocomplete="organization" maxlength="80" value="'+H(v.soc)+'">'
          +'<fieldset class="pf-fs"><legend>Quelle est votre activité ?</legend><div class="pf-ch">'+Object.keys(PF_ACT).map(k=>'<label><input type="checkbox" name="act" value="'+k+'"'+((v.acts||[]).includes(k)?' checked':'')+'><span>'+H(PF_ACT[k])+'</span></label>').join('')+'</div><small>Une ou plusieurs.</small></fieldset>'
          +'<fieldset class="pf-fs"><legend>Votre métier</legend>'+Object.keys(PF_MET).map(k=>'<div class="pf-mg" data-mg="'+k+'"'+((v.acts||[]).includes(k)?'':' hidden')+'><b>'+H(PF_ACT[k])+'</b><div class="pf-ch">'+PF_MET[k].map(m=>'<label><input type="checkbox" name="met" value="'+H(m)+'"'+((v.mets||[]).includes(m)?' checked':'')+'><span>'+H(m)+'</span></label>').join('')+'</div></div>').join('')+'<small class="pf-mh"'+((v.acts||[]).length?' hidden':'')+'>Choisissez d’abord une activité.</small></fieldset>'
          +'<div class="e" role="alert">'+(err||'')+'</div><button type="submit">'+(oblig?'Enregistrer et entrer':'Enregistrer')+'</button>'
          +(oblig?'<button type="button" class="l" id="pfOut">Se déconnecter</button>':'<button type="button" class="l" id="pfCancel">Annuler</button>')+'</form>');
        d.querySelectorAll('input[name=act]').forEach(c=>c.onchange=()=>{ const on=[...d.querySelectorAll('input[name=act]:checked')].map(x=>x.value); d.querySelectorAll('[data-mg]').forEach(g=>{ g.hidden=!on.includes(g.dataset.mg); }); d.querySelector('.pf-mh').hidden=!!on.length; });
        const out = d.querySelector('#pfOut'); if(out) out.onclick = async ()=>{ try{ await sb.auth.signOut(); }catch(e){} location.reload(); };
        const cn = d.querySelector('#pfCancel'); if(cn) cn.onclick = ()=>{ close(); res(false); };
        if(!oblig) d.addEventListener('pointerdown', e=>{ if(e.target===d){ close(); res(false); } });
        d.querySelector('form').onsubmit = async ev=>{ ev.preventDefault(); const f = new FormData(ev.target);
          const acts = f.getAll('act').map(String).filter(a=>PF_ACT[a]), mets = [...ev.target.querySelectorAll('[data-mg]:not([hidden]) input[name=met]:checked')].map(x=>x.value);
          const n = {prenom:String(f.get('prenom')||'').trim(), nomF:String(f.get('nom')||'').trim(), soc:String(f.get('societe')||'').trim(), email:v.email, acts:acts, mets:mets};
          if(!n.prenom){ draw('Indiquez votre prénom.'); return; } if(!n.nomF){ draw('Indiquez votre nom.'); return; } if(!n.soc){ draw('Indiquez le nom de votre société.'); return; } if(!n.acts.length){ v = n; draw('Choisissez votre activité.'); return; } if(!n.mets.length){ v = n; draw('Choisissez au moins un métier.'); return; }
          const bt = ev.target.querySelector('button[type=submit]'); bt.disabled = true; bt.textContent = 'Enregistrement…';
          const full = (n.prenom+' '+n.nomF).trim();
          const {error} = await sb.auth.updateUser({data:{nom:full, prenom:n.prenom, nom_famille:n.nomF, societe:n.soc, activites:n.acts, metiers:n.mets}});
          if(error){ v = n; draw(navigator.onLine===false?'Pas de connexion : réessayez avec du réseau.':error.message); return; }
          try{ await sb.rpc('pg_set_my_name', {p_nom: full}); }catch(e){}
          profilApply(n); try{ snapSave({email:n.email}); }catch(e){}
          if(!oblig) close(); res(true); };
        if(innerWidth>700){ const a = d.querySelector('input[name="'+(!v.prenom?'prenom':!v.nomF?'nom':'societe')+'"]'); if(a) setTimeout(()=>a.focus(), 60); }
      };
      draw('');
    });
  }
  async function profilComplet(user){
    let u = user; try{ const r = await sb.auth.getUser(); if(r && r.data && r.data.user) u = r.data.user; }catch(e){}
    const v = profilVals(u); profilApply(v);
    if(!profilOk(v)) await profilForm(u, v, true);
  }
  /* depuis l'application (carte de profil) : modifier son profil */
  window.PILOTAGE_PROFIL_EDIT = async ()=>{
    if(window.PILOTAGE_OFFLINE || navigator.onLine===false){ alert('Le profil se modifie avec du réseau.'); return false; }
    let u = null; try{ const r = await sb.auth.getUser(); u = r && r.data && r.data.user; }catch(e){}
    if(!u) return false;
    const v = profilVals(u); if(me && me.prenom!==undefined){ v.prenom = v.prenom||me.prenom; v.nomF = v.nomF||me.nomFamille; v.soc = v.soc||me.societe; if(!(v.acts||[]).length) v.acts = me.activites||[]; if(!(v.mets||[]).length) v.mets = me.metiers||[]; }
    const ok = await profilForm(u, v, false);
    if(ok){ try{ if(typeof userChipRender==='function') userChipRender(); }catch(e){} try{ window.pgSidebarRefresh && window.pgSidebarRefresh(); }catch(e){} }
    return ok;
  };
  /* v633 : invitation à un espace → activité et métier ajoutés AUTOMATIQUEMENT au profil (menu Been11 = activités de ses espaces).
     Pour chaque projet dont l'utilisateur est membre actif : activité déduite du type d'espace (Ingénierie : bureau d'études / architecte ; Construction : entreprise générale / corps d'état secondaire),
     métier invité = colonne « fonction » du membre (= fonctions._role, déjà renvoyée par la lecture de projet_membres). Ajout sans doublon, sans rien écraser ; une seule écriture, via la même
     sauvegarde du profil que le formulaire (auth.updateUser). Un métier déjà traité pour un projet (metiers_invites) n'est pas rajouté si la personne l'a retiré ensuite. */
  const INV_ACT = {bureau_etudes:'ing', architecte:'ing', entreprise_generale:'con', ces:'con', gros_oeuvre:'con', second_oeuvre:'con'};
  const INV_ALIAS = {ing:{'Chargé d’affaires':MET_AFFAIRES.fr}, con:{'Poseur':'Compagnon'}};
  function invitationDeduire(projets, mem){
    const acts = [], items = [];
    (projets||[]).forEach(p=>{ const m = mem[p.id]; if(!m || !m.actif) return;
      /* un administrateur du projet sans métier renseigné est le créateur de l'espace, pas une personne invitée : rien à ajouter à son profil (le créateur choisit lui-même son activité) */
      if(m.role==='admin' && !String(m.fonction || (m.fonctions && m.fonctions._role) || '').trim()) return;
      const t = p.type||'entreprise_generale', a = Object.prototype.hasOwnProperty.call(INV_ACT, t) ? INV_ACT[t] : (t==='nettoyage'||t==='logistique' ? '' : 'con');
      if(!a) return; if(!acts.includes(a)) acts.push(a);
      let f = String(m.fonction || (m.fonctions && m.fonctions._role) || '').trim(); f = (INV_ALIAS[a]||{})[f] || f;
      items.push({pid:p.id, act:a, met:(f && PF_MET[a].includes(f)) ? f : ''}); });
    return {acts, items};
  }
  async function invitationSync(projets, mem){
    try{
      if(!me || !me.id || me.role==='admin') return false;   /* administrateur général : voit tous les espaces, rien à déduire */
      const d = invitationDeduire(projets, mem); if(!d.acts.length) return false;
      const u0 = (me.activites||[]).slice(), m0 = (me.metiers||[]).slice();
      const dejaVu = Object.assign({}, me.metiersInvites||{});
      const acts = u0.slice(), mets = m0.slice(), vus = Object.assign({}, dejaVu);
      d.acts.forEach(a=>{ if(!acts.includes(a)) acts.push(a); });
      d.items.forEach(it=>{ if(it.met && vus[it.pid]!==it.met){ vus[it.pid] = it.met; if(!mets.includes(it.met)) mets.push(it.met); } });
      const change = acts.length!==u0.length || mets.length!==m0.length || JSON.stringify(vus)!==JSON.stringify(dejaVu);
      if(!change) return false;
      me.activites = acts; me.metiers = mets; me.metiersInvites = vus;
      window.PILOTAGE_USER = Object.assign(window.PILOTAGE_USER||{}, {activites:acts, metiers:mets});
      if(window.PILOTAGE_OFFLINE || navigator.onLine===false) return true;   /* hors ligne : pris en compte ici, enregistré au prochain chargement en ligne */
      await Promise.race([ sb.auth.updateUser({data:{activites:acts, metiers:mets, metiers_invites:vus}}), new Promise(r=>setTimeout(r, 6000)) ]);
      return true;
    }catch(e){ console.warn('profil : ajout automatique impossible', e); return false; }
  }
  window.PILOTAGE_INVITATION_SYNC = invitationSync;
  /* Projet : chaque utilisateur appartient à un ou plusieurs projets (rôle, fonctionnalités et validité propres à chacun). */
  async function chooseProjet(pre){
    const today = new Date().toISOString().slice(0,10), glob = me.role==='admin';
    let projets = [], mem = {};
    /* Lecture des projets. Une lecture qui échoue ou qui revient vide (jeton pas encore prêt, réseau coupé) ne doit JAMAIS faire croire à un premier démarrage : on relit jusqu'à 3 fois, puis on affiche un écran d'erreur clair au lieu de « Veuillez créer un projet ». */
    let echec = false;
    for(let essai=0; essai<3; essai++){
      let rp, rm;
      try{
        rp = await (pre&&!essai ? pre.p : sb.from('projets').select('id,nom,hebergement,type,types_autorises,archive').order('created_at'));
        rm = await (pre&&!essai ? pre.m : sb.from('projet_membres').select('projet_id,role,fonctions,valide_jusqu,actif,types_autorises,fonction,lots').eq('user_id', me.id));
      }catch(e){ rp = {error:e}; rm = {error:e}; }
      if(!rp || !rm || rp.error || rm.error){ echec = true; await new Promise(r=>setTimeout(r, 700*(essai+1))); continue; }
      echec = false; projets = rp.data||[]; mem = {}; (rm.data||[]).forEach(m=>mem[m.projet_id]=m);
      if(projets.length || essai>=1) break;
      await new Promise(r=>setTimeout(r, 600));
    }
    if(echec){
      await new Promise(()=>{ const d = screen('<div class="box"><h2>Connexion impossible</h2><p>Vos projets n’ont pas pu être chargés. Vérifiez votre connexion, puis réessayez. Vos données ne sont pas perdues.</p><button id="pgRe">Réessayer</button><button class="l" id="pgOut">Se déconnecter</button></div>');
        d.querySelector('#pgRe').onclick = ()=>location.reload(); d.querySelector('#pgOut').onclick = async ()=>{ try{ await sb.auth.signOut(); }catch(e){} location.reload(); }; });
    }
    projets = projets.filter(p=>glob || (mem[p.id] && mem[p.id].actif));
    projets.forEach(p=>{ const mm=mem[p.id]||{}; p.mrole=glob?'admin':(mm.role||''); p.mfn=mm.fonction||''; p.mlots=mm.lots||null; });
    try{ await invitationSync(projets, mem); }catch(e){}   /* v633 : activité + métier de l'espace où l'on a été invité → profil (menu) */
    /* première connexion : aucun projet -> la seule chose possible est de créer un projet (écran bloquant) */
    if(!projets.length && (glob || window.PILOTAGE_ESSAI)){
      const nomC = String(me.nom||'').split(/\s+/)[0], essai = !glob && window.PILOTAGE_ESSAI;
      await new Promise(()=>{ const d = screen('<form>'+(essai?'<div class="tst">Version d’essai</div>':'')+'<h2>🏗 Veuillez créer un projet pour commencer</h2>'+(nomC?'<p>Bonjour '+esc(nomC)+', donnez un nom à votre premier projet.</p>':'')+(essai?'<p style="font-size:13px;opacity:.8">Version d’essai jusqu’au '+esc(window.PILOTAGE_ESSAI.fin)+' : le bouton « Évaluation » reste en bas à droite de chaque page pour nous remonter vos retours.</p>':'')+'<input name="nom" type="text" placeholder="Nom du projet" required maxlength="80" autocomplete="off"><div class="e" id="pjE"></div><button type="submit" id="pjGo">Créer le projet</button><button type="button" class="l" id="pgOut">Se déconnecter</button></form>');
        d.querySelector('#pgOut').onclick = async ()=>{ await sb.auth.signOut(); location.reload(); };
        d.querySelector('form').onsubmit = async ev=>{ ev.preventDefault(); const b = d.querySelector('#pjGo'); b.disabled = true; b.textContent = 'Création…';
          try{ const nom = String(new FormData(ev.target).get('nom')||'').trim(); let j;
            if(essai) j = await ACC({action:'essai_projet_create', nom});
            else { const id = (nom.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,12)||'PROJET')+Math.random().toString(36).slice(2,5).toUpperCase(); await adm({action:'p_projet_create', id, nom}); j = {id}; }
            try{ localStorage.setItem('pg_projet', j.id); localStorage.setItem('pj_tuto_start','1'); }catch(e){} location.reload(); }
          catch(e){ d.querySelector('#pjE').textContent = e.message||'Erreur'; b.disabled = false; b.textContent = 'Créer le projet'; } }; });
    }
    if(!projets.length){
      await new Promise(()=>{ const d = screen('<div class="box"><h2>🚫 Aucun projet</h2><p>Votre compte n’est rattaché à aucun projet actif. Contactez l’administrateur.</p><button class="l" id="pgOut">Se déconnecter</button></div>'); d.querySelector('#pgOut').onclick = async ()=>{ await sb.auth.signOut(); location.reload(); }; });
    }
    let id = null; try{ id = localStorage.getItem('pg_projet'); }catch(e){}
    const okP = p=>glob || (mem[p.id] && (mem[p.id].role==='admin' || !mem[p.id].valide_jusqu || mem[p.id].valide_jusqu>=today));
    let pr = projets.find(p=>p.id===id && okP(p)) || projets.find(p=>okP(p)&&!p.archive) || projets.find(okP);
    if(!pr){
      const p0 = projets[0], m = mem[p0.id];
      await new Promise(()=>{ const d = screen('<div class="box"><h2>⌛ Accès expiré</h2><p>Votre accès au projet « '+esc(p0.nom)+' » a expiré le '+esc(m.valide_jusqu)+'. Contactez l’administrateur pour le prolonger.</p><button id="pgRe">Vérifier</button><button class="l" id="pgOut">Se déconnecter</button></div>'); d.querySelector('#pgRe').onclick = ()=>location.reload(); d.querySelector('#pgOut').onclick = async ()=>{ await sb.auth.signOut(); location.reload(); }; });
    }
    const m = mem[pr.id] || {role:'admin', fonctions:{}, valide_jusqu:null};
    PJ = {id:pr.id, nom:pr.nom, type:pr.type||'entreprise_generale', hebergement:pr.hebergement||null, types_autorises:pr.types_autorises||null, types_membre:(mem[pr.id]&&mem[pr.id].types_autorises)||null, fonction:(mem[pr.id]&&mem[pr.id].fonction)||null, role: glob ? 'admin' : m.role, fonctions: (glob || m.role==='admin') ? {} : (m.fonctions||{}), valide_jusqu: m.valide_jusqu||null, global:glob, projets:projets.filter(okP)};
    window.PILOTAGE_PROJET = PJ;
    window.PILOTAGE_ADM = adm; window.PILOTAGE_GENPW = genPw;
    window.PILOTAGE_ACC = ACC;
    /* annonces du super administrateur : lues par tous les utilisateurs connectés */
    window.PILOTAGE_ANN = {
      list: async ()=>{ const r = await sb.from('annonces').select('id,created_at,titre,message,etapes,action').eq('actif', true).order('created_at',{ascending:false}).limit(5); if(r.error) throw r.error; return r.data||[]; },
      publish: async row=>{ const r = await sb.from('annonces').insert({titre:String(row.titre||'').slice(0,120), message:String(row.message||'').slice(0,600), etapes:(row.etapes||[]).slice(0,3), action:row.action||null}).select('id').single(); if(r.error) throw r.error; return r.data; }
    };
    /* jeton de session : l'assistant IA (fonction fiche-ia) l'exige pour compter l'usage par utilisateur et par projet */
    window.PILOTAGE_TOKEN = async ()=>{ try{ const {data:{session}} = await sb.auth.getSession(); return (session&&session.access_token)||''; }catch(e){ return ''; } };
    /* notifications push : abonnement de CET appareil (fonctions SQL push_abonner / push_desabonner, qui ne touchent que les lignes de l'utilisateur connecté) */
    window.PILOTAGE_PUSH_API = {
      abonner: async o=>{ const {error} = await sb.rpc('push_abonner',{p_projet:o.projet||'', p_endpoint:o.endpoint, p_p256dh:o.p256dh, p_auth:o.auth, p_appareil:o.appareil||'', p_types:o.types||['echeance','retard'], p_actif:true}); if(error) throw error; },
      retirer: async endpoint=>{ const {error} = await sb.rpc('push_desabonner',{p_endpoint:endpoint}); if(error) throw error; },
      retirerTout: async ()=>{ const {error} = await sb.rpc('push_desabonner_tout'); if(error) throw error; }
    };
    window.PILOTAGE_EVAL = async (row)=>{ const {data:{session}} = await sb.auth.getSession(); const {error} = await sb.from('evaluations').insert(Object.assign({user_id:me.id, email:(session&&session.user&&session.user.email)||null, projet_id:(window.PILOTAGE_PROJET&&window.PILOTAGE_PROJET.id)||null}, row)); if(error) throw error; };
    if(window.PILOTAGE_ESSAI && !window.__pjEssaiT){ window.__pjEssaiT = setInterval(async ()=>{ try{ const r = await sb.rpc('pj_essai_statut'); if(!r.error && r.data && r.data.expire) location.reload(); }catch(e){} }, 300000); }
    /* suivi d'usage (anonyme quant au contenu) : clics, durée active, sessions, par utilisateur et par projet */
    if(!window.__pjTrack){ window.__pjTrack=1; let clics=0, sec=0, last=Date.now(), nouvelle=true;
      const act=()=>{ last=Date.now(); };
      document.addEventListener('click',()=>{ clics++; act(); },true);
      ['keydown','pointerdown','touchstart','scroll','wheel'].forEach(e=>document.addEventListener(e,act,{passive:true,capture:true}));
      setInterval(()=>{ if(document.visibilityState==='visible'&&Date.now()-last<60000) sec++; },1000);
      const flush=async()=>{ if((!clics&&!sec)||!navigator.onLine||!window.PILOTAGE_PROJET||window.PILOTAGE_OFFLINE) return; const c=clics,s=sec,n=nouvelle; clics=0; sec=0; try{ const r=await sb.rpc('pj_track',{p_projet:window.PILOTAGE_PROJET.id,p_clics:c,p_sec:s,p_nouvelle:n}); if(r.error) throw r.error; nouvelle=false; }catch(e){ clics+=c; sec+=s; } };
      setInterval(flush,30000); document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='hidden') flush(); }); setTimeout(flush,5000); }

    window.PILOTAGE_ACTIONS_SAVE = async (row)=>{ const {error} = await sb.from('mbf_actions').insert({nom:row.nom}); if(error && error.code!=='23505') throw error; };
    window.PILOTAGE_LOTS_SAVE = async (row)=>{ const {error} = await sb.from('mbf_lots').upsert(row,{onConflict:'code',ignoreDuplicates:true}); if(error) throw error; };
    window.PILOTAGE_SET_TYPE = async (pid, type)=>{ const {error} = await sb.from('projets').update({type}).eq('id', pid); if(error) throw error; };
    window.PILOTAGE_METIER = { get: async pid=>{ try{ const {data,error} = await sb.from('projets').select('metier').eq('id',pid).maybeSingle(); if(error) return null; return (data&&data.metier)||null; }catch(e){ return null; } }, set: async (pid,m)=>{ const {error} = await sb.from('projets').update({metier:m||null}).eq('id',pid); if(error) throw error; } };
    try{ window.PILOTAGE_METIER.get(PJ.id).then(m=>{ PJ.metier=m; try{ localStorage.setItem('pg_metier_'+PJ.id, m||''); }catch(e){} }); }catch(e){}
    window.PILOTAGE_SET_TYPES_OK = async (pid, arr)=>{ const {error} = await sb.from('projets').update({types_autorises: (arr&&arr.length)?arr:null}).eq('id', pid); if(error) throw error; };
    window.PILOTAGE_MEMBER_FN = {
      get: async pid=>{ const {data,error} = await sb.from('projet_membres').select('user_id,fonction').eq('projet_id',pid); if(error) throw error; const o={}; (data||[]).forEach(r=>o[r.user_id]=r.fonction||''); return o; },
      set: async (pid,uid,f)=>{ const {error} = await sb.rpc('set_membre_fonction',{p_projet:pid,p_user:uid,p_fonction:f||''}); if(error) throw error; }
    };
    window.PILOTAGE_MEMBER_TYPES = {
      get: async pid=>{ const {data,error} = await sb.from('projet_membres').select('user_id,types_autorises').eq('projet_id',pid); if(error) throw error; const o={}; (data||[]).forEach(r=>o[r.user_id]=r.types_autorises); return o; },
      set: async (pid,uid,arr)=>{ const {error} = await sb.from('projet_membres').update({types_autorises:arr}).eq('projet_id',pid).eq('user_id',uid); if(error) throw error; }
    };
    window.PILOTAGE_MEMBER_LOTS = {
      get: async pid=>{ const {data,error} = await sb.from('projet_membres').select('user_id,lots').eq('projet_id',pid); if(error) throw error; const o={}; (data||[]).forEach(r=>o[r.user_id]=r.lots||null); return o; },
      set: async (pid,uid,arr)=>{ const {error} = await sb.rpc('set_membre_lots',{p_projet:pid,p_user:uid,p_lots:(arr&&arr.length)?arr:[]}); if(error) throw error; }
    };
    window.PILOTAGE_RESET_REQ = {
      create: async (pid, uid, email, nom)=>{ const {error} = await sb.from('demandes_reset').insert({projet_id:pid, user_id:uid, demandeur:me.id, email:email||null, nom:nom||null, demandeur_email:(me.email||null)}); if(error) throw error; },
      list: async ()=>{ const {data,error} = await sb.from('demandes_reset').select('*').eq('statut','en_attente').order('cree_le'); if(error) throw error; return data||[]; },
      done: async (id, ok)=>{ const {error} = await sb.from('demandes_reset').update({statut: ok?'validee':'refusee'}).eq('id', id); if(error) throw error; }
    };
    /* Demandes clients : lien de formulaire en ligne envoyé au demandeur (aucun plan copié ; la réponse est supprimée dès son import) */
    window.PILOTAGE_DEMANDES = {
      create: async o=>{ const b=new Uint8Array(24); crypto.getRandomValues(b); const tok=btoa(String.fromCharCode.apply(null,b)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''); const exp=new Date(Date.now()+7*864e5).toISOString();
        const {error} = await sb.from('demande_liens').insert({token:tok, projet_id:PJ.id, responsable:o.responsable||null, demandeur:o.demandeur||null, demandeur_email:o.email||null, societe:o.societe||null, type:'nouvelle', demande_id:o.demande_id||null, snapshot:o.snapshot||{}, statut:'envoye', expire:exp}); if(error) throw error;
        return new URL('demande.html?t='+tok, location.href).href; },
      list: async ()=>{ const {data,error} = await sb.from('demande_liens').select('token,demande_id,statut,reponse,expire').eq('projet_id',PJ.id); if(error) throw error; return data||[]; },
      remove: async tok=>{ const {error} = await sb.from('demande_liens').delete().eq('token',tok).eq('projet_id',PJ.id); if(error) throw error; }
    };
    window.PILOTAGE_PROJ = {
      archiver: async (pid,on)=>{ const {error}=await sb.rpc('projet_archiver',{p_id:pid,p_on:!!on}); if(error) throw error; },
      supprimer: async pid=>{ const {error}=await sb.rpc('projet_supprimer',{p_id:pid}); if(error) throw error; },
      dupliquer: async (src,id,nom)=>{ const {error}=await sb.rpc('projet_dupliquer',{p_src:src,p_id:id,p_nom:nom}); if(error) throw error; }
    };
    /* Résumés de chantier : un petit document « pilotage/resume » par projet, lu pour tous les projets accessibles (la base ne renvoie que ceux dont l'utilisateur est membre) */
    window.PILOTAGE_RESUMES = {
      liste: async ()=>{ const ids=(PJ.projets||[]).map(p=>p.id); if(!ids.length) return []; const {data,error}=await sb.from('docs').select('projet_id,data,updated_at').eq('path','pilotage/resume').in('projet_id',ids); if(error) throw error; return data||[]; },
      ecrire: async (pid,obj)=>{ if(!(PJ.projets||[]).some(p=>p.id===pid)) throw new Error('projet non autorisé'); const {error}=await sb.from('docs').upsert({projet_id:pid,path:'pilotage/resume',data:obj},{onConflict:'projet_id,path'}); if(error) throw error; },
      doc: async (pid,path)=>{ if(!(PJ.projets||[]).some(p=>p.id===pid)) return null; const {data,error}=await sb.from('docs').select('data').eq('projet_id',pid).eq('path',path).maybeSingle(); if(error) throw error; return data?data.data:null; }
    };
    window.pilotageSwitchProjet = async id2=>{ try{ if(PJ&&PJ.id&&id2!==PJ.id) localStorage.setItem('pilotage_pid', PJ.id); localStorage.setItem('pg_projet', id2); }catch(e){} try{ await Promise.race([sb.auth.refreshSession(), new Promise(r=>setTimeout(r,2500))]); }catch(e){} location.reload(); };   /* jeton rafraîchi avant le rechargement : pas de déconnexion au changement de projet */
  }

  /* ===== Réouverture hors réseau (mauvaise couverture sur chantier) =====
     Après une connexion réussie avec du réseau, un instantané du compte (identité, projet, droits) est gardé sur l'appareil jusqu'au vendredi soir de la semaine.
     Sans réseau, l'application ne se rouvre que si la personne a activé la biométrie du téléphone et la valide (empreinte / visage). Aucune donnée biométrique ne quitte le téléphone ni n'est stockée par l'outil.
     Déconnexion volontaire = instantané et repère biométrique effacés. */
  const SNAP = 'pg_offline', BIO = 'pg_bio2', BIO_DAYS = 183;   /* repère biométrique par personne et par appareil : à confirmer tous les 6 mois */
  const lsGet = k=>{ try{ return JSON.parse(localStorage.getItem(k)||'null'); }catch(e){ return null; } };
  const lsSet = (k,v)=>{ try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} };
  const lsDel = k=>{ try{ localStorage.removeItem(k); }catch(e){} };
  const b64 = buf=>btoa(String.fromCharCode.apply(null, new Uint8Array(buf)));
  const unb64 = t=>Uint8Array.from(atob(t), c=>c.charCodeAt(0));
  const snapUntil = ts=>{ const d = new Date(ts), k = (5 - d.getDay() + 7) % 7; d.setDate(d.getDate()+k); d.setHours(23,59,59,999); return d.getTime(); };
  const snapOk = sn=>!!(sn && sn.me && sn.PJ && Date.now() <= snapUntil(sn.ts));
  const bioGet = uid=>{ const m = lsGet(BIO) || {}; const b = m[uid]; return (b && b.id && b.at && Date.now() - b.at < BIO_DAYS*864e5) ? b : null; };
  const bioOk = sn=>!!(sn && sn.me && bioGet(sn.me.id)) && !!window.PublicKeyCredential;
  async function reach(){
    if(navigator.onLine===false) return false;
    try{ const c = new AbortController(), t = setTimeout(()=>c.abort(), 3500); const r = await fetch(cfg.url+'/auth/v1/settings', {headers:{apikey:cfg.anonKey}, signal:c.signal, cache:'no-store'}); clearTimeout(t); return !!r; }catch(e){ return false; }
  }
  function snapSave(user){ try{ lsSet(SNAP, {ts:Date.now(), me, PJ, email:(user&&user.email)||me.email||''}); }catch(e){} }
  async function bioEnrol(){
    const user = {id:me.id, name:me.email||me.nom||'utilisateur', displayName:me.nom||me.email||'Utilisateur'};
    const ch = crypto.getRandomValues(new Uint8Array(32)), uid = new TextEncoder().encode(String(me.id)).slice(0,64);
    const cred = await navigator.credentials.create({publicKey:{rp:{name:'Been11'}, user:{id:uid, name:user.name, displayName:user.displayName}, challenge:ch, pubKeyCredParams:[{type:'public-key',alg:-7},{type:'public-key',alg:-257}], authenticatorSelection:{authenticatorAttachment:'platform', userVerification:'required', residentKey:'discouraged'}, timeout:60000, attestation:'none'}});
    const m = lsGet(BIO) || {}; m[me.id] = {id:b64(cred.rawId), at:Date.now()}; lsSet(BIO, m);
  }
  function bioOffer(){
    return; /* proposition biométrie retirée à la demande */
    if(!window.PublicKeyCredential || bioGet(me.id)) return;
    const ask = ()=>{
      if(document.getElementById('pgBioOffer')) return;
      const d = document.createElement('div'); d.id = 'pgBioOffer';
      d.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:99998;max-width:460px;margin:0 auto;background:#222a30;color:#fff;border:2px solid #F2A900;border-radius:14px;padding:12px 14px;font:14px/1.4 system-ui,sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.35)';
      const renew = !!((lsGet(BIO)||{})[me.id]); d.innerHTML = '<b>🔒 '+(renew?'Confirmer la biométrie (tous les 6 mois)':'Rouvrir sans réseau')+'</b><div style="margin:4px 0 8px;opacity:.9">Activez l’empreinte ou le visage de ce téléphone : vous pourrez rouvrir l’application sans internet jusqu’à vendredi soir. Rien de biométrique n’est envoyé ni stocké par l’outil.</div><div style="display:flex;gap:8px"><button id="pgBioOk" style="flex:1;padding:9px;border:0;border-radius:9px;background:#F2A900;font-weight:700;color:#16232B">Activer</button><button id="pgBioNo" style="padding:9px 12px;border:1px solid #666;border-radius:9px;background:none;color:#fff">Plus tard</button></div><div id="pgBioMsg" style="margin-top:6px;font-size:12.5px"></div>';
      document.body.appendChild(d);
      d.querySelector('#pgBioNo').onclick = ()=>{ d.remove(); try{ sessionStorage.setItem('pg_bio_later','1'); }catch(e){} };
      d.querySelector('#pgBioOk').onclick = async ()=>{ try{ await bioEnrol(); d.remove(); }catch(e){ d.querySelector('#pgBioMsg').textContent = 'Activation impossible : '+((e&&e.message)||'annulée')+'.'; } };
    };
    let later = false; try{ later = sessionStorage.getItem('pg_bio_later')==='1'; }catch(e){}
    if(!later) setTimeout(ask, 2500);
  }
  /* écran hors réseau : biométrie obligatoire */
  function bioGate(sn){
    return new Promise(res=>{
      const b = bioGet(sn.me.id);
      const d = screen('<div class="box"><div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;opacity:.7">Been11</div><h2>📴 Mode hors réseau</h2><p>Pas de connexion internet. Validez avec l’empreinte ou le visage de ce téléphone pour rouvrir votre espace, <b>'+esc(sn.me.nom||sn.email||'')+'</b>.</p><button id="pgBioGo">🔒 Déverrouiller</button><div class="e" id="pgBioE" style="min-height:18px;margin-top:8px"></div><button class="l" id="pgBioX">Se connecter avec du réseau</button></div>');
      const go = async ()=>{
        d.querySelector('#pgBioE').textContent = '';
        try{ await navigator.credentials.get({publicKey:{challenge:crypto.getRandomValues(new Uint8Array(32)), allowCredentials:[{type:'public-key', id:unb64(b.id), transports:['internal']}], userVerification:'required', timeout:60000}}); res(true); }
        catch(e){ d.querySelector('#pgBioE').textContent = 'Vérification refusée ou annulée. Réessayez.'; }
      };
      d.querySelector('#pgBioGo').onclick = go; d.querySelector('#pgBioX').onclick = ()=>res(false); go();
    });
  }
  /* Sans réseau : jamais d'entrée libre. Biométrie activée et instantané valide → déverrouillage ; sinon écran bloquant (il faut du réseau). */
  async function offlineEntry(unreached){
    if(!unreached && await reach()) return null;
    const sn = lsGet(SNAP);
    if(snapOk(sn)) return sn;   /* réouverture locale sans empreinte ni visage : il suffit d'une connexion avec réseau dans la semaine */
    await new Promise(()=>{ const d = screen('<div class="box"><div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;opacity:.7">Been11</div><h2>📴 Pas de connexion</h2><p>Sans internet, l’application se rouvre en local si vous vous êtes connecté avec du réseau cette semaine (jusqu’à vendredi soir). Reconnectez-vous avec du réseau pour continuer.</p><button id="pgRt">Réessayer</button></div>'); d.querySelector('#pgRt').onclick = ()=>location.reload(); });
  }
  function startOffline(sn){
    me = sn.me; PJ = sn.PJ; window.PILOTAGE_PROJET = PJ; window.PILOTAGE_OFFLINE = true;
    try{ window.PILOTAGE_USER_EMAIL = sn.email; }catch(e){}
    window.PILOTAGE_USER = {id:me.id, nom:me.nom, prenom:me.prenom||'', nomFamille:me.nomFamille||'', societe:me.societe||'', email:me.email||window.PILOTAGE_USER_EMAIL||'', activites:me.activites||null, metiers:me.metiers||[], missions:me.missions||{}, clients:me.clients||{}};
    close();
    try{ if(typeof userChipRender==='function') userChipRender(); }catch(e){}
    addMenu();
    window.addEventListener('online', ()=>setTimeout(()=>location.reload(), 1200));
    return db;
  }
  async function ensure(){
    const [up, sess0] = await Promise.all([reach(), sb.auth.getSession().catch(()=>({data:{session:null}}))]);   /* réseau et session en même temps */
    if(!up){ const sn = await offlineEntry(true); if(sn) return startOffline(sn); }
    let {data:{session}} = sess0;
    let banner = null;
    const INV = new URLSearchParams(location.search).get('invit');
    if(INV){ banner = await invitUI(INV) || null; try{ history.replaceState(null,'',location.pathname); }catch(e){} try{ await sb.auth.signOut(); }catch(e){} session = null; }
    if(session && RET && /invite|recovery/.test(RET[1])){ await passwordUI(); session = null; banner = RET[1]==='recovery' ? 'Mot de passe enregistré. Connectez-vous avec votre e-mail et ce nouveau mot de passe.' : 'Compte créé. Connectez-vous maintenant avec votre e-mail et le mot de passe que vous venez de choisir.'; }
    if(session && DV){ try{ await sb.rpc('appareil_valider', {p_dev:DV}); await sb.rpc('appareil_valider', {p_dev:DEV}); }catch(e){} try{ history.replaceState(null,'',location.pathname); }catch(e){} }   /* lien de vérification cliqué : cet appareil (et celui qui attend) sont validés */
    if(!session){ try{ const r = await sb.auth.refreshSession(); if(r&&r.data&&r.data.session) session = r.data.session; }catch(e){} if(!session){ await new Promise(r=>setTimeout(r,500)); try{ ({data:{session}} = await sb.auth.getSession()); }catch(e){} } }   /* ne pas redemander le mot de passe si le jeton a seulement expiré */
    if(!session){ await loginUI(banner, !!(INV||RET||DV)); ({data:{session}} = await sb.auth.getSession()); }
    const pre = {p:Promise.resolve(sb.from('projets').select('id,nom,hebergement,type,types_autorises,archive').order('created_at')), m:Promise.resolve(sb.from('projet_membres').select('projet_id,role,fonctions,valide_jusqu,actif,types_autorises,fonction,lots').eq('user_id', session.user.id))};   /* lancées pendant la vérification du profil */
    await profile(session.user);
    await chooseProjet(pre);
    try{ window.PILOTAGE_USER_EMAIL = session.user.email; }catch(e){}
    await openStore();
    close();
    window.PILOTAGE_USER = {id:me.id, nom:me.nom, prenom:me.prenom||'', nomFamille:me.nomFamille||'', societe:me.societe||'', email:me.email||window.PILOTAGE_USER_EMAIL||'', activites:me.activites||null, metiers:me.metiers||[], missions:me.missions||{}, clients:me.clients||{}};
    if(PJ.role==='lecteur') window.PILOTAGE_RO = true;
    if(store && PJ.role!=='lecteur' && store.probe){ store.probe().then(ok=>{ if(!ok){ window.PILOTAGE_RO = true; console.warn('Hébergement en lecture seule pour ce compte'); } }); }
    try{ if(typeof userChipRender==='function') userChipRender(); }catch(e){}
    startWatch(); addMenu();
    try{ snapSave(session.user); bioOffer(); }catch(e){}
    return db;
  }

  /* Images (photos, plans) : l'artefact les garde en local (IndexedDB) et ne met dans le document que des références « idb:… ».
     Ici elles sont envoyées dans la table « media » de Supabase (et relues par les autres appareils). */
  async function sha(str){ const b = new TextEncoder().encode(str); const h = await crypto.subtle.digest('SHA-1', b); return Array.from(new Uint8Array(h)).map(x=>x.toString(16).padStart(2,'0')).join(''); }
  const toURL = blob => new Promise((res,rej)=>{ const fr = new FileReader(); fr.onload = ()=>res(fr.result); fr.onerror = rej; fr.readAsDataURL(blob); });
  /* Stockage des données du projet : par défaut la base de l'outil ; sinon le fournisseur choisi pour ce projet (SharePoint…). */
  const supaStore = {
    provider:'supabase',
    db:{ doc(path){ return {
      async get(){ const {data, error} = await sb.from('docs').select('data').eq('projet_id', PJ.id).eq('path', path).maybeSingle(); if(error) throw error; return {exists:!!data, data:()=>data.data}; },
      async set(obj){ const {error} = await sb.from('docs').upsert({projet_id:PJ.id, path, data:obj}, {onConflict:'projet_id,path'}); if(error) throw error; },
      async delete(){ const {error} = await sb.from('docs').delete().eq('projet_id', PJ.id).eq('path', path); if(error) throw error; } }; } },
    blobs:{
      async upload(blob){ const url = await toURL(blob), id = await sha(url);
        const {error} = await sb.from('media').upsert({projet_id:PJ.id, id, data:url}, {onConflict:'projet_id,id', ignoreDuplicates:true}); if(error) throw error; return {id}; },
      async fetch(id){ const {data, error} = await sb.from('media').select('data').eq('projet_id', PJ.id).eq('id', id).maybeSingle();
        if(error || !data) return {ok:false}; const b = await (await fetch(data.data)).blob(); return {ok:true, blob:async()=>b}; } },
    async list(){ const d = await sb.from('docs').select('path').eq('projet_id', PJ.id), m = await sb.from('media').select('id').eq('projet_id', PJ.id); return {docs:(d.data||[]).map(x=>x.path), media:(m.data||[]).map(x=>x.id)}; },
    async mark(){ const {data} = await sb.from('docs').select('data,updated_by').eq('projet_id', PJ.id).eq('path','pilotage/meta').maybeSingle(); return data ? {mark:data.data&&data.data.ts, by:data.updated_by} : null; }
  };
  const cur = ()=>store || supaStore;
  /* Gros fichiers (maquettes IFC / DWFX jusqu'à 100 Mo, documents jusqu'à 25 Mo) : découpés en morceaux dans la même table « media » (aucun changement de schéma), manifeste écrit en dernier,
     empreinte SHA-256 vérifiée à la lecture, envoi reprenable, copie locale hors connexion (IndexedDB). Les fichiers de 3 Mo et moins et l'ancien format (une ligne par fichier) sont inchangés. */
  const ancienBlobs = { upload:b=>cur().blobs.upload(b), fetch:id=>cur().blobs.fetch(id) };
  let grosP = null;
  function chargerGros(){ if(window.GrosFichiers) return Promise.resolve(); return new Promise((ok,ko)=>{ const el = document.createElement('script'); el.src = 'lib/gros-fichiers.js'; el.onload = ok; el.onerror = ()=>ko(new Error('Le module des gros fichiers n’a pas pu être chargé.')); document.head.appendChild(el); }); }
  function gros(){ if(grosP) return grosP; grosP = chargerGros().then(()=>{
    const G = window.GrosFichiers, cfg = (window.PILOTAGE_CONFIG && window.PILOTAGE_CONFIG.fonctions) || {};
    const B = G.brancher({ ancien:ancienBlobs, fournisseur:(store&&store.provider)||'supabase', creerMagasin:()=> cfg.stockageSeau ? G.magasinSeau(sb, PJ.id) : G.magasinTable(sb, PJ.id), local: window.indexedDB ? G.creerLocal(window.indexedDB, 'bina-gros-'+PJ.id) : null, ui:()=>window.pgProgresEnvoi||null, info:t=>{ try{ clipToast(t); }catch(e){} } });
    const sync = ()=>B.synchroniser().then(r=>{ if(r && r.envoyes){ try{ clipToast(r.envoyes+' fichier(s) gardé(s) sur l’appareil envoyé(s).'); }catch(e){} } }).catch(()=>{});
    window.addEventListener('online', sync); return B; }).catch(e=>{ grosP = null; throw e; });
    return grosP; }
  window.PILOTAGE_BLOBS = {
    upload: async (b, o)=>{ if(cur()!==supaStore || !b || b.size<=3*1024*1024) return ancienBlobs.upload(b); return (await gros()).upload(b, o); },
    fetch: async (id, o)=>{ if(/^m:/.test(String(id))) return (await gros()).fetch(id, o); return ancienBlobs.fetch(id); },
    gros: ()=>gros()
  };
  /* fichiers gardés sur l'appareil pendant une coupure : envoyés au retour de la connexion (le module n'est chargé que s'il y en a) */
  setTimeout(()=>{ try{ if(window.indexedDB && indexedDB.databases) indexedDB.databases().then(L=>{ if((L||[]).some(d=>d.name==='bina-gros-'+(PJ&&PJ.id))) gros().then(B=>B.synchroniser()).catch(()=>{}); }).catch(()=>{}); }catch(e){} }, 6000);
  const db = { doc(path){ return cur().db.doc(path); } };
  window.PILOTAGE_SUPA_STORE = supaStore;

  async function openStore(){
    const h = PJ.hebergement, P = (window.PILOTAGE_PROVIDERS||{})[h&&h.provider];
    if(!h) return;
    for(;;){
      try{
        if(!P || !P.available()) throw new Error('Le fournisseur « '+h.provider+' » n’est pas disponible dans cette version de l’application.');
        store = await P.open(h); window.PILOTAGE_HOST = store; window.PILOTAGE_HOST_CFG = h; return;
      }catch(e){
        await new Promise(res=>{ const d = screen('<div class="box"><h2>☁ Hébergement indisponible</h2><p>'+esc(e.message)+'</p><button id="pgRe">Réessayer</button>'+(PJ.role==='admin'?'<button class="l" id="pgBase">Revenir à la base de l’outil (admin)</button>':'')+'<button class="l" id="pgOut">Se déconnecter</button></div>');
          d.querySelector('#pgRe').onclick = ()=>res(); d.querySelector('#pgOut').onclick = async ()=>{ await sb.auth.signOut(); location.reload(); };
          const bb = d.querySelector('#pgBase'); if(bb) bb.onclick = async ()=>{ await sb.from('projets').update({hebergement:null}).eq('id', PJ.id); location.reload(); }; });
      }
    }
  }
  /* Changer d'hébergement : copie les données du projet vers le nouveau stockage (elles suivent), puis enregistre le choix. */
  window.PILOTAGE_SET_HOST = async function(newHosting, onProgress){
    const P = newHosting ? window.PILOTAGE_PROVIDERS[newHosting.provider] : null;
    const to = newHosting ? await P.open(newHosting) : supaStore, from = cur();
    const say = onProgress || (()=>{});
    const L = await from.list(); let n = 0, tot = L.docs.length + L.media.length;
    for(const path of L.docs){ const r = await from.db.doc(path).get(); if(r.exists) await to.db.doc(path).set(r.data()); say(++n, tot); }
    for(const id of L.media){ const r = await from.blobs.fetch(id); if(r.ok){ const b = await r.blob(); const nid = (await to.blobs.upload(b)).id; if(nid!==id) console.warn('identifiant d’image différent', id, nid); } say(++n, tot); }
    const {error} = await sb.from('projets').update({hebergement:newHosting||null}).eq('id', PJ.id); if(error) throw error;
    return true;
  };

  /* Collaboration : quand la version en ligne change, on demande à l'application de se mettre à jour EN DOUCEUR (sans recharger la page).
     L'application ignore l'écho de ses propres enregistrements, attend si une saisie est en cours et ne remplace l'écran que si le contenu a réellement changé. */
  async function appliquerDistant(ts){ try{ if(typeof window.pilotageDistant==='function') return !!(await window.pilotageDistant(ts)); }catch(e){} return false; }
  function startWatch(){
    /* veille : seulement dans l'onglet visible, jamais plus d'une lecture toutes les 8 s (un onglet en arrière-plan ne lit rien) */
    let t1 = 0, enCours = false;
    const check = async ()=>{
      if(document.visibilityState!=='visible' || Date.now()-t1<8000 || enCours) return; t1 = Date.now(); enCours = true;
      try{
        let ts, by;
        if(store){ const m = await store.mark(); if(!m) return; ts = m.mark; by = m.by; }
        else { const {data} = await sb.from('docs').select('data,updated_by').eq('projet_id', PJ.id).eq('path','pilotage/meta').maybeSingle(); if(!data) return; ts = data.data && data.data.ts; by = data.updated_by; }
        if(lastTs===null){ lastTs = ts; return; }
        if(ts && ts!==lastTs){ if(await appliquerDistant(ts)) lastTs = ts; }
      }catch(e){} finally { enCours = false; }
    };
    check(); setInterval(check, 30000); document.addEventListener('visibilitychange', ()=>{ if(document.visibilityState==='visible') setTimeout(check, 1500); });
    if(!store) sb.channel('pg-meta').on('postgres_changes', {event:'*', schema:'public', table:'docs', filter:'path=eq.pilotage/meta'}, check).subscribe();
  }


  /* ===== Menu « Données » : déconnexion pour tous, gestion des accès pour les administrateurs ===== */
  function addMenu(){
    const m = document.getElementById('dataMenu'); if(!m){ setTimeout(addMenu, 600); return; }
    if(m.querySelector('[data-pg]')) return;
    const mk = (txt, fn)=>{ const b = document.createElement('button'); b.type = 'button'; b.dataset.pg = '1'; b.textContent = txt; b.onclick = ()=>{ try{ dataMenuClose(); }catch(e){} fn(); }; m.appendChild(b); };
    if(PJ.role==='admin') mk('🔑 Gérer les accès', ()=>{ try{ showPage('projet'); }catch(e){} });
    if(PJ.global===true) mk('🤝 Accueillir un client', ()=>{ try{ window.pgAccueilOpen&&window.pgAccueilOpen(); }catch(e){} });
    mk('🚪 Se déconnecter ('+me.nom+')', ()=>window.pilotageLogout());
  }
  async function adm(body){
    const {data:{session}} = await sb.auth.getSession();
    const r = await fetch(cfg.url+'/functions/v1/admin-users', {method:'POST', headers:{'Content-Type':'application/json', apikey:cfg.anonKey, Authorization:'Bearer '+session.access_token}, body:JSON.stringify(body)});
    const j = await r.json().catch(()=>({})); if(!r.ok) throw new Error(j.error||('Erreur '+r.status)); return j;
  }
  window.PILOTAGE_ROLES = async body=>{ const {data:{session}} = await sb.auth.getSession(); const r = await fetch(cfg.url+'/functions/v1/roles', {method:'POST', headers:{'Content-Type':'application/json', apikey:cfg.anonKey, Authorization:'Bearer '+session.access_token}, body:JSON.stringify(body)}); const j = await r.json().catch(()=>({})); if(!r.ok) throw new Error(j.error||('Erreur '+r.status)); return j; };
  window.PILOTAGE_SENDMAIL = async body=>{ const {data:{session}} = await sb.auth.getSession(); const r = await fetch(cfg.url+'/functions/v1/mail', {method:'POST', headers:{'Content-Type':'application/json', apikey:cfg.anonKey, Authorization:'Bearer '+session.access_token}, body:JSON.stringify(body)}); const j = await r.json().catch(()=>({})); if(!r.ok) throw new Error(j.error||('Erreur '+r.status)); return j; };
  const esc = t=>String(t==null?'':t).replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const genPw = ()=>{ const c='abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let o=''; const a=new Uint32Array(10); crypto.getRandomValues(a); a.forEach(n=>o+=c[n%c.length]); return o; };
  window.PILOTAGE_SB = ()=> (ready = ready || ensure());
  window.pilotageLogout = async ()=>{ lsDel(SNAP); try{ await sb.auth.signOut(); }catch(e){} location.reload(); };
})();
