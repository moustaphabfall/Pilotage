/* Tests des notifications push côté appareil et du gestionnaire du service worker (sans navigateur, sans réseau).
   Lancer : node tests/push-client.test.js */
const fs=require('fs'), vm=require('vm'), path=require('path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const m=/<script id="pushJs">([\s\S]*?)<\/script>/.exec(html); if(!m){ console.error('script pushJs introuvable'); process.exit(1); }
const sb={module:{exports:{}},console,atob,Uint8Array,URL}; sb.globalThis=sb; vm.createContext(sb); vm.runInContext(m[1],sb); const P=sb.module.exports;
const SW=require('../push-sw.js');
let n=0,ko=0; const eq=(a,b,t)=>{ n++; if(JSON.stringify(a)!==JSON.stringify(b)){ ko++; console.log('ECHEC',t,'attendu',JSON.stringify(b),'recu',JSON.stringify(a)); } };
const base={ua:'Mozilla/5.0 (Linux; Android 14; Pixel) Chrome/120 Mobile',platform:'Linux',touch:5,standalone:false,sw:true,push:true,notif:true,permission:'default'};
const E=o=>P.environnement(Object.assign({},base,o)); const API={abonner:async()=>{},retirer:async()=>{}}; const CLE='BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';
/* état : chaque cas a sa réponse claire */
eq(P.etat(E({}),{api:API,cle:CLE,abonne:false}),'inactif','Android : prêt à activer');
eq(P.etat(E({permission:'granted'}),{api:API,cle:CLE,abonne:true}),'actif','déjà actif');
eq(P.etat(E({permission:'denied'}),{api:API,cle:CLE}),'bloque','permission refusée dans le navigateur');
eq(P.etat(E({ua:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile',push:false}),{api:API,cle:CLE}),'ios','iPhone dans Safari : installer sur l\'écran d\'accueil');
eq(P.etat(E({ua:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile',standalone:true}),{api:API,cle:CLE}),'inactif','iPhone installé : possible');
eq(P.etat(E({ua:'Mozilla/5.0 (Macintosh)',platform:'MacIntel',touch:5,push:false}),{api:API,cle:CLE}),'ios','iPad qui se présente comme un Mac : détecté');
eq(P.etat(E({ua:'Mozilla/5.0 (Macintosh)',platform:'MacIntel',touch:0}),{api:API,cle:CLE}),'inactif','vrai Mac : possible');
eq(P.etat(E({push:false}),{api:API,cle:CLE}),'non-supporte','navigateur sans push');
eq(P.etat(E({}),{api:API,cle:''}),'serveur','clé VAPID absente');
eq(P.etat(E({}),{api:null,cle:CLE}),'serveur','mode sans serveur');
/* utilitaires */
eq(Array.from(P.b64vers8('AQID')),[1,2,3],'clé base64 -> octets'); eq(P.b64vers8(CLE).length,65,'clé VAPID = 65 octets');
eq([P.appareilNom('Mozilla (iPhone)'),P.appareilNom('Android Mobile'),P.appareilNom('Windows NT'),P.appareilNom('x')],['iPhone','Téléphone Android','Ordinateur','Appareil'],'nom d\'appareil générique (rien de précis)');
eq(P.prefsNorm({}),{echeance:true,retard:true},'préférences par défaut'); eq(P.typesDe({retard:false}),['echeance'],'types : retard désactivé');
/* abonnement simulé */
function monde(o){ o=o||{}; const w={subscribe:0,unsub:0,abonner:[],retirer:[],perm:0}; let sub=o.sub||null;
 const mk=()=>({endpoint:'https://push.example/abc',toJSON:()=>({endpoint:'https://push.example/abc',keys:{p256dh:'P'.repeat(30),auth:'A'.repeat(12)}}),unsubscribe:async()=>{ w.unsub++; sub=null; return true; }});
 const reg={pushManager:{getSubscription:async()=>sub,subscribe:async(opt)=>{ w.subscribe++; w.opt=opt; sub=mk(); return sub; }}}; if(o.sub) sub=mk();
 const api={abonner:async x=>{ if(o.echecServeur) throw new Error('boom'); w.abonner.push(x); },retirer:async ep=>{ if(o.echecRetirer) throw new Error('boom'); w.retirer.push(ep); }};
 return {w,d:{env:E({}),api,cle:CLE,registration:async()=>reg,demanderPermission:async()=>{ w.perm++; return o.permission||'granted'; },projet:'P1',appareil:'Téléphone Android',types:['echeance','retard']},get sub(){ return sub; }}; }
(async()=>{
 { const M=monde(); const r=await P.activer(M.d); eq([r.ok,M.w.perm,M.w.subscribe,M.w.abonner.length],[true,1,1,1],'activer : permission, abonnement, enregistrement serveur');
   eq([M.w.abonner[0].endpoint,M.w.abonner[0].projet,M.w.abonner[0].types,M.w.abonner[0].p256dh.length>20],['https://push.example/abc','P1',['echeance','retard'],true],'ligne envoyée au serveur'); eq(M.w.opt.userVisibleOnly,true,'userVisibleOnly'); eq(M.w.opt.applicationServerKey.length,65,'clé VAPID publique transmise'); }
 { const M=monde({permission:'denied'}); const r=await P.activer(M.d); eq([r.ok,r.raison,M.w.subscribe,M.w.abonner.length],[false,'bloque',0,0],'permission refusée : aucun abonnement, rien envoyé'); }
 { const M=monde({permission:'default'}); const r=await P.activer(M.d); eq([r.ok,r.raison,M.w.subscribe],[false,'refus',0],'fenêtre fermée sans choix : rien'); }
 { const M=monde({echecServeur:true}); const r=await P.activer(M.d); eq([r.ok,r.raison,M.w.unsub,M.sub],[false,'serveur-echec',1,null],'échec serveur : l\'abonnement créé est retiré'); }
 { const M=monde(); M.d.env=E({ua:'iPhone',push:false}); const r=await P.activer(M.d); eq([r.ok,r.raison,M.w.perm],[false,'ios',0],'iPhone non installé : on ne demande même pas la permission'); }
 { const M=monde(); M.d.api=null; const r=await P.activer(M.d); eq([r.ok,r.raison,M.w.perm],[false,'serveur',0],'sans serveur : rien demandé'); }
 { const M=monde({sub:true}); const r=await P.desactiver(M.d); eq([r.ok,M.w.retirer,M.w.unsub,M.sub],[true,['https://push.example/abc'],1,null],'désactiver : serveur et navigateur'); }
 { const M=monde({sub:true,echecRetirer:true}); const r=await P.desactiver(M.d); eq([r.ok,r.serveur,M.w.unsub],[true,false,1,],'désactiver hors connexion : abonnement local retiré quand même'); }
 { const M=monde({sub:true}); M.d.types=['retard']; const r=await P.majTypes(M.d); eq([r.ok,M.w.abonner[0].types],[true,['retard']],'types modifiés renvoyés'); }
 { const M=monde(); const r=await P.majTypes(M.d); eq(r.ok,false,'types sans abonnement : rien'); }
 /* document lu par le serveur */
 const o=P.docRappels([{id:'a',titre:'T',echeance:'2026-06-10',statut:'attente',responsable:{nom:'Awa',email:'AWA@x.fr'}},{id:'b',titre:'Clos',echeance:'2026-06-01',statut:'cloturee'},{id:'c',titre:'Sans date',statut:'afaire'},{id:'d',titre:'Z',echeance:'2026-05-01',statut:'afaire',rappelJ:5}]);
 eq(o.items.map(x=>x.id),['d','a'],'seulement les démarches ouvertes avec échéance, triées'); eq([o.items[1].re,o.items[1].r,o.items[0].r],['awa@x.fr',3,5],'responsable et délai de rappel');
 eq(P.lienDem('./?dem=DEM-1&p=P1'),'DEM-1','lien vers la démarche'); eq(P.lienDem('./?dem=<script>'),'','lien invalide refusé'); eq(P.lienDem('./'),'','pas de lien');
 /* gestionnaire du service worker : affichage et clic */
 const a=SW.affichage({t:'Been11 · Démarches',b:'Échéance proche : Mairie (17/06/2026)',url:'./?dem=D1&p=P1',tag:'dem-bientot-D1'});
 eq([a.titre,a.options.body,a.options.icon,a.options.tag,a.options.data.url],['Been11 · Démarches','Échéance proche : Mairie (17/06/2026)','./icons/icon-192.png','dem-bientot-D1','./?dem=D1&p=P1'],'affichage : titre court, texte, icône de l\'application');
 eq([SW.affichage({}).titre,SW.affichage(null).options.body.length>5],['Been11',true],'données vides : texte par défaut');
 const long=SW.affichage({t:'x'.repeat(500),b:'y<b>'.repeat(200)}); eq([long.titre.length<=60,long.options.body.length<=140,/[<>]/.test(long.options.body)],[true,true,false],'texte borné et nettoyé');
 const B='https://moi.github.io/Pilotage/', Og='https://moi.github.io';
 eq(SW.adresse('./?dem=D1&p=P1',B,Og),B+'?dem=D1&p=P1','clic : ouvre l\'application sur la démarche');
 eq(SW.adresse('https://pirate.example/x',B,Og),B,'clic : jamais hors de l\'application'); eq(SW.adresse('',B,Og),B,'clic sans lien : accueil');
 eq(SW.analyser({data:{json:()=>({t:'a'})}}),{t:'a'},'données JSON'); eq(SW.analyser({data:{json(){ throw new Error('x'); },text:()=>'brut'}}),{b:'brut'},'données non JSON : texte'); eq(SW.analyser({}),{},'sans données');
 /* événements : push -> showNotification ; clic -> focus ou ouverture */
 const L={}; const shown=[]; let opened=null, focused=null, posted=null; const clients=[]; 
 const self2={addEventListener:(t,f)=>{ L[t]=f; },registration:{scope:B,showNotification:(t,o)=>{ shown.push([t,o]); return Promise.resolve(); }},clients:{matchAll:()=>Promise.resolve(clients),openWindow:u=>{ opened=u; return Promise.resolve(); }}};
 const ctxSw={module:{exports:{}},console,URL,self:self2}; vm.createContext(ctxSw); vm.runInContext(fs.readFileSync(path.join(__dirname,'..','push-sw.js'),'utf8'),Object.assign(ctxSw,self2,{globalThis:self2}));
 const att=[]; L.push({data:{json:()=>({t:'T',b:'B',url:'./?dem=D9'})},waitUntil:p=>att.push(p)}); await Promise.all(att); eq([shown.length,shown[0][0],shown[0][1].body],[1,'T','B'],'événement push : notification affichée');
 let closed=0; const att2=[]; L.notificationclick({notification:{close:()=>closed++,data:{url:'./?dem=D9&p=P1'}},waitUntil:p=>att2.push(p)}); await Promise.all(att2); eq([closed,opened],[1,B+'?dem=D9&p=P1'],'clic : application fermée -> ouverture sur la démarche');
 clients.push({url:B,focus:()=>{ focused=1; return Promise.resolve(); },postMessage:m=>{ posted=m; }}); opened=null; const att3=[]; L.notificationclick({notification:{close(){},data:{url:'./?dem=D9'}},waitUntil:p=>att3.push(p)}); await Promise.all(att3); eq([focused,posted.type,opened],[1,'dem-open',null],'clic : application ouverte -> mise au premier plan et message');
 const att4=[]; L.pushsubscriptionchange({waitUntil:p=>att4.push(p)}); await Promise.all(att4); eq(posted.type,'push-resync','abonnement renouvelé : l\'application le réenregistre');
 /* sw.js : charge le gestionnaire sans toucher au reste */
 const sw=fs.readFileSync(path.join(__dirname,'..','sw.js'),'utf8'); eq([/PUSH-BEGIN[\s\S]*importScripts\('\.\/push-sw\.js'\)[\s\S]*PUSH-END/.test(sw),/const CACHE = 'pilotage-v\d+'/.test(sw)],[true,true],'sw.js : bloc délimité, version du cache inchangée par ce lot');
 /* migration : règles d'accès strictes */
 const sql=fs.readFileSync(path.join(__dirname,'..','supabase','migration-push.sql'),'utf8'); eq([/enable row level security/g.test(sql),(sql.match(/enable row level security/g)||[]).length,/revoke insert, update on public\.push_abonnements/.test(sql),/user_id = auth\.uid\(\)/.test(sql),/on delete cascade/.test(sql),/endpoint text not null unique/.test(sql),/push_journal/.test(sql)],[true,2,true,true,true,true,true],'migration : RLS sur les deux tables, écriture par fonctions, suppression en cascade, endpoint unique');
 console.log(n-ko+'/'+n+' tests'+(ko?' ECHECS '+ko:' ok')); process.exit(ko?1:0);
})();
