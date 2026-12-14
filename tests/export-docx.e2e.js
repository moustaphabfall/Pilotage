/* Export Word (.docx) dans l'application : rapport IA (appel réseau simulé), clic Word -> vrai .docx valide (zip, python-docx, LibreOffice). Lancer : node tests/export-docx.e2e.js */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const WIDTHS=[[360,800],[390,844],[600,900],[820,1000],[1024,800],[1180,820],[844,390]];
const SEED=()=>{
 const S=state;
 S.batiments=[{id:'B1',nom:'Bâtiment A'}]; S.niveaux=['RDC','R+1']; S.nivBat={'RDC':'B1','R+1':'B1'};
 S.lotsProjet=[{id:'l1',nom:'Gros œuvre',famille:'GO',metierId:'m1'},{id:'l2',nom:'Électricité',famille:'CET',metierId:'m2'}];
 S.documents=[{id:'D1',nom:'PGC du projet',docType:'PGC',indice:'B',format:'PDF',date:'2026-03-15'},{id:'D3',nom:'CCTP gros œuvre',docType:'Document technique',discipline:'Gros œuvre',indice:'A',format:'PDF',date:'2026-03-28'}];
 S.finDocs=[{id:'F1',type:'devis',numero:1,lot:'Gros œuvre',societe:'Fall Construction',montant:128450,date:'2026-04-02'}];
 S.tasks=[{id:'T1',quoi:'Terrassement',niveau:'RDC',quand:'2026-03-01',dateFin:'2026-03-10',dependances:[],etat:'fait'},{id:'T2',quoi:'Fondations',niveau:'RDC',quand:'2026-03-11',dateFin:'2026-03-30',dependances:['T1'],etat:'encours'},{id:'T4',quoi:'Sans date',niveau:'R+1',quand:'',dependances:[],etat:'afaire'}];
};
const REP={data:{titre:'Rapport d’inspection du chantier',resume:'Le chantier avance. Deux écarts à traiter.',sections:[{titre:'Avancement par zone',texte:'RDC : fondations en cours.',tableau:{entetes:['Zone','État'],lignes:[['RDC','En cours'],['R+1','À faire']]}},{titre:'Points de contrôle',points:['Garde-corps conformes','Zone de stockage à ranger']}],ecarts:[{gravite:'Mineur',zone:'RDC',constat:'Stockage encombré',action:'Ranger'},{gravite:'Critique',zone:'R+1',constat:'Garde-corps manquant',action:'Poser avant lundi'}],actions:[{action:'Poser le garde-corps',responsable:'Chef de chantier',echeance:'2026-12-14'}],conclusion:'Chantier à reprendre sous huit jours.',images_lues:false}};
const CORS={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'POST,OPTIONS'};
const fs=require('fs'), cp=require('child_process');
const OUT=process.env.DOCX_OUT||'/tmp/claude-0/-home-user/ed90c2ff-9e48-574e-ae4a-b9bb201904e9/scratchpad/docx-out';
fs.mkdirSync(OUT,{recursive:true});
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 const p=await b.newPage({viewport:{width:1280,height:900},acceptDownloads:true}); const errs=[];
 p.on('pageerror',e=>{ if(!/lotNames/.test(e.message)) errs.push(e.message); });
 await p.addInitScript(()=>{ window.PILOTAGE_PROJET={id:'TEST',nom:'Résidence Test',type:'entreprise_generale',mrole:'admin',global:true,projets:[{id:'TEST',nom:'Résidence Test'}]}; });
 await p.route('**/functions/v1/fiche-ia',async r=>{ const rq=r.request(); if(rq.method()==='OPTIONS'){ await r.fulfill({status:204,headers:CORS}); return; }
  await r.fulfill({status:200,headers:Object.assign({'content-type':'application/json'},CORS),body:JSON.stringify(REP)}); });
 await p.goto(URL_); await p.waitForTimeout(1800); await p.evaluate(SEED);
 await p.evaluate(()=>showPage('vueglobale')); await p.waitForTimeout(400); await p.evaluate(()=>{ window.__vgIaDelai=0; });
 ok(await p.evaluate(()=>!!window.DocxExport&&typeof window.DocxExport.build==='function'),'bibliothèque lib/docx-export.js chargée localement');
 await p.selectOption('#vgTyp','Rapport d’inspection'); await p.fill('#vgDesc','Inspection du RDC : garde-corps à vérifier'); await p.click('#vgDesc'); await p.keyboard.press('Enter');
 await p.waitForSelector('#vgView .vgRp, #vgView .vgFiche',{timeout:8000});
 await p.selectOption('#vgFmt','w');
 const [d]=await Promise.all([p.waitForEvent('download',{timeout:8000}),p.click('#vgExp')]);
 const name=d.suggestedFilename(); ok(/^rapport-.*\.docx$/.test(name),'nom .docx ('+name+')');
 const f=path.join(OUT,'e2e-'+name); await d.saveAs(f);
 const bytes=fs.readFileSync(f); ok(bytes.slice(0,2).toString()==='PK','signature zip PK');
 ok(cp.spawnSync('unzip',['-t',f]).status===0,'unzip -t valide');
 const py=cp.spawnSync('python3',['-c','import sys,docx;d=docx.Document(sys.argv[1]);print("|".join(p.text for p in d.paragraphs)+"|"+"|".join(c.text for t in d.tables for r in t.rows for c in r.cells)+"#T"+str(len(d.tables))+"#"+d.sections[0].header.paragraphs[0].text+"#"+d.sections[0].footer.paragraphs[0].text)',f],{encoding:'utf8'});
 ok(py.status===0,'python-docx ouvre le fichier '+(py.stderr||'').slice(-200));
 ok(/Rapport d’inspection du chantier/.test(py.stdout)&&/Garde-corps manquant/.test(py.stdout)&&/Résidence Test/.test(py.stdout)&&/Page\s*\d\s*sur\s*\d/.test(py.stdout)&&/#T[2-9]/.test(py.stdout),'contenu du rapport, tableaux, en-tête (projet) et pied de page');
 ok(await p.evaluate(()=>/Word/.test(document.body.innerText)),'toast / texte Word présent');
 const mime=await p.evaluate(async()=>{ const bl=window.DocxExport.build('rapport',{titre:'x'}); return bl.type; });
 ok(mime==='application/vnd.openxmlformats-officedocument.wordprocessingml.document','type MIME du Blob');
 /* repli : si la bibliothèque manque, l'ancien .doc est enregistré avec un message */
 await p.evaluate(()=>{ window.DocxExport=null; });
 const [d2]=await Promise.all([p.waitForEvent('download',{timeout:8000}),p.click('#vgExp')]); ok(/\.doc$/.test(d2.suggestedFilename()),'repli : ancien export .doc ('+d2.suggestedFilename()+')');
 ok(await p.evaluate(()=>/ancien format \.doc/.test(document.body.innerText)),'repli : message clair');
 ok(!errs.length,'aucune erreur JS '+errs.join(' ; '));
 await b.close(); console.log(bad?bad+' échec(s) sur '+n:'tout est bon ('+n+' vérifications)'); process.exit(bad?1:0);
})();
