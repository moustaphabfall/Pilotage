/* Menu : arborescence Activité › (Ingénierie : métiers › missions | Construction : projets | Nettoyage) ; les workspaces existants rangés selon leur type.
   Lancer : node tests/menu-activite.e2e.js */
const {chromium}=require('playwright'); const S=require('./_faux-serveur.js');
let n=0,bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } else console.log('ok : '+m); };
const att=ms=>new Promise(r=>setTimeout(r,ms));
async function jusque(f,ms){ const t0=Date.now(); while(Date.now()-t0<ms){ try{ if(await f()) return true; }catch(e){} await att(250); } return false; }
(async()=>{
 const {srv,url}=await S.serveur(); const b=await chromium.launch({args:['--no-sandbox']});
 const base=S.creerBase(); base.projets=[{id:'P1',nom:'TEST',type:'bureau_etudes'},{id:'P2',nom:'JO',type:'entreprise_generale'},{id:'P3',nom:'NET',type:'nettoyage'},{id:'P4',nom:'BA',type:'bureau_etudes'}];
 const A=await S.ouvrirClient(b,base,url,'A'); const p=A.page; const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
 ok(await jusque(()=>p.evaluate(()=>!!document.querySelector('#pjBar .pj-act')),25000),'menu par activité affiché');
 const r=await p.evaluate(()=>({acts:[...document.querySelectorAll('#pjBar .pj-act .pj-nm')].map(x=>x.textContent),open:[...document.querySelectorAll('#pjBar .pj-act.open .pj-nm')].map(x=>x.textContent),items:[...document.querySelectorAll('#pjBar .pj-sub .pj-it .pj-nm')].map(x=>x.textContent),met:[...document.querySelectorAll('#pjBar .pj-met')].map(x=>x.textContent),sl:[...document.querySelectorAll('#pjBar .pj-sl')].map(x=>x.textContent)}));
 ok(JSON.stringify(r.acts)===JSON.stringify(['Ingénierie','Construction','Nettoyage']),'activités : '+r.acts.join(', '));
 ok(r.open.length===1&&r.open[0]==='Ingénierie','seule l’activité du workspace ouvert est dépliée ('+r.open+')');
 ok(r.sl[0]==='Missions'&&r.met.includes('Ingénieur structure')&&r.items.includes('TEST')&&r.items.includes('BA'),'Ingénierie › Missions › Ingénieur structure › TEST, BA ('+JSON.stringify(r)+')');
 await p.click('#pjBar [data-act="con"]'); await att(300);
 const r2=await p.evaluate(()=>[...document.querySelectorAll('#pjBar .pj-act.open')].map(x=>x.dataset.act).join(',')+'|'+[...document.querySelectorAll('#pjBar .pj-sl')].map(x=>x.textContent).join(','));
 ok(/con/.test(r2)&&/Projets/.test(r2),'Construction se déplie : Projets ('+r2+')');
 await p.click('#pjBar [data-act="ing"]'); await att(300);
 ok(await p.evaluate(()=>!document.querySelector('#pjBar .pj-act[data-act="ing"]').classList.contains('open')),'Ingénierie se replie');
 ok(errs.length===0,'aucune erreur de page '+errs.join(' | '));
 await A.ctx.close();
 /* profil « Ingénierie » seule, métier ingénieur structure : pas de Construction, missions rangées sous le métier */
 base.users.A.md={activites:['ing'],metiers:['Ingénieur structure']};
 const A2=await S.ouvrirClient(b,base,url,'A'); const q=A2.page;
 ok(await jusque(()=>q.evaluate(()=>!!document.querySelector('#pjBar .pj-act')),25000),'profil ingénierie : menu affiché');
 const r3=await q.evaluate(()=>({acts:[...document.querySelectorAll('#pjBar .pj-act .pj-nm')].map(x=>x.textContent),met:[...document.querySelectorAll('#pjBar .pj-met')].map(x=>x.textContent)}));
 ok(!r3.acts.includes('Construction')&&r3.acts.includes('Ingénierie'),'activité tirée du profil : pas de Construction ('+r3.acts+')');
 ok(JSON.stringify(r3.met)==='["Ingénieur structure"]','missions rangées sous le métier du profil ('+r3.met+')');
 await b.close(); srv.close(); console.log(n-bad+'/'+n+' vérifications réussies'); process.exit(bad?1:0);
})().catch(e=>{ console.error(e); process.exit(1); });
