/* Notifications push : gestionnaire isolé, chargé par sw.js (importScripts). Aucune donnée sensible : titre court + nom de la démarche, ouverture de l'application sur la démarche au clic. */
(function(G){
 'use strict';
 var MAXT=60, MAXB=140;
 var clean=function(s,n){ return String(s==null?'':s).replace(/[\u0000-\u001f<>]/g,' ').replace(/\s+/g,' ').trim().slice(0,n); };
 /* texte affiché : titre générique, texte court (le serveur envoie déjà un texte court ; on borne quand même) */
 function affichage(data){
  data=data&&typeof data==='object'?data:{};
  var titre=clean(data.t,MAXT)||'Been11';
  var corps=clean(data.b,MAXB)||'Une démarche demande votre attention.';
  var tag=clean(data.tag,80).replace(/[^\w|:.\-]/g,'_')||'pilotage-demarches';
  return {titre:titre,options:{body:corps,icon:'./icons/icon-192.png',badge:'./icons/icon-192.png',tag:tag,renotify:false,data:{url:clean(data.url,300)}}};
 }
 /* adresse ouverte au clic : toujours dans l'application (même origine), sinon la page d'accueil */
 function adresse(url,base,origine){
  var racine=base; try{ var u=new URL(String(url||''),base); if(u.origin===origine) return u.href; }catch(_){ }
  return racine;
 }
 function analyser(e){ try{ return e&&e.data?e.data.json():{}; }catch(_){ try{ return {b:e.data.text()}; }catch(__){ return {}; } } }
 var API={affichage:affichage,adresse:adresse,analyser:analyser,clean:clean};
 G.__pushSw=API; if(typeof module!=='undefined'&&module.exports) module.exports=API;
 if(typeof G.addEventListener!=='function'||!G.registration) return;
 G.addEventListener('push',function(e){
  var a=affichage(analyser(e)); e.waitUntil(G.registration.showNotification(a.titre,a.options));
 });
 G.addEventListener('notificationclick',function(e){
  var n=e.notification; n.close();
  var base=G.registration.scope, cible=adresse(n.data&&n.data.url,base,new URL(base).origin);
  e.waitUntil(G.clients.matchAll({type:'window',includeUncontrolled:true}).then(function(L){
   for(var i=0;i<L.length;i++){ var c=L[i]; if(c.url&&c.url.indexOf(base)===0&&'focus' in c){ try{ c.postMessage({type:'dem-open',url:cible}); }catch(_){ } return c.focus(); } }
   return G.clients.openWindow?G.clients.openWindow(cible):null;
  }));
 });
 /* le navigateur a renouvelé l'abonnement : l'application le réenregistre à sa prochaine ouverture */
 G.addEventListener('pushsubscriptionchange',function(e){
  e.waitUntil(G.clients.matchAll({type:'window',includeUncontrolled:true}).then(function(L){ L.forEach(function(c){ try{ c.postMessage({type:'push-resync'}); }catch(_){ } }); }));
 });
})(typeof self!=='undefined'?self:globalThis);
