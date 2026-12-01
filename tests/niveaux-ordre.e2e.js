/* Ordre des niveaux : du plus haut (en haut) au plus bas, déduit du nom ; noms inconnus gardent leur place. Lancer : node tests/niveaux-ordre.e2e.js */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 for(const w of [1100,390]){
 const p=await b.newPage({viewport:{width:w,height:900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 await p.goto(URL_); await p.waitForTimeout(1200);
 const r=await p.evaluate(()=>{
  const out={}; const L=['R+2','SS2','RDC','R+5','SS1','R+1','R+4','R+3'];
  out.tri=nivTriHaut(L).join(',');
  out.inconnu=nivTriHaut(['R+1','Cave bizarre','RDC','R+3']).join(',');
  out.haut=nivTriHaut(['RDC','Toiture','R+2','Combles','Terrasse','Sous-sol']).join(',');
  state.niveaux=L.slice(); state.perimetre={niveaux:[]}; state.nivBat={}; L.forEach(x=>state.nivBat[x]='B1'); state.batiments=[{id:'B1',nom:'B1'}];
  out.nbn=nbNiveaux().join(',');
  out.ordre=nbOrder().join(',');
  state.perimetre={niveaux:['SS2','SS1','RDC','R+1','R+2','R+3','R+4','R+5']}; out.ancien=nbOrder().join(',');
  state.perimetre={niveaux:['R+1','R+5','RDC']}; out.manuel=nbOrder().slice(0,3).join(',');
  state.perimetre={niveaux:[]};
  const d=document.createElement('div'); d.innerHTML=archLvHtml('B1',nbOrder()); out.num=[...d.querySelectorAll('.lv-t')].map(e=>e.querySelector('.lv-n').textContent+':'+e.dataset.lv).join(',');
  const R=ChResume.calculer({tasks:[],niveaux:['SS2','SS1','RDC','R+1','R+2'],perimetre:{niveaux:[]}},{maintenant:'2026-11-01T00:00:00Z'}); out.vue=R.vue.map(v=>v.nom).join(',');
  out.sync=ChResume.triNiv(L).join(',')===nivTriHaut(L).join(',');
  return out; });
 ok(r.tri==='R+5,R+4,R+3,R+2,R+1,RDC,SS1,SS2','tri : '+r.tri);
 ok(r.inconnu==='R+3,Cave bizarre,R+1,RDC','inconnu garde sa place : '+r.inconnu);
 ok(r.haut==='Toiture,Combles,Terrasse,R+2,RDC,Sous-sol','toiture/combles/terrasse en haut : '+r.haut);
 ok(/^R\+5,R\+4,R\+3,R\+2,R\+1,RDC/.test(r.nbn),'liste du dashboard : '+r.nbn);
 ok(r.ordre==='R+5,R+4,R+3,R+2,R+1,RDC,SS1,SS2','ordre complet : '+r.ordre);
 ok(r.ancien==='R+5,R+4,R+3,R+2,R+1,RDC,SS1,SS2','ancien ordre montant retourné : '+r.ancien);
 ok(r.manuel==='R+1,R+5,RDC','ordre choisi à la main respecté : '+r.manuel);
 ok(r.num==='8:R+5,7:R+4,6:R+3,5:R+2,4:R+1,3:RDC,2:SS1,1:SS2','fenêtre Bâtiment numérotée : '+r.num);
 ok(r.vue==='R+2,R+1,RDC,SS1,SS2','miniature (résumé) : '+r.vue);
 ok(r.sync,'même règle dans le résumé et le dashboard');
 ok(errs.length===0,w+' px : aucune erreur de page '+errs.join('|'));
 await p.close(); }
 await b.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
