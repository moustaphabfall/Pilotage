/* sonde du banc _faux-realtime.js : latence imposee, canal pilotable */
const {chromium}=require('playwright'); const R=require('./_faux-realtime.js');
(async()=>{ const {srv,url}=await R.S.serveur(); const b=await chromium.launch({args:['--no-sandbox']}); const base=R.creerBase(); await R.amorcer(b,base,url);
 const A=await R.ouvrir(b,base,url,'A'), B=await R.ouvrir(b,base,url,'B'); await R.att(8000);
 await B.net({lat:300}); const t0=Date.now(); await A.poser(0,'sonde1'); const d=await B.attendre(0,'sonde1'); console.log('latence 300 ms/sens sur B : delai',d);
 await B.net({lat:0}); await B.canal(false); await A.poser(0,'sonde2'); const d2=await B.attendre(0,'sonde2',40000); console.log('canal ferme : delai',d2,'(filet 30 s)');
 await B.canal(true); await A.poser(0,'sonde3'); console.log('canal reouvert : delai',await B.attendre(0,'sonde3'));
 console.log('erreurs',A.m.erreurs.concat(B.m.erreurs).slice(0,3),'navs',A.m.navs,B.m.navs); await b.close(); srv.close(); })();
