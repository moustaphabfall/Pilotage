/* Test navigateur de la section Consultation (dans Finance, espace EG) : menu, lots, liste, flèches, zones, fin de dépôt, fiche en haut.
   Lancer : node tests/consultation.e2e.js   (playwright + chromium) ; variable CAPT = dossier des captures */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); const CAPT=process.env.CAPT||''; let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 for(const [w,h] of [[1100,900],[820,1000],[390,800]]){
  const p=await b.newPage({viewport:{width:w,height:h}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); const tg=w+' px';
  await p.goto(URL_); await p.waitForTimeout(1300);
  await p.evaluate(()=>{ window.PILOTAGE_PROJET={id:'P1',nom:'Résidence A',role:'admin',type:'entreprise_generale',global:true,projets:[{id:'P1',nom:'Résidence A',type:'entreprise_generale'}]}; window.PILOTAGE_RESUMES={liste:async()=>[],doc:async()=>null}; });
  await p.waitForTimeout(3000);
  await p.evaluate(()=>{ state.niveaux=['RDC','R+1']; state.lotsProjet=[{id:'l1',nom:'Plâtrerie',famille:'',etape:''},{id:'l2',nom:'Électricité',famille:'',etape:''}]; state.zonesChantier=[{id:'Z1',nom:'Aile Nord',niveau:'R+1'},{id:'Z2',nom:'Hall',niveau:'RDC'}];
   state.consultations=[{id:'CS1',titre:'TEST QA Cloisons R+1',lot:'Plâtrerie',niveau:'R+1',zone:'',statut:'comparee',creeLe:'2026-11-01'},{id:'CS0',titre:'Ancienne sans lot',lot:'',statut:'ouverte',creeLe:'2026-10-01'}];
   finAll().push({id:'F1',type:'devis',numero:'D1',titre:'x',societe:'CERENN',montant:12000,date:'2026-11-02',consultationId:'CS1',stDevis:'recu',docs:window.consEng.docsInit()},{id:'F2',type:'devis',numero:'D2',titre:'y',societe:'MEDINGER',montant:13000,date:'2026-11-02',consultationId:'CS1',stDevis:'recu',docs:window.consEng.docsInit()}); });
  /* menu : plus d'onglet Consultation, Finance juste après le Dashboard */
  const menu=await p.evaluate(()=>[...document.querySelectorAll('#tabMenu .tab')].filter(t=>!t.hidden&&getComputedStyle(t).display!=='none').map(t=>t.dataset.page));
  ok(!menu.includes('consultation'),tg+' : plus d’entrée Consultation dans le menu '+menu);
  ok(menu.indexOf('refac')===menu.indexOf('chantiers')+1,tg+' : Finance juste après le Dashboard '+menu);
  /* ancien lien */
  await p.evaluate(()=>showPage('consultation')); await p.waitForTimeout(600);
  ok(await p.evaluate(()=>document.querySelector('.page.active').id==='page-refac'),tg+' : ancien lien mène à Finance');
  ok(await p.evaluate(()=>document.getElementById('page-refac').firstElementChild.id==='consWrap'),tg+' : Consultation = première section de Finance');
  ok(await p.evaluate(()=>!document.querySelector('#consWrap .dimEye')),tg+' : aucun œil dans Consultation');
  await p.waitForTimeout(1800);
  ok(await p.evaluate(()=>document.querySelector('#consWrap details.cnR').open&&[...document.querySelectorAll('#consWrap details.cnL')].every(d=>d.open)),tg+' : Consultation ouverte à l’arrivée, lots dépliés');
  await p.click('#consWrap details.cnR>summary',{timeout:4000}); await p.waitForTimeout(300);
  ok(await p.evaluate(()=>!document.querySelector('#consWrap details.cnR').open),tg+' : la flèche replie Consultation');
  await p.click('#consWrap details.cnR>summary',{timeout:4000}); await p.waitForTimeout(300);
  ok(await p.evaluate(()=>document.querySelector('#consWrap details.cnR').open&&document.querySelectorAll('#consWrap details.cnL').length===2),tg+' : la flèche de Consultation rouvre la section');
  ok(await p.evaluate(()=>!document.querySelector('#consWrap #cnDate,#consWrap #cnProj')&&!!document.querySelector('#sitWrap #cnProj')),tg+' : projection absente de Consultation, présente dans Situations');
  ok(await p.evaluate(()=>document.querySelectorAll('#consWrap details.cnL').length===2&&/Sans lot/.test(document.querySelector('#consWrap details.cnL:last-of-type summary').textContent)),tg+' : groupes par lot, « Sans lot » gardé');
  /* flèche et titre : le contenu s'affiche vraiment */
  if(CAPT) await p.screenshot({path:path.join(CAPT,'conso-dbg-'+w+'.png')});
  for(const sel of ['#consWrap details.cnC>summary>span:first-child','#consWrap details.cnC>summary']){
   await p.evaluate(()=>{ document.querySelector('#consWrap details.cnC').open=false; });
   await p.click(sel,{timeout:4000}); await p.waitForTimeout(300);
   ok(await p.evaluate(()=>{ const d=document.querySelector('#consWrap details.cnC'); const r=d.querySelector('.pl-rib-body').getBoundingClientRect(); return d.open&&r.height>50; }),tg+' : clic sur '+sel+' affiche le contenu');
  }
  ok(await p.evaluate(()=>document.querySelectorAll('#consWrap details.cnC .cnH').length>=2&&!!document.querySelector('#consWrap .cnD button[data-cn=open]')),tg+' : listes avec titres');
  /* mise en page de la ligne : titre à gauche, statut à droite */
  ok(await p.evaluate(()=>{ const s=document.querySelector('#consWrap details.cnC>summary'), t=s.querySelector('span').getBoundingClientRect(), bd=s.querySelector('.sitBd').getBoundingClientRect(), r=s.getBoundingClientRect(); return t.left-r.left<60&&r.right-bd.right<30&&s.getBoundingClientRect().height>=44; }),tg+' : titre à gauche, statut à droite');
  /* bouton Ouvrir jamais sous un bouton flottant : marge basse */
  ok(await p.evaluate(()=>parseFloat(getComputedStyle(document.getElementById('page-refac')).paddingBottom)>=120),tg+' : marge basse');
  ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),tg+' : pas de défilement horizontal');
  if(CAPT) await p.screenshot({path:path.join(CAPT,'conso-liste-'+w+'.png')});
  /* nouvelle consultation par lot */
  await p.evaluate(()=>{ document.querySelector('#consWrap [data-cn=new]').click(); }); await p.waitForTimeout(400);
  ok(await p.evaluate(()=>/Choisissez le lot de la consultation/.test(document.getElementById('modalBody').innerText)&&document.querySelectorAll('#modalBody [data-lot]').length>0),tg+' : écran de choix du lot');
  await p.evaluate(()=>{ document.querySelector('#modalBody [data-lot]').click(); }); await p.waitForTimeout(300);
  const lot=await p.evaluate(()=>({l:document.getElementById('csL').value,t:document.getElementById('csT').value,z:document.getElementById('csZ').tagName}));
  ok(lot.l&&lot.l===lot.t&&lot.z==='SELECT','continuité : lot prérempli '+JSON.stringify(lot));
  await p.selectOption('#csN','R+1'); await p.waitForTimeout(200);
  const zs=await p.evaluate(()=>[...document.querySelectorAll('#csZ option')].map(o=>o.textContent));
  ok(zs.includes('Aile Nord')&&!zs.includes('Hall')&&zs.some(z=>/Nouvelle zone/.test(z)),tg+' : zones du niveau choisi '+zs);
  await p.click('#csOk'); await p.waitForTimeout(400);
  ok(await p.evaluate(()=>state.consultations.length===3&&state.consultations[2].niveau==='R+1'),tg+' : consultation créée');
  /* dépôt : fin -> retour à la consultation */
  await p.evaluate(()=>{ const d=document.querySelector('#consWrap details.cnC[data-cid=CS1]'); d.open=true; }); await p.waitForTimeout(200);
  await p.evaluate(()=>{ document.querySelector('#consWrap [data-cn=dep][data-id=CS1]').click(); }); await p.waitForTimeout(300);
  await p.evaluate(()=>{ state.entreprises=['ACME']; state.societes=['ACME']; const sel=document.getElementById('wS'); const o=document.createElement('option'); o.value='ACME'; o.textContent='ACME'; sel.appendChild(o); sel.value='ACME'; document.getElementById('wM').value='5000'; document.getElementById('wOk').click(); }); await p.waitForTimeout(400);
  ok(await p.evaluate(()=>/Documents de ACME/.test(document.getElementById('modalBody').innerText)),tg+' : étape 2 du dépôt '+(await p.evaluate(()=>document.getElementById('modalBody').innerText.slice(0,120))));
  await p.evaluate(()=>{ const bs=document.querySelectorAll('#modalBody button[onclick="consFin()"]'); bs[bs.length-1].click(); }); await p.waitForTimeout(300);
  ok(await p.evaluate(()=>!document.getElementById('overlay').classList.contains('open')&&document.querySelector('.page.active').id==='page-refac'),tg+' : « Terminer » revient à la consultation, pas à la fiche');
  /* fiche du devis en haut */
  await p.evaluate(()=>{ window.scrollTo(0,400); document.querySelector('#consWrap [data-cn=open]').click(); }); await p.waitForTimeout(400);
  ok(await p.evaluate(()=>{ const h=document.querySelector('#modalBody h3'); const r=h.getBoundingClientRect(); return r.top>=0&&r.bottom<=innerHeight&&/—/.test(h.textContent); }),tg+' : la fiche du devis s’ouvre en haut (nom du sous-traitant visible)');
  ok(await p.evaluate(()=>document.querySelector('#modalBody details.cnS')&&!document.querySelector('#modalBody .dimEye')),tg+' : fiche sans œil');
  /* ouvrages : plus de boutons de création dans la fiche, ouvrages déjà liés en lecture, double-clic pour ouvrir */
  await p.evaluate(()=>{ const t=taskBase(nextTaskId(),'Cloison A','R+1',{}); state.tasks.unshift(t); const d=finById('F1'); d.lignes=[{id:'L1',libelle:'Cloison',qte:1,pu:100,montant:100,liens:[{tid:t.id,poids:1}]}]; window.__tid=t.id; window.__opened=null; window.openTaskDetail=function(id){ window.__opened=id; }; window.consDevisOpen('F1'); }); await p.waitForTimeout(300);
  ok(await p.evaluate(()=>!document.querySelector('#modalBody [data-cx=mkouv],#modalBody [data-cx=rmouv]')&&/Les ouvrages se créent depuis un plan/.test(document.getElementById('modalBody').textContent)),tg+' : fiche sans boutons de création, phrase du plan');
  await p.evaluate(()=>{ document.querySelectorAll('#modalBody details.cnS').forEach(d=>{ d.open=true; }); }); await p.waitForTimeout(150);
  await p.dblclick('#modalBody .cnOuv',{timeout:4000});
  ok(await p.evaluate(()=>window.__opened&&window.__opened===window.__tid),tg+' : double-clic sur un ouvrage lié l’ouvre');
  /* « Je ferai plus tard » revient aussi à la consultation */
  await p.evaluate(()=>{ window.consDevisOpen('F1'); }); await p.waitForTimeout(100);
  await p.evaluate(()=>{ closeModal(); document.querySelector('#consWrap [data-cn=dep][data-id=CS1]').click(); }); await p.waitForTimeout(200);
  await p.evaluate(()=>{ const sel=document.getElementById('wS'); const o=document.createElement('option'); o.value='BETA'; o.textContent='BETA'; sel.appendChild(o); sel.value='BETA'; document.getElementById('wM').value='100'; document.getElementById('wOk').click(); }); await p.waitForTimeout(300);
  await p.evaluate(()=>{ document.querySelector('#modalBody button[onclick="consFin()"]').click(); }); await p.waitForTimeout(200);
  ok(await p.evaluate(()=>!document.getElementById('overlay').classList.contains('open')),tg+' : « Je ferai plus tard » revient à la consultation');
  /* aucun lot : on peut en créer un depuis l'écran */
  await p.evaluate(()=>{ state.lotsProjet=[]; state.metiers=[]; document.querySelector('#consWrap [data-cn=new]').click(); }); await p.waitForTimeout(200);
  ok(await p.evaluate(()=>/Aucun lot/.test(document.getElementById('modalBody').innerText)&&!!document.getElementById('lotNew')),tg+' : sans lot existant, création proposée');
  await p.evaluate(()=>{ document.getElementById('lotNew').click(); document.getElementById('miniPromptInput').value='Peinture'; document.getElementById('miniPromptOkBtn').click(); }); await p.waitForTimeout(300);
  ok(await p.evaluate(()=>document.getElementById('csL')&&document.getElementById('csL').value==='Peinture'),tg+' : lot créé puis suite du parcours');
  if(CAPT) await p.screenshot({path:path.join(CAPT,'conso-fiche-'+w+'.png')});
  ok(errs.length===0,tg+' : aucune erreur de page '+errs.join('|'));
  await p.close();
 }
 await b.close(); console.log(n+' tests, '+bad+' echec(s)'); process.exit(bad?1:0);
})();
