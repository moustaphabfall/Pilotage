/* S17 + S18 dans l'application réelle (hors ligne, faux PILOTAGE_BLOBS en mémoire) : export complet -> fichier téléchargé -> relecture -> mêmes clés et mêmes fichiers.
   Aucun réseau, aucune écriture Supabase. Lancer : node tests/sauvegarde-complete.e2e.js */
const {chromium}=require('playwright'); const path=require('path'); const fs=require('fs');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0,bad=0; const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } else console.log('ok : '+m); };
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox']}); const c=await b.newContext({acceptDownloads:true,viewport:{width:1180,height:820}}); const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 await p.route('**/*',r=>/^(file|data|blob):/.test(r.request().url())?r.continue():r.abort());
 await p.goto(URL_); await p.waitForTimeout(2500);
 await p.evaluate(()=>{ const mag={}; window.__mag=mag; let k=0; window.PILOTAGE_BLOBS={ upload:async b=>{ const id='r'+(++k); mag[id]=b; return {id}; }, fetch:async id=>mag[id]?{ok:true,blob:async()=>mag[id]}:{ok:false} };
   mag.p1=new Blob([new Uint8Array(3000).map((_,i)=>i%251)],{type:'application/pdf'}); mag.p2=new Blob(['bonjour'],{type:'text/plain'});
   state.ged=state.ged||[]; state.ged.push({id:'GX1',fichier:{id:'p1',name:'plan.pdf',type:'application/pdf',size:3000}},{id:'GX2',fichier:{id:'p2',name:'note.txt',type:'text/plain',size:7}}); });
 const cles0=await p.evaluate(()=>Object.keys(state).length);
 const [dl]=await Promise.all([p.waitForEvent('download',{timeout:15000}),p.evaluate(()=>exportComplet())]);
 const f='/tmp/claude-0/s/830766262352/scratchpad/sauv-complete.json'; await dl.saveAs(f); const a=JSON.parse(fs.readFileSync(f,'utf8'));
 ok(/sauvegarde-complete-/.test(dl.suggestedFilename()),'fichier téléchargé : '+dl.suggestedFilename());
 ok(a.format==='pilotage-sauvegarde-complete'&&a.compteurs.cles===cles0,'toutes les clés exportées ('+cles0+')');
 ok(a.pieces.length>=2&&a.compteurs.manquantes===0,'2 pièces jointes incluses, 0 manquante');
 const msg=await p.evaluate(()=>(document.getElementById('miniPromptMsg')||{}).textContent||''); ok(/Sauvegarde complète : \d+ clés, \d+ pièces?/.test(msg),'message de réussite exact : '+msg.slice(0,80));
 /* relecture dans un état vierge de pièces */
 await p.evaluate(()=>{ for(const k of Object.keys(window.__mag)) delete window.__mag[k]; });
 await p.evaluate(a=>importerComplet(a),a); await p.waitForTimeout(800);
 const r=await p.evaluate(async()=>{ const L=state.ged.filter(x=>x.id==='GX1'||x.id==='GX2'); const out=[]; for(const g of L){ const o=await window.PILOTAGE_BLOBS.fetch(g.fichier.id); out.push({ok:o.ok,t:o.ok?(await(await o.blob()).size):0,name:g.fichier.name}); } return {out,cles:Object.keys(state).length}; });
 ok(r.out.length===2&&r.out.every(x=>x.ok)&&r.out[0].t===3000&&r.out[1].t===7,'restauration : 2 fichiers relus avec la bonne taille');
 ok(r.cles>=cles0,'clés après restauration : '+r.cles+' (>= '+cles0+')');
 /* fichier altéré : refusé, état intact */
 const avant=await p.evaluate(()=>JSON.stringify(state).length); a.etat.ged=[]; await p.evaluate(a=>importerComplet(a),a); await p.waitForTimeout(300);
 ok(await p.evaluate(()=>/Fichier refusé/.test((document.getElementById('miniPromptMsg')||{}).textContent||'')),'fichier altéré : refusé avec message');
 ok(await p.evaluate(()=>JSON.stringify(state).length)===avant,'état inchangé après refus');
 ok(errs.length===0,'aucune erreur de page '+errs.slice(0,2).join('|'));
 await b.close(); console.log(n-bad+'/'+n+' ok'); process.exit(bad?1:0); })();
