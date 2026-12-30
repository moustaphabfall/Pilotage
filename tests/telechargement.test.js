/* S18 : téléchargement fiable. Lancer : node tests/telechargement.test.js (aucun réseau ; simule le navigateur) */
const T=require('../lib/telechargement.js'); let n=0,bad=0; const ok=(c,m)=>{n++; if(!c){bad++;console.error('ECHEC : '+m);} else console.log('ok : '+m);};
function faux(ua,extra){ const rev=[],clics=[],dom=[]; const a={style:{},remove(){},click(){ clics.push({href:a.href,download:a.download,attache:dom.includes(a)}); }};
  const env=Object.assign({document:{createElement:()=>a,body:{appendChild:x=>dom.push(x)}},navigator:{userAgent:ua,maxTouchPoints:0},
    URL:{createObjectURL:()=>'blob:x',revokeObjectURL:u=>rev.push(u)},File:class{constructor(p,n,o){this.name=n;this.type=o.type;}}},extra||{}); return {env,rev,clics}; }
const blob={size:2048,type:'application/json'}; const IP='Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)';
(async()=>{
 let f=faux('Mozilla/5.0 (X11; Linux) Chrome/120'); let r=await T.enregistrer('a.json',blob,{env:f.env,garde:30});
 ok(r.ok&&r.voie==='lien'&&f.clics.length===1,'bureau : un seul clic, voie « lien »');
 ok(f.clics[0].attache,'le lien est attaché au document avant le clic (exigé par iOS/Firefox)');
 ok(f.rev.length===0,'URL NON libérée juste après le clic (cause probable de l’échec iOS)');
 await new Promise(r=>setTimeout(r,60)); ok(f.rev.length===1,'URL libérée plus tard (pas de fuite)');
 f=faux(IP,{}); f.env.navigator.canShare=()=>true; let partage=null; f.env.navigator.share=async d=>{partage=d;};
 r=await T.enregistrer('b.json',blob,{env:f.env}); ok(r.ok&&r.voie==='partage'&&partage&&partage.files[0].name==='b.json'&&f.clics.length===0,'iPhone : feuille de partage avec le fichier');
 f=faux(IP,{}); f.env.navigator.canShare=()=>true; f.env.navigator.share=async()=>{ const e=new Error('x'); e.name='AbortError'; throw e; };
 r=await T.enregistrer('c.json',blob,{env:f.env}); ok(!r.ok&&r.annule&&f.clics.length===0,'partage annulé : pas de second téléchargement surprise');
 f=faux(IP,{}); f.env.navigator.canShare=()=>true; f.env.navigator.share=async()=>{ const e=new Error('x'); e.name='NotAllowedError'; throw e; };
 r=await T.enregistrer('d.json',blob,{env:f.env,garde:10}); ok(r.ok&&r.voie==='lien'&&f.clics.length===1,'partage refusé : repli sur le lien');
 f=faux(IP,{}); r=await T.enregistrer('e.json',blob,{env:f.env,garde:10}); ok(r.ok&&/Fichiers/.test(r.message),'iPad/iPhone sans partage : message qui dit où trouver le fichier');
 f=faux('Mozilla/5.0 (Macintosh; Intel Mac OS X)'); f.env.navigator.maxTouchPoints=5; ok(T.estAppleTactile(f.env),'iPad en mode « bureau » reconnu');
 r=await T.enregistrer('f.json',{size:0},{env:faux('x').env}); ok(!r.ok&&/vide/.test(r.message),'fichier vide refusé avec message');
 f=faux('x',{downloadsCap:{save:async()=>{ const e=new Error('d'); e.code='declined'; throw e; }}}); r=await T.enregistrer('g.json',blob,{env:f.env}); ok(r.annule&&f.clics.length===0,'refus de l’hôte : annulé, aucun second essai');
 f=faux('x',{downloadsCap:{save:async()=>{ throw new Error('boum'); }}}); r=await T.enregistrer('h.json',blob,{env:f.env,garde:10}); ok(r.ok&&r.voie==='lien','erreur de l’hôte : repli sur le lien');
 f=faux('x'); f.env.document.createElement=()=>{ throw new Error('x'); }; r=await T.enregistrer('i.json',blob,{env:f.env}); ok(!r.ok&&/pas pu/.test(r.message),'échec total : message d’erreur visible (jamais silencieux)');
 ok(T.nomSur('../a:b?.json')==='_a_b_.json'||/^[^\\\/:*?"<>|]+$/.test(T.nomSur('../a:b?.json')),'nom de fichier assaini');
 console.log(n-bad+'/'+n+' ok'); process.exit(bad?1:0); })();
