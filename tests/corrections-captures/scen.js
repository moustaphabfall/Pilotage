/* Scénarios partagés (ouvrir la note de calcul, le plan de ferraillage, l'espace graphique, la fiche, le planning, le tableau de bord) pour les tests et les captures. */
const {att}=require('./lib.js');
async function accepter(p){ for(let i=0;i<8;i++){ const l=p.getByText("J'accepte",{exact:true}).first(); if(await l.count()&&await l.isVisible().catch(()=>false)){ await l.click(); await att(p,1200); } else break; } }
async function bureau(p,vue){
  await p.evaluate(()=>{ const ts=window.L_typesStructure().find(x=>/Poutres/.test(x.nom)); state.tasks.push(taskBase('T-900','Poutre P12 – plancher R+1','R+1',{lotNom:'Gros œuvre',typeStructureId:ts.id,etat:'encours',pct:50})); persist(); window.ficheOuvrir('T-900',{espace:'BE'}); });
  await att(p,1200);
  await p.evaluate(()=>{ const dp=taskById('T-900').dimPC; const ap=()=>({raideur_kN_m:null,blocage_rotation:false}); Object.assign(dp,{b_cm:25,h_cm:50,classeGlobale:'C25/30',classeAcier:'B500',travees:[{portee_m:5},{portee_m:4}],appuis:[ap(),ap(),ap()],charges:[{type:'G',forme:'repartie',repere:'global',nu_gauche_m:0,valeur_gauche:20},{type:'Q',forme:'repartie',repere:'global',nu_gauche_m:0,valeur_gauche:10}]}); persist(); closeModal(); });
  await att(p,300); await p.evaluate(()=>{ window.__ficheDernier=null; window.ficheOuvrir('T-900',{espace:'BE'}); }); await att(p,1200);
  await p.getByText('Calculer',{exact:true}).first().click(); await att(p,1500); await accepter(p); await att(p,2500);
  if(vue==='note'){ await p.getByText('Voir la note de calcul',{exact:true}).first().click(); await att(p,3500); }
  else if(vue==='plan'){ await p.getByText('Voir le plan de ferraillage',{exact:true}).first().click(); await att(p,3500); }
}
async function fiche(p){
  await p.evaluate(()=>showPage('plans')); await att(p,1500);
  await p.evaluate(()=>{ const t=state.tasks.find(x=>x.quoi==='Voile béton armé – local technique'); window.ficheOuvrir(t.id,{espace:'EG'}); }); await att(p,2500);
}
async function espace(p){
  await p.evaluate(()=>showPage('plans')); await att(p,2500);
  await p.click('.pes-top [data-pes=vue]').catch(()=>{}); await att(p,500); await p.getByText('Vue détaillée').first().click().catch(()=>{}); await att(p,1500);
}
module.exports={accepter,bureau,fiche,espace};
/* planning : ouvre la page Planning en vue Gantt, échelle mois */
async function planning(p){
  await p.evaluate(()=>showPage('planif')); await att(p,1200);
  await p.evaluate(()=>{ const sel=[...document.querySelectorAll('select')].find(s=>[...s.options].some(o=>o.value==='gantt')); sel.value='gantt'; sel.dispatchEvent(new Event('change',{bubbles:true})); });
  await att(p,1500);
}
module.exports.planning=planning;
