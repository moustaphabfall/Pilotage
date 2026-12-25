/* Faux serveur en mémoire pour simuler plusieurs utilisateurs sur le même projet, sans réseau.
   Il remplace la bibliothèque supabase-js (adresse CDN interceptée) par un faux client qui parle à ce serveur,
   d'après l'usage qu'en fait supabase-adapter.js (tables docs, projets, projet_membres, profiles, rpc, channel).
   Aucune écriture réelle : tout vit dans la mémoire du test. */
const http=require('http'), fs=require('fs'), path=require('path');
const RACINE=path.join(__dirname,'..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json','.woff2':'font/woff2','.webp':'image/webp'};
function serveur(){ return new Promise(res=>{ const s=http.createServer((rq,rs)=>{ let p=decodeURIComponent(rq.url.split('?')[0]); if(p==='/') p='/index.html'; const f=path.join(RACINE,p); if(!f.startsWith(RACINE)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){ rs.writeHead(404); return rs.end(); } rs.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'}); fs.createReadStream(f).pipe(rs); }).listen(0,'127.0.0.1',()=>res({srv:s,url:'http://127.0.0.1:'+s.address().port+'/'})); }); }

/* le « serveur » : état partagé par tous les clients */
function creerBase(opt){
  opt=opt||{};
  const B={PID:'P1', docs:new Map(), ecritures:[], clients:new Set(), users:{A:{id:'ua',nom:'Alice (proprio)'},B:{id:'ub',nom:'Ibrahim'}}, horloge:0};
  B.tasks=n=>{ const t=[]; for(let i=0;i<n;i++) t.push({id:'T-'+i,quoi:'Ouvrage '+i,niveau:'R+0',etat:'afaire',pct:0}); return t; };
  B.poser=(path,data,par)=>{ B.docs.set(path,{data:JSON.parse(JSON.stringify(data)),updated_by:par||null,updated_at:new Date(Date.now()+(++B.horloge)).toISOString()}); };
  B.etatInitial=(etat)=>{ const str=JSON.stringify(etat); B.poser('pilotage/p0',{s:str},'ua'); B.poser('pilotage/meta',{n:1,ts:new Date(Date.now()-60000).toISOString(),size:str.length,v:2},'ua'); };
  B.etatInitial(opt.etat||{tasks:B.tasks(20),missions:[]});
  B.meta=()=>B.docs.get('pilotage/meta').data;
  B.nbMeta=()=>B.ecritures.filter(e=>e.path==='pilotage/meta'&&e.op!=='annonce').length;
  /* traite une requête du faux client ; "u" = id de l'utilisateur qui l'émet */
  B.requete=(u,q)=>{
    const ok=(data)=>({data:data===undefined?null:data,error:null});
    if(q.rpc){ if(q.rpc==='pj_essai_statut') return ok({essai:false,expire:false}); return ok(null); }
    const eqs=q.eq||{}, T=q.table;
    if(T==='profiles'){ const us=Object.values(B.users).find(x=>x.id===eqs.id); return ok(us?{nom:us.nom,role:us.role||'admin',approuve:true}:null); }
    if(T==='projets'){ const PL=B.projets||[{id:B.PID,nom:'BA test',type:'entreprise_generale'}]; if(q.op==='select') return ok(q.single?Object.assign({},PL.find(x=>x.id===(eqs.id||B.PID))||PL[0]):PL.map(x=>Object.assign({hebergement:null,types_autorises:null,archive:false},x))); return ok(null); }
    if(T==='projet_membres'){ return ok(q.single?null:(B.projets||[{id:B.PID}]).filter(x=>eqs.projet_id===undefined||x.id===eqs.projet_id).map(x=>Object.assign({projet_id:x.id,role:'admin',fonctions:{},valide_jusqu:null,actif:true,types_autorises:null,fonction:'',lots:null,user_id:u},(B.membres||{})[x.id]||{}))); }   /* B.membres : réglages de membre par projet (rôle, fonction, actif…) pour simuler une invitation */
    if(T==='media'){ B.media=B.media||new Map(); if(q.op==='upsert'){ const row=q.payload; if(!B.media.has(row.id)) B.media.set(row.id,row.data); return ok(null); } if(q.op==='select'){ if(eqs.id!==undefined){ const d=B.media.get(eqs.id); return ok(d?{data:d}:null); } return ok([...(B.media||new Map()).keys()].map(id=>({id}))); } return ok(null); }
    if(T==='docs'){
      if(q.op==='select'){ const r=[]; B.docs.forEach((v,k)=>{ if(eqs.path!==undefined&&eqs.path!==k) return; r.push({projet_id:B.PID,path:k,data:v.data,updated_by:v.updated_by,updated_at:v.updated_at}); }); return ok(q.single?(r[0]||null):r); }
      if(q.op==='upsert'){ const row=q.payload; const ancien=B.docs.get(row.path); const annonce=row.path==='pilotage/meta'&&row.data&&row.data.prochain; B.poser(row.path,row.data,u); B.ecritures.push({u,path:row.path,op:annonce?'annonce':'ecrit',t:Date.now()}); if(row.path==='pilotage/meta') B.diffuser(u); return ok(null); }
      if(q.op==='delete'){ B.docs.delete(eqs.path); B.ecritures.push({u,path:eqs.path,op:'del',t:Date.now()}); return ok(null); }
    }
    return ok(q.single?null:[]);
  };
  B.diffuser=(auteur)=>{ B.clients.forEach(c=>{ c.evaluate(()=>{ try{ (window.__rt||[]).forEach(f=>f()); }catch(e){} }).catch(()=>{}); }); };
  return B;
}

/* script injecté dans la page : faux supabase-js */
const FAUX_CLIENT=`
window.supabase={createClient:function(){
 const U=window.__user; const md=U.profilVide?{}:Object.assign({prenom:String(U.nom||'').split(' ')[0],nom_famille:'Test',societe:'Société test',activites:['ing','con'],metiers:['Ingénieur structure','Conducteur de travaux']},U.md||{},U.persist?JSON.parse(localStorage.getItem('__md_'+U.id)||'{}'):{}); const sess={access_token:'jeton-'+U.id,user:{id:U.id,email:U.id+'@test.local',user_metadata:md}};
 function req(q){ return window.__srv(JSON.stringify(q)).then(r=>JSON.parse(r)); }
 function builder(table){ const q={table,op:'select',eq:{}}; const b={
  select(){ if(q.op==='upsert'||q.op==='insert'||q.op==='update'){ return b; } q.op='select'; return b; },
  eq(k,v){ q.eq[k]=v; return b; }, in(){ return b; }, order(){ return b; }, limit(){ return b; }, neq(){ return b; }, gte(){ return b; }, lte(){ return b; }, is(){ return b; },
  maybeSingle(){ q.single=true; return b; }, single(){ q.single=true; return b; },
  upsert(p){ q.op='upsert'; q.payload=p; return b; }, insert(p){ q.op='insert'; q.payload=p; return b; }, update(p){ q.op='update'; q.payload=p; return b; }, delete(){ q.op='delete'; return b; },
  then(ok,ko){ return req(q).then(ok,ko); } }; return b; }
 return {
  auth:{ getSession:async()=>({data:{session:sess}}), getUser:async()=>({data:{user:sess.user}}), updateUser:async o=>{ if(o&&o.data){ Object.assign(sess.user.user_metadata,o.data); if(U.persist) localStorage.setItem('__md_'+U.id,JSON.stringify(Object.assign(JSON.parse(localStorage.getItem('__md_'+U.id)||'{}'),o.data))); } (window.__majProfil=window.__majProfil||[]).push(o); return {data:{user:sess.user},error:null}; }, refreshSession:async()=>({data:{session:sess}}), onAuthStateChange(){ return {data:{subscription:{unsubscribe(){}}}}; }, signOut:async()=>({}), signInWithPassword:async()=>({data:{session:sess}}) },
  from:builder,
  rpc:(n,a)=>req({rpc:n,args:a}),
  channel(){ const ch={ on(t,f,cb){ (window.__rt=window.__rt||[]).push(()=>cb({})); return ch; }, subscribe(){ return ch; }, unsubscribe(){} }; return ch; },
  removeChannel(){},
  storage:{ from(){ return { upload:async()=>({error:null}), download:async()=>({error:{message:'absent'}}), list:async()=>({data:[],error:null}), remove:async()=>({}) }; } }
 };
}};`;

/* ouvre un client (un utilisateur dans son propre contexte de navigateur). mesures : rechargements et re-rendus */
async function ouvrirClient(browser,base,url,qui,opt){
  opt=opt||{};
  const ctx=opt.ctx||await browser.newContext({viewport:{width:1100,height:800},serviceWorkers:'block'});
  const page=await ctx.newPage();
  const m={charges:0,rendus:0,erreurs:[],navs:0};
  page.on('pageerror',e=>m.erreurs.push(e.message));
  page.on('framenavigated',f=>{ if(f===page.mainFrame()) m.navs++; });
  page.on('load',()=>{ m.charges++; });
  await page.route('**/*',r=>{ const u=r.request().url(); if(u.startsWith(url)) return r.continue(); if(/supabase\.min\.js/.test(u)) return r.fulfill({contentType:'text/javascript',body:FAUX_CLIENT}); if(/\/auth\/v1\/settings/.test(u)) return r.fulfill({contentType:'application/json',body:'{"external":{}}'}); return r.abort(); });
  await page.exposeFunction('__srv',async s=>JSON.stringify(base.requete(base.users[qui].id,JSON.parse(s))));
  await page.exposeFunction('__rendu',()=>{ m.rendus++; });
  await page.addInitScript(u=>{ window.__user=u; try{ localStorage.setItem('pg_projet','P1'); }catch(e){} },base.users[qui]);
  await page.addInitScript(()=>{ document.addEventListener('DOMContentLoaded',()=>{ const t=setInterval(()=>{ if(typeof window.renderAll==='function'&&!window.__rwrap){ window.__rwrap=1; const o=window.renderAll; window.renderAll=function(){ try{ window.__rendu(); }catch(e){} return o.apply(this,arguments); }; clearInterval(t); } },50); }); });
  base.clients.add(page);
  await page.goto(url);
  return {ctx,page,m,qui};
}
module.exports={serveur,creerBase,ouvrirClient};
