/* Synchronisation automatique : plus de fenêtre « quelle version garder ? ». Double du serveur en mémoire, aucun réseau.
   Lancer : node tests/sync-auto.e2e.js */
const {chromium}=require('playwright'); const path=require('path');
const URL_='file://'+path.join(__dirname,'..','index.html'); let n=0, bad=0;
const ok=(c,m)=>{ n++; if(!c){ bad++; console.error('ECHEC : '+m); } else console.log('ok : '+m); };
const DOUBLE=(a)=>{
 window.__S={m:new Map(Object.entries(a.init||{})),ops:[]}; window.__dlg=0; ['alert','confirm','prompt'].forEach(k=>{ window[k]=()=>{ window.__dlg++; return true; }; });
 window.PILOTAGE_SB=async()=>({doc:p=>({
  get:async()=>{ const m=window.__S.m; return m.has(p)?{exists:true,data:()=>JSON.parse(JSON.stringify(m.get(p)))}:{exists:false,data:()=>undefined}; },
  set:async o=>{ window.__S.ops.push(['set',p]); window.__S.m.set(p,JSON.parse(JSON.stringify(o))); },
  delete:async()=>{ window.__S.ops.push(['del',p]); window.__S.m.delete(p); } })});
 window.PILOTAGE_PROJET={id:'TEST',nom:'TEST',type:'bureau_etudes',mrole:'admin',global:true,projets:[{id:'TEST',nom:'TEST'}]};
 try{ localStorage.setItem('pilotage_pid','TEST'); if(a.local){ localStorage.setItem('pilotage_state',a.local); localStorage.setItem('pilotage_synced',a.synced?'1':'0'); } }catch(e){}
 window.protReload=()=>{};
};
const tk=(p,k)=>Array.from({length:k},(_,i)=>({id:p+i,quoi:'Ouvrage '+p+i,niveau:'R+0',etat:'afaire',pct:0}));
function morceaux(obj){ const str=JSON.stringify(obj); return {'pilotage/p0':{s:str},'pilotage/meta':{n:1,ts:'2026-12-01T10:00:00.000Z',size:str.length}}; }
(async()=>{
 const b=await chromium.launch({args:['--no-sandbox','--allow-file-access-from-files']});
 async function cas(nom,enLigne,local,synced){
  const p=await b.newPage({viewport:{width:390,height:900}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());
  await p.addInitScript(DOUBLE,{init:enLigne?morceaux(enLigne):{},local:local?JSON.stringify(local):null,synced});
  await p.goto(URL_); await p.waitForTimeout(4500);
  const r=await p.evaluate(()=>{ const m=window.__S.m.get('pilotage/p0'); let srv=null; try{ srv=m&&JSON.parse(m.s); }catch(e){}
   return {modal:document.getElementById('modalBody').innerText,open:!!document.querySelector('.modal-overlay.open,#modal.open,.modal.open'),t:state.tasks.map(x=>x.id),srv:srv&&(srv.tasks||[]).map(x=>x.id),ecrits:window.__S.ops.filter(o=>o[0]==='set'&&/pilotage\/p\d/.test(o[1])).length,dlg:window.__dlg,bak:!!localStorage.getItem('pilotage_bak_remote')||!!localStorage.getItem('pilotage_bak_local')}; });
  ok(!/quelle version|Synchronisation :/i.test(r.modal),nom+' : aucune fenêtre de choix'); ok(r.dlg===0,nom+' : aucun alert/confirm'); ok(errs.length===0,nom+' : aucune erreur '+errs.slice(0,2).join('|'));
  await p.close(); return r;
 };
 const base={projet:{id:'TEST',nom:'TEST'}};
 /* 1. local plus riche (cas réel : 0 en ligne, 4 sur l'appareil) */
 let r=await cas('local plus riche',Object.assign({tasks:[]},base),Object.assign({tasks:tk('L',4)},base),false);
 ok(r.t.length===4,'local plus riche : les 4 ouvrages de l’appareil sont gardés ('+r.t.length+')');
 ok(r.srv&&r.srv.length===4&&r.ecrits>0,'local plus riche : les 4 ouvrages sont envoyés en ligne ('+(r.srv&&r.srv.length)+')');
 /* 2. en ligne plus riche */
 r=await cas('en ligne plus riche',Object.assign({tasks:tk('R',30)},base),Object.assign({tasks:tk('L',2)},base),false);
 ok(r.t.length===32&&r.srv&&r.srv.length===32,'en ligne plus riche : rien perdu ('+r.t.length+' sur l’appareil, '+(r.srv&&r.srv.length)+' en ligne)');
 /* 3. identiques */
 const same=Object.assign({tasks:tk('S',10)},base);
 r=await cas('identiques',same,same,true);
 ok(r.t.length===10&&r.srv&&r.srv.length===10,'identiques : rien ne change (10 ouvrages partout)');
 /* 4. appareil neuf (jamais synchronisé) : on prend la version en ligne, on n'envoie rien */
 r=await cas('appareil neuf',Object.assign({tasks:tk('R',12)},base),null,false);
 ok(r.t.length===12&&r.srv&&r.srv.length===12&&r.t.every(x=>/^R/.test(x)),'appareil neuf : version en ligne reprise sans mélange ('+r.t.length+')');
 await b.close(); console.log(n+' vérifications, '+bad+' échec(s)'); process.exit(bad?1:0);
})();
