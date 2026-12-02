/* Test navigateur : circulations, légende, création rapide des ouvrages (aucun réseau : double du serveur IA).
   Lancer : node tests/plan-legende.e2e.js   (nécessite playwright et chromium) */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const SHOT=process.env.SHOT_DIR||''; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const SQ=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
const LEC=(avecLeg)=>({message:'Plan lu.',lecture:Object.assign({niveaux:[{nom:'RDC',cote_cm:0}],cotes_lues:[{p1:{x:0.1,y:0.9},p2:{x:0.9,y:0.9},longueur_cm:800}],
 pieces:[{nom:'Salon',polygone:SQ(.1,.1,.4,.4)},{nom:'Cuisine',polygone:SQ(.55,.1,.35,.4)}],
 circulations:[{nom:'Couloir',type_circulation:'couloir',polygone:SQ(.1,.55,.8,.1)},{type_circulation:'escalier',polygone:SQ(.1,.7,.2,.2)}],
 pastilles:[{nom:'Porte du salon',type:'porte',lot:'architecture',x:0.3,y:0.48,dimensions_cm:{longueur:90},legende:avecLeg?'Porte simple':undefined},{nom:'Ballon cuisine',type:'ballon',lot:'plomberie',x:0.7,y:0.3,dimensions_cm:{diametre:50},legende:avecLeg?'Ballon':undefined},{nom:'Machine A',type:'machine',lot:'equipements',x:0.4,y:0.3,dimensions_cm:{largeur:60,profondeur:60}}]},
 avecLeg?{legende_lisible:true,legende:[{libelle:'Porte simple',type:'porte',lot:'architecture'},{libelle:'Ballon',type:'ballon',lot:'plomberie'}]}:{legende_lisible:false})});
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 async function neuf(w,leg){
  const p=await b.newPage({viewport:{width:w,height:900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.addInitScript(()=>{ try{ localStorage.setItem('planLectureAncienne','1'); }catch(e){} }); /* ces tests vérifient l'ancienne lecture, conservée en repli explicite ; la lecture par défaut est couverte par plan-traiter.e2e.js */ await p.goto(URL_); await p.waitForTimeout(1200);
  await p.evaluate(l=>{ window.__corps=[]; window.__lec=l; plpAuto.regler(false);
   window.dimIaCall=function(corps){ window.__corps.push(JSON.parse(JSON.stringify(corps))); return Promise.resolve({resp:{ok:true},j:{data:window.__lec}}); };
   window.deposer=function(k){ var c=document.createElement('canvas'); c.width=800; c.height=600; var g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,800,600); g.fillStyle='#000'; g.fillRect(40+k*7,40,300,200); var src=c.toDataURL('image/png'); openPlanForm(src,800,600,'Plan RDC '+k); savePlan(); return src; };
  },LEC(leg));
  return {p,errs};
 }
 const etat=p=>p.evaluate(()=>({zones:state.zonesChantier.filter(z=>z.plp).length,circ:state.zonesChantier.filter(z=>z.plp&&z.circulation).length,taches:state.tasks.filter(t=>t.pastille).length,aValider:(function(){ var d=window.__plpState.draft; return d.pieces.concat(d.pastilles).filter(e=>e.statut==='non_verifie').length; })()}));
 async function lire(p){ await p.evaluate(()=>window.deposer(1)); await p.waitForTimeout(500); await p.evaluate(()=>{ [...document.querySelectorAll('button')].filter(x=>/^(Plus tard|Fermer)$/.test(x.innerText.trim())&&x.offsetParent).forEach(x=>x.click()); var c=document.getElementById('calWin'); if(c) c.style.display='none'; }); await p.waitForTimeout(200); const id=await p.evaluate(()=>state.plans[state.plans.length-1].id); await p.evaluate(i=>plpOpen({planId:i}),id); await p.waitForTimeout(400); await p.click('[data-pl="lire_app"]'); await p.waitForTimeout(1500); }
 /* l'échelle est automatique : plus de bouton « Je prends cette échelle » (test adapté) */
 async function echelle(p){ await p.waitForTimeout(100); }
 const txt=p=>p.evaluate(()=>document.querySelector('.plpRoot').innerText);
 for(const w of [1100,820,390]){
  const leg=true; let {p,errs}=await neuf(w,leg); await lire(p);
  let e=await etat(p);
  ok(e.zones===0&&e.taches===0,'rien dans le chantier avant acceptation ('+w+')');
  const corps=await p.evaluate(()=>window.__corps.length); ok(corps===1,'un seul appel IA');
  const t=await txt(p); ok(/Création rapide des ouvrages/.test(t),'section création rapide'); ok(/Circulations/.test(t)&&/Couloir/.test(t)&&/Escalier 1/.test(t),'circulations listées'); ok(!/Légende du plan/.test(t),'le bloc « Légende du plan » n’est plus affiché (panneau allégé, fonction conservée dans le code)');
  const nb=await p.evaluate(()=>({btn:document.querySelectorAll('.plpRp [data-pl="rp_ok"]').length,eyes:[...document.querySelectorAll('.plpGrp .plpArw')].map(x=>x.getAttribute('aria-pressed')),grp:document.querySelectorAll('.plpGrp').length}));
  ok(nb.btn===7,'sept lignes à valider ('+nb.btn+')'); ok(nb.grp===3&&nb.eyes.every(x=>x==='true'),'trois groupes pliables avec petite flèche ouvert');
  /* boutons : 3 par ligne au plus, alignés, cibles 44 px */
  const al=await p.evaluate(()=>{ const rows=[...document.querySelectorAll('.plpRp .plpRow')]; return rows.map(r=>{ const bs=[...r.querySelectorAll('.plpIcB')]; const tops=new Set(bs.map(x=>Math.round(x.getBoundingClientRect().top))); const rect=bs.map(x=>x.getBoundingClientRect()); return {n:bs.length,lignes:tops.size,min:Math.min(...rect.map(q=>Math.min(q.width,q.height)))}; }); });
  ok(al.length>0&&al.every(r=>r.n===3),'trois boutons par ligne'); if(w>760) ok(al.every(r=>r.lignes===1),'trois boutons sur une seule ligne à '+w); ok(al.every(r=>r.min>=44),'cibles tactiles 44 px');
  /* pliage */
  await p.click('.plpGrp[data-grp="ouv"] .plpArw'); let h1=await p.evaluate(()=>document.querySelector('.plpGrp[data-grp="ouv"] .plpNB').hidden); ok(h1===true,'groupe replié par le petite flèche'); await p.click('.plpGrp[data-grp="ouv"] .plpArw');
  if(SHOT) await p.screenshot({path:SHOT+'/plan-legende-avant-'+w+'.png',fullPage:false});
  ok(await p.evaluate(()=>!document.querySelector('[data-pl="echelle_prop"],[data-pl="calib_start"]')),'plus aucun bouton d’échelle à l’écran'); await echelle(p);
  /* accepter un par un */
  await p.click('.plpRp [data-pl="rp_ok"]:not([disabled])'); await p.waitForTimeout(200); e=await etat(p); ok(e.aValider===6,'un accepté : six restent'); ok(e.zones===0,'accepter ne crée toujours rien');
  /* Je décris ma méthode : fenêtre de validation commune */
  await p.click('.plpRp [data-pl="rp_meth"]'); await p.waitForTimeout(300);
  const fen=await p.evaluate(()=>{ const o=document.getElementById('dvOv'); return o?o.innerText:''; }); ok(/Voici ce qui est à valider/.test(fen)&&/Voici la méthode utilisée/.test(fen)&&/J.accepte/.test(fen)&&/Je modifie/.test(fen)&&/Je décris ma méthode/.test(fen),'fenêtre de validation commune ouverte'); ok(!/livre|classeur|p\.\s?\d/i.test(fen),'aucune source citée dans la fenêtre');
  if(SHOT) await p.screenshot({path:SHOT+'/plan-legende-fenetre-'+w+'.png'});
  /* Je modifie depuis la fenêtre : ouvre l'édition de la ligne */
  await p.click('#dvOv [data-dv-c="modifie"]'); await p.waitForTimeout(300); const ed=await p.evaluate(()=>!!document.querySelector('.plpRp .plpEdit')); ok(ed,'Je modifie ouvre l’édition de la ligne');
  await p.click('.plpRp .plpEdit [data-pl="edno"]'); await p.waitForTimeout(200);
  /* Tout accepter : crée tout d'un coup, relie aux pièces */
  await p.click('[data-pl="rp_tout"]'); await p.waitForTimeout(600); e=await etat(p);
  ok(e.zones===4,'quatre zones créées ('+e.zones+')'); ok(e.circ===2,'deux circulations créées ('+e.circ+')'); ok(e.taches===3,'trois ouvrages créés ('+e.taches+')');
  const lie=await p.evaluate(()=>{ const t=state.tasks.find(t=>t.pastille&&t.quoi==='Porte du salon'); const z=t&&state.zonesChantier.find(z=>z.id===t.zoneChantierId); const t2=state.tasks.find(t=>t.pastille&&t.quoi==='Ballon cuisine'); const z2=t2&&state.zonesChantier.find(z=>z.id===t2.zoneChantierId); return [z&&z.nom,z2&&z2.nom,t.pastille.legende,t.pastille.type]; });
  ok(lie[0]==='Salon','porte reliée au salon ('+lie[0]+')'); ok(lie[1]==='Cuisine','ballon relié à la cuisine ('+lie[1]+')'); ok(lie[2]==='Porte simple'&&lie[3]==='porte','type et libellé de légende gardés');
  const sc=await p.evaluate(()=>[document.documentElement.scrollWidth,innerWidth,document.getElementById('modalBody').scrollWidth,document.getElementById('modalBody').clientWidth]); ok(sc[0]<=sc[1]&&sc[2]<=sc[3]+1,'pas de défilement horizontal à '+w+' '+sc.join('/'));
  if(SHOT) await p.screenshot({path:SHOT+'/plan-legende-apres-'+w+'.png'});
  ok(errs.length===0,'aucune erreur de page à '+w+' '+errs.join('|')); await p.close();
 }
 /* sans légende : comportement actuel et message clair */
 { let {p,errs}=await neuf(1100,false); await lire(p); const t=await txt(p); ok(/Pas de légende lisible/.test(t),'message : pas de légende lisible'); ok(!/Repère du projet|Plans des autres corps d’état|Pastilles des éléments/.test(t),'les autres blocs retirés du panneau sont absents'); const e=await etat(p); ok(e.zones===0,'rien créé avant accord'); const nb=await p.evaluate(()=>document.querySelectorAll('.plpRp').length); ok(nb===7,'tout est quand même tracé ('+nb+')'); ok(errs.length===0,'aucune erreur de page (sans légende)'); await p.close(); }
 /* accepter un par un puis créer */
 { let {p,errs}=await neuf(1100,true); await lire(p); await echelle(p); await p.click('.plpRp [data-pl="rp_ok"]:not([disabled])'); await p.waitForTimeout(150); await p.click('.plpRp [data-pl="rp_ok"]:not([disabled])'); await p.waitForTimeout(300); let e=await etat(p); ok(e.aValider===5,'deux acceptés'); await p.click('.plpSec[data-plp-sec="plp.rapide"] [data-pl="creer"]'); await p.waitForTimeout(400); e=await etat(p); ok(e.zones+e.taches===2,'seuls les deux acceptés sont créés ('+e.zones+'+'+e.taches+')'); ok(errs.length===0,'aucune erreur de page (un par un)'); await p.close(); }
 /* écarter n'entre pas */
 await b.close(); console.log(n+' tests, '+bad+' echec(s)'); process.exit(bad?1:0);
})();
