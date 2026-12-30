/* DIAGNOSTIC (phase 3, mission 1) : deux appareils écrivent presque en même temps l'état complet. Qui perd quoi ?
   Lancer : node tests/diag-perte-concurrente.test.js
   Aucune donnée réelle, aucun réseau : serveur factice en mémoire avec latence (échelle 1/10 : verification 120 ms = 1,2 s réelle).
   Le moteur testé est le VRAI protEng lu dans index.html. La logique de sbPush (verification apres 1,2 s) et de protConcilier (fusion3)
   est RECOPIEE ici (elles dependent de variables globales de la page) : etiquette [teste sur modele]. */
const fs=require('fs'),path=require('path');
const h=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
function bloc(id){ const i=h.indexOf('<script id="'+id+'">'),j=h.indexOf('</script>',i); return h.slice(i+('<script id="'+id+'">').length,j); }
global.window=globalThis; new Function(bloc('protJs'))();
const P=window.protEng;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let graine=12345; const rnd=()=>{ graine=(graine*1103515245+12345)&0x7fffffff; return graine/0x7fffffff; };
const VERIF=120;                       /* SB_VERIF_MS = 1200 / 10 */

function serveur(lat){ const S=new Map(), f={S,ecr:[]};
 const L=()=>sleep(lat[0]+rnd()*(lat[1]-lat[0]));
 f.db=who=>({doc:p=>({
  get:async()=>{ await L(); return S.has(p)?{exists:true,data:()=>JSON.parse(JSON.stringify(S.get(p)))}:{exists:false,data:()=>null}; },
  set:async o=>{ await L(); S.set(p,JSON.parse(JSON.stringify(o))); f.ecr.push([Date.now(),who,p]); },
  delete:async()=>{ await L(); S.delete(p); } })});
 return f; }

function etatInitial(nb){ const t=[]; for(let i=0;i<nb;i++) t.push({id:'T'+i,quoi:'Ouvrage '+i,note:'x'.repeat(1300)}); return {sessions:[],tasks:t}; }

function client(nom,f){
 const C={nom,P:P.creer({db:f.db(nom),pause:()=>sleep(1),attente:1,attenteMorceau:1}),state:null,journal:[]};
 C.charger=async()=>{ const r=await C.P.pull(); C.state=JSON.parse(r.str); };
 /* sbPush : ecrit, attend 1,2 s (ici 120 ms), relit meta ; si la version en ligne n'est plus la notre -> conflit */
 C.envoyer=async(opt)=>{ const str=JSON.stringify(C.state), avant=C.P.parts.join('');
  const meta=await C.P.push(str,Object.assign({cnt:P.compter(C.state)},opt||{}));
  await sleep(VERIF);
  const d=await f.db(nom).doc('pilotage/meta').get(), m2=d.exists?d.data():null;
  if(m2&&m2.ts!==meta.ts){ const e=new Error('conflit'); e.code='conflit'; e.base=avant; e.verif=true; throw e; } };
 /* protConcilier : relit, fusion a trois, renvoie */
 C.concilier=async(base)=>{ base=base||C.P.parts.join(''); let r=null; for(let t=0;t<4&&!r;t++){ try{ r=await C.P.pull(); }catch(e){ C.journal.push('lecture-refusee:'+e.code); await sleep(VERIF*2); } } if(!r){ C.journal.push('abandon-lecture'); return; } const cloud=JSON.parse(r.str), fus=P.fusion3(JSON.parse(base),C.state,cloud); C.state=fus.etat; if(fus.ajoutes>0) await C.sauver(); };
 C.sauver=async(opt)=>{ try{ await C.envoyer(opt); }catch(e){ if(e.code==='conflit'){ C.journal.push('conflit'+(e.verif?'(verif)':'')); await C.concilier(e.base); } else { C.journal.push('erreur:'+e.code); } } };
 return C; }

const aSession=(st,id)=>JSON.stringify(st).indexOf('"'+id+'"')>=0;
async function serveurEtat(f){ const E=P.creer({db:f.db('lecteur'),pause:()=>sleep(1),attente:1,attenteMorceau:1}); try{ const r=await E.pull(); return JSON.parse(r.str); }catch(e){ return {erreur:e.code||e.message}; } }

/* un essai : A et B partent du meme etat, A ajoute une session (en tete de l'etat -> tous les morceaux suivants sont reecrits), B modifie une tache ; envois decales de dt ms */
async function essai(lat,dt,enTete){
 const f=serveur(lat); const E0=etatInitial(700); const str=JSON.stringify(E0); const boot=P.creer({db:f.db('init'),pause:()=>sleep(1)}); await boot.pull(); await boot.push(str,{cnt:P.compter(E0)});
 const A=client('A',f), B=client('B',f); await A.charger(); await B.charger();
 if(enTete) A.state.sessions.unshift({id:'S-ACCESS',titre:'accessibilite'}); else A.state.tasks.push({id:'S-ACCESS',quoi:'accessibilite'});
 B.state.tasks[150].quoi='modifie par B';
 const pa=A.sauver(), pb=sleep(dt).then(()=>B.sauver()); await Promise.all([pa,pb]); await sleep(VERIF*3);
 const S=await serveurEtat(f);
 let repare=null; if(!aSession(S,'S-ACCESS')||S.erreur){ A.state.tasks[0].note='retouche ulterieure de A'; await A.sauver(); await sleep(VERIF*4); const S2=await serveurEtat(f); repare=!S2.erreur&&aSession(S2,'S-ACCESS')&&S2.tasks[150].quoi==='modifie par B'; }
 const r={repare,serveur:S.erreur?('ILLISIBLE:'+S.erreur):null, A_serveur:S.erreur?null:aSession(S,'S-ACCESS'), B_serveur:S.erreur?null:(S.tasks&&S.tasks[150]&&S.tasks[150].quoi==='modifie par B'),
  A_local:aSession(A.state,'S-ACCESS'), B_local:B.state.tasks&&B.state.tasks[150]&&B.state.tasks[150].quoi==='modifie par B', journal:A.journal.concat(B.journal)};
 return r; }

(async()=>{
 const profils=[['latence faible (5-15 ms = 50-150 ms reels)',[5,15]],['latence moyenne (15-40 ms = 150-400 ms reels)',[15,40]],['latence forte (40-90 ms = 0,4-0,9 s reels)',[40,90]]];
 for(const enTete of [true,false]){
  console.log('\n=== modification '+(enTete?'EN TETE de l\'etat (decale tous les morceaux, ~'+Math.ceil(JSON.stringify(etatInitial(700)).length/80000)+' morceaux reecrits)':'EN FIN d\'etat (un seul morceau reecrit)')+' ===');
  for(const [nomP,lat] of profils){
   const N=40, R={ok:0,perteA:0,perteB:0,perteAB:0,illisible:0,conflitVu:0,aLocal:0,reparee:0,illRep:0}; const dts=[]; for(let i=0;i<N;i++) dts.push(Math.round(rnd()*300));
   const res=await Promise.all(dts.map(dt=>essai(lat,dt,enTete)));
   res.forEach(r=>{ if(r.serveur){ R.illisible++; if(r.repare) R.illRep++; return; } if(r.A_serveur&&r.B_serveur) R.ok++; else if(!r.A_serveur&&r.B_serveur){ R.perteA++; if(r.A_local) R.aLocal++; if(r.repare) R.reparee++; } else if(r.A_serveur&&!r.B_serveur) R.perteB++; else R.perteAB++; if(r.journal.length) R.conflitVu++; });
   console.log(nomP.padEnd(52),'  serveur final contient A+B:',R.ok,'/',N,'| A perdu:',R.perteA,'| B perdu:',R.perteB,'| les deux perdus:',R.perteAB,'| illisible:',R.illisible,'| conflit:',R.conflitVu,'| [A perdu] encore visible chez A:',R.aLocal,'| [A perdu] repare par une retouche de A:',R.reparee,'| [illisible] repare par une retouche de A:',R.illRep);
  }
 }
 /* cas precis : B ecrit TARD (sa version arrive apres la verification de A) -> A croit avoir reussi */
 { const f=serveur([10,10]); const E0=etatInitial(700); const boot=P.creer({db:f.db('init'),pause:()=>sleep(1)}); await boot.pull(); await boot.push(JSON.stringify(E0),{cnt:P.compter(E0)});
   const A=client('A',f), B=client('B',f); await A.charger(); await B.charger();
   A.state.sessions.unshift({id:'S-ACCESS'}); B.state.tasks[150].quoi='modifie par B';
   /* B lit son meta (ok), puis A ecrit tout, A verifie (ok), puis B ecrit tout : on force l'ordre en retardant seulement les ecritures de B */
   const ancien=B.P; let go; const barriere=new Promise(r=>go=r); const dbB=B.P; const ecrireOrig=f.db('B');
   const pb=(async()=>{ await sleep(40); await B.sauver(); })();   /* B part pendant que A est encore en train d'ecrire ses ~15 morceaux */
   const pa=A.sauver(); await Promise.all([pa,pb]); await sleep(VERIF*3);
   const S=await serveurEtat(f);
   console.log('\n=== cas B tardif (latence 10 ms fixe, B part 40 ms apres A) ===\nserveur final : A '+(aSession(S,'S-ACCESS')?'present':'ABSENT')+', B '+(S.tasks&&S.tasks[150]&&S.tasks[150].quoi==='modifie par B'?'present':'ABSENT')+' ; journal',A.journal.concat(B.journal)); }
 /* envoi force (« Envoyer quand meme ») : ecrase sans aucun controle */
 { const f=serveur([2,4]); const E0=etatInitial(700); const boot=P.creer({db:f.db('init'),pause:()=>sleep(1)}); await boot.pull(); await boot.push(JSON.stringify(E0),{cnt:P.compter(E0)});
   const A=client('A',f), B=client('B',f); await A.charger(); await B.charger();
   A.state.sessions.unshift({id:'S-ACCESS'}); await A.sauver(); await sleep(VERIF*2);
   B.state.tasks[150].quoi='modifie par B'; await B.sauver({force:true}); await sleep(VERIF*2);
   const S=await serveurEtat(f);
   console.log('\n=== envoi force de B (B n\'a pas relu apres l\'ecriture de A) ===\nserveur final : A '+(aSession(S,'S-ACCESS')?'present':'ABSENT')+', B '+(S.tasks&&S.tasks[150]&&S.tasks[150].quoi==='modifie par B'?'present':'ABSENT')); }
 /* sequentiel (reference) : B a relu avant d'ecrire */
 { const f=serveur([2,4]); const E0=etatInitial(700); const boot=P.creer({db:f.db('init'),pause:()=>sleep(1)}); await boot.pull(); await boot.push(JSON.stringify(E0),{cnt:P.compter(E0)});
   const A=client('A',f), B=client('B',f); await A.charger(); await B.charger();
   A.state.sessions.unshift({id:'S-ACCESS'}); await A.sauver(); await sleep(VERIF*2);
   B.state.tasks[150].quoi='modifie par B'; await B.sauver(); await sleep(VERIF*2);
   const S=await serveurEtat(f);
   console.log('\n=== reference : B (base perimee) envoie apres A, sans simultaneite ===\nserveur final : A '+(aSession(S,'S-ACCESS')?'present':'ABSENT')+', B '+(S.tasks&&S.tasks[150]&&S.tasks[150].quoi==='modifie par B'?'present':'ABSENT')+' ; journal B',B.journal); }
})();
