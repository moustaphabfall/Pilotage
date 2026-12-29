/* Test navigateur : fusion de poutres avec longueurs d'appui et leff.
   - deux poutres ln 3,00, a = 50, h = 40 : leff 3,40 chacune (limite active), total 6,80 ; sans limite 3,50 / 7,00
   - chargement de 4 m posé à 1 m : 2,50 m + 1,50 m sans limite (2,40 + 1,60 avec limite)
   - charge sans longueur prolongée jusqu'à la fin de sa poutre d'origine (en leff) ; positions décalées de la somme des leff
   - longueurs d'appui conservées, jonction : la plus grande des deux, signalée dans les notes
   - anciennes poutres (aucune longueur d'appui) : fusion strictement identique (empreinte tests/fusion-leff-empreintes.json)
   Variables : ROOT (autre arbre), FP_OUT (écrit l'empreinte au lieu de la comparer). */
const {chromium}=require('playwright'); const path=require('path'), fs=require('fs');
const ROOT=process.env.ROOT||path.join(__dirname,'..'); const URL_='file://'+path.join(ROOT,'index.html');
let n=0, bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } }; const near=(a,b,e)=>Math.abs(a-b)<(e||1e-6);
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']}); const ctx=await b.newContext({viewport:{width:1180,height:900},serviceWorkers:'block'}), p=await ctx.newPage(), errs=[];
 p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
 await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'entreprise_generale',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]}; try{ localStorage.setItem('pilotage_user',JSON.stringify({id:'u-test',nom:'Testeur'})); }catch(e){} });
 await p.route(/supabase|jsdelivr|googleapis/,r=>r.abort());
 await p.goto(URL_); await p.waitForTimeout(1600);
 /* S = {id, travees:[ln], a:[cm], lim, charges} */
 const mise=async(L)=>p.evaluate(L=>{
  const poutre=L_typesStructure().find(x=>x.nom==='Poutres & éléments horizontaux');
  state.batiments=[{id:'B1',nom:'Bâtiment A'}]; state.documents=[];
  state.tasks=L.map(S=>{ const ap=S.travees.concat([0]).map((_,i)=>Object.assign({raideur_kN_m:null,blocage_rotation:false},(S.a&&S.a[i]!=null)?{a_cm:S.a[i]}:{}));
   const dp={nom:S.id,travees:S.travees.map(v=>({portee_m:v})),appuis:ap,classeGlobale:'C25/30',termeGlobal:'court',h_cm:S.h||40,b_cm:20,charges:S.charges||[]}; if(S.lim===false) dp.limiteH2=false;
   return Object.assign(taskBase(S.id,S.id,'RDC',{typeStructureId:poutre.id,batId:'B1'}),{dimPC:dp}); });
  persist(); },L);
 const fus=async(ids)=>p.evaluate(ids=>{ const a=cvgAnalyseFusion(ids,{aligner:true}); if(!a.dp) return {ok:false,raison:a.raison};
  const lf=a.dp.travees.map((x,i)=>window.pcSpanCalc(a.dp,i).leff); return {ok:true,total:a.total,res:a.resume,lf,dp:a.dp,notes:a.notes}; },ids);
 const G=(nu,lg,extra)=>Object.assign({repere:'global',type:'G',forme:'repartie',valeur_kN_m:10,nu_gauche_m:nu},lg!=null?{longueur_m:lg}:{},extra||{});
 /* anciennes poutres : empreinte */
 const OLD=[{id:'P1',travees:[6],charges:[G(1,null),G(0,2)]},{id:'P2',travees:[3,4],charges:[G(0.5,null),G(0,3,{repere:'2'})]},{id:'P3',travees:[2.5]}];
 await mise(OLD); const fo=await fus(['P1','P2','P3']);
 const hash=j=>{ let h=2166136261; for(let i=0;i<j.length;i++){ h^=j.charCodeAt(i); h=Math.imul(h,16777619)>>>0; } return h.toString(16); };
 const fp=fo.ok?{h:hash(JSON.stringify({dp:fo.dp,notes:fo.notes,total:fo.total,res:fo.res})),total:fo.total}:null;
 ok(fo.ok&&fo.total===6+7+2.5,'anciennes poutres : fusion possible, total = somme des portées saisies ('+fo.total+')');
 if(process.env.FP_OUT){ fs.writeFileSync(process.env.FP_OUT,JSON.stringify(fp,null,1)); console.log('empreinte écrite'); await b.close(); return; }
 const ref=JSON.parse(fs.readFileSync(path.join(__dirname,'fusion-leff-empreintes.json'),'utf8'));
 ok(fp&&fp.h===ref.h&&fp.total===ref.total,'anciennes poutres : fusion identique à la version précédente ('+(fp&&fp.h)+' / '+ref.h+')');
 /* exemple : deux poutres ln 3,00, a = 50, h = 40, chargement de 4 m posé à 1 m */
 const EX=lim=>[{id:'P1',travees:[3],a:[50,50],lim,charges:[G(1,4)]},{id:'P2',travees:[3],a:[50,50],lim,charges:[G(0.5,null)]}];
 await mise(EX(true)); let f=await fus(['P1','P2']);
 ok(f.ok&&f.lf.every(v=>near(v,3.4))&&near(f.total,6.8),'limite active : leff 3,40 + 3,40, total 6,80 ('+(f.lf||[]).join(';')+' / '+f.total+')');
 ok(f.ok&&near(f.res.total,6.8)&&f.res.travees.every(v=>near(v,3.4)),'résumé de la fusion affiché en leff (3,40 + 3,40 = 6,80)');
 ok(f.ok&&near(f.lf[0]-1,2.4)&&near(4-(f.lf[0]-1),1.6),'limite active : chargement de 4 m posé à 1 m = 2,40 m + 1,60 m');
 ok(f.ok&&f.dp.appuis.length===3&&f.dp.appuis.every(a=>a.a_cm===50),'longueurs d\'appui a conservées (50 / 50 / 50), jonction comprise');
 ok(f.ok&&near(f.dp.charges[0].nu_gauche_m,1)&&near(f.dp.charges[0].longueur_m,4),'chargement de 4 m à 1 m inchangé');
 ok(f.ok&&near(f.dp.charges[1].nu_gauche_m,0.5+3.4)&&near(f.dp.charges[1].longueur_m,3.4-0.5),'charge de P2 sans longueur : position décalée de leff 3,40, prolongée jusqu\'à la fin de P2 (2,90)');
 await mise(EX(false)); f=await fus(['P1','P2']);
 ok(f.ok&&f.lf.every(v=>near(v,3.5))&&near(f.total,7),'sans limite : leff 3,50 + 3,50, total 7,00 ('+(f.lf||[]).join(';')+')');
 ok(f.ok&&near(f.lf[0]-1,2.5)&&near(4-(f.lf[0]-1),1.5),'sans limite : chargement de 4 m posé à 1 m = 2,50 m + 1,50 m');
 ok(f.ok&&near(f.dp.charges[1].nu_gauche_m,4)&&near(f.dp.charges[1].longueur_m,3),'sans limite : charge de P2 à 4,00 m, longueur 3,00 m');
 /* mode entre axes conservé */
 await p.evaluate(()=>{ state.tasks[0].dimPC.travees[0].modePortee='axes'; state.tasks[0].dimPC.travees[0].portee_m=3.5; persist(); }); f=await fus(['P1','P2']);
 ok(f.ok&&f.dp.travees[0].modePortee==='axes'&&near(f.lf[0],3.5)&&near(f.total,7),'mode entre axes conservé, leff = valeur saisie');
 /* jonction : longueurs différentes -> la plus grande, signalée */
 await mise([{id:'P1',travees:[3],a:[50,30],lim:false},{id:'P2',travees:[3],a:[50,50],lim:false}]); f=await fus(['P1','P2']);
 ok(f.ok&&f.dp.appuis[1].a_cm===50&&f.notes.some(x=>/longueurs d’appui différentes/.test(x)&&/50/.test(x)),'jonction 30 / 50 : la plus grande (50) retenue et signalée dans les notes ('+(f.notes||[]).join(' | ')+')');
 await mise([{id:'P1',travees:[3],a:[50,40],lim:false},{id:'P2',travees:[3],lim:false}]); f=await fus(['P1','P2']);
 ok(f.ok&&f.dp.appuis[1].a_cm===40,'jonction saisie d\'un seul côté : valeur conservée');
 ok(!errs.length,'aucune erreur de page ('+errs[0]+')');
 await b.close(); console.log((bad?'ECHEC ':'OK ')+n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
