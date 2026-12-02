/* Test navigateur : plus de fenêtre « Quel type d'ouvrage ? » ; le type d'ouvrage se choisit dans la fiche du document (champ compact avec recherche).
   Lancer : node tests/type-ouvrage-depot.e2e.js   (nécessite playwright et chromium) ; CAPT=dossier pour les captures */
const {chromium}=require('playwright'); const path=require('path'); const fs=require('fs');
const URL_='file://'+path.join(__dirname,'..','index.html'); const CAPT=process.env.CAPT||''; let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 for(const w of [1920,820,390]){
  const ctx=await b.newContext({viewport:{width:w,height:w>800?1040:844},hasTouch:w<900,isMobile:w<900}); const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto(URL_); await p.waitForTimeout(1300);
  await p.evaluate(()=>{ state.projet={nom:'Résidence A'}; state.documents=[{id:'DP1',nom:'Plan poutre P1 R+1',docType:'',niveau:'R+1',discipline:'Gros œuvre',etat:'aemettre',indice:'0'}]; try{ persist(); }catch(_){ } });
  /* 1. ouvrir un nouveau document de Gros œuvre : aucune grille intermédiaire */
  await p.evaluate(()=>window.pjOpenDoc('DP1')); await p.waitForTimeout(500);
  ok(await p.evaluate(()=>!document.getElementById('dwWin')),w+' : aucune fenêtre intermédiaire « Quel type d’ouvrage ? »');
  ok(await p.evaluate(()=>!!document.querySelector('#modalBody #pjTsIn')),w+' : champ « Type d’ouvrage » dans la fiche');
  ok(await p.evaluate(()=>/Poutres/.test((document.querySelector('#modalBody .pjTsH')||{}).textContent||'')),w+' : type proposé d’après le nom du document');
  /* 2. liste : 17 types et plus, icônes sans cadre, non développés grisés */
  await p.click('#pjTsIn'); await p.waitForTimeout(150);
  const L=await p.evaluate(()=>{ const li=[...document.querySelectorAll('#pjTsL li')]; return {n:li.length,off:li.filter(x=>x.classList.contains('off')).length,offTxt:li.filter(x=>x.classList.contains('off')).every(x=>/Bientôt disponible/.test(x.textContent)),ic:li.filter(x=>x.querySelector('.pjTsI svg')).length,cadre:li.some(x=>{ const i=x.querySelector('.pjTsI'); const c=getComputedStyle(i); return parseFloat(c.borderTopWidth)>0||c.backgroundColor!=='rgba(0, 0, 0, 0)'; }),vis:document.getElementById('pjTsL').hidden===false}; });
  ok(L.n>=17&&L.vis,w+' : liste des types ouverte ('+L.n+')'); ok(L.ic>=10,w+' : icônes dessinées ('+L.ic+')'); ok(!L.cadre,w+' : icônes sans cadre ni fond'); ok(L.offTxt,w+' : non développés : « Bientôt disponible »');
  if(CAPT) await p.screenshot({path:CAPT+'/TYPE-'+w+'-liste.png'});
  /* 3. recherche */
  await p.fill('#pjTsIn','dalle'); await p.waitForTimeout(100);
  ok(await p.evaluate(()=>[...document.querySelectorAll('#pjTsL li')].filter(x=>!x.hidden).length)>=1,w+' : la recherche filtre la liste');
  /* 4. choix : le type, l'ouvrage et le métier restent cohérents */
  await p.fill('#pjTsIn','poutre'); await p.keyboard.press('Enter'); await p.waitForTimeout(500);
  const r=await p.evaluate(()=>{ const d=state.documents[0]; const t=window.L_typesStructure().find(x=>x.id===d.typeStructureId); return {t:t&&t.nom,dt:d.docType,disc:d.discipline,nom:d.nom}; });
  ok(/Poutres/.test(r.t||'')&&r.dt===r.t&&r.disc==='Gros œuvre'&&r.nom==='Plan poutre P1 R+1',w+' : type enregistré, métier conservé, nom du document conservé '+JSON.stringify(r));
  if(CAPT) await p.screenshot({path:CAPT+'/TYPE-'+w+'-fiche.png'});
  /* 5. non développé : refusé */
  await p.evaluate(()=>window.pjOpenDoc('DP1')); await p.waitForTimeout(300); await p.click('#pjTsIn');
  const off=await p.evaluate(()=>{ const li=document.querySelector('#pjTsL li.off'); return li?li.dataset.ts:null; });
  if(off){ await p.evaluate(id=>document.querySelector('#pjTsL li[data-ts="'+id+'"]').click(),off); await p.waitForTimeout(150); ok(await p.evaluate(()=>/Poutres/.test(window.L_typesStructure().find(x=>x.id===state.documents[0].typeStructureId).nom)),w+' : un type « Bientôt disponible » ne se choisit pas'); }
  ok(errs.length===0,w+' : aucune erreur de page '+errs.join('|')); await ctx.close();
 }
 /* 6. l'illustration du type reste visible sur fond sombre (cause des cadres vides) */
 { const p=await b.newPage({viewport:{width:1100,height:800}}); await p.goto(URL_); await p.waitForTimeout(1300);
  const c=await p.evaluate(()=>{ const T=window.L_typesStructure()[0]; const h=window.tsIconHtml(T); const d=document.createElement('div'); d.id='dwWin'; d.innerHTML='<div class="pa-card"><span class="pa-ic">'+h+'</span></div>'; document.body.appendChild(d); const g=d.querySelector('svg g'); return g?getComputedStyle(g).stroke:''; });
  ok(c&&c!=='rgb(22, 35, 43)','les traits de l’illustration ne sont pas de la couleur sombre du texte ('+c+')'); await p.close(); }
 await b.close(); console.log(n+' tests, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
