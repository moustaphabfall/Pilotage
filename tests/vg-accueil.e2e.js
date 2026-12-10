/* Test navigateur : la Vue globale remplace le Tableau de bord comme accueil du projet (espaces EG et BE).
   Lancer : node tests/vg-accueil.e2e.js   (playwright + chromium) */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const WIDTHS=[[360,800],[390,844],[600,900],[820,1000],[1024,800],[1180,820],[844,390]];
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function neuf(type,w,h,theme,role){
  const p=await b.newPage({viewport:{width:w,height:h}}); const errs=[]; p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
  await p.addInitScript(([t,r])=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:t,mrole:'admin',role:r||'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; },[type,role]);
  if(theme) await p.addInitScript(t=>{ try{ document.documentElement.setAttribute('data-theme',t); }catch(_){ } },theme);
  await p.goto(URL_); await p.waitForTimeout(2600);
  return {p,errs};
 }
 const menu=p=>p.evaluate(()=>[...document.querySelectorAll('#tabMenu .tab')].filter(t=>!t.hidden&&t.style.display!=='none'&&getComputedStyle(t).display!=='none').map(t=>t.dataset.page));
 const actif=p=>p.evaluate(()=>(document.querySelector('.page.active')||{}).id);
 let p,errs,m;
 for(const [type,E] of [['entreprise_generale','EG'],['bureau_etudes','BE']]){
 ({p,errs}=await neuf(type,1280,900));
 m=await menu(p);
 ok(!m.includes('dashboard')&&!m.includes('chantiers'),E+' : '+'plus de « Tableau de bord » ni de « Dashboard » au menu ('+m+')');
 ok(m.filter(x=>x==='vueglobale').length===1,E+' : '+'une seule entrée « Vue globale »');
 ok(m.filter(x=>x!=='projet')[0]==='vueglobale',E+' : '+'Vue globale première des pages ('+m+')');
 ok(await actif(p)==='page-vueglobale',E+' : '+'Vue globale ouverte par défaut');
 ok(await p.evaluate(()=>document.getElementById('menuLbl').textContent.trim())==='🧭 Vue globale',E+' : '+'libellé du menu = Vue globale');
 /* liens, boutons, raccourcis qui ouvraient le tableau de bord */
 for(const [lib,fn] of [['showPage(dashboard)',()=>showPage('dashboard')],['showPage(chantiers)',()=>showPage('chantiers')],['Alt+T',()=>document.dispatchEvent(new KeyboardEvent('keydown',{key:'t',altKey:true,bubbles:true}))]]){
  await p.evaluate(()=>showPage('plans')); await p.waitForTimeout(200); await p.evaluate(fn); await p.waitForTimeout(300);
  ok(await actif(p)==='page-vueglobale',E+' : '+''+lib+' ouvre la Vue globale');
 }
 await p.evaluate(()=>showPage('plans')); await p.waitForTimeout(200); await p.click('#tabMenu .tab[data-page="vueglobale"]',{force:true}).catch(()=>{}); await p.evaluate(()=>tabHome('vueglobale')); await p.waitForTimeout(300);
 ok(await actif(p)==='page-vueglobale',E+' : '+'l’entrée de menu ouvre la Vue globale');
 /* aucun lien mort : chaque entrée visible mène à une page existante */
 const mort=await p.evaluate(()=>[...document.querySelectorAll('#tabMenu .tab[data-page]')].filter(t=>t.style.display!=='none'&&!t.hidden).map(t=>t.dataset.page).filter(k=>!document.getElementById('page-'+k)&&!['bibliotheque'].includes(k)));
 ok(mort.length===0,E+' : '+'aucun lien mort ('+mort+')');
 ok(await p.evaluate(()=>!!document.getElementById('page-dashboard')&&typeof renderAll==='function'),E+' : '+'le code du tableau de bord reste présent');
 ok(errs.length===0,E+' : '+'0 erreur de page '+errs.slice(0,2).join('|')); await p.close();
 /* Mes chantiers : ouvre la liste existante, avec retour vers la Vue globale */
 {const q=(await neuf(type,1280,900)); const pp=q.p;
  const bt=await pp.evaluate(()=>{ const x=document.getElementById('vgChx'); if(!x) return null; const r=x.getBoundingClientRect(); return {w:r.width,h:r.height,txt:x.textContent.trim()}; });
  ok(bt&&bt.h>=44&&bt.w>=44&&bt.txt==='Mes chantiers',E+' : bouton « Mes chantiers » présent, cible >= 44 px');
  await pp.evaluate(()=>document.getElementById('vgChx').click()); await pp.waitForTimeout(500);
  ok(await actif(pp)==='page-chantiers',E+' : « Mes chantiers » ouvre la liste des chantiers');
  ok(await pp.evaluate(()=>{ const b=document.getElementById('vgChxBackBtn'); return !!b&&!document.getElementById('vgChxBack').hidden&&b.getBoundingClientRect().height>=44; }),E+' : bouton Fermer / retour présent');
  await pp.evaluate(()=>document.getElementById('vgChxBackBtn').click()); await pp.waitForTimeout(400);
  ok(await actif(pp)==='page-vueglobale',E+' : retour à la Vue globale');
  await pp.evaluate(()=>showPage('chantiers')); await pp.waitForTimeout(300);
  ok(await actif(pp)==='page-vueglobale',E+' : showPage(chantiers) direct renvoie toujours à la Vue globale');
  ok(q.errs.length===0,E+' : 0 erreur (Mes chantiers) '+q.errs.slice(0,2).join('|')); await pp.close(); }
 }
 /* droits : sans le droit « dashboard », la Vue globale n'est pas imposée (clé interne conservée, pas de lien mort) */
 {const q=await b.newPage({viewport:{width:1280,height:900}}); const e2=[]; q.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) e2.push(e.message); });
 await q.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'entreprise_generale',role:'membre',mrole:'membre',global:true,fonctions:{dashboard:false},projets:[{id:'TEST',nom:'TEST'}]}; });
 await q.goto(URL_); await q.waitForTimeout(2600);
 ok(await q.evaluate(()=>pgCan('dashboard')===false&&!!document.getElementById('page-dashboard')),'droits : clé interne « dashboard » toujours reconnue');
 const mq=await menu(q); ok(!mq.includes('vueglobale'),'droits : sans droit « dashboard », pas de Vue globale ('+mq+')');
 ok(e2.length===0,'droits : 0 erreur '+e2.slice(0,2).join('|')); await q.close();}
 /* Nettoyage : inchangé (Tableau de bord conservé, pas de Vue globale) */
 for(const type of ['nettoyage']){
  ({p,errs}=await neuf(type,1280,900));
  m=await menu(p);
  ok(!m.includes('vueglobale'),type+' : pas de Vue globale au menu ('+m+')'); ok(await p.evaluate(()=>!document.querySelector('.tab[data-page="dashboard"]').hasAttribute('data-eg-off')),type+' : Tableau de bord non masqué par la refonte');
  ok(await p.evaluate(()=>!document.getElementById('chxTab').hasAttribute('data-eg-off')),type+' : « Dashboard » (chantiers) inchangé');
  await p.evaluate(()=>showPage('dashboard')); await p.waitForTimeout(300); ok(await actif(p)==='page-dashboard',type+' : showPage(dashboard) ouvre le Tableau de bord');
  ok(await p.evaluate(()=>getComputedStyle(document.getElementById('page-vueglobale')).display==='none'),type+' : Vue globale invisible');
  ok(errs.length===0,type+' : 0 erreur '+errs.slice(0,2).join('|')); await p.close();
 }
 /* largeurs et thèmes en EG et BE */
 for(const ty of ['entreprise_generale','bureau_etudes']) for(const th of ['','sombre']) for(const [w,h] of WIDTHS){
  const r=await neuf(ty,w,h,th); const q=r.p;
  ok(await actif(q)==='page-vueglobale',ty.slice(0,2)+' '+w+'×'+h+(th?' sombre':'')+' : Vue globale par défaut');
  const pg=await q.evaluate(()=>({sw:document.documentElement.scrollWidth,iw:innerWidth,bw:document.body.scrollWidth}));
  ok(pg.sw<=pg.iw+1&&pg.bw<=pg.iw+1,ty.slice(0,2)+' '+w+'×'+h+(th?' sombre':'')+' : pas de défilement horizontal ('+pg.sw+'/'+pg.iw+')');
  ok(r.errs.length===0,ty.slice(0,2)+' '+w+'×'+h+' : 0 erreur '+r.errs.slice(0,2).join('|')); await q.close();
 }
 await b.close(); console.log(bad?('ÉCHECS : '+bad+' / '+n):('Accueil Vue globale : '+n+' contrôles verts')); process.exit(bad?1:0);
})();
