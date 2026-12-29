/* Test navigateur : la Vue globale suit toujours le type d'espace du workspace actif (BE ou EG).
   Bascule EG -> BE -> EG sans rechargement, workspace fourni après le rendu, rechargement ; largeurs 390 et 1280.
   Lancer : node tests/espace-vue-globale.e2e.js   (playwright + chromium) */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const SEED=()=>{
 const S=state;
 S.batiments=[{id:'B1',nom:'Bâtiment A'}]; S.niveaux=['RDC','R+1','R+2']; S.nivBat={'RDC':'B1','R+1':'B1','R+2':'B1'};
 S.missions=[{id:'M1',client:'Client Un',projet:'Projet Alpha',dateDebut:'2026-03-01'}]; S.projetsMission=[{id:'PJ1',nom:'Projet Alpha'}];
 S.tasks=[{id:'T1',quoi:'Poutre A',niveau:'RDC',quand:'2026-03-02',missionId:'M1',mbf:{projet:'Projet Alpha'},dependances:[],etat:'afaire'}];
};
const etat=p=>p.evaluate(()=>({
 lib:(document.querySelector('#vgEsp')||{}).textContent||'', esp:(document.querySelector('#vgRoot')||{dataset:{}}).dataset.esp||'',
 mis:!!document.querySelector('#vgMisBtn'), proj:!!document.querySelector('#vgProjBtn'),
 titre:(document.querySelector('#vgScopeT')||{}).textContent||'',
 h:(document.querySelector('#vgMisBtn')||document.querySelector('#vgProjBtn')||{getBoundingClientRect:()=>({height:99})}).getBoundingClientRect().height}));
const setPJ=(p,type)=>p.evaluate(t=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:t,mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST',type:t}]}; },type);
const attendre=ms=>new Promise(r=>setTimeout(r,ms));
function verifie(e,type,L){
 const be=type==='bureau_etudes';
 ok(be?/Espace BE/.test(e.lib)&&!/Espace EG/.test(e.lib):/Espace EG/.test(e.lib)&&!/Espace BE/.test(e.lib),L+'libellé de l’en-tête ('+e.lib+')');
 ok(e.esp===(be?'be':'eg'),L+'data-esp ('+e.esp+')');
 ok(be?(e.mis&&!e.proj&&/Client Un/.test(e.titre)&&!/Bâtiment A/.test(e.titre)):(e.proj&&!e.mis),L+'cadre Entrée ('+e.titre+')');
 ok(e.h>=44,L+'cible >= 44 px ('+e.h+')');
}
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 for(const w of [390,1280]){
  const L='['+w+'] ';
  const p=await b.newPage({viewport:{width:w,height:900}}); const errs=[]; p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
  await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'entreprise_generale',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; });
  await p.goto(URL_); await p.waitForTimeout(1800); await p.evaluate(SEED);
  await p.evaluate(()=>showPage('vueglobale')); await p.waitForTimeout(400);
  verifie(await etat(p),'entreprise_generale',L+'EG au départ : ');
  /* bascule EG -> BE sans rechargement ni nouveau showPage */
  await setPJ(p,'bureau_etudes'); await p.waitForTimeout(900);
  verifie(await etat(p),'bureau_etudes',L+'EG -> BE : ');
  /* BE -> EG */
  await setPJ(p,'entreprise_generale'); await p.waitForTimeout(900);
  verifie(await etat(p),'entreprise_generale',L+'BE -> EG : ');
  /* autre workspace du même type : réglages propres à chaque workspace */
  await p.evaluate(()=>{ window.PILOTAGE_PROJET={id:'AUTRE',nom:'AUTRE',type:'bureau_etudes',global:true,projets:[{id:'AUTRE',nom:'AUTRE',type:'bureau_etudes'}]}; }); await p.waitForTimeout(900);
  verifie(await etat(p),'bureau_etudes',L+'autre workspace BE : ');
  ok(await p.evaluate(()=>{ try{ return !document.querySelector('#vgRoot .vgDlg'); }catch(_){ return true; } }),L+'pas de fenêtre résiduelle');
  /* sortie puis retour sur la Vue globale */
  await p.evaluate(()=>{ showPage('dashboard'); showPage('vueglobale'); }); await p.waitForTimeout(300);
  verifie(await etat(p),'bureau_etudes',L+'retour sur la page : ');
  ok(errs.length===0,L+'aucune erreur de page : '+errs.join('|')); await p.close();
  /* workspace fourni APRÈS le premier rendu (chargement tardif) */
  const q=await b.newPage({viewport:{width:w,height:900}}); const e2=[]; q.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) e2.push(e.message); });
  await q.goto(URL_); await q.waitForTimeout(800); await q.evaluate(SEED);
  await q.evaluate(()=>showPage('vueglobale')); await q.waitForTimeout(300);
  await setPJ(q,'bureau_etudes'); await q.waitForTimeout(900);
  verifie(await etat(q),'bureau_etudes',L+'type connu après le rendu : ');
  /* rechargement : le workspace BE est fourni au chargement */
  await q.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'bureau_etudes',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST',type:'bureau_etudes'}]}; });
  await q.reload(); await q.waitForTimeout(1800); await q.evaluate(SEED); await q.evaluate(()=>showPage('vueglobale')); await q.waitForTimeout(400);
  verifie(await etat(q),'bureau_etudes',L+'rechargement BE : ');
  ok(e2.length===0,L+'aucune erreur (chargement tardif) : '+e2.join('|')); await q.close();
 }
 await b.close();
 console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
