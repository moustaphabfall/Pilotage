/* Phase 3 : extension du faux serveur (tests/_faux-serveur.js, NON modifie, partage avec les phases 1 et 10).
   Ajoute, par client : latence et debit imposes, mode hors ligne, canal Realtime que l'on peut ouvrir/fermer (avec etat SUBSCRIBED/CLOSED),
   interrupteur pilotage_rt2, pages "masquees" (onglet en arriere-plan), et un journal des lectures/ecritures par utilisateur.
   Aucune donnee reelle, aucun reseau. */
const S=require('./_faux-serveur.js');
const att=ms=>new Promise(r=>setTimeout(r,ms));
const pct=(a,p)=>{ const s=a.slice().sort((x,y)=>x-y); return s.length?s[Math.min(s.length-1,Math.ceil(p*s.length)-1)]:NaN; };

/* base : le diffuseur envoie maintenant la version dans la charge utile, comme Realtime ; journal des requetes par utilisateur */
function creerBase(opt){
  const B=S.creerBase(opt); B.lectures={}; B.ecrits={}; B.pulls={}; B.metaEcrits=0; B.diffusions=0;
  const orig=B.requete;
  B.requete=(u,q)=>{ if(q&&q.table==='docs'){ if(q.op==='select'){ B.lectures[u]=(B.lectures[u]||0)+1; B.lectures.__meta=B.lectures.__meta||{}; if(q.eq&&q.eq.path==='pilotage/meta') B.lectures.__meta[u]=(B.lectures.__meta[u]||0)+1; } if(q.op==='select'&&q.eq&&q.eq.path==='pilotage/p0') B.pulls[u]=(B.pulls[u]||0)+1; if(q.op==='upsert') B.ecrits[u]=(B.ecrits[u]||0)+1; } return orig(u,q); };
  B.diffuser=(auteur)=>{ B.diffusions++; const ts=(B.docs.get('pilotage/meta')||{data:{}}).data.ts||null; B.clients.forEach(c=>{ c.evaluate(({ts,auteur})=>{ try{ (window.__rt||[]).forEach(f=>f({new:{data:{ts},updated_by:auteur}})); }catch(e){} },{ts,auteur}).catch(()=>{}); }); };
  return B;
}
/* script injecte AVANT la page : canal controlable, latence/debit/hors ligne sur __srv, visibilite simulee */
const INIT=`(function(){
 window.__net={lat:0,bps:0,hors:false,canal:true,etat:'SUBSCRIBED',lectures:0};
 window.__cbs=[]; window.__statut=[];
 var _srv; Object.defineProperty(window,'__srv',{configurable:true,get:function(){ return _srv; },set:function(f){ _srv=async function(s){ var N=window.__net;
   if(N.hors) throw new Error('hors ligne');
   var d=N.lat+(N.bps?s.length*8/N.bps*1000:0); if(d) await new Promise(function(r){ setTimeout(r,d); });
   var r=await f(s); if(N.hors) throw new Error('hors ligne');
   var d2=N.lat+(N.bps?r.length*8/N.bps*1000:0); if(d2) await new Promise(function(r2){ setTimeout(r2,d2); }); return r; }; }});
 var vis='visible'; Object.defineProperty(document,'visibilityState',{configurable:true,get:function(){ return vis; }});
 window.__visible=function(v){ vis=v?'visible':'hidden'; document.dispatchEvent(new Event('visibilitychange')); };
 window.__canal=function(ouvert){ var N=window.__net; N.canal=ouvert; N.etat=ouvert?'SUBSCRIBED':'CLOSED'; window.__statut.forEach(function(cb){ try{ cb(N.etat); }catch(e){} }); };
 /* le faux client de _faux-serveur.js est remplace par une enveloppe dont channel() est pilotable */
 var _sb; Object.defineProperty(window,'supabase',{configurable:true,get:function(){ return _sb; },set:function(v){ _sb={createClient:function(){ var c=v.createClient.apply(this,arguments);
   c.channel=function(){ var ch={ on:function(t,f,cb){ (window.__rt=window.__rt||[]).push(function(p){ if(window.__net.canal) cb(p||{}); }); return ch; }, subscribe:function(cb){ if(cb){ window.__statut.push(cb); setTimeout(function(){ cb(window.__net.etat); },0); } return ch; }, unsubscribe:function(){} }; return ch; };
   return c; }}; }});
})();`;
async function ouvrir(b,base,url,qui,o){
  o=o||{}; const ctx=await b.newContext({viewport:{width:1100,height:800},serviceWorkers:'block'});
  await ctx.addInitScript(INIT);
  if(o.rt2!==false) await ctx.addInitScript(on=>{ try{ if(on) localStorage.setItem('pilotage_rt2','1'); }catch(e){} },o.rt2!==false);
  const c=await S.ouvrirClient(b,base,url,qui,{ctx});
  c.net=(p)=>c.page.evaluate(p=>Object.assign(window.__net,p),p);
  c.rt2=(on)=>c.page.evaluate(on=>{ if(on) localStorage.setItem('pilotage_rt2','1'); else localStorage.removeItem('pilotage_rt2'); },on);
  c.canal=(ouvert)=>c.page.evaluate(o=>window.__canal(o),ouvert);
  c.visible=(v)=>c.page.evaluate(v=>window.__visible(v),v);
  c.valeur=(i)=>c.page.evaluate(i=>state.tasks[i].quoi,i);
  c.poser=(i,v)=>c.page.evaluate(([i,v])=>{ state.tasks[i].quoi=v; persist(); },[i,v]);
  c.empreinte=()=>c.page.evaluate(()=>{ var s=lightJSON(state), h=0; for(var i=0;i<s.length;i++) h=(h*31+s.charCodeAt(i))|0; return h+':'+s.length; });
  c.attendre=async(i,v,max)=>{ const t0=Date.now(); while(Date.now()-t0<(max||45000)){ if(await c.valeur(i)===v) return Date.now()-t0; await att(100); } return null; };
  return c;
}
async function amorcer(b,base,url){ const W=await S.ouvrirClient(b,base,url,'A'); await att(7000); await W.ctx.close(); }
function etatServeur(base){ const m=base.docs.get('pilotage/meta').data; let s=''; for(let k=0;k<(m.n|0);k++) s+=base.docs.get('pilotage/p'+k).data.s; return JSON.parse(s); }
const http=require('http'),fs=require('fs'),path=require('path'); const RACINE=path.join(__dirname,'..');
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json','.woff2':'font/woff2','.webp':'image/webp'};
/* serveur statique dont la racine peut changer (retour arriere T9 : meme origine, donc memes stockages locaux, autre version du code) */
function serveurRacine(){ let racine=RACINE; return new Promise(res=>{ const s=http.createServer((rq,rs)=>{ let p=decodeURIComponent(rq.url.split('?')[0]); if(p==='/') p='/index.html'; const f=path.join(racine,p); if(!f.startsWith(racine)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){ rs.writeHead(404); return rs.end(); } rs.writeHead(200,{'Content-Type':TYPES[path.extname(f)]||'application/octet-stream'}); fs.createReadStream(f).pipe(rs); }); s.listen(0,'127.0.0.1',()=>res({srv:s,url:'http://127.0.0.1:'+s.address().port+'/',changer:r=>{ racine=r; }})); }); }
module.exports={S,att,pct,creerBase,ouvrir,amorcer,etatServeur,serveurRacine,RACINE};
