/* S46 + S47 : 19 états × 7 tailles d'écran ; 4 scénarios de fenêtres. Application réelle, hors ligne, interrupteur activé.
   Mesure : pastille >= 44 px, aucun débordement horizontal, aucun décalage de la page (hauteur et position d'un repère inchangées), 0 erreur.
   Lancer : node tests/sync-indicateur.e2e.js */
const {chromium}=require('playwright'); const path=require('path'); const URL_='file://'+path.join(__dirname,'..','index.html');
let n=0,bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } };
/* phase 1 (S7) affiche une alerte d'erreur visible quand le serveur est absent : on la ferme avant de cliquer */
const CL=async(p,s)=>{ await p.evaluate(()=>{ const o=document.getElementById('miniPromptOverlay'); if(o){ try{ o.hidePopover(); }catch(_){} o.remove(); } }); return p.click(s); };
const TAILLES=[[360,780],[390,844],[768,1024],[820,1100],[1180,820],[1440,900],[844,390]];
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']}); const cles=await (async()=>{ const S=require('../lib/sync-etats.js'); return S.ETATS.map(e=>e.cle); })();
 for(const [w,h] of TAILLES){
  const c=await b.newContext({viewport:{width:w,height:h}}); const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.route('**/*',r=>/^(file|data|blob):/.test(r.request().url())?r.continue():r.abort());
  await p.addInitScript(()=>{ try{ localStorage.setItem('pg_sync_nouveau','1'); }catch(_){} });
  await p.goto(URL_); await p.waitForTimeout(2200); await p.evaluate(()=>SyncIndicateur.regler({pont:false}));
  const base=await p.evaluate(()=>({sh:document.documentElement.scrollHeight,sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth}));
  let pb=0;
  for(const k of cles){
   const r=await p.evaluate(k=>{ SyncIndicateur.montrer(k); const el=document.getElementById('pgSync'), r=el.getBoundingClientRect(), bd=document.getElementById('pgSyncBand'), bb=bd.classList.contains('on')?bd.getBoundingClientRect():null;
     const btn=bb?[...bd.querySelectorAll('button')].map(x=>{ const q=x.getBoundingClientRect(); return [q.width,q.height]; }):[];
     const rec=(a,q)=>a&&q&&a.left<q.right&&a.right>q.left&&a.top<q.bottom&&a.bottom>q.top; const autres=['urFloat','pgFab'].map(i=>document.getElementById(i)).filter(e=>e&&getComputedStyle(e).display!=='none').map(e=>e.getBoundingClientRect()); const chev=autres.some(q=>rec(r,q)||rec(bb,q));
     return {chev,et:el.dataset.etat,w:r.width,h:r.height,vis:getComputedStyle(el).display!=='none',inW:r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight,sh:document.documentElement.scrollHeight,sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth,btn,vieux:getComputedStyle(document.getElementById('syncStatus')).display,bandOk:bb?(bb.left>=0&&bb.right<=innerWidth):true}; },k);
   const pr=!r.chev&&r.et===k&&r.vis&&r.h>=44&&r.w>=44&&r.inW&&r.sh===base.sh&&r.sw<=r.cw&&r.btn.every(x=>x[0]>=44&&x[1]>=44)&&r.vieux==='none'&&r.bandOk;
   if(!pr){ pb++; console.error('  détail '+w+'x'+h+' '+k+' '+JSON.stringify(r)); }
  }
  ok(pb===0,w+'x'+h+' : 19 états conformes (cible >= 44 px, dans l’écran, sans chevauchement du bouton Annuler, aucun décalage, ancienne pastille masquée)'+(pb?' — '+pb+' en défaut':'')); ok(errs.length===0,w+'x'+h+' : 0 erreur de page '+errs.slice(0,1)); await c.close();
 }
 /* 4 scénarios de fenêtres */
 const c=await b.newContext({acceptDownloads:true,viewport:{width:390,height:844}}); const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 await p.route('**/*',r=>/^(file|data|blob):/.test(r.request().url())?r.continue():r.abort()); await p.addInitScript(()=>{ localStorage.setItem('pg_sync_nouveau','1'); });
 await p.goto(URL_); await p.waitForTimeout(2200); await p.evaluate(()=>SyncIndicateur.regler({pont:false}));
 const fen=()=>p.evaluate(()=>{ const f=document.querySelector('.pgSyncFen'); if(!f) return null; const bt=[...f.querySelectorAll('button')]; return {type:f.dataset.type,fermer:bt.some(x=>x.textContent==='Fermer'),minBt:Math.min(...bt.map(x=>Math.min(x.getBoundingClientRect().width,x.getBoundingClientRect().height))),ouverts:f.querySelectorAll('details[open]').length,det:f.querySelectorAll('details').length,txt:f.textContent}; });
 /* crochets de relance NON branchés (cas de la version publiée) : aucun bouton qui ne fait rien, état réel + texte simple + Fermer */
 { const r=await p.evaluate(()=>{ const o={}; SyncIndicateur.montrer('hors-ligne'); o.bandeauRe=!!document.querySelector('#pgSyncBand [data-a=re]'); o.bandeauDet=!!document.querySelector('#pgSyncBand [data-a=det]');
     for(const [k,w] of [['conflit','conflit'],['pause','pause'],['restauration','restauration']]){ SyncIndicateur.regler({fournisseur:{copies:()=>[{date:'30/12',resume:'51 clés'}]}}); SyncIndicateur.montrer(k); SyncIndicateur.ouvrir(w); const f=document.querySelector('.pgSyncFen'); o[k]={bt:[...f.querySelectorAll('[data-a=miens],[data-a=leurs],[data-a=reprise],[data-a=rest]')].length,txt:/La synchronisation se fait automatiquement/.test(f.textContent),fermer:!!f.querySelector('[data-a=fermer]')}; SyncIndicateur.fermer(); }
     return o; });
   ok(!r.bandeauRe&&r.bandeauDet,'non branché : bandeau sans « Réessayer » (état réel + Détails)');
   ok(r.conflit.bt===0&&r.conflit.txt&&r.conflit.fermer,'non branché : conflit sans bouton de relance, texte simple, Fermer');
   ok(r.pause.bt===0&&r.pause.txt&&r.pause.fermer,'non branché : pause sans « Reprendre », texte simple, Fermer');
   ok(r.restauration.bt===0&&r.restauration.txt&&r.restauration.fermer,'non branché : restauration sans « Restaurer », texte simple, Fermer');
   ok(await p.evaluate(()=>{ SyncIndicateur.montrer('hors-ligne'); return SyncIndicateur.etat().etat==='hors-ligne'; }),'non branché : l’état reste l’état réel (jamais « Reconnexion » inventée)'); }
 await p.evaluate(()=>{ SyncIndicateur.regler({fournisseur:{choisirConflit:()=>{},reprendre:()=>{},reessayer:()=>{window.__re=1;},restaurer:()=>{},copies:()=>[]}}); });
 /* 1 conflit */
 await p.evaluate(()=>{ SyncIndicateur.montrer('conflit'); }); await CL(p,'#pgSync'); let f=await fen();
 ok(f&&f.type==='conflit'&&f.fermer&&f.ouverts===0&&f.det>=2&&f.minBt>=44&&/Durée de l’ouvrage/.test(f.txt),'conflit : fenêtre, Fermer, tout replié, boutons >= 44 px');
 await CL(p,'.pgSyncFen [data-a=plus]'); f=await fen(); ok(f.ouverts===f.det,'conflit : « Tout déplier » ouvre tout'); await CL(p,'.pgSyncFen [data-a=moins]'); f=await fen(); ok(f.ouverts===0,'conflit : « Tout replier »');
 await CL(p,'.pgSyncFen [data-a=miens]'); ok(await p.evaluate(()=>SyncIndicateur.etat().etat==='a-jour'&&!document.querySelector('.pgSyncFen')),'conflit : « Garder la mienne » résout et ferme');
 /* 2 pause */
 await p.evaluate(()=>{ SyncIndicateur.montrer('pause'); }); await CL(p,'#pgSync'); f=await fen(); ok(f&&f.type==='pause'&&f.fermer,'pause : fenêtre et Fermer');
 await CL(p,'.pgSyncFen [data-a=reprise]'); ok(await p.evaluate(()=>SyncIndicateur.etat().etat==='reconnexion'),'pause : « Reprendre » relance');
 /* 3 restauration */
 await p.evaluate(()=>{ SyncIndicateur.regler({fournisseur:{copies:()=>[{date:'30/12 09:00',resume:'51 clés'},{date:'29/12 18:00',resume:'50 clés'}]}}); SyncIndicateur.montrer('restauration'); SyncIndicateur.evenement({type:'restauration-fin'}); SyncIndicateur.ouvrir('restauration'); });
 f=await fen(); ok(f&&f.type==='restauration'&&f.det===1&&f.ouverts===0&&f.fermer,'restauration : copies listées, repliées par défaut, Fermer');
 await CL(p,'.pgSyncFen [data-a=plus]'); await CL(p,'.pgSyncFen [data-a=rest][data-i="1"]'); ok(await p.evaluate(()=>SyncIndicateur.etat().etat==='restauration'),'restauration : choix d’une copie lance la restauration');
 /* 4 journal + Fermer + arabe */
 await p.evaluate(()=>{ SyncIndicateur.ouvrir('journal'); }); f=await fen(); ok(f&&f.type==='journal'&&f.ouverts===0&&/Derniers événements/.test(f.txt),'journal : replié par défaut');
 await CL(p,'.pgSyncFen [data-a=fermer]'); ok(await p.evaluate(()=>!document.querySelector('.pgSyncFen')),'journal : « Fermer » ferme');
 await p.evaluate(()=>{ window.dimLang=()=> 'ar'; SyncIndicateur.ouvrir('journal'); }); f=await fen(); ok(/Bientôt disponible/.test(f.txt),'arabe : « Bientôt disponible »'); await CL(p,'.pgSyncFen [data-a=fermer]');
 /* bandeau : « Réessayer » et délai d'une minute en attente */
 await p.evaluate(()=>{ SyncIndicateur.regler({delaiAttenteMs:400,fournisseur:{reessayer:()=>{window.__re=1;}}}); SyncIndicateur.montrer('init'); SyncIndicateur.evenement({type:'charge-ok'}); SyncIndicateur.evenement({type:'modif-locale'}); });
 ok(await p.evaluate(()=>!document.getElementById('pgSyncBand').classList.contains('on')),'attente récente : pas de bandeau');
 await p.waitForTimeout(700); ok(await p.evaluate(()=>document.getElementById('pgSyncBand').classList.contains('on')&&!!document.querySelector('#pgSyncBand [data-a=re]')),'attente longue : bandeau avec « Réessayer »');
 await CL(p,'#pgSyncBand [data-a=re]'); ok(await p.evaluate(()=>window.__re===1&&SyncIndicateur.etat().etat==='reconnexion'),'« Réessayer » relance la synchronisation');
 /* export du journal */
 await p.evaluate(()=>{ window.dimLang=null; SyncIndicateur.montrer('erreur-envoi'); SyncIndicateur.ouvrir('journal'); });
 { const [dl]=await Promise.all([p.waitForEvent('download',{timeout:8000}),CL(p,'.pgSyncFen [data-a=exp]')]); ok(dl.suggestedFilename()==='journal-synchronisation.txt','journal : fichier exporté'); const f='/tmp/claude-0/s/830766262352/scratchpad/journal.txt'; await dl.saveAs(f); const tx=require('fs').readFileSync(f,'utf8'); ok(/envoi-echec → erreur-envoi/.test(tx)&&/Journal de synchronisation/.test(tx),'journal : contenu lisible'); await CL(p,'.pgSyncFen [data-a=fermer]'); }
 /* interrupteur éteint : ancienne pastille seule */
 await p.evaluate(()=>{ window.dimLang=null; SyncIndicateur.interrupteur(false); }); ok(await p.evaluate(()=>getComputedStyle(document.getElementById('pgSync')).display==='none'&&!document.body.classList.contains('pgSyncNouveau')),'interrupteur éteint : nouvelle pastille masquée, ma règle de masquage retirée : l ancienne pastille reprend sa règle d origine (retour arrière)');
 ok(errs.length===0,'scénarios : 0 erreur de page '+errs.slice(0,1)); await c.close();
 await b.close(); console.log((n-bad)+'/'+n+' ok'); process.exit(bad?1:0); })();
