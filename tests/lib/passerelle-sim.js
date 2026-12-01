/* Service local simulé : même protocole que la passerelle du plugin (voir docs/pont-hote.md). Écoute 127.0.0.1 seulement.
   Sert aux tests ; ne contient aucune donnée réelle. */
const http=require('http');
function demarrer(o){
 o=o||{}; const origines=(o.origines||['https://been11.com']).map(x=>x.replace(/\/$/,'')); const jeton=o.jeton||'jeton-sim';
 const info=Object.assign({bina:true,passerelle:'1.0',hote:'revit',nom:'Revit',protocole:'1.0',version_outil:'2025',version_plugin:'0.4.0',document:'Maquette test',processus:o.processus||4242},o.info||{});
 const etat={demandes:[],ports:0};
 const srv=http.createServer((rq,rs0)=>{ let corps0=''; rq.on('data',d=>corps0+=d); rq.on('end',()=>traiter(rq,rs0,corps0)); });
 function traiter(rq,rs,corps0){
  const port=srv.address().port, host=String(rq.headers.host||'').toLowerCase(), origine=rq.headers.origin, ok=origine!==undefined&&origines.indexOf(origine.replace(/\/$/,''))>=0;
  const cors=()=>origine&&ok?{'Access-Control-Allow-Origin':origine,'Vary':'Origin','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type, Authorization','Access-Control-Allow-Private-Network':'true','Access-Control-Max-Age':'600'}:{};
  const rep=(code,corps,type)=>{ rs.writeHead(code,Object.assign({'Content-Type':(type||'text/plain')+'; charset=utf-8','Cache-Control':'no-store','Connection':'close'},cors())); rs.end(corps); };
  if(host!=='127.0.0.1:'+port&&host!=='localhost:'+port) return rep(403,'hote refuse');
  const url=rq.url.split('?')[0];
  if(rq.method==='OPTIONS'){ if(!ok) return rep(403,'origine refusee'); rs.writeHead(204,Object.assign({'Connection':'close'},cors())); return rs.end(); }
  if(rq.method==='GET'&&url==='/ping'){
   if(origine===undefined) return rep(200,JSON.stringify({bina:true,passerelle:'1.0',message:'Passerelle Bina active sur cet ordinateur.'}),'application/json');
   if(!ok) return rep(403,JSON.stringify({bina:true,erreur:'origine_refusee'}),'application/json');
   const j=Object.assign({},info,{port,jeton}); if(o.ancien){ delete j.passerelle; delete j.jeton; }
   return rep(200,JSON.stringify(j),'application/json');
  }
  if(rq.method==='POST'&&url==='/pont'){
   if(!ok) return rep(403,JSON.stringify({ok:false,erreur:'origine_refusee'}),'application/json');
   const auth=rq.headers.authorization||''; if(auth!=='Bearer '+(o.jetonCourant?o.jetonCourant():jeton)) return rep(401,JSON.stringify({ok:false,erreur:'jeton_invalide'}),'application/json');
   { const corps=corps0;
    let m; try{ m=JSON.parse(corps); }catch(_){ return rep(400,JSON.stringify({id:0,ok:false,erreur:'JSON illisible'}),'application/json'); }
    etat.demandes.push(m);
    const R=(data)=>rep(200,JSON.stringify({id:m.id,ok:true,data}),'application/json'), E=(msg)=>rep(200,JSON.stringify({id:m.id,ok:false,erreur:msg}),'application/json');
    if(o.repondre){ const r=o.repondre(m); if(r!==undefined){ return r&&r.erreur?E(r.erreur):R(r); } }
    if(m.type==='hote.info') return R({hote:'revit',nom:'Revit',protocole:'1.0'});
    if(m.type==='vues.liste') return R({vues:o.vues||[{id:'v-n1',nom:'Niveau 1',type:'plan',niveau:'N1',ouverte:true,active:true},{id:'v-3d',nom:'3D général',type:'3d',ouverte:true,active:false},{id:'v-cp',nom:'Coupe A',type:'coupe',ouverte:false,active:false}]});
    if(m.type==='elements.lire') return R(o.doc);
    if(m.type==='resultats.appliquer'){ const d=JSON.parse(m.document); etat.applique=d; return R({annule:false,ecrits:d.lignes.length,elements:new Set(d.lignes.map(l=>l.uid)).size,problemes:[]}); }
    return E('Demande inconnue');
   }
   return;
  }
  rep(404,'introuvable');
 }
 return new Promise((res,rej)=>{
  const essayer=(p)=>{ srv.once('error',e=>{ if(e.code==='EADDRINUSE'&&p<(o.portMax||47819)) essayer(p+1); else rej(e); }); srv.listen(p,'127.0.0.1',()=>res({port:srv.address().port,etat,jeton,fermer:()=>new Promise(r=>{ srv.close(()=>r()); srv.closeAllConnections&&srv.closeAllConnections(); })})); };
  essayer(o.portMin||47800);
 });
}
module.exports={demarrer};
