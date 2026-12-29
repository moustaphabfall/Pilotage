/* Test navigateur : bouton « Fermer » de la page de confidentialité (ouverte depuis l'accueil dans un nouvel onglet).
   Vérifie : bouton en haut et en bas, zone >= 44 px, aucun défilement horizontal à 360/390/820/1180 px et 844 x 390, l'onglet s'ferme,
   et si la fermeture est refusée, retour à l'accueil. Aucun réseau. Lancer : node tests/confidentialite-fermer.e2e.js */
const {chromium}=require('playwright'); const path=require('path');
const ROOT=path.join(__dirname,'..'); const URL_='file://'+path.join(ROOT,'confidentialite.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 for(const [w,h] of [[360,780],[390,844],[820,1100],[1180,820],[844,390]]){
  const c=await b.newContext({viewport:{width:w,height:h}}); const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.route('**/*',r=>/^(file|data|blob):/.test(r.request().url())?r.continue():r.abort());
  await p.goto(URL_);
  const r=await p.evaluate(()=>({n:document.querySelectorAll('.fermer').length, t:[...document.querySelectorAll('.fermer')].map(e=>{ const r=e.getBoundingClientRect(); return [Math.round(r.width),Math.round(r.height),e.textContent.trim()]; }), sw:document.documentElement.scrollWidth, cw:document.documentElement.clientWidth}));
  ok(r.n===2&&r.t.every(x=>x[2]==='Fermer'),w+'x'+h+' : deux boutons « Fermer » (haut et bas)'); ok(r.t.every(x=>x[0]>=44&&x[1]>=44),w+'x'+h+' : zones >= 44 px '+JSON.stringify(r.t)); ok(r.sw<=r.cw,w+'x'+h+' : pas de défilement horizontal');
  /* le bouton du haut reste visible après défilement */
  await p.evaluate(()=>window.scrollTo(0,document.body.scrollHeight)); await p.waitForTimeout(100);
  ok(await p.evaluate(()=>{ const r=document.querySelector('.barre .fermer').getBoundingClientRect(); return r.top>=0&&r.bottom<=innerHeight; }),w+'x'+h+' : bouton du haut toujours visible en bas de page');
  ok(errs.length===0,w+'x'+h+' : aucune erreur de page');
  await c.close(); }
 /* ouverte par un script : le bouton ferme l'onglet */
 { const c=await b.newContext(); const p0=await c.newPage(); await p0.goto(URL_); const [pop]=await Promise.all([c.waitForEvent('page'),p0.evaluate(u=>{ window.open(u); },URL_)]); await pop.waitForLoadState();
   const [ferme]=await Promise.all([pop.waitForEvent('close',{timeout:3000}).then(()=>true,()=>false),pop.click('.barre .fermer')]); ok(ferme&&pop.isClosed(),'le bouton ferme l\'onglet'); await c.close(); }
 /* fermeture refusée (onglet principal) : retour à l'accueil */
 { const c=await b.newContext(); const p=await c.newPage(); await p.route('**/*',r=>/^(file|data|blob):/.test(r.request().url())?r.continue():r.abort()); await p.addInitScript(()=>{ window.close=function(){}; }); await p.goto(URL_); await p.click('.pied .fermer'); await p.waitForTimeout(900); ok(/index\.html/.test(p.url()),'fermeture refusée : retour à l\'accueil ('+p.url().slice(-30)+')'); await c.close(); }
 await b.close(); console.log(n+' tests, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
