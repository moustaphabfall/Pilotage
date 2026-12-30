/* Phase 1 · S12 : interface seule, marquée INCOMPLÈTE. Critère phase 1 : compte lecteur : 0 bouton, rôle contrôlé côté client ; actions refusées et journalisées localement.
   Le contrôle réel (appel direct refusé par le serveur) n'est PAS couvert ici : il dépend de S14 et S57.
   Lancer : node tests/phase1-s12-droits.e2e.js */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0,bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']}); const p=await b.newPage(); await p.route(/^https?:/,r=>r.abort()); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 await p.goto(URL_); await p.waitForTimeout(2200);
 const fenetre=()=>p.evaluate(()=>{ const d=document.getElementById('dtWin'); if(d) d.remove(); window.openDataWinTest&&0; const b=document.querySelector('#pvData,[data-f=exp]'); return null; });
 /* ouvre la fenêtre Données : bouton de la barre latérale */
 const ouvrir=async()=>{ await p.evaluate(()=>window.pgOuvrirFenetreDonnees()); await p.waitForTimeout(200);
  return p.evaluate(()=>{ const d=document.getElementById('dtWin'); return d?{boutons:[...d.querySelectorAll('button')].map(x=>x.dataset.f),texte:d.textContent}:null; }); };
 const cas=[['lecteur',{id:'P1',nom:'x',role:'lecteur'},true],['membre (non admin)',{id:'P1',nom:'x',role:'membre',mrole:'membre'},false],['administrateur',{id:'P1',nom:'x',role:'admin',mrole:'admin'},false]];
 for(const [nom,proj,ro] of cas){
  await p.evaluate(([pj,ro])=>{ window.PILOTAGE_PROJET=pj; window.PILOTAGE_RO=ro||undefined; window.PILOTAGE_USER={id:'u-'+pj.role,nom:'U'}; window.__al=[]; window.miniAlert=m=>window.__al.push(String(m)); localStorage.removeItem('pilotage_journal_donnees'); },[proj,ro]);
  const f=await ouvrir(); ok(!!f,nom+' : fenêtre Données ouverte '); if(!f) continue;
  if(nom==='lecteur'){ ok(f.boutons.length===0,'S12 lecteur : 0 bouton ('+JSON.stringify(f.boutons)+')'); }
  if(nom.startsWith('membre')){ ok(JSON.stringify(f.boutons)==='["exp"]','S12 membre : Exporter (reporting) seulement, ni dossier, ni chargement, ni versions ('+JSON.stringify(f.boutons)+')'); }
  if(nom==='administrateur'){ ok(f.boutons.includes('exp')&&f.boutons.includes('dir')&&f.boutons.includes('imp')&&f.boutons.includes('ver'),'S12 admin : 4 boutons'); ok(/incomplet, pas une vraie protection/.test(f.texte),'S12 : marqué INCOMPLET dans l’interface'); }
  /* appels directs depuis l'application (contrôle d'interface) */
  const r=await p.evaluate(async()=>{ let blob=0; window.saveFile=()=>{ blob++; }; const a=exportData(); await saveToFolder(); const t=await pgImportTexte('{}','x.json'); const J=JSON.parse(localStorage.getItem('pilotage_journal_donnees')||'[]'); return {blob:blob,a:a,t:t,j:J.map(x=>x.action),al:window.__al.length}; });
  if(nom==='administrateur'){ ok(r.blob===1&&r.a&&r.j.includes('export-complet'),'S12 admin : export réalisé et journalisé ('+r.j+')'); }
  else { ok(r.blob===0&&r.a===null&&r.t===false,'S12 '+nom+' : export et rechargement refusés ('+JSON.stringify(r)+')'); ok(r.j.filter(x=>x.startsWith('refus:')).length>=3,'S12 '+nom+' : refus journalisés ('+r.j+')'); }
 }
 ok(await p.evaluate(()=>window.PG_S12&&window.PG_S12.complet===false&&window.PG_S12.niveau==='interface'),'S12 : statut « interface, incomplet » exposé (PG_S12)');
 ok(errs.length===0,'aucune erreur de page '+errs.slice(0,2)); await b.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
