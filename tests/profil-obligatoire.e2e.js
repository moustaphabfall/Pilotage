/* Profil obligatoire à la première connexion (étape 0 du .pro) : prénom, nom, e-mail et nom de la société.
   Un compte sans société voit l'écran « Mon profil » et ne peut rien faire d'autre ; une fois rempli, il entre,
   la société apparaît dans la carte de profil et « Modifier mon profil » permet de la changer.
   Lancer : node tests/profil-obligatoire.e2e.js   (playwright et chromium requis) */
const {chromium}=require('playwright'); const S=require('./_faux-serveur.js');
let n=0, bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } else console.log('ok : '+m); };
const att=ms=>new Promise(r=>setTimeout(r,ms));
async function jusque(f,ms){ const t0=Date.now(); while(Date.now()-t0<ms){ try{ if(await f()) return true; }catch(e){} await att(250); } return false; }
(async()=>{
 const {srv,url}=await S.serveur(); const b=await chromium.launch({args:['--no-sandbox']});
 const base=S.creerBase(); base.users.C={id:'uc',nom:'Awa',profilVide:true};
 /* 1. compte sans profil complet */
 const C=await S.ouvrirClient(b,base,url,'C'); const p=C.page;
 ok(await jusque(()=>p.evaluate(()=>!!document.querySelector('#pgAuth input[name="societe"]')),20000),'écran « Mon profil » affiché à la connexion');
 ok(await p.evaluate(()=>!document.getElementById('tabMenu')||!document.getElementById('pgFab')),'rien d’autre n’est accessible tant que le profil est incomplet');
 ok(await p.evaluate(()=>document.querySelector('#pgAuth input[name="email"]').value==='uc@test.local'),'l’adresse e-mail du compte est reprise');
 await p.fill('#pgAuth input[name="prenom"]','Awa'); await p.fill('#pgAuth input[name="nom"]',''); await p.fill('#pgAuth input[name="societe"]','');
 await p.click('#pgAuth button[type=submit]');
 ok(await jusque(()=>p.evaluate(()=>/votre nom/.test(document.querySelector('#pgAuth .e').textContent)),3000),'champ manquant : message clair, on reste sur l’écran');
 await p.fill('#pgAuth input[name="nom"]','Diallo'); await p.fill('#pgAuth input[name="societe"]','Bâtir Sahel');
 await p.click('#pgAuth button[type=submit]');
 ok(await jusque(()=>p.evaluate(()=>window.PILOTAGE_USER&&window.PILOTAGE_USER.societe==='Bâtir Sahel'),20000),'profil enregistré : la société est connue de l’application');
 ok(await p.evaluate(()=>(window.__majProfil||[]).some(o=>o.data&&o.data.societe==='Bâtir Sahel'&&o.data.prenom==='Awa'&&o.data.nom_famille==='Diallo')),'enregistré dans le compte (prénom, nom, société)');
 ok(await jusque(()=>p.evaluate(()=>!!document.getElementById('pgFabBtn')),20000),'l’application s’ouvre après le profil');
 /* 2. carte de profil : société + modifier */
 await p.click('#pgFabBtn');
 ok(await jusque(()=>p.evaluate(()=>/Bâtir Sahel/.test((document.querySelector('#sbProfView')||{}).textContent||'')),5000),'la société apparaît dans la carte de profil');
 ok(await p.evaluate(()=>!!document.getElementById('pvEdit')),'bouton « Modifier mon profil » présent');
 await p.click('#pvEdit');
 ok(await jusque(()=>p.evaluate(()=>document.querySelector('#pgAuth input[name="societe"]')&&document.querySelector('#pgAuth input[name="societe"]').value==='Bâtir Sahel'),5000),'la fenêtre de modification reprend les valeurs');
 await p.fill('#pgAuth input[name="societe"]','Bâtir Sahel SARL'); await p.click('#pgAuth button[type=submit]');
 ok(await jusque(()=>p.evaluate(()=>!document.getElementById('pgAuth')&&window.PILOTAGE_USER.societe==='Bâtir Sahel SARL'),5000),'modification enregistrée, la fenêtre se ferme');
 ok(!C.m.erreurs.length,'aucune erreur de page '+C.m.erreurs.slice(0,2).join('|'));
 await C.ctx.close();
 /* 3. compte déjà complet : aucun écran */
 const A=await S.ouvrirClient(b,base,url,'A');
 ok(await jusque(()=>A.page.evaluate(()=>!!document.getElementById('pgFabBtn')),20000),'compte complet : entre directement');
 ok(await A.page.evaluate(()=>!document.querySelector('#pgAuth input[name="societe"]')),'compte complet : pas d’écran de profil');
 await A.ctx.close(); await b.close(); srv.close();
 console.log((n-bad)+'/'+n+' vérifications réussies'); process.exit(bad?1:0);
})().catch(e=>{ console.error(e); process.exit(1); });
