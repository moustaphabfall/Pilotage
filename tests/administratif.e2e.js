/* Test navigateur : rubrique « Administratif » (ex-Organigramme) : libellés, rétro-compatibilité des anciens documents, détection par nom/type, répertoire replié.
   Lancer : node tests/administratif.e2e.js */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 for(const [w,h] of [[360,800],[390,844],[600,900],[820,1000],[1024,800],[1180,800],[844,390]]){
  const p=await b.newPage({viewport:{width:w,height:h}}); const errs=[]; p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
  await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'entreprise_generale',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; });
  await p.goto(URL_); await p.waitForTimeout(1500);
  await p.evaluate(()=>{ state.interlocuteurs=[{id:'I1',nom:'Awa Diop',fonction:'Conducteur',entreprise:'SOCOM',tel:'0600000000',email:'a@b.fr'}];
   state.ged=(state.ged||[]).concat([{id:'G1',nom:'ancien',type:'Organigramme',corps:''},{id:'G2',nom:'CCAP lot 1',type:'Autre',corps:''},{id:'G3',nom:'ordre',type:'Ordre de service',corps:''},{id:'G4',nom:'CCTP gros oeuvre',type:'CCTP',corps:''},{id:'G5',nom:'PGC',type:'PGC',corps:''},{id:'G6',nom:'annuaire',type:'Répertoire',corps:''}]); persist&&persist(); showPage('vueglobale'); });
  await p.waitForTimeout(500);
  const ent=await p.evaluate(()=>document.querySelector('#vgFam [data-e="org"]').textContent);
  ok(/Administratif/.test(ent)&&!/Organigramme du projet/.test(ent),w+' : libellé Administratif');
  await p.click('#vgFam [data-e="org"]'); await p.waitForTimeout(300);
  const info=await p.evaluate(()=>({h:document.querySelector('#vgBody h3').textContent, open:document.querySelectorAll('#vgBody .vgFold.open').length, folds:[...document.querySelectorAll('#vgBody .vgFold .vgFoldH b')].map(x=>x.textContent), pieces:(document.querySelector('#vgBody [data-fold="org-pc"]')||{textContent:''}).textContent, tout:/Tout déplier/.test(document.querySelector('#vgBody').textContent)&&/Tout replier/.test(document.querySelector('#vgBody').textContent), tel:document.querySelector('#vgBody').textContent.indexOf('0600000000')>=0, sw:document.documentElement.scrollWidth<=innerWidth+1}));
  ok(info.h==='Administratif',w+' : titre '+info.h);
  ok(info.open===0,w+' : tout replié');
  ok(info.folds.includes('Répertoire')&&info.folds.some(x=>/Organigramme du projet/.test(x))&&info.folds.includes('Gestion des lots'),w+' : plis '+info.folds);
  ok(info.tout,w+' : Tout déplier / Tout replier');
  ok(/ancien/.test(info.pieces)&&/CCAP lot 1/.test(info.pieces)&&/ordre/.test(info.pieces)&&/annuaire/.test(info.pieces),w+' : anciens documents + nouveaux types + détection par nom');
  ok(!/CCTP gros oeuvre|PGC/.test(info.pieces),w+' : autres rubriques non touchées');
  ok(info.sw,w+' : pas de défilement horizontal');
  await p.click('[data-foldall="1"]'); await p.waitForTimeout(200);
  ok(await p.evaluate(()=>document.querySelector('#vgBody').textContent.indexOf('0600000000')>=0&&document.querySelector('#vgBody').textContent.includes('a@b.fr')),w+' : répertoire (tél, mail) lisible');
  ok(await p.evaluate(()=>[...document.querySelectorAll('#vgBody [data-foldall],#vgBody .vgFoldH')].every(x=>x.getBoundingClientRect().height>=43.5)),w+' : cibles ≥ 44 px');
  ok(errs.length===0,w+' : 0 erreur '+errs.join('|')); await p.close();
 }
 await b.close(); console.log(bad?('ÉCHECS : '+bad+' / '+n):('Administratif : '+n+' contrôles verts')); process.exit(bad?1:0);
})();
