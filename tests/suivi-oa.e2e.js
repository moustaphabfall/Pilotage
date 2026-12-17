/* Espace Suivi (outil Relevé OA) : ouverture depuis la mission Suivi, ouvrage, fiche, éléments, constatations, validation, rapport.
   Lancer : node tests/suivi-oa.e2e.js */
const {chromium}=require('playwright'); const S=require('./_faux-serveur.js');
let n=0,bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } else console.log('ok : '+m); };
const att=ms=>new Promise(r=>setTimeout(r,ms));
async function jusque(f,ms){ const t0=Date.now(); while(Date.now()-t0<ms){ try{ if(await f()) return true; }catch(e){} await att(250); } return false; }
(async()=>{
 const {srv,url}=await S.serveur(); const b=await chromium.launch({args:['--no-sandbox']});
 const base=S.creerBase(); base.projets=[{id:'P1',nom:'TEST',type:'bureau_etudes'}]; base.users.A.md={activites:['ing'],metiers:['Ingénieur structure'],missions:{P1:['suivi']}};
 const A=await S.ouvrirClient(b,base,url,'A'); const p=A.page; const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
 ok(await jusque(()=>p.evaluate(()=>!!document.querySelector('#pjBar [data-mgo][data-m="suivi"]')),25000),'étiquette Suivi sous le projet');
 await p.click('#pjBar [data-mgo][data-m="suivi"]');
 ok(await jusque(()=>p.evaluate(()=>!!document.querySelector('#page-suivi.active #soaWrap h1')),8000),'clic sur Suivi : espace Suivi ouvert');
 ok(await p.evaluate(()=>/Ouvrages/.test(document.querySelector('#soaWrap h1').textContent)&&/Aucun ouvrage/.test(document.querySelector('#soaWrap').textContent)),'liste des ouvrages vide');
 await p.click('#soaWrap [data-a="new"]'); await att(200);
 ok(await p.evaluate(()=>/Fiche signalétique · OA-001/.test(document.querySelector('#soaWrap').textContent)),'nouvel ouvrage : fiche OA-001 ouverte');
 await p.fill('#soaWrap [data-f="nom"]','Pont de Kaolack'); await p.press('#soaWrap [data-f="nom"]','Tab'); await att(200);
 await p.fill('#soaWrap [data-dom="equipe"]','M. Fall'); await p.press('#soaWrap [data-dom="equipe"]','Tab');
 await p.fill('#soaWrap [data-f="n"]','2'); await p.press('#soaWrap [data-f="n"]','Tab'); await att(200);
 await p.click('#soaWrap [data-to="sec-2"]'); await att(200);
 const k='sec-2|Chaussée et revêtement du tablier';
 await p.fill('#soaWrap textarea[data-obs="'+k+'"]','Fissures longitudinales'); await p.press('#soaWrap textarea[data-obs="'+k+'"]','Tab');
 await p.selectOption('#soaWrap [data-addel="sec-2"]','Corniches – amont'); await att(200);
 ok(await p.evaluate(()=>document.querySelectorAll('#soaWrap textarea[data-obs^="sec-2|Corniches – amont"]').length===2),'équipement ajouté (Corniches – amont (2))');
 await p.click('#soaWrap [data-to="f5"]'); await att(150); await p.click('#soaWrap [data-fold="f5-t2"]'); await att(150);
 await p.selectOption('#soaWrap [data-addel="t2"]','Tympans'); await att(150);
 ok(await p.evaluate(()=>!!document.querySelector('#soaWrap textarea[data-obs="t2|Tympans"]')),'travée T2 : élément Tympans ajouté');
 await p.click('#soaWrap [data-to="f6"]'); await att(150);
 ok(await p.evaluate(()=>[...document.querySelectorAll('#soaWrap [data-fold^="f6-a"]')].map(x=>x.textContent).join('|').match(/Culée C0.*Pile P1.*Culée C2/)),'appuis : C0, P1, C2 pour 2 travées');
 await p.click('#soaWrap [data-a="valider"]'); await att(150);
 ok(await p.evaluate(()=>/Validée/.test(document.querySelector('#soaWrap .soa-h').textContent)&&document.querySelector('#soaWrap textarea[data-obs]').disabled),'fiche validée, en lecture seule');
 await p.click('#soaWrap [data-go="rapports"]'); await att(150); await p.click('#soaWrap [data-a="newRap"]'); await att(150);
 ok(await p.evaluate(()=>/RAP-001/.test(document.querySelector('#soaWrap').textContent)&&/M\. Fall/.test(document.querySelector('#soaWrap').textContent)),'rapport RAP-001 créé avec l’équipe');
 const st=await p.evaluate(()=>{ persistFlush&&persistFlush(); return JSON.stringify(state.suiviOA); });
 ok(/Pont de Kaolack/.test(st)&&/Fissures longitudinales/.test(st)&&/"valide"/.test(st),'données rangées dans le workspace');
 await p.reload(); ok(await jusque(()=>p.evaluate(()=>typeof state!=='undefined'&&state.suiviOA&&state.suiviOA.ouvrages.length===1&&state.suiviOA.ouvrages[0].nom==='Pont de Kaolack'),20000),'après rechargement, l’ouvrage est toujours là');
 ok(errs.length===0,'aucune erreur de page '+errs.join(' | '));
 await b.close(); srv.close(); console.log(n-bad+'/'+n+' vérifications réussies'); process.exit(bad?1:0);
})().catch(e=>{ console.error(e); process.exit(1); });
