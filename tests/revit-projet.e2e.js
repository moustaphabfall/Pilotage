/* Test navigateur : le projet lu dans l'hôte et le projet de la mission doivent s'accorder (comparaison tolérante, question en cas de conflit, alias mémorisé),
   rattachement des ouvrages déjà importés, filtre « Projet » de l'écran Ouvrages du projet, réimport qui corrige le projet sans doublon.
   Lancer : node tests/revit-projet.e2e.js   (playwright et chromium requis) */
const {chromium}=require('playwright'); const path=require('path'), fs=require('fs');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const FICHIER=path.join(__dirname,'..','plugins','revit','exemple','exemple-elements.json');
const SETUP=(projetMission)=>{
 state.projet={nom:'Workspace'}; state.nextNum=2; delete state.hoteProfils; delete state.projetAlias; state.tasks=[];
 state.typesMission=[{id:'TM1',nom:'Élaboration des plans d’exécution – structures en béton armé'}];
 state.projetsMission=[{id:'PJ1',nom:projetMission}];
 state.missions=[{id:'M1',client:'Client',typeMissionId:'TM1',projet:projetMission,ouvrages:[],batiments:[]}];
 window.beMissionEdit(state.missions[0]);
};
const clic=(p,a)=>p.evaluate(a=>document.querySelector('[data-dc="'+a+'"]').click(),a);
async function parcours(p,fichier){
 await p.evaluate(()=>document.querySelector('[data-hote-import]').click()); await p.waitForTimeout(2500);
 await p.setInputFiles('[data-rv-file="elements"]',fichier); await p.waitForTimeout(300);
 await clic(p,'rv_vers2'); await p.waitForTimeout(150);
 await p.evaluate(()=>{ const R=window.hoteEchange.state; R.cles=new Set(['identite|Identité|Catégorie','identite|Identité|Niveau','type|Cotes|b']); window.hoteEchange.rendre(); });
 await clic(p,'rv_vers3'); await clic(p,'rv_vers4'); await p.waitForTimeout(200);
}
const doc=(nom)=>{ const d=JSON.parse(fs.readFileSync(FICHIER,'utf8')); d.projet.nom=nom; const f=path.join(require('os').tmpdir(),'rv-projet-'+Math.random().toString(36).slice(2)+'.json'); fs.writeFileSync(f,JSON.stringify(d)); return f; };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox','--allow-file-access-from-files']});
 async function neuf(w,projetMission){ const p=await b.newPage({viewport:{width:w,height:900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); await p.route('**/*',r=>/^(file:|http:\/\/127\.0\.0\.1)/.test(r.request().url())?r.continue():r.abort()); await p.goto(URL_); await p.waitForTimeout(1600); await p.evaluate(SETUP,projetMission); await p.waitForTimeout(250); return {p,errs}; }
 for(const w of [1100,390]){
  /* A. noms identiques à la tolérance près : aucune question */
  { const {p,errs}=await neuf(w,'Mise en conformité'); await parcours(p,doc('MISE EN-CONFORMITE'));
    ok(await p.evaluate(()=>!document.querySelector('[data-rv-nom]')&&/Projet : Mise en conformité/.test(document.querySelector('.rvRoot').textContent)),w+' A : noms identiques (casse, accents, tiret) = rien à demander');
    await clic(p,'rv_import'); await p.waitForTimeout(300);
    ok(await p.evaluate(()=>state.tasks.length===4&&state.tasks.every(t=>t.mbf.projet==='Mise en conformité'&&t.missionId==='M1')),w+' A : ouvrages au nom de la mission'); ok(errs.length===0,w+' A : aucune erreur de page '+errs.join('|')); await p.close(); }
  /* B. conflit : « un autre nom » ; la mission et les ouvrages prennent ce nom ; alias mémorisé */
  { const {p,errs}=await neuf(w,'Mise en conformité'); await parcours(p,doc('Exemple Revit'));
    ok(await p.evaluate(()=>!!document.querySelector('[data-rv-nom="mission"]')),w+' B : conflit = question');
    await p.evaluate(()=>document.querySelector('[data-rv-nom="autre"]').click()); await p.fill('[data-rv-nomautre]','Résidence Les Tilleuls'); await clic(p,'rv_nom_ok'); await p.waitForTimeout(150);
    await clic(p,'rv_import'); await p.waitForTimeout(300);
    const r=await p.evaluate(()=>({m:state.missions[0].projet,t:state.tasks.map(t=>t.mbf.projet),pm:state.projetsMission.map(x=>x.nom),al:state.projetAlias}));
    ok(r.m==='Résidence Les Tilleuls'&&r.t.length===4&&r.t.every(x=>x==='Résidence Les Tilleuls'),w+' B : mission et ouvrages portent le nom choisi '+JSON.stringify(r)); ok(r.pm.indexOf('Résidence Les Tilleuls')>=0,w+' B : le projet existe dans la liste des projets'); ok(r.al.length===1,w+' B : alias mémorisé');
    await clic(p,'rv_retourMission'); await p.waitForTimeout(200);
    /* nouvel import du même fichier : la mission porte maintenant le nom choisi, une nouvelle paire de noms est demandée une fois puis mémorisée */
    await parcours(p,doc('Résidence Les Tilleuls')); ok(await p.evaluate(()=>!document.querySelector('[data-rv-nom]')),w+' B : réimport avec le nom choisi = rien à demander');
    ok(await p.evaluate(()=>/0 nouveau/.test(document.querySelector('.rvRoot').textContent)&&state.tasks.length===4),w+' B : réimport sans doublon'); ok(errs.length===0,w+' B : aucune erreur de page '+errs.join('|')); await p.close(); }
  /* C. le nom de Revit est choisi */
  { const {p}=await neuf(w,'Mise en conformité'); await parcours(p,doc('Exemple Revit')); await p.evaluate(()=>document.querySelector('[data-rv-nom="revit"]').click()); await clic(p,'rv_nom_ok'); await clic(p,'rv_import'); await p.waitForTimeout(300);
    ok(await p.evaluate(()=>state.missions[0].projet==='Exemple Revit'&&state.tasks.every(t=>t.mbf.projet==='Exemple Revit')),w+' C : nom de Revit choisi'); await p.close(); }
  /* D. ouvrages déjà importés sous un autre nom : bouton de rattachement, écran Ouvrages du projet, réimport qui corrige */
  { const {p,errs}=await neuf(w,'Mise en conformité');
    await p.evaluate(()=>{ const S=state; S.metiers=[{id:'MET1',nom:'Gros œuvre / Structure',couleur:'#888'}]; const mk=(i,nom)=>({id:'T-'+(10+i),quoi:nom,niveau:'RDC',etat:'afaire',pct:0,metierId:'MET1',mbf:{projet:'Exemple Revit'},revitV1:{uid:'exemple-000'+(i+1)+'-00a'+(i+1),caracs:[]}});
     S.tasks=[mk(0,'P1'),mk(1,'P2'),mk(2,'PX')]; S.missions[0].ouvrages=S.tasks.map((t,i)=>({id:'OV'+i,nom:t.quoi,batimentId:'',niveauId:'',typeId:'',typeStructureId:'',form:{},taskId:t.id,hote:{id:'revit',uid:t.revitV1.uid}})); window.beMissionEdit(S.missions[0]); });
    await p.waitForTimeout(250);
    ok(await p.evaluate(()=>{ const b=document.querySelector('[data-hote-rattacher]'); return !!b&&/Rattacher les ouvrages importés à ce projet/.test(b.textContent); }),w+' D : bouton « Rattacher les ouvrages importés à ce projet »');
    /* écran Ouvrages du projet : le filtre masque les ouvrages et le dit */
    const ec=await p.evaluate(()=>{ try{ window.pjOpenOuvragesStructure('', 'Mise en conformité'); }catch(e){ return 'ERR '+e.message; } return 'ok'; }); await p.waitForTimeout(900);
    const vue=await p.evaluate(()=>({btn:(document.querySelector('[data-act="hoteRattacher"]')||{}).textContent,lignes:document.querySelectorAll('#pjDb tbody tr[data-id]').length}));
    ok(ec==='ok'&&/3 ouvrage\(s\) existent sous un autre nom de projet/.test(vue.btn||''),w+' D : l’écran Ouvrages du projet signale les ouvrages sous un autre nom '+JSON.stringify(vue)+ec); ok(vue.lignes===0,w+' D : le filtre masque bien ces ouvrages ('+vue.lignes+')');
    await p.evaluate(()=>document.querySelector('[data-act="hoteRattacher"]').click()); await p.waitForTimeout(300);
    ok(await p.evaluate(()=>document.querySelectorAll('[data-rv-t]').length===3&&/Projet : Mise en conformité/.test(document.querySelector('.rvRoot').textContent)&&/Projet actuel : Exemple Revit/.test(document.querySelector('.rvRoot').textContent)),w+' D : liste simple avec le projet actuel de chaque ouvrage');
    const av=await p.evaluate(()=>state.tasks.map(t=>t.mbf.projet).join()); ok(av==='Exemple Revit,Exemple Revit,Exemple Revit',w+' D : rien n’est changé avant « J’accepte »');
    await p.evaluate(()=>document.querySelector('[data-rv-t]').click()); await clic(p,'rv_rat_ok'); await p.waitForTimeout(300);
    const ap=await p.evaluate(()=>({p:state.tasks.map(t=>t.mbf.projet),m:state.tasks.map(t=>t.missionId),txt:document.querySelector('.rvRoot').textContent}));
    ok(ap.p.filter(x=>x==='Mise en conformité').length===2&&ap.p.filter(x=>x==='Exemple Revit').length===1,w+' D : seuls les ouvrages cochés sont rattachés '+ap.p.join()); ok(/2 ouvrage\(s\) rattaché\(s\) au projet/.test(ap.txt),w+' D : compte rendu');
    /* réimport du fichier : retrouve les mêmes ouvrages par identifiant, corrige le projet restant, aucun doublon */
    await clic(p,'rv_retourRat'); await p.waitForTimeout(250);
    await p.evaluate(()=>{ closeModal(); window.beMissionEdit(state.missions[0]); }); await p.waitForTimeout(250);
    await parcours(p,doc('Exemple Revit')); await p.evaluate(()=>document.querySelector('[data-rv-nom="mission"]').click()); await clic(p,'rv_nom_ok'); await p.waitForTimeout(150);
    const rr=await p.evaluate(()=>({txt:document.querySelector('.rvRoot').textContent,dis:document.querySelector('[data-dc="rv_import"]').disabled}));
    ok(/1 ouvrage\(s\) déjà importé\(s\) seront rattachés au projet/.test(rr.txt)&&!rr.dis,w+' D : le réimport propose de corriger le projet du dernier ouvrage '+rr.txt.slice(0,300));
    await clic(p,'rv_import'); await p.waitForTimeout(300);
    const fin=await p.evaluate(()=>({n:state.tasks.length,p:state.tasks.map(t=>t.mbf.projet),uids:state.tasks.filter(t=>t.revitV1).map(t=>t.revitV1.uid).sort()}));
    ok(fin.n===4&&fin.p.every(x=>x==='Mise en conformité')&&new Set(fin.uids).size===fin.uids.length,w+' D : réimport sans doublon, projet corrigé partout '+JSON.stringify(fin));
    await p.evaluate(()=>{ window.pjOpenOuvragesStructure('', 'Mise en conformité'); }); await p.waitForTimeout(900);
    const v2=await p.evaluate(()=>({btn:!!document.querySelector('[data-act="hoteRattacher"]'),lignes:document.querySelectorAll('#pjDb tbody tr[data-id]').length}));
    ok(!v2.btn&&v2.lignes===4,w+' D : le filtre « Projet : … » affiche bien les ouvrages importés '+JSON.stringify(v2)); ok(errs.length===0,w+' D : aucune erreur de page '+errs.join('|')); await p.close(); }
 }
 await b.close(); console.log(n+' verifications, '+bad+' echec(s)'); process.exit(bad?1:0);
})();
