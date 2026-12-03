/* Test navigateur : la mention « TEST » n'apparaît plus (titre de la page, en-tête, étiquette flottante) ; le bouton « Évaluation » et la cloche restent.
   Lancer : node tests/sans-mot-test.e2e.js */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 for(const w of [1920,390]){
  const ctx=await b.newContext({viewport:{width:w,height:w>800?900:844}}); const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto(URL_); await p.waitForTimeout(1500); await p.evaluate(()=>{ window.PILOTAGE_PROJET={id:'P1',nom:'Projet',type:'chantier',mrole:'admin',global:true,projets:[{id:'P1',nom:'Projet'}]}; window.PILOTAGE_ESSAI={fin:'2026-12-31'}; });
  await p.waitForTimeout(3500);
  ok(!/TEST/i.test(await p.title()),w+' : le titre de la page ne contient plus « TEST » ('+await p.title()+')');
  const r=await p.evaluate(()=>{ const d=document.getElementById('evDock'); return {dock:!!d,txt:d?d.innerText:'',ev:!!document.getElementById('evBtn'),cloche:!!document.getElementById('evAdm'),t:document.querySelectorAll('.ev-t').length}; });
  ok(r.dock&&r.ev,w+' : le bouton « Évaluation » reste'); ok(r.cloche,w+' : la cloche (demandes et retours) reste');
  ok(r.t===0&&!/\bTEST\b/.test(r.txt),w+' : plus d’étiquette « TEST » ni de date d’essai dans l’en-tête ('+JSON.stringify(r.txt)+')');
  ok(!/\bTEST\b/.test(await p.evaluate(()=>document.body.innerText.split('\n').slice(0,40).join(' '))),w+' : le mot « TEST » n’apparaît pas dans le haut de la page');
  ok(errs.length===0,w+' : aucune erreur de page '+errs.join('|')); await ctx.close();
 }
 await b.close(); console.log(n+' tests, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
