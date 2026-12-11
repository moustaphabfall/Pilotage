/* Test navigateur de la page Budget (ex-Finance) : menu, blocs conservés, anciens liens, blocs repliés, Tout déplier/replier, pastilles devis noir / situations vert / factures bleu, largeurs, thèmes, aucune erreur.
   Lancer : node tests/budget.e2e.js   (playwright + chromium) ; CAPT = dossier des captures */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); const CAPT=process.env.CAPT||''; let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
const SIZES=(process.env.SIZES?JSON.parse(process.env.SIZES):[[360,800],[390,800],[600,900],[820,1000],[1024,800],[1180,820],[844,390]]);
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']});
 for(const [w,h] of SIZES){
  for(const theme of (process.env.THEMES?JSON.parse(process.env.THEMES):['clair','sombre'])){
   const p=await b.newPage({viewport:{width:w,height:h}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); const tg=w+'x'+h+' '+theme;
   await p.goto(URL_); await p.waitForTimeout(1200);
   await p.evaluate(()=>{ window.PILOTAGE_PROJET={id:'P1',nom:'Résidence A',role:'admin',type:'entreprise_generale',global:true,projets:[{id:'P1',nom:'Résidence A',type:'entreprise_generale'}]}; window.PILOTAGE_RESUMES={liste:async()=>[],doc:async()=>null}; });
   await p.waitForTimeout(3000);
   await p.evaluate(t=>{ if(t==='sombre') setTheme('sombre'); state.niveaux=['RDC']; state.lotsProjet=[{id:'l1',nom:'Plâtrerie',famille:'',etape:''}];
    state.consultations=[{id:'CS1',titre:'TEST QA Cloisons',lot:'Plâtrerie',niveau:'RDC',zone:'',statut:'comparee',creeLe:'2026-11-01'}];
    finAll().push({id:'F1',type:'devis',numero:1,titre:'x',societe:'CERENN',montant:12000,date:'2026-11-02',lot:'Plâtrerie'},{id:'F2',type:'situation',numero:1,titre:'s',societe:'CERENN',montant:6000,date:'2026-11-20',lot:'Plâtrerie'},{id:'F3',type:'facture',numero:1,titre:'f',societe:'CERENN',montant:3000,date:'2026-11-25',lot:'Plâtrerie'});
    state.cautions=[{id:'C1',entreprise:'CERENN',lot:'Plâtrerie',marche:12000,avenants:0,taux:5,montant:600,statut:'demandee'}]; },theme);
   /* menu */
   const menu=await p.evaluate(()=>[...document.querySelectorAll('#tabMenu .tab')].filter(t=>!t.hidden&&getComputedStyle(t).display!=='none').map(t=>t.textContent.trim()));
   ok(!menu.some(t=>/Finance/i.test(t)),tg+' : plus de Finance dans le menu '+menu);
   ok(menu.some(t=>/Budget/.test(t)),tg+' : Budget dans le menu '+menu);
   if(CAPT&&w===390&&theme==='clair'){ await p.evaluate(()=>toggleTabMenu&&toggleTabMenu({stopPropagation(){}})); await p.waitForTimeout(400); await p.screenshot({path:path.join(CAPT,'menu-'+w+'-'+theme+'.png')}); await p.evaluate(()=>closeTabMenu()); }
   /* ancien lien Finance / Consultation / Budget */
   for(const k of ['finance','consultation','budget','refac']){ await p.evaluate(x=>showPage(x),k); await p.waitForTimeout(500);
    ok(await p.evaluate(()=>document.querySelector('.page.active').id==='page-refac'),tg+' : lien '+k+' mène à Budget'); }
   await p.waitForTimeout(1500);
   /* blocs présents */
   const T=await p.evaluate(()=>document.getElementById('page-refac').innerText);
   ok(/Budget/.test(T)&&/Consultation/.test(T),tg+' : titre Budget et Consultation');
   for(const [re,nom] of [[/Situations/,'Situations'],[/Devis, situations et factures/,'Devis, situations et factures'],[/Cautions bancaires/,'Cautions bancaires']]) ok(re.test(T),tg+' : bloc '+nom+' présent');
   /* repliés par défaut */
   const nOpen=await p.evaluate(()=>[...document.querySelectorAll('#page-refac details')].filter(d=>d.open).length);
   ok(nOpen===0,tg+' : tous les blocs repliés par défaut ('+nOpen+' ouverts)');
   if(CAPT&&[360,820,1180,844].includes(w)) await p.screenshot({path:path.join(CAPT,'budget-replie-'+w+'x'+h+'-'+theme+'.png'),fullPage:false});
   /* tout déplier */
   await p.click('#budBar [data-bud=open]'); await p.waitForTimeout(500);
   const st=await p.evaluate(()=>{ const L=[...document.querySelectorAll('#page-refac details')]; return {t:L.length,o:L.filter(d=>d.open).length}; });
   ok(st.t>0&&st.o===st.t,tg+' : Tout déplier ouvre tout ('+st.o+'/'+st.t+')');
   /* fonctionnel : les 3 types et pastilles */
   const dots=await p.evaluate(()=>{ const c=k=>getComputedStyle(document.querySelector('#finDocsWrap .fin-row.br-'+k+' .budDot')||document.body).backgroundColor; return {d:c('devis'),s:c('situation'),f:c('facture')}; });
   const rgb=s=>(s.match(/\d+/g)||[]).map(Number);
   const dd=rgb(dots.d), ss=rgb(dots.s), ff=rgb(dots.f);
   ok(theme==='sombre'?dd[0]>200:dd[0]<40,tg+' : pastille devis noire '+dots.d);
   ok(ss[1]>ss[0]&&ss[1]>ss[2],tg+' : pastille situation verte '+dots.s);
   ok(ff[2]>ff[0]&&ff[2]>ff[1],tg+' : pastille facture bleue '+dots.f);
   ok(await p.evaluate(()=>document.querySelectorAll('#finDocsWrap .fin-card .fin-card-title .budDot').length===3&&document.querySelectorAll('#finDocsWrap .fin-rib>summary .budDot').length===3&&document.querySelectorAll('#sitWrap #sitRib>summary .budDot').length===1),tg+' : pastilles dans totaux, en-têtes et lignes');
   ok(await p.evaluate(()=>!!document.querySelector('#cauWrap .cau-card')&&!!document.querySelector('#consWrap')&&document.querySelectorAll('#finDocsWrap .fin-row').length===3),tg+' : cautions, consultation, 3 pièces affichées');
   ok(await p.evaluate(()=>!document.querySelector('#page-refac .dimEye')),tg+' : aucun œil');
   /* cibles >= 44 px */
   const petit=await p.evaluate(()=>[...document.querySelectorAll('#budBar button,#page-refac summary')].filter(e=>e.getBoundingClientRect().height>0&&e.getBoundingClientRect().height<43.5).map(e=>e.textContent.trim().slice(0,30)));
   ok(petit.length===0,tg+' : cibles >= 44 px '+JSON.stringify(petit));
   /* pas de défilement horizontal */
   ok(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),tg+' : aucun défilement horizontal');
   if(CAPT&&[360,820,1180,844].includes(w)) await p.screenshot({path:path.join(CAPT,'budget-deplie-'+w+'x'+h+'-'+theme+'.png'),fullPage:true});
   /* tout replier + stabilité de la barre */
   const y0=await p.evaluate(()=>document.getElementById('budBar').getBoundingClientRect().top);
   await p.click('#budBar [data-bud=close]'); await p.waitForTimeout(500);
   ok(await p.evaluate(()=>[...document.querySelectorAll('#page-refac details')].every(d=>!d.open)),tg+' : Tout replier ferme tout');
   ok(await p.evaluate(y=>Math.abs(document.getElementById('budBar').getBoundingClientRect().top-y)<1,y0),tg+' : la barre ne bouge pas');
   /* fenêtre : Fermer */
   await p.evaluate(()=>cauForm()); await p.waitForTimeout(300);
   ok(await p.evaluate(()=>/Fermer/.test(document.getElementById('modalBody').innerText)),tg+' : fenêtre avec Fermer'); await p.evaluate(()=>closeModal());
   ok(errs.length===0,tg+' : erreurs de page '+errs.join('|'));
   await p.close();
  }
 }
 await b.close(); console.log(n+' contrôles, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
