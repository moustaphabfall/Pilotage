/* Test navigateur : barre du bas (profil, annuler/rétablir, notifications, évaluation) : place réservée, aucun chevauchement, cibles >= 44 px, à toutes les largeurs.
   Lancer : node tests/barre-bas.e2e.js */
const {chromium}=require('playwright'); const F=require('./_faux-serveur.js'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
(async()=>{ const b=await chromium.launch({args:['--no-sandbox']}); const s=await F.serveur(); const cl=await F.ouvrirClient(b,F.creerBase({}),s.url,'A'); const p=cl.page;
 await p.waitForSelector('#evDock',{timeout:30000});
 /* hors sujet ici : l'alerte « stockage durable » (fenêtre modale, affichée après connexion si le navigateur refuse) est fermée avant les mesures de clic */
 await p.waitForTimeout(8000); const alerte=await p.evaluate(()=>{ const o=document.getElementById('miniPromptOverlay'); if(!o||getComputedStyle(o).display==='none') return ''; const t=document.getElementById('miniPromptMsg').textContent; miniPromptSubmit(); return t; }); console.log('fenêtre fermée avant mesures : '+(alerte||'aucune'));
 for(const [w,h] of [[360,740],[390,844],[600,900],[820,1100],[1024,768],[1180,820],[844,390]]){
  await p.setViewportSize({width:w,height:h}); await p.waitForTimeout(700); const tg=w+'x'+h;
  const v=await p.evaluate(()=>{ const bar=parseFloat(getComputedStyle(document.body).paddingBottom); const els=[...document.querySelectorAll('#pgFabBtn,#urFloat button,#evDock button')].map(e=>e.getBoundingClientRect());
    let ov=0; for(let i=0;i<els.length;i++) for(let j=i+1;j<els.length;j++){ const a=els[i],c=els[j]; if(a.left<c.right-1&&c.left<a.right-1&&a.top<c.bottom-1&&c.top<a.bottom-1) ov++; }
    return {bar, ov, petit:els.filter(r=>r.width<44||r.height<44).length, dehors:els.filter(r=>r.top<innerHeight-bar||r.bottom>innerHeight+1||r.right>innerWidth+1).length, sw:document.documentElement.scrollWidth<=innerWidth}; });
  ok(v.bar>=72,tg+' : place réservée en bas ('+v.bar+')'); ok(v.ov===0,tg+' : aucun chevauchement'); ok(v.petit===0,tg+' : cibles >= 44 px'); ok(v.dehors===0,tg+' : boutons dans la barre'); ok(v.sw,tg+' : pas de défilement horizontal');
  for(const sel of ['#pgFabBtn','#evBtn']) ok(await p.evaluate(sel=>{ const e=document.querySelector(sel), r=e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)); },sel),tg+' : '+sel+' cliquable');
 }
 ok(!cl.m.erreurs.length,'aucune erreur : '+cl.m.erreurs.join(' | '));
 console.log(n+' tests, '+bad+' échec(s)'); await b.close(); s.srv.close(); process.exit(bad?1:0); })();
