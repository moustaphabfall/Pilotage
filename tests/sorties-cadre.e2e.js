/* Test navigateur du cadre « Sorties » de la Vue globale (espaces EG et BE) :
   une seule liste « Format » + « Modèle » à droite ; message d'état vide juste au-dessus du fil IA ;
   fil IA sans cadre ni fond (style calculé) ; plus de grille de boutons, d'aperçu gris, de bloc de résumé ni de gros bouton Exporter ;
   le Format choisi détermine l'export ; clair/sombre, 360 → 1180 et 844×390.
   Lancer : node tests/sorties-cadre.e2e.js   (playwright + chromium) */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const WIDTHS=[[360,800],[390,844],[600,900],[820,1000],[1024,800],[1180,820],[844,390]];
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function neuf(type,w,h,theme){
  const p=await b.newPage({viewport:{width:w,height:h}}); const errs=[]; p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
  await p.addInitScript(t=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:t,mrole:'admin',role:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; },type);
  await p.route('**/functions/v1/fiche-ia',async r=>{ const H={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'POST,OPTIONS'}; if(r.request().method()==='OPTIONS'){ await r.fulfill({status:204,headers:H}); return; }
   await r.fulfill({status:200,headers:Object.assign({'content-type':'application/json'},H),body:JSON.stringify({data:{type_reponse:'texte',texte:'Il y a 3 tâches : 1 faite, 1 en cours.',points:['Fondations en cours'],donnees_manquantes:[],images_lues:false}})}); });
  if(theme) await p.addInitScript(t=>{ try{ document.documentElement.setAttribute('data-theme',t); }catch(_){ } },theme);
  await p.goto(URL_); await p.waitForTimeout(2200);
  await p.evaluate(()=>showPage('vueglobale')); await p.waitForTimeout(400);
  await p.evaluate(()=>{ window.__vgIaDelai=0; });
  await p.evaluate(()=>{ const b=document.querySelector('#vgActRes [data-foldall="1"]'); if(b) b.click(); }); await p.waitForTimeout(150);
  return {p,errs};
 }
 const geo=p=>p.evaluate(()=>{
  const r=s=>{ const e=document.querySelector(s); return e?e.getBoundingClientRect():null; };
  const pane=document.querySelector('#vgRoot .vgPane[aria-label="Actions"]');
  const cs=(s,k)=>getComputedStyle(document.querySelector(s))[k];
  const tr=c=>c==='rgba(0, 0, 0, 0)'||c==='transparent';
  const f=r('#vgFmt'), m=r('#vgMod'), e=r('#vgResBox'), v=r('#vgView');
  return {
   fmtOpts:[...document.querySelectorAll('#vgFmt option')].map(o=>o.value+(o.disabled?'!':'')).join(),
   modDroite:!!f&&!!m&&m.left>f.right-1&&Math.abs(m.top-f.top)<4,
   unSeulSelect:!!document.querySelector('#vgFmt')&&!!document.querySelector('#vgMod'),
   ancien:!!pane.querySelector('#vgFmts,.vgFmts,.vgPaperGris')||[...pane.querySelectorAll('button')].some(b=>/^(MAQ|W|X|PDF)\b/.test(b.textContent.trim())),
   msgAuDessus:!!e&&!!v&&e.bottom<=v.top+1&&e.top>=m.bottom-1,
   filSansCadre:['borderTopWidth','borderBottomWidth','borderLeftWidth','borderRightWidth'].every(k=>parseFloat(cs('#vgView',k))===0)&&tr(cs('#vgView','backgroundColor'))&&parseFloat(cs('#vgView','paddingLeft'))===0,
   msgSansCadre:!document.querySelector('#vgResBox .vgEmpty')||(parseFloat(cs('#vgResBox .vgEmpty','borderTopWidth'))===0&&tr(cs('#vgResBox .vgEmpty','backgroundColor'))),
   sx:document.documentElement.scrollWidth>window.innerWidth+1,
   petit:[...pane.querySelectorAll('button,select')].filter(x=>!x.hidden&&!x.closest('[hidden]')&&x.getBoundingClientRect().height>0&&x.getBoundingClientRect().height<43.5).map(x=>x.id||x.textContent),
   hors:[f,m,e,v].some(x=>x&&(x.right>pane.getBoundingClientRect().right+1||x.left<pane.getBoundingClientRect().left-1)),
   haut:Math.round(pane.getBoundingClientRect().height)};
 });
 for(const [type,E] of [['entreprise_generale','EG'],['bureau_etudes','BE']]){
  for(const theme of ['','dark']){
   const tag=E+(theme?' sombre':' clair');
   let {p,errs}=await neuf(type,1280,900,theme);
   let g=await geo(p);
   ok(g.fmtOpts==='maq,w,x,pdf,ar!',tag+' : une liste Format (Maquette, Word, Excel, PDF) + Arabe désactivé ('+g.fmtOpts+')');
   ok(await p.evaluate(()=>/Arabe/.test(document.querySelector('#vgFmt option[value="ar"]').textContent)&&/Bientôt disponible/.test(document.querySelector('#vgFmt option[value="ar"]').textContent)),tag+' : Arabe = « Bientôt disponible »');
   ok(g.modDroite&&g.unSeulSelect,tag+' : le Modèle est à droite du Format, sur la même ligne');
   ok(!g.ancien,tag+' : plus de grille de boutons MAQ / W / X / PDF');
   ok(await p.evaluate(()=>/Aucune demande en cours\. Décrivez une action dans Actions, puis Envoyer\./.test(document.querySelector('#vgResBox').textContent)&&!/Le résultat apparaîtra ici/.test(document.querySelector('#vgRoot').textContent)),tag+' : message vide présent, ancien texte d’aperçu supprimé');
   ok(g.msgAuDessus,tag+' : le message est sous la ligne Format/Modèle et au-dessus du fil IA');
   ok(g.msgSansCadre,tag+' : message sans cadre pointillé');
   ok(g.filSansCadre,tag+' : fil IA sans bordure, sans remplissage (style calculé)');
   ok(await p.evaluate(()=>document.querySelector('#vgExp').hidden),tag+' : pas d’export sans réponse');
   /* une réponse de l'IA */
   await p.click('#vgActBtn'); await p.click('.vgPop button[data-i="1"]'); await p.click('#vgFam .vgEnt[data-e="pla"]'); await p.fill('#vgDesc','Combien de tâches ?'); await p.keyboard.press('Enter');
   await p.waitForSelector('#vgView .vgRp, #vgView .vgPaper',{timeout:8000}); await p.waitForTimeout(150);
   g=await geo(p);
   ok(g.filSansCadre,tag+' : réponse affichée, fil toujours sans cadre ni fond');
   ok(await p.evaluate(()=>{ const pp=document.querySelector('#vgView .vgPaper'); if(!pp) return true; const c=getComputedStyle(pp); return parseFloat(c.borderTopWidth)===0&&(c.backgroundColor==='rgba(0, 0, 0, 0)'); }),tag+' : le document de la réponse est sans cadre ni fond');
   ok(await p.evaluate(()=>!document.querySelector('#vgResBox .vgRes')||!/Pièces jointes|Périmètre|Domaine|Valider met à jour/.test(document.querySelector('#vgResBox').textContent)),tag+' : plus de bloc de résumé (type, domaine, périmètre, pièces)');
   ok(await p.evaluate(()=>!document.querySelector('#vgValid').hidden&&!document.querySelector('#vgRej').hidden&&/Il y a 3 tâches/.test(document.querySelector('#vgView').textContent)),tag+' : réponse + Valider / Modifier dessous');
   ok(await p.evaluate(()=>{ const v=document.querySelector('#vgView').getBoundingClientRect(), b=document.querySelector('#vgBar').getBoundingClientRect(); return b.top>=v.bottom-1; }),tag+' : Valider / Modifier sous le fil');
   ok(await p.evaluate(()=>{ const x=document.querySelector('#vgExp'); return !x.hidden&&x.getBoundingClientRect().height>=44&&getComputedStyle(x).backgroundColor==='rgba(0, 0, 0, 0)'; }),tag+' : un seul bouton d’export discret (sans fond)');
   /* le Format détermine l'export */
   await p.selectOption('#vgFmt','w'); ok(await p.evaluate(()=>/Word/.test(document.querySelector('#vgExp').textContent)),tag+' : Word choisi, l’export le dit');
   let [d]=await Promise.all([p.waitForEvent('download',{timeout:8000}),p.click('#vgExp')]); ok(/\.doc$/.test(d.suggestedFilename()),tag+' : export Word (.doc)');
   await p.selectOption('#vgFmt','x'); [d]=await Promise.all([p.waitForEvent('download',{timeout:8000}),p.click('#vgExp')]); ok(/\.csv$/.test(d.suggestedFilename()),tag+' : export Excel (.csv)');
   ok(g.filSansCadre&&(await geo(p)).filSansCadre,tag+' : fil sans cadre après changement de format');
   ok(errs.length===0,tag+' : 0 erreur de page : '+errs.slice(0,2).join(' | '));
   await p.close();
  }
 }
 /* largeurs : cadre stable, rien ne déborde, touch >= 44 px */
 for(const [type,E] of [['entreprise_generale','EG'],['bureau_etudes','BE']]){
  const {p,errs}=await neuf(type,1280,900,'');
  for(const [w,h] of WIDTHS){
   await p.setViewportSize({width:w,height:h}); await p.waitForTimeout(250);
   const g0=await geo(p);
   ok(!g0.sx,E+' '+w+' : pas de défilement horizontal');
   ok(g0.petit.length===0,E+' '+w+' : cibles ≥ 44 px ('+g0.petit.join('|')+')');
   ok(!g0.hors,E+' '+w+' : Format/Modèle/fil dans le cadre');
   ok(g0.modDroite,E+' '+w+' : Modèle à droite du Format');
   await p.selectOption('#vgFmt','pdf'); await p.waitForTimeout(80);
   const g1=await geo(p); ok(g1.haut===g0.haut,E+' '+w+' : cadre stable au changement de format ('+g0.haut+' → '+g1.haut+')');
   await p.selectOption('#vgFmt','maq');
  }
  ok(errs.length===0,E+' : 0 erreur de page (largeurs)'); await p.close();
 }
 await b.close();
 console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
