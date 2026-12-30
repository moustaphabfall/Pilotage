/* Service worker : l'application s'ouvre hors ligne (coque en cache) ; Supabase et les polices passent toujours par le réseau. */
/* PUSH-BEGIN : gestionnaire de notifications (fichier séparé push-sw.js) */
try { importScripts('./push-sw.js'); } catch (e) { /* sans lui, tout le reste fonctionne */ }
/* PUSH-END */
/*IFC-SW-IMPORT-BEGIN : mise en cache du lecteur IFC (fichier séparé ifc-sw.js) */
try { importScripts('./ifc-sw.js'); } catch (e) { /* sans lui, tout le reste fonctionne */ }
/*IFC-SW-IMPORT-END*/
/*DESCENTE-SW-IMPORT-BEGIN : mise en cache de l'outil Descente de charge (fichier séparé descente-sw.js) */
try { importScripts('./descente-sw.js'); } catch (e) { /* sans lui, tout le reste fonctionne */ }
/*DESCENTE-SW-IMPORT-END*/

const CACHE = 'pilotage-v636';
const SHELL = ['./', './index.html', './manifest.webmanifest', './config.js', './supabase-adapter.js', './sharepoint-adapter.js', './vendor/msal-browser.min.js', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/favicon.svg', './icons/favicon.ico', './icons/favicon-32.png', './icons/apple-touch-icon.png', './accueil.js', './logistique/materiel.html'];
const LIBS = ['./lib/pixi.min.js','./lib/plan-pixi-core.js','./lib/plan-pixi.js','./lib/plan-pixi-app.js','./lib/pdf.min.js','./lib/pdf.worker.min.js','./lib/jspdf.umd.min.js','./lib/jspdf.plugin.autotable.min.js','./lib/planvec.js','./lib/depot-document.js','./lib/telechargement.js','./lib/sync-etats.js','./lib/sync-indicateur.js','./lib/sauvegarde-complete.js','./lib/pro.js','./lib/pro-extraction.js','./fonts/fonts.css','./fonts/space-grotesk-500-normal.woff2','./fonts/space-grotesk-600-normal.woff2','./fonts/space-grotesk-700-normal.woff2','./fonts/ibm-plex-sans-400-normal.woff2','./fonts/ibm-plex-sans-500-normal.woff2','./fonts/ibm-plex-sans-600-normal.woff2','./fonts/ibm-plex-sans-400-italic.woff2','./fonts/baloo-bhaijaan-2-latin.woff2','./fonts/baloo-bhaijaan-2-latin-ext.woff2','./fonts/baloo-bhaijaan-2-arabic.woff2','./lib/plan-pixi-depot.js','./assets/logo-been11-sombre.svg','./assets/logo-been11-clair.svg','./assets/monogramme-b11-fonce.svg','./assets/monogramme-b11-creme.svg','./assets/accueil/telephone.webp','./assets/accueil/plateforme.webp','./assets/accueil/poutre.webp','./assets/accueil/nettoyage.webp','./fonts/inter-latin.woff2','./fonts/inter-latin-ext.woff2'];
const OCR = ['./ocr/tesseract.min.js','./ocr/worker.min.js','./ocr/tesseract-core-simd-lstm.wasm.js','./ocr/tesseract-core-lstm.wasm.js','./ocr/fra.traineddata.gz'];  // lecture de texte (OCR) hors connexion
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u=>c.add(new Request(u,{cache:'reload'})))).then(() => Promise.all(LIBS.concat(OCR).map(u => c.add(u).catch(() => {}))))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== location.origin) return;               // Supabase, CDN, polices : réseau
  e.respondWith(fetch(r,{cache:'no-cache'}).then(res => { const cp = res.clone(); caches.open(CACHE).then(c => c.put(r, cp)); return res; }).catch(() => caches.match(r).then(m => m || caches.match('./index.html'))));
});
