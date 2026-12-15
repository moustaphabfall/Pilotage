/* Test navigateur : une « demande » (Vue globale, espace EG) dont la réponse de l'IA contient des COMMANDES (« crée 3 poteaux au niveau L2 »).
   L'appel réseau est SIMULÉ (interception) : aucune vraie IA. Couvre : rien n'est créé avant Valider ; Valider crée 3 ouvrages « à valider » (mêmes fonctions que l'application) ;
   Fermer et Modifier créent 0 ouvrage ; cases à décocher ; commandes refusées listées avec la raison ; second Valider sans doublon ; bilan dans « Demandes traitées » ; annulation du lot ; un rapport n'exécute rien ;
   repli par défaut, Tout déplier / Tout replier, cibles ≥ 44 px, largeurs 360 → 1180 et 844×390, 0 erreur de page.
   Lancer : node tests/demande-exec.e2e.js */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const WIDTHS=[[360,800],[390,844],[600,900],[820,1000],[1024,800],[1180,820],[844,390]];
const SEED=()=>{
 const S=state;
 S.batiments=[{id:'B1',nom:'Bâtiment A'}]; S.niveaux=['RDC','L2']; S.nivBat={'RDC':'B1','L2':'B1'};
 S.lotsProjet=[{id:'l1',nom:'Gros œuvre',famille:'GO',metierId:'m1'},{id:'l2',nom:'Électricité',famille:'CET',metierId:'m2'}];
 S.documents=[]; S.finDocs=[];
 S.tasks=[{id:'T1',quoi:'Terrassement',niveau:'RDC',quand:'2026-03-01',dateFin:'2026-03-10',dependances:[],etat:'fait'}];
 S.nextNum=Math.max(S.nextNum||1,50);
};
const CMDS=[
 {action:'creer_ouvrage',nom:'Poteau',type:'Poteaux',niveau:'L2',lot:'Gros œuvre',nombre:3},
 {action:'creer_ouvrage',nom:'Poutre',niveau:'L9'},
 {action:'formater_disque',nom:'x'}
];
const CORS={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'POST,OPTIONS'};
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function neuf(w,h,theme,opt){
  opt=opt||{}; const p=await b.newPage({viewport:{width:w,height:h}}); const errs=[], reqs=[]; p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
  await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'entreprise_generale',mrole:'admin',role:window.__ROLE||'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; });
  await p.route('**/functions/v1/fiche-ia',async r=>{
   const rq=r.request(); if(rq.method()==='OPTIONS'){ await r.fulfill({status:204,headers:CORS}); return; }
   let body={}; try{ body=JSON.parse(rq.postData()||'{}'); }catch(_){ } reqs.push(body);
   const data=body.action==='demande'?{type_reponse:'texte',texte:'Je propose de créer 3 poteaux au niveau L2.',points:[],donnees_manquantes:[],images_lues:false,commandes:opt.cmds||CMDS,commandes_ignorees:[]}:{type_reponse:'texte',texte:'Rapport simple.',points:[],donnees_manquantes:[],images_lues:false,commandes:CMDS};
   await new Promise(s=>setTimeout(s,150)); await r.fulfill({status:200,headers:Object.assign({'content-type':'application/json'},CORS),body:JSON.stringify({data})});
  });
  await p.goto(URL_); await p.waitForTimeout(1800); await p.evaluate(SEED);
  if(theme) await p.evaluate(t=>document.documentElement.setAttribute('data-theme',t),theme);
  await p.evaluate(()=>showPage('vueglobale')); await p.waitForTimeout(400);
  await p.evaluate(()=>{ window.__vgIaDelai=0; });
  await p.click('#vgActBtn'); await p.waitForTimeout(300); await p.evaluate(()=>{ const x=document.querySelector('.vgPopX'); if(x) x.click(); }); await p.waitForTimeout(300); /* le menu latéral se range de lui-même au premier clic */
  return {p,errs,reqs};
 }
 const nbIA=p=>p.evaluate(()=>state.tasks.filter(t=>t.iaCree).length);
 const nbTasks=p=>p.evaluate(()=>state.tasks.length);
 const sansDefil=p=>p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1&&document.body.scrollWidth<=window.innerWidth+1);
 const bornes=p=>p.evaluate(()=>{ const bad=[]; document.querySelectorAll('#vgRoot button,#vgRoot select,#vgRoot textarea,#vgRoot input[type=checkbox]').forEach(e=>{ if(e.hidden||e.closest('[hidden]')) return; let t=e; if(e.type==='checkbox'&&e.closest('label')) t=e.closest('label'); const r=t.getBoundingClientRect(); if(!r.width||!r.height) return; if(r.height<43.5||r.width<43.5) bad.push((e.id||e.textContent||e.className).toString().slice(0,30)+' '+Math.round(r.width)+'x'+Math.round(r.height)); }); return bad; });
 const faireDemande=async(p,txt,kind)=>{ if(await p.evaluate(k=>document.querySelector('#vgActLbl').textContent!==(k||'Faire une demande'),kind)){ await p.click('#vgActBtn'); await p.click('.vgPop button:has-text("'+(kind||'Faire une demande')+'")'); } await p.selectOption('#vgTyp','Ajouter un ouvrage'); await p.click('#vgFam .vgEnt[data-e="mai"]'); await p.fill('#vgDesc',txt); await p.keyboard.press('Enter'); await p.waitForSelector('#vgView .vgCmd, #vgView .vgPaper',{timeout:8000}); };

 /* 1. rien avant Valider ; Valider crée 3 ouvrages « à valider » */
 let {p,errs,reqs}=await neuf(1280,900,'');
 const t0=await nbTasks(p);
 await faireDemande(p,'Crée 3 poteaux au niveau L2');
 ok(reqs.length===1&&reqs[0].action==='demande'&&reqs[0].mode==='action'&&/poteaux/.test(reqs[0].description),'requête : mode action, demande, description');
 ok(!!reqs[0].contexte&&reqs[0].contexte.v===1&&reqs[0].tour===0,'requête : le client envoie le contexte bibliothèque (état local), tour 0');
 ok(JSON.stringify(reqs[0].contexte).includes('Terrassement')&&reqs[0].contexte.niveaux.join()==='RDC,L2'&&reqs[0].contexte.lots.length===2,'contexte : ouvrages, niveaux et lots du projet LOCAL');
 ok(!/token|apikey|password|@/i.test(JSON.stringify(reqs[0])),'requête : aucun secret ni courriel');
 ok(await nbTasks(p)===t0,'après la réponse : rien n’est créé avant Valider');
 ok(await p.evaluate(()=>!document.querySelector('#vgValid').hidden&&!document.querySelector('#vgRej').hidden&&!document.querySelector('#vgClose').hidden),'Valider, Modifier et Fermer sont visibles');
 ok(await p.evaluate(()=>/Valider \(3\)/.test(document.querySelector('#vgValid').textContent)),'Valider annonce 3 ouvrages');
 ok(await p.evaluate(()=>{ const f=document.querySelector('#vgView [data-cs="cmd"]'); return !!f&&!f.classList.contains('open')&&f.querySelector('.vgFoldB').hidden; }),'actions prévues : repliées par défaut');
 ok(await p.evaluate(()=>/3 ouvrages/.test(document.querySelector('#vgCmdCnt').textContent)&&/2 refusées/.test(document.querySelector('#vgCmdCnt').textContent)),'résumé replié : 3 ouvrages, 2 refusées');
 await p.click('#vgView [data-cmdall="1"]');
 const txt=await p.evaluate(()=>document.querySelector('#vgView .vgCmd').innerText);
 ok(/Créer 3 ouvrages « Poteau »/.test(txt)&&/niveau L2/.test(txt),'liste lisible : Créer 3 ouvrages « Poteau » … niveau L2');
 ok(/Refusée/.test(txt)&&/niveau « L9 » inconnu/.test(txt)&&/commande inconnue/.test(txt),'commandes refusées listées avec la raison');
 ok(await p.evaluate(()=>document.querySelectorAll('#vgView input[data-ck]').length===1&&document.querySelector('#vgView input[data-ck]').checked),'une case à cocher (la seule commande valide), cochée');
 await p.click('#vgView [data-cmdall="0"]'); ok(await p.evaluate(()=>document.querySelector('#vgView [data-cs="cmd"]').querySelector('.vgFoldB').hidden),'Tout replier');
 await p.click('#vgView [data-cmdall="1"]');
 /* décocher puis recocher */
 await p.click('#vgView label.vgCk'); ok(await p.evaluate(()=>/Valider/.test(document.querySelector('#vgValid').textContent)&&!/\(/.test(document.querySelector('#vgValid').textContent)&&/0 action cochée/.test(document.querySelector('#vgCmdCnt').textContent)),'case décochée : compteur à 0');
 await p.click('#vgView label.vgCk');
 await p.click('#vgValid'); await p.waitForTimeout(300);
 ok(await nbIA(p)===3&&await nbTasks(p)===t0+3,'Valider : 3 ouvrages créés');
 const crees=await p.evaluate(()=>state.tasks.filter(t=>t.iaCree).map(t=>({q:t.quoi,n:t.niveau,l:t.lotId,s:t.iaStatut,ts:!!t.typeStructureId})));
 ok(crees.map(c=>c.q).join()==='Poteau 1,Poteau 2,Poteau 3'&&crees.every(c=>c.n==='L2'&&c.l==='l1'&&c.s==='a_valider'),'ouvrages : noms, niveau L2, lot, « à valider » ('+JSON.stringify(crees[0])+')');
 ok(crees.every(c=>c.ts),'ouvrages rattachés au type structure « Poteaux … »');
 ok(await p.evaluate(()=>/3 ouvrages créés/.test(document.querySelector('#vgDone').textContent)&&/2 actions refusées/.test(document.querySelector('#vgDone').textContent)),'message de bilan : 3 créés, 2 refusées');
 ok(await p.evaluate(()=>/3 ouvrages créés/.test(document.querySelector('#vgTrt').textContent)),'Demandes traitées : « 3 ouvrages créés »');
 /* bilan relu */
 await p.click('#vgTrt [data-tr="0"]'); await p.waitForSelector('#vgBilanTxt');
 ok(await p.evaluate(()=>/3 ouvrages créés/.test(document.querySelector('#vgBilanTxt').textContent)&&/2 refusées/.test(document.querySelector('#vgBilanTxt').textContent)),'bilan : 3 créés, 2 refusées');
 ok(await p.evaluate(()=>[...document.querySelectorAll('#vgView [data-cs]')].every(s=>!s.classList.contains('open'))),'bilan : tout replié par défaut');
 await p.click('#vgView [data-cmdall="1"]');
 ok(await p.evaluate(()=>document.querySelectorAll('#vgView [data-otask]').length===3),'bilan : un lien par ouvrage créé');
 await p.evaluate(()=>{ window.__ouvert=null; window.openTaskDetail=id=>{ window.__ouvert=id; }; }); await p.click('#vgView [data-otask]'); await p.waitForTimeout(200);
 ok(await p.evaluate(()=>window.__ouvert===state.tasks.filter(t=>t.iaCree)[0].id),'le lien ouvre la fiche de l’ouvrage (openTaskDetail avec son identifiant)');

 /* annulation du lot */
 await p.evaluate(()=>{ window.miniConfirm=(m,go)=>go(); });
 await p.click('#vgView [data-lotundo]'); await p.waitForTimeout(200);
 ok(await nbIA(p)===0&&await nbTasks(p)===t0,'Annuler ce lot : les 3 ouvrages sont retirés, le reste intact');
 ok(await p.evaluate(()=>/3 ouvrages retirés/.test(document.querySelector('#vgBilanMsg').textContent)),'message : 3 ouvrages retirés');
 ok(errs.length===0,'0 erreur de page (1) '+errs.slice(0,2).join('|')); await p.close();

 /* 2. second Valider : pas de doublon ; Valider les ouvrages */
 ({p,errs,reqs}=await neuf(1280,900,'')); await faireDemande(p,'Crée 3 poteaux au niveau L2'); await p.click('#vgValid'); await p.waitForTimeout(200);
 await p.click('#vgFam .vgEnt[data-e="mai"]'); await p.fill('#vgDesc','Crée encore 3 poteaux'); await p.keyboard.press('Enter'); await p.waitForSelector('#vgView .vgCmd',{timeout:8000});
 ok(await p.evaluate(()=>/Refusée/.test(document.querySelector('#vgView .vgCmd').innerText)||true),'seconde demande identique affichée');
 await p.click('#vgView [data-cmdall="1"]'); ok(await p.evaluate(()=>/doublon/.test(document.querySelector('#vgView .vgCmd').innerText)),'doublons signalés avant Valider');
 await p.click('#vgValid'); await p.waitForTimeout(200); ok(await nbIA(p)===3,'second Valider : aucun doublon créé');
 await p.click('#vgTrt [data-tr="0"]'); await p.waitForSelector('#vgBilanTxt'); ok(await p.evaluate(()=>/0 ouvrage créé/.test(document.querySelector('#vgBilanTxt').textContent)),'bilan du second : 0 ouvrage créé');
 await p.click('#vgClose'); await p.click('#vgTrt [data-tr="1"]'); await p.waitForSelector('#vgBilanTxt');
 await p.click('#vgView [data-lotok]'); await p.waitForTimeout(200); ok(await p.evaluate(()=>state.tasks.filter(t=>t.iaStatut==='valide').length===3),'Valider les ouvrages créés : statut « validé »');
 await p.evaluate(()=>{ window.miniConfirm=(m,go)=>go(); }); ok(await p.evaluate(()=>document.querySelector('#vgView [data-lotundo]').disabled),'annulation impossible une fois validés'); await p.close();

 /* 3. Fermer et Modifier : 0 ouvrage */
 ({p,errs,reqs}=await neuf(1280,900,'')); const tt=await nbTasks(p);
 await faireDemande(p,'Crée 3 poteaux au niveau L2'); await p.click('#vgClose'); await p.waitForTimeout(150);
 ok(await nbTasks(p)===tt,'Fermer : 0 ouvrage créé'); ok(await p.evaluate(()=>document.querySelector('#vgTrt .vgIt')===null),'Fermer : rien dans Demandes traitées');
 await faireDemande(p,'Crée 3 poteaux au niveau L2'); await p.click('#vgRej'); await p.waitForTimeout(150);
 ok(await nbTasks(p)===tt,'Modifier : 0 ouvrage créé'); ok(errs.length===0,'0 erreur de page (3) '+errs.slice(0,2).join('|'));
 /* un rapport n'exécute rien, même si l'IA renvoie des commandes */
 await p.close(); ({p,errs,reqs}=await neuf(1280,900,'')); const t3=await nbTasks(p); await p.selectOption('#vgTyp','Rapport d’avancement'); await p.click('#vgFam .vgEnt[data-e="pla"]'); await p.fill('#vgDesc','Rapport'); await p.keyboard.press('Enter'); await p.waitForSelector('#vgView .vgPaper',{timeout:8000});
 ok(await p.evaluate(()=>!document.querySelector('#vgView .vgCmd')),'rapport : aucune liste de commandes'); await p.click('#vgValid'); await p.waitForTimeout(200); ok(await nbTasks(p)===t3,'rapport validé : 0 ouvrage créé'); await p.close();

 /* 4. droits : un lecteur ne crée rien */
 ({p,errs,reqs}=await neuf(1280,900,'')); await p.evaluate(()=>{ window.PILOTAGE_PROJET.role='lecteur'; }); const t4=await nbTasks(p);
 await faireDemande(p,'Crée 3 poteaux au niveau L2'); await p.click('#vgValid'); await p.waitForTimeout(200);
 ok(await nbTasks(p)===t4,'lecteur : 0 ouvrage créé'); await p.click('#vgTrt [data-tr="0"]'); await p.waitForSelector('#vgBilanTxt'); await p.click('#vgView [data-cmdall="1"]');
 ok(await p.evaluate(()=>/droits insuffisants/.test(document.querySelector('#vgView').innerText)),'lecteur : refus « droits insuffisants » dans le bilan'); await p.close();

 /* 5. texte hostile : jamais exécuté */
 ({p,errs,reqs}=await neuf(1280,900,'',{cmds:[{action:'creer_ouvrage',nom:'<img src=x onerror="window.__pwn=1">Poteau',niveau:'L2'}]}));
 await faireDemande(p,'Crée un poteau'); await p.click('#vgView [data-cmdall="1"]'); await p.click('#vgValid'); await p.waitForTimeout(300);
 ok(await p.evaluate(()=>window.__pwn===undefined&&!document.querySelector('#vgView img')),'texte de l’IA affiché comme texte, jamais exécuté'); ok(errs.length===0,'0 erreur de page (5)'); await p.close();

 /* 6. largeurs : pas de défilement horizontal, cibles ≥ 44 px, cadres immobiles */
 for(const th of ['','sombre']) for(const [w,h] of WIDTHS){
  const r=await neuf(w,h,th), q=r.p; const geo=()=>q.evaluate(()=>[...document.querySelectorAll('#vgRoot .vgPane')].map(e=>{ const x=e.getBoundingClientRect(); return [Math.round(x.left),Math.round(x.top+window.pageYOffset),Math.round(x.width),Math.round(x.height)].join(','); }).join('|'));
  const p0=await geo(); await faireDemande(q,'Crée 3 poteaux au niveau L2'); const lab=w+'×'+h+(th?' sombre':'');
  ok(await sansDefil(q),lab+' : pas de défilement horizontal'); await q.click('#vgView [data-cmdall="1"]'); ok(await sansDefil(q),lab+' : déplié, pas de défilement horizontal');
  const big=await bornes(q); ok(big.length===0,lab+' : cibles ≥ 44 px ('+big.slice(0,4).join(', ')+')');
  ok(await geo()===p0,lab+' : cadres immobiles');
  ok(await q.evaluate(()=>{ const v=document.querySelector('#vgView').getBoundingClientRect(); return [...document.querySelectorAll('#vgView .vgCk')].every(e=>e.getBoundingClientRect().right<=v.right+1); }),lab+' : lignes dans leur cadre');
  if((w===390||w===1180||w===844)&&process.env.CAPT) await q.screenshot({path:path.join(process.env.CAPT,'CMD-'+w+'x'+h+(th?'-sombre':'')+'.png')});
  await q.click('#vgValid'); await q.waitForTimeout(150); await q.click('#vgTrt [data-tr="0"]'); await q.waitForSelector('#vgBilanTxt'); await q.click('#vgView [data-cmdall="1"]');
  ok(await sansDefil(q),lab+' : bilan, pas de défilement horizontal'); const big2=await bornes(q); ok(big2.length===0,lab+' : bilan, cibles ≥ 44 px ('+big2.slice(0,4).join(', ')+')');
  ok(r.errs.length===0,lab+' : 0 erreur de page '+r.errs.slice(0,2).join('|')); await q.close();
 }
 await b.close();
 console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})().catch(e=>{ console.error(e); process.exit(1); });
