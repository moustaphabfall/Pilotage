/* Test navigateur du cadre « Actions » (v610) : plus de boutons de domaine ni de sélecteur « Choisir une entrée » ;
   les éléments traités se choisissent dans l'Entrée ou la Sortie (dossier ou document précis).
   Couvre : départ vide ; clic simple / Maj (plage) / Ctrl-Cmd (ajout) / « Sélection multiple » ; puces avec ✕ et « Tout désélectionner » ;
   fond jaune doux des éléments choisis ; envoi sans sélection ou sans description ; éléments traités = périmètre et contexte envoyés à l'IA ;
   question « Dans quel dossier ranger ce document ? » obligatoire à l'export, bouton grisé jusqu'à confirmation ; type de document enregistré ;
   EG et BE, largeurs 360 → 1180 et 844×390.
   Lancer : node tests/actions-selection.e2e.js   (playwright + chromium) */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const WIDTHS=[[360,800],[390,844],[600,900],[820,1000],[1024,800],[1180,820],[844,390]];
/* documents EXISTANTS (Dossier projet) : deux en Sécurité, un en Pièces techniques */
const SEED=()=>{
 const S=state; S.ged=(S.ged||[]).concat([
  {id:'G-S1',corps:'Gros œuvre',type:'PPSPS',nom:'PPSPS lot GO',indice:'A',date:'2026-03-12',niveau:''},
  {id:'G-S2',corps:'Gros œuvre',type:'PGC',nom:'PGC chantier',indice:'B',date:'2026-03-20',niveau:''},
  {id:'G-S3',corps:'Gros œuvre',type:'PIC',nom:'PIC installation',indice:'A',date:'2026-04-02',niveau:''}]);
 S.documents=(S.documents||[]).concat([{id:'D-T1',nom:'CCTP gros œuvre',docType:'CCTP',discipline:'Gros œuvre',indice:'A',date:'2026-02-10',fichier:'cctp.pdf',niveau:'',etat:'aemettre'}]);
 /* un document de travail déjà produit dans la Sortie (Sécurité) */
 S.ged.push({id:'G-W1',corps:'',type:'Sécurité',nom:'Note de travail 1',indice:'0',date:'2026-05-01',dossier:'travail',rub:'sec',projetNom:'TEST',produit:'vous',formatExport:'PDF',ts:1});
 S.ged.push({id:'G-W2',corps:'',type:'Sécurité',nom:'Note de travail 2',indice:'0',date:'2026-05-02',dossier:'travail',rub:'sec',projetNom:'TEST',produit:'vous',formatExport:'Word',ts:2});
 try{ persist(); }catch(e){}
};
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function neuf(type,w,h){
  const p=await b.newPage({viewport:{width:w,height:h}}); const errs=[], reqs=[]; p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
  await p.addInitScript(t=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:t,mrole:'admin',role:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; try{ localStorage.setItem('pj_mode','"etude"'); }catch(e){} },type);
  await p.route('**/functions/v1/fiche-ia',async r=>{ const H={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'POST,OPTIONS'}; if(r.request().method()==='OPTIONS'){ await r.fulfill({status:204,headers:H}); return; }
   let body={}; try{ body=JSON.parse(r.request().postData()||'{}'); }catch(_){ } reqs.push(body);
   await r.fulfill({status:200,headers:Object.assign({'content-type':'application/json'},H),body:JSON.stringify({data:{type_reponse:'texte',texte:'Il y a 3 documents lus.',points:['Point 1'],donnees_manquantes:[],images_lues:false}})}); });
  await p.goto(URL_); await p.waitForTimeout(1800); await p.evaluate(SEED);
  await p.evaluate(()=>showPage('vueglobale')); await p.waitForTimeout(400);
  await p.evaluate(()=>{ window.__vgIaDelai=0; });
  return {p,errs,reqs};
 }
 const chips=p=>p.evaluate(()=>[...document.querySelectorAll('#vgDosChips .vgChip > span')].map(x=>x.textContent));
 const ENT=k=>'#vgFam .vgEnt[data-e="'+k+'"]';
 for(const [type,E] of [['entreprise_generale','EG'],['bureau_etudes','BE']]){
  const {p,errs,reqs}=await neuf(type,1280,900);
  /* --- départ : plus de boutons de domaine ni de sélecteur d'entrée ; sélection vide --- */
  ok(await p.evaluate(()=>!document.querySelector('#vgDom')&&!document.querySelector('#vgEnt2')&&!/Choisir une entrée/.test(document.querySelector('#vgRoot .vgPane[aria-label="Actions"]').textContent)),E+' : plus de boutons Sécurité/Planning/Budget/Technique ni de « Choisir une entrée »');
  ok(await p.evaluate(()=>!/^(Sécurité|Planning|Budget|Technique)$/.test([...document.querySelectorAll('#vgRoot .vgPane[aria-label="Actions"] button')].map(x=>x.textContent.trim()).find(t=>/^(Sécurité|Planning|Budget|Technique)$/.test(t))||'')),E+' : aucun bouton de domaine dans Actions');
  ok((await chips(p)).length===0,E+' : départ : sélection vide');
  ok(await p.evaluate(()=>!document.querySelector('[data-sel="1"]')&&document.querySelector('#vgDosClear').hidden&&/Choisissez au moins un élément/.test(document.querySelector('#vgDosHint').textContent)),E+' : aucun dossier présélectionné, aide claire');
  ok(await p.evaluate(()=>{ const m=document.querySelector('#vgDosMulti'); return !!m&&/Sélection multiple/.test(m.textContent)&&m.getBoundingClientRect().height>=43.5&&m.getAttribute('aria-pressed')==='false'; }),E+' : bouton « Sélection multiple » (≥ 44 px)');
  /* --- envoi sans sélection : message clair, aucun appel IA --- */
  await p.fill('#vgDesc','Combien de documents ?'); await p.keyboard.press('Enter'); await p.waitForTimeout(250);
  ok(await p.evaluate(()=>/Choisissez au moins un élément/.test(document.querySelector('#vgDone').textContent)),E+' : envoi sans sélection : « Choisissez au moins un élément… »');
  ok(reqs.length===0,E+' : aucun appel IA sans sélection');
  /* --- sélection simple, remplacement --- */
  await p.fill('#vgDesc','');
  await p.click(ENT('sec')); ok(JSON.stringify(await chips(p))===JSON.stringify(['Entrée · Sécurité']),E+' : un clic = « Entrée · Sécurité » : '+JSON.stringify(await chips(p)));
  ok(await p.evaluate(s=>document.querySelector(s).getAttribute('data-sel')==='1'&&getComputedStyle(document.querySelector(s)).backgroundColor!=='rgba(0, 0, 0, 0)',ENT('sec')),E+' : dossier choisi : fond jaune doux');
  /* envoi avec sélection mais sans description ni fichier */
  await p.click('#vgLaunch'); await p.waitForTimeout(200);
  ok(await p.evaluate(()=>/Décrivez l’action ou joignez un fichier/.test(document.querySelector('#vgDone').textContent))&&reqs.length===0,E+' : il faut aussi une description ou un fichier joint');
  await p.click(ENT('pla')); ok(JSON.stringify(await chips(p))===JSON.stringify(['Entrée · Planning']),E+' : un second clic remplace la sélection');
  /* Ctrl = ajout, retrait par second Ctrl-clic */
  await p.click(ENT('bud'),{modifiers:['Control']}); ok(JSON.stringify(await chips(p))===JSON.stringify(['Entrée · Planning','Entrée · Budget']),E+' : Ctrl-clic ajoute');
  await p.click(ENT('bud'),{modifiers:['Control']}); ok(JSON.stringify(await chips(p))===JSON.stringify(['Entrée · Planning']),E+' : Ctrl-clic sur un élément choisi le retire');
  await p.click(ENT('pla'),{modifiers:['Meta']}); ok((await chips(p)).length===0,E+' : Cmd-clic aussi (retire)');
  /* Maj = plage */
  await p.click(ENT('sec')); await p.click(ENT('bud'),{modifiers:['Shift']});
  ok(JSON.stringify(await chips(p))===JSON.stringify(['Entrée · Sécurité','Entrée · Planning','Entrée · Pièces techniques','Entrée · Budget']),E+' : Maj-clic = plage Sécurité → Budget : '+JSON.stringify(await chips(p)));
  /* Sélection multiple (toucher) */
  await p.click('#vgDosClear'); ok((await chips(p)).length===0&&await p.evaluate(()=>document.querySelector('#vgDosClear').hidden),E+' : « Tout désélectionner » vide la sélection et se cache');
  await p.click('#vgDosMulti'); ok(await p.evaluate(()=>document.querySelector('#vgDosMulti').getAttribute('aria-pressed')==='true'),E+' : Sélection multiple activée');
  await p.click(ENT('sec')); await p.click(ENT('tec')); ok(JSON.stringify(await chips(p))===JSON.stringify(['Entrée · Sécurité','Entrée · Pièces techniques']),E+' : en mode multiple, un clic ajoute');
  await p.click('#vgDosMulti'); await p.click(ENT('org')); ok(JSON.stringify(await chips(p))===JSON.stringify(['Entrée · Administratif']),E+' : mode multiple coupé : clic simple');
  /* ✕ retire une puce */
  await p.click(ENT('tec'),{modifiers:['Control']}); ok((await chips(p)).length===2,E+' : deux puces');
  await p.click('#vgDosChips .vgChip:first-child button'); ok(JSON.stringify(await chips(p))===JSON.stringify(['Entrée · Pièces techniques']),E+' : ✕ retire la puce');
  ok(await p.evaluate(()=>{ const x=document.querySelector('#vgDosChips .vgChip button'); const c=getComputedStyle(x); return x.getBoundingClientRect().height>=43.5&&x.getBoundingClientRect().width>=43.5&&parseFloat(c.borderTopWidth)===0&&c.backgroundColor==='rgba(0, 0, 0, 0)'; }),E+' : ✕ ≥ 44 px, sans cadre ni fond');
  ok(await p.evaluate(()=>document.querySelector('#vgFam .vgEnt[data-e="sec"]').getAttribute('data-sel')==='0'&&document.querySelector('#vgFam .vgEnt[data-e="tec"]').getAttribute('data-sel')==='1'),E+' : le fond jaune suit la sélection');
  /* --- un document précis dans un dossier de l'Entrée --- */
  await p.click(ENT('sec')); await p.waitForSelector('#vgBody tbody tr[data-id]');
  const rows=await p.evaluate(()=>[...document.querySelectorAll('#vgBody tbody tr[data-id]')].map(r=>r.dataset.id+'|'+r.querySelector('td').textContent.trim()));
  ok(rows.length>=3,E+' : la liste du dossier Sécurité affiche ses documents ('+rows.length+')');
  const r0=rows[0].split('|');
  await p.click('#vgBody tbody tr[data-id="'+r0[0]+'"]');
  ok(JSON.stringify(await chips(p))===JSON.stringify(['Entrée · Sécurité › '+r0[1]]),E+' : un fichier = « Entrée · Sécurité › nom » : '+JSON.stringify(await chips(p)));
  ok(await p.evaluate(id=>document.querySelector('#vgBody tbody tr[data-id="'+id+'"]').getAttribute('data-sel')==='1'&&getComputedStyle(document.querySelector('#vgBody tbody tr[data-id="'+id+'"]')).backgroundColor!=='rgba(0, 0, 0, 0)',r0[0]),E+' : ligne choisie : fond jaune doux');
  const r2=rows[2].split('|');
  await p.click('#vgBody tbody tr[data-id="'+r2[0]+'"]',{modifiers:['Shift']});
  ok((await chips(p)).length===3,E+' : Maj-clic sur une ligne = plage de fichiers ('+(await chips(p)).length+')');
  await p.click('#vgBody tbody tr[data-id="'+r2[0]+'"]',{modifiers:['Control']}); ok((await chips(p)).length===2,E+' : Ctrl-clic retire un fichier');
  /* --- la Sortie : rubrique (Choisir) et document --- */
  await p.click('#vgDosClear');
  const sb='#vgSorL [data-sor="sec"] .vgSelB';
  ok(await p.evaluate(s=>{ const x=document.querySelector(s); return !!x&&x.getBoundingClientRect().height>=43.5&&/Choisir/.test(x.textContent); },sb),E+' : un bouton « Choisir » par rubrique de la Sortie (≥ 44 px)');
  ok(await p.evaluate(()=>[...document.querySelectorAll('#vgSorL .vgFold')].every(x=>x.querySelector('.vgFoldH').getAttribute('aria-expanded')==='false')),E+' : la Sortie reste repliée par défaut');
  await p.click(sb); ok(JSON.stringify(await chips(p))===JSON.stringify(['Sortie · Sécurité']),E+' : dossier de la Sortie : « Sortie · Sécurité »');
  ok(await p.evaluate(()=>{ const s=document.querySelector('#vgSorL [data-sor="sec"]'); return s.getAttribute('data-sel')==='1'&&/Choisi/.test(s.querySelector('.vgSelB').textContent)&&getComputedStyle(s.querySelector('.vgFoldH')).backgroundColor!=='rgba(0, 0, 0, 0)'; }),E+' : rubrique de la Sortie choisie : fond jaune doux');
  await p.click('#vgSorL [data-sor="sec"] .vgFoldH'); await p.waitForTimeout(80);
  ok(JSON.stringify(await chips(p))===JSON.stringify(['Sortie · Sécurité']),E+' : déplier la rubrique ne change pas la sélection');
  await p.click('#vgSorL .vgSd[data-sid="G-W1"] .vgSfm'); ok(JSON.stringify(await chips(p))===JSON.stringify(['Sortie · Sécurité › Note de travail 1']),E+' : un document de la Sortie : « Sortie · Sécurité › nom » : '+JSON.stringify(await chips(p)));
  await p.click('#vgSorL .vgSd[data-sid="G-W2"] .vgSfm',{modifiers:['Shift']}); ok((await chips(p)).length===2,E+' : Maj-clic = plage de documents de la Sortie');
  ok(await p.evaluate(()=>document.querySelector('#vgSorL .vgSd[data-sid="G-W2"]').getAttribute('data-sel')==='1'),E+' : ligne de la Sortie choisie');
  /* un clic sur « Ouvrir » ne change pas la sélection */
  await p.click('#vgDosClear');
  /* Entrée + Sortie mêlées */
  await p.click(ENT('sec')); await p.click('#vgSorL .vgSd[data-sid="G-W1"] .vgSfm',{modifiers:['Control']});
  ok((await chips(p)).join('|')==='Entrée · Sécurité|Sortie · Sécurité › Note de travail 1',E+' : Entrée et Sortie mêlées : '+(await chips(p)).join('|'));
  /* --- envoi : le périmètre et le contexte ne portent que sur les éléments choisis --- */
  await p.click('#vgDosClear'); await p.click(ENT('sec')); await p.waitForSelector('#vgBody tbody tr[data-id="G-S2"]'); await p.click('#vgBody tbody tr[data-id="G-S2"]');
  await p.fill('#vgDesc','Résume ce document'); await p.keyboard.press('Enter');
  await p.waitForSelector('#vgView .vgRp, #vgView .vgPaper',{timeout:8000}); await p.waitForTimeout(200);
  ok(reqs.length===1,E+' : un seul appel IA ('+reqs.length+')');
  const B=reqs[0]||{}, C=B.contexte||{};
  ok(B.mode==='action'&&B.action==='rapport',E+' : mode « action » inchangé');
  ok(/PGC chantier/.test(B.entree||'')&&!/PPSPS lot GO/.test(B.entree||''),E+' : « entree » = le fichier choisi seulement : '+B.entree);
  ok(JSON.stringify((B.perimetre&&B.perimetre.elements)||[])===JSON.stringify([{dossier:'Entrée',rubrique:'Sécurité',document:'PGC chantier'}]),E+' : perimetre.elements : '+JSON.stringify(B.perimetre&&B.perimetre.elements));
  ok(JSON.stringify(B.domaines)===JSON.stringify(['Sécurité']),E+' : domaines déduits de la sélection : '+JSON.stringify(B.domaines));
  ok((C.ged||[]).length===1&&C.ged[0].id==='G-S2'&&(C.documents||[]).length===0&&(C.finDocs||[]).length===0,E+' : contexte = le seul fichier choisi (ged '+(C.ged||[]).map(x=>x.id)+', documents '+(C.documents||[]).length+')');
  ok((C.limites||[]).some(l=>/limité aux éléments choisis/.test(l)),E+' : le contexte annonce le périmètre limité');
  ok(await p.evaluate(()=>/Éléments traités/.test(document.querySelector('#vgResBox').textContent)&&/Entrée · Sécurité › PGC chantier/.test(document.querySelector('#vgResBox').textContent)),E+' : le bandeau cite « Éléments traités : Entrée · Sécurité › PGC chantier »');
  ok(await p.evaluate(()=>/Éléments traités/.test(document.querySelector('#vgView').textContent)&&/PGC chantier/.test(document.querySelector('#vgView').textContent)),E+' : la réponse cite « Éléments traités »');
  /* dossier entier = tous ses documents ; Entrée + Sortie */
  await p.click('#vgRej'); await p.click('#vgDosClear'); await p.click(ENT('sec')); await p.click('#vgSorL .vgSd[data-sid="G-W1"] .vgSfm',{modifiers:['Control']});
  await p.fill('#vgDesc','Fais le point'); await p.keyboard.press('Enter'); await p.waitForFunction(()=>true); await p.waitForTimeout(500);
  await p.waitForSelector('#vgValid:not([hidden])',{timeout:8000});
  const B2=reqs[1]||{}, C2=B2.contexte||{}, ids=[...(C2.ged||[]),...(C2.documents||[])].map(x=>x.id).sort().join();
  ok(ids==='G-S1,G-S2,G-S3,G-W1'.split(',').sort().join(),E+' : dossier Sécurité = ses 3 documents + le document de la Sortie choisi : '+ids);
  ok(!(C2.ged||[]).some(x=>x.id==='D-T1')&&!(C2.documents||[]).some(x=>x.id==='D-T1'),E+' : un document d’un autre dossier n’est pas envoyé');
  ok(/Entrée · Sécurité/.test(B2.entree||'')&&/Sortie · Sécurité › Note de travail 1/.test(B2.entree||''),E+' : « entree » liste les deux éléments');
  /* --- Valider → question obligatoire du dossier de destination --- */
  ok(await p.evaluate(()=>document.querySelector('#vgExpBox').hidden),E+' : pas d’export avant Valider');
  await p.click('#vgValid'); await p.waitForTimeout(200);
  const ex=await p.evaluate(()=>{ const bx=document.querySelector('#vgExpBox'), go=document.querySelector('#vgExpGo'), r=document.querySelector('#vgExpRub'); return {vis:!bx.hidden,q:/Dans quel dossier ranger ce document \?/.test(bx.textContent),val:r.value,opts:[...r.options].map(o=>o.value+':'+o.textContent).join('|'),fmt:[...document.querySelectorAll('#vgExpFmt option')].map(o=>o.value+(o.disabled?'!':'')).join(),dis:go.disabled,conf:!!document.querySelector('#vgExpConf'),rec:document.querySelector('#vgExpRec').textContent}; });
  ok(ex.vis&&ex.q,E+' : après Valider : « Dans quel dossier ranger ce document ? »');
  ok(ex.opts==='org:Administratif|mai:Maquette|sec:Sécurité|pla:Planning|tec:Pièces techniques|bud:Budget',E+' : types de dossiers : '+ex.opts);
  ok(ex.val==='sec',E+' : proposition préremplie = dossier du premier élément choisi ('+ex.val+')');
  ok(ex.dis,E+' : « Exporter » grisé tant que le dossier n’est pas confirmé');
  ok(ex.fmt==='PDF,Word,Excel,ar!',E+' : formats PDF / Word / Excel, pas de Maquette, arabe grisé : '+ex.fmt);
  ok(/Document de travail/.test(ex.rec)&&/Projet : TEST/.test(ex.rec)&&/Type de document : Sécurité/.test(ex.rec),E+' : récapitulatif Dossier / Projet / Type : '+ex.rec);
  if(E==='BE') ok(/Mission/.test(ex.rec),'BE : la mission est indiquée');
  ok(await p.evaluate(()=>[...document.querySelectorAll('#vgExpBox select option[value="ar"]')].every(o=>o.disabled&&/Bientôt disponible/.test(o.textContent))),E+' : arabe = Bientôt disponible');
  await p.click('#vgExpGo',{force:true,timeout:1500}).catch(()=>{}); await p.waitForTimeout(200);
  ok(await p.evaluate(()=>(state.ged||[]).filter(g=>g.dossier==='travail').length===2),E+' : le bouton grisé n’exporte rien');
  await p.selectOption('#vgExpFmt','Word'); await p.selectOption('#vgExpRub','bud');
  ok(await p.evaluate(()=>!document.querySelector('#vgExpGo').disabled),E+' : changer le dossier active « Exporter »');
  ok(await p.evaluate(()=>/Type de document : Budget/.test(document.querySelector('#vgExpRec').textContent)),E+' : le type de document suit le dossier choisi');
  await p.click('#vgExpGo');
  await p.waitForFunction(()=>(state.ged||[]).filter(g=>g.dossier==='travail').length===3,null,{timeout:12000}); await p.waitForTimeout(200);
  const g=await p.evaluate(()=>(state.ged||[]).filter(g=>g.dossier==='travail'&&g.origine==='actions').map(g=>({rub:g.rub,type:g.type,fmt:g.formatExport,projet:g.projetNom,miss:g.missionNom||'',fichier:!!(g.fichier&&(g.fichier.data||g.fichier.id)),dossier:g.dossier})));
  ok(g.length===1&&g[0].rub==='bud'&&g[0].type==='Budget'&&g[0].fmt==='Word'&&g[0].projet==='TEST'&&g[0].fichier,E+' : type de document = dossier choisi (Budget), Document de travail, projet : '+JSON.stringify(g));
  ok(await p.evaluate(()=>+document.querySelector('#vgSorL [data-sor="bud"] .vgN').textContent===1&&/Type : Budget/.test(document.querySelector('#vgSMsg').textContent)),E+' : le document est dans la rubrique Budget de la Sortie (et la bibliothèque)');
  /* confirmation sans changement : « Confirmer le dossier proposé » */
  await p.click('#vgDosClear'); await p.click(ENT('tec')); await p.fill('#vgDesc','Encore un'); await p.keyboard.press('Enter'); await p.waitForSelector('#vgValid:not([hidden])',{timeout:8000}); await p.click('#vgValid'); await p.waitForTimeout(150);
  ok(await p.evaluate(()=>document.querySelector('#vgExpRub').value==='tec'&&document.querySelector('#vgExpGo').disabled),E+' : proposition = Pièces techniques, bouton grisé');
  await p.click('#vgExpConf'); ok(await p.evaluate(()=>!document.querySelector('#vgExpGo').disabled&&/Pièces techniques/.test(document.querySelector('#vgExpMsg').textContent)),E+' : « Confirmer le dossier proposé » active l’export');
  await p.selectOption('#vgExpFmt','PDF'); await p.click('#vgExpGo');
  await p.waitForFunction(()=>(state.ged||[]).filter(g=>g.dossier==='travail').length===4,null,{timeout:12000});
  ok(await p.evaluate(()=>(state.ged||[]).some(g=>g.dossier==='travail'&&g.rub==='tec'&&g.formatExport==='PDF'&&g.type==='Pièces techniques')),E+' : export PDF rangé dans Pièces techniques');
  /* la sélection n'est pas gardée : rechargement = départ vide */
  await p.reload(); await p.waitForTimeout(1800); await p.evaluate(()=>showPage('vueglobale')); await p.waitForTimeout(400);
  ok((await chips(p)).length===0,E+' : après rechargement : sélection vide');
  ok(errs.length===0,E+' : 0 erreur de page : '+errs.slice(0,2).join(' | '));
  await p.close();
 }
 /* --- largeurs : rien ne déborde, pas de décalage, cibles ≥ 44 px --- */
 for(const [type,E] of [['entreprise_generale','EG'],['bureau_etudes','BE']]){
  const {p,errs}=await neuf(type,1280,900);
  for(const [w,h] of WIDTHS){
   await p.setViewportSize({width:w,height:h}); await p.waitForTimeout(250);
   await p.click('#vgDosClear').catch(()=>{}); await p.click(ENT('sec')); await p.waitForTimeout(400); /* le menu latéral se range de lui-même au premier clic : position relevée après */
   const pos0=await p.evaluate(()=>[...document.querySelectorAll('#vgRoot .vgPane')].map(e=>Math.round(e.getBoundingClientRect().left)+','+Math.round(e.getBoundingClientRect().width)).join('|'));
   await p.click('#vgDosClear').catch(()=>{});
   await p.click(ENT('sec')); await p.click(ENT('bud'),{modifiers:['Shift']}); await p.click('#vgSorL [data-sor="sec"] .vgSelB',{modifiers:['Control']});
   await p.waitForTimeout(100);
   const r=await p.evaluate(()=>{ const pane=document.querySelector('#vgRoot .vgPane[aria-label="Actions"]'), pr=pane.getBoundingClientRect();
    const petit=[...pane.querySelectorAll('button,select')].filter(x=>!x.hidden&&!x.closest('[hidden]')&&x.getBoundingClientRect().height>0&&x.getBoundingClientRect().height<43.5).map(x=>x.id||x.textContent.trim());
    const sel=[...document.querySelectorAll('#vgSorL .vgSelB')].filter(x=>x.getBoundingClientRect().height<43.5).length;
    const hors=[...pane.querySelectorAll('#vgDosBox *')].filter(x=>x.getBoundingClientRect().width>0&&(x.getBoundingClientRect().right>pr.right+1||x.getBoundingClientRect().left<pr.left-1)).length;
    return {sx:document.documentElement.scrollWidth>window.innerWidth+1,petit:petit,sel:sel,hors:hors,pos:[...document.querySelectorAll('#vgRoot .vgPane')].map(e=>Math.round(e.getBoundingClientRect().left)+','+Math.round(e.getBoundingClientRect().width)).join('|'),n:document.querySelectorAll('#vgDosChips .vgChip').length}; });
   ok(!r.sx,E+' '+w+' : pas de défilement horizontal');
   ok(r.petit.length===0,E+' '+w+' : cibles ≥ 44 px dans Actions ('+r.petit.join('|')+')');
   ok(r.sel===0,E+' '+w+' : boutons « Choisir » ≥ 44 px');
   ok(r.hors===0,E+' '+w+' : puces et boutons dans le cadre Actions');
   ok(r.pos===pos0,E+' '+w+' : cadres inchangés en largeur/position après sélection');
   ok(r.n>=4,E+' '+w+' : puces affichées ('+r.n+')');
   await p.click('#vgDosClear');
  }
  ok(errs.length===0,E+' : 0 erreur de page (largeurs)'); await p.close();
 }
 await b.close();
 console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
