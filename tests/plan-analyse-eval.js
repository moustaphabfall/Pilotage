/* Mesure avant / après de l'analyse de plan : recouvrement (IoU) des contours de pièces avec la vérité terrain.
   Plans : plans de démonstration (demo/plans/*-archi.jpg, vérité = pièces du générateur moins les murs) et plans synthétiques (tests/plan-analyse-jeux.js).
   « Avant » = contour approximatif de l'agent (tracé à main levée simulé : décalé et déformé) ; « Après » = contour recollé par l'analyse.
   Lancer : node tests/plan-analyse-eval.js   (playwright et chromium requis pour décoder les JPEG) */
const fs=require('fs'), vm=require('vm'), path=require('path');
const J=require('./plan-analyse-jeux.js');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const sb={console,setTimeout,Promise}; sb.window=sb; vm.createContext(sb); vm.runInContext(/<script id="planAnalyseJs">([\s\S]*?)<\/script>/.exec(html)[1],sb); const PA=sb.PlanAnalyse;
const FORCE=+(process.env.FORCE||1.8);
const M=require('../demo/generateur/moteur.js'), R=require('../demo/generateur/rendu.js');
async function gris(browser,fichier){
 const pg=await browser.newPage(); const b64=fs.readFileSync(fichier).toString('base64');
 const r=await pg.evaluate(async(b)=>{ const im=new Image(); await new Promise((ok,ko)=>{ im.onload=ok; im.onerror=ko; im.src='data:image/jpeg;base64,'+b; }); const c=document.createElement('canvas'); c.width=im.naturalWidth; c.height=im.naturalHeight; const g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height); g.drawImage(im,0,0); const d=g.getImageData(0,0,c.width,c.height).data; let s=''; const out=new Uint8Array(c.width*c.height); for(let i=0;i<out.length;i++) out[i]=d[i*4+1]; let bin=''; const CH=0x8000; for(let i=0;i<out.length;i+=CH) bin+=String.fromCharCode.apply(null,out.subarray(i,i+CH)); return {w:c.width,h:c.height,b:btoa(bin)}; },b64);
 await pg.close(); const buf=Buffer.from(r.b,'base64'); const rgba=new Uint8ClampedArray(r.w*r.h*4); for(let i=0;i<buf.length;i++){ rgba[i*4]=rgba[i*4+1]=rgba[i*4+2]=buf[i]; rgba[i*4+3]=255; } return {data:rgba,width:r.w,height:r.h};
}
function iouVerite(poly,room,murs,W,H){
 const bb=room; const x0=Math.max(0,Math.floor(Math.min(...bb.map(p=>p[0])))-2), y0=Math.max(0,Math.floor(Math.min(...bb.map(p=>p[1])))-2), x1=Math.min(W,Math.ceil(Math.max(...bb.map(p=>p[0])))+2), y1=Math.min(H,Math.ceil(Math.max(...bb.map(p=>p[1])))+2), win={x0,y0,w:x1-x0,h:y1-y0};
 const mt=PA.remplir(room,win), mp=PA.remplir(poly,win); let it=0,un=0; for(let y=0;y<win.h;y++) for(let x=0;x<win.w;x++){ const k=y*win.w+x, t=mt[k]&&!(murs&&murs[(y+y0)*W+x+x0]); if(t&&mp[k]) it++; if(t||mp[k]) un++; } return un?it/un:0;
}
(async()=>{
 const {chromium}=require('playwright'); const br=await chromium.launch({args:['--no-sandbox']}); const lignes=[]; let sAv=0,sAp=0,nP=0;
 function bilan(nom,av,ap,k,ms,sans){ lignes.push([nom,k,av/k,ap/k,ms,sans]); sAv+=av; sAp+=ap; nP+=k; }
 /* plans de démonstration */
 for(const ch of M.CHANTIERS){ const b=M.construire(ch); const gm=R.geometrie(ch);
  for(const lv of b.niveaux){ if(!lv.rooms.length) continue; const fic=path.join(__dirname,'..','demo','plans',ch.id+'-'+lv.def.code.toLowerCase()+'-archi.jpg'); if(!fs.existsSync(fic)) continue;
   const img=await gris(br,fic), W=img.width, H=img.height, X=gm.X, Y=gm.Y, S=gm.S, murs=new Uint8Array(W*H);
   lv.murs.forEach(mu=>{ const t=Math.max(mu.ext?2.5:1.2,S(mu.ext?30:10)), r=t/2, x0=Math.min(X(mu.x1),X(mu.x2)), x1=Math.max(X(mu.x1),X(mu.x2)), y0=Math.min(Y(mu.y1),Y(mu.y2)), y1=Math.max(Y(mu.y1),Y(mu.y2)); for(let y=Math.max(0,Math.floor(y0-r));y<Math.min(H,Math.ceil(y1+r));y++) for(let x=Math.max(0,Math.floor(x0-r));x<Math.min(W,Math.ceil(x1+r));x++) murs[y*W+x]=1; });
   const salles=lv.rooms.map(r=>({nom:r.nom,poly:r.poly.map(p=>[X(p[0]),Y(p[1])])}));
   const lec={pieces:salles.map((r,i)=>({nom:r.nom,polygone:J.tracerAgent(r.poly,W,H,i*7+3,FORCE).map(v=>[v[0]/W,v[1]/H])})),pastilles:[],cotes_lues:[]};
   const t0=Date.now(), rep=await PA.analyser(img,lec,{echelle:100/gm.ppm}), dt=Date.now()-t0, out=PA.appliquerALecture(lec,rep); let av=0,ap=0;
   salles.forEach((r,i)=>{ const ia=lec.pieces[i].polygone.map(q=>[q[0]*W,q[1]*H]); const pj=out.pieces.concat(out.circulations||[]).filter(c=>c.nom===r.nom)[0]; const nw=(pj?pj.polygone:lec.pieces[i].polygone).map(q=>[q[0]*W,q[1]*H]); av+=iouVerite(ia,r.poly,murs,W,H); ap+=iouVerite(nw,r.poly,murs,W,H); });
   bilan('démo '+ch.id+' '+lv.def.nom,av,ap,salles.length,dt,(out.regions_sans_nom||[]).length); } }
 await br.close();
 /* plans synthétiques */
 for(const f of [J.planRect,J.planL,J.planBureaux]){ const p=f(), W=p.W, H=p.H, lec={pieces:p.pieces.map((q,i)=>({nom:q.nom,polygone:J.tracerAgent(q.poly,W,H,i+3,FORCE).map(v=>[v[0]/W,v[1]/H])})),pastilles:[],cotes_lues:p.cotes}; const t0=Date.now(), rep=await PA.analyser(p.toile.rgba(),lec,{}), dt=Date.now()-t0, out=PA.appliquerALecture(lec,rep); let av=0,ap=0;
  p.pieces.forEach((q,i)=>{ const ia=lec.pieces[i].polygone.map(v=>[v[0]*W,v[1]*H]); const pj=out.pieces.concat(out.circulations||[]).filter(c=>c.nom===q.nom)[0]; av+=PA.iou(ia,q.poly); ap+=PA.iou(pj.polygone.map(v=>[v[0]*W,v[1]*H]),q.poly); }); bilan('synthétique '+p.nom,av,ap,p.pieces.length,dt,(out.regions_sans_nom||[]).length); }
 lignes.forEach(l=>console.log(l[0].padEnd(34),String(l[1]).padStart(3)+' pièces','avant',(l[2]*100).toFixed(1)+' %','après',(l[3]*100).toFixed(1)+' %',String(l[4]).padStart(5)+' ms',l[5]?(l[5]+' zone(s) sans nom'):''));
 console.log('MOYENNE sur '+nP+' pièces : avant '+(sAv/nP*100).toFixed(1)+' %, après '+(sAp/nP*100).toFixed(1)+' %');
})().catch(e=>{ console.error(e); process.exit(1); });
