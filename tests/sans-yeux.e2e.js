/* Test navigateur : plus aucun petit œil, seulement des flèches de dépliage (aria-expanded, clic sur le titre, mémoire, signal d'erreur) ; « Vue générale » replie/déplie tout dans une note et un plan.
   Lancer : node tests/sans-yeux.e2e.js */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const NOEYE=()=>{ const all=[...document.querySelectorAll('body *')]; const cls=all.filter(e=>typeof e.className==='string'&&/eye/i.test(e.className)).length; const lab=all.filter(e=>/^(Masquer|Afficher) la section|Hide the section|Show the section/.test(e.getAttribute('aria-label')||'')).length; const pth=[...document.querySelectorAll('svg path')].filter(x=>/^M2 12s|^M1 12s|^M3 10c2/.test(x.getAttribute('d')||'')).length; return {cls,lab,pth}; };
const DOC=(k)=>'<div class="'+k+'"><div class="pjBeamRoot"><div class="pcPanel"><h5>Données</h5><p>texte données</p><h5>Résultats</h5><p>texte résultats</p><details class="pcEls"><summary>Paramètres avancés</summary><p>coef</p></details></div></div>'
 +'<div class="ncDoc"><div class="ncSec"><h4>Hypothèses</h4><p>h1</p></div><div class="ncSec"><h4>Vérifications</h4><p>v1</p></div><div class="ncSec"><h4>Plan de ferraillage</h4><p>p1</p></div></div></div>';
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 for(const [w,h] of [[1100,800],[390,800]]){
  const p=await b.newPage({viewport:{width:w,height:h}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); const tg=w+' px';
  await p.goto(URL_); await p.waitForTimeout(1300);
  await p.evaluate(()=>{ window.PILOTAGE_PROJET={id:'P1',nom:'R',role:'admin',type:'entreprise_generale',global:true,projets:[{id:'P1',nom:'R',type:'entreprise_generale'}]}; window.PILOTAGE_RESUMES={liste:async()=>[],doc:async()=>null}; });
  await p.waitForTimeout(2500);
  /* pages de l'application */
  for(const pg of ['chantiers','travaux','planif','plans','refac','rapports']){ await p.evaluate(x=>{ try{ showPage(x); }catch(e){} },pg); await p.waitForTimeout(500); const r=await p.evaluate(NOEYE); ok(r.cls===0&&r.lab===0&&r.pth===0,tg+' : page '+pg+' sans œil '+JSON.stringify(r)); }
  /* fiche / note / plan */
  await p.evaluate(h=>{ openModal(h); },DOC('x')); await p.waitForTimeout(900);
  let r=await p.evaluate(NOEYE); ok(r.cls===0&&r.lab===0&&r.pth===0,tg+' : fiche, note et plan sans œil '+JSON.stringify(r));
  const arws=await p.evaluate(()=>document.querySelectorAll('#modalBody .dimArw').length); ok(arws>=4,tg+' : des flèches existent ('+arws+')');
  ok(await p.evaluate(()=>[...document.querySelectorAll('#modalBody .dimArw')].every(b=>b.getAttribute('aria-expanded')===b.getAttribute('aria-pressed')&&b.getBoundingClientRect().width>=44&&b.getBoundingClientRect().height>=44)),tg+' : flèches ≥ 44 px avec aria-expanded');
  ok(await p.evaluate(()=>{ const s=document.querySelector('#modalBody details.pcEls>summary'); return !s.querySelector('button')&&s.getAttribute('aria-expanded')==='false'; }),tg+' : Paramètres avancés : flèche native seule');
  /* flèche et titre */
  const sec=await p.evaluate(()=>{ const h=document.querySelector('#modalBody .ncSec>h4'); const body=h.nextElementSibling; return {h:body.hidden}; });
  await p.click('#modalBody .ncSec>h4>.dimArw'); await p.waitForTimeout(200);
  const a1=await p.evaluate(()=>{ const h=document.querySelector('#modalBody .ncSec>h4'); return {hid:h.nextElementSibling.hidden,exp:h.querySelector('.dimArw').getAttribute('aria-expanded')}; });
  ok(a1.hid!==sec.h&&a1.exp===(a1.hid?'false':'true'),tg+' : la flèche replie/déplie '+JSON.stringify([sec,a1]));
  await p.click('#modalBody .ncSec>h4',{position:{x:w<500?200:300,y:10}}); await p.waitForTimeout(200);
  const a2=await p.evaluate(()=>document.querySelector('#modalBody .ncSec>h4').nextElementSibling.hidden); ok(a2===sec.h,tg+' : un clic sur le titre fait pareil');
  /* Vue générale */
  ok(await p.evaluate(()=>!!document.querySelector('#modalBody .fvB')),tg+' : bouton Vue générale présent');
  await p.click('#modalBody .fvB'); await p.waitForTimeout(700);
  let st=await p.evaluate(()=>({a:[...document.querySelectorAll('#modalBody .ncDoc .dimArw')].map(b=>b.getAttribute('aria-expanded')),d:[...document.querySelectorAll('#modalBody details.pcEls')].map(d=>d.open)}));
  const first=st.a.every(x=>x===st.a[0]); ok(first&&st.a.length>=3,tg+' : Vue générale agit sur toutes les flèches de la note '+JSON.stringify(st));
  await p.click('#modalBody .fvB'); await p.waitForTimeout(700);
  const st2=await p.evaluate(()=>[...document.querySelectorAll('#modalBody .ncDoc .dimArw')].map(b=>b.getAttribute('aria-expanded')));
  ok(st2.every(x=>x!==st.a[0]),tg+' : Vue générale inverse l’état '+JSON.stringify([st.a,st2]));
  /* erreur : flèche rouge, bloc jamais caché */
  await p.evaluate(()=>{ const h=document.querySelector('#modalBody .pcPanel>h5'); const body=h.nextElementSibling; const e=document.createElement('input'); e.setAttribute('aria-invalid','true'); body.appendChild(e); window.dimFoldBlock&&0; const a=h.querySelector('.dimArw'); if(a) a.click(); });
  await p.waitForTimeout(200);
  ok(await p.evaluate(()=>{ const h=document.querySelector('#modalBody .pcPanel>h5'); return !h.nextElementSibling.hidden; }),tg+' : un bloc en erreur ne reste pas caché');
  ok(errs.length===0,tg+' : aucune erreur de page '+errs.join('|'));
  await p.close();
 }
 await b.close(); console.log(n+' tests, '+bad+' echec(s)'); process.exit(bad?1:0);
})();
