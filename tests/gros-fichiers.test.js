/* Tests du stockage des gros fichiers : morceaux, manifeste, empreinte, reprise, annulation, hors connexion, adaptation de taille, limites. Lancer : node tests/gros-fichiers.test.js */
const assert = require('assert'), crypto = require('crypto'); const G = require('../lib/gros-fichiers.js'); const MO = 1024 * 1024; let n = 0, bad = 0;
async function t(nom, fn) { n++; try { await fn(); } catch (e) { bad++; console.error('ECHEC : ' + nom + ' -> ' + (e && e.stack || e)); } }
const faux = (mo, nom) => { const u = new Uint8Array(Math.round(mo * MO)); for (let i = 0; i < u.length; i += 4) { u[i] = (i * 2654435761 >>> 0) & 255; u[i + 1] = (i >>> 8) & 255; u[i + 2] = (i * 7) & 255; u[i + 3] = (i >>> 3) & 255; } return new File([u], nom || 'maquette.ifc', { type: 'application/octet-stream' }); };
const sha = async (f) => crypto.createHash('sha256').update(Buffer.from(await f.arrayBuffer())).digest('hex');
function localFaux() { const D = {}; return { _d: D, put: async (id, blob, meta) => { D[id] = { blob, meta, envoye: false }; }, get: async (id) => D[id] || null, enAttente: async () => Object.keys(D).filter(k => !D[k].envoye).map(k => ({ id: k, v: D[k] })), retirer: async (id) => { delete D[id]; }, marquerEnvoye: async (id) => { if (D[id]) D[id].envoye = true; } }; }
(async () => {
  await t('fichier de 40 Mo : morceaux de 2 Mo, manifeste en dernier, empreinte SHA-256, relecture identique (temps et mémoire mesurés)', async () => {
    const f = faux(40), M = G.magasinMemoire(), E = G.creerMoteur({ magasin: M }), suivi = []; const h0 = process.memoryUsage().heapUsed, t0 = Date.now();
    const r = await E.upload(f, { onProgress: p => suivi.push(p.pc) }); const dt = Date.now() - t0; assert(r.id.startsWith('m:')); assert.strictEqual(r.id, 'm:' + await sha(f)); assert.strictEqual(Object.keys(M._c).length, 20); const man = M._m[r.id]; assert.strictEqual(man.n, 20); assert.strictEqual(man.size, 40 * MO); assert.strictEqual(man.csize, 2 * MO); assert.strictEqual(man.v, 2);
    assert(suivi.every((p, i) => i === 0 || p >= suivi[i - 1]) && suivi[suivi.length - 1] === 100, 'progression croissante jusqu’à 100'); const t1 = Date.now(), o = await E.fetch(r.id); const b = await o.blob(); const dl = Date.now() - t1; assert(o.ok); assert.strictEqual(b.size, f.size); assert.strictEqual(await sha(b), await sha(f), 'octets identiques');
    console.log('  40 Mo : envoi ' + dt + ' ms, relecture ' + dl + ' ms, mémoire en plus ' + Math.round((process.memoryUsage().heapUsed - h0) / MO) + ' Mo (le magasin en mémoire garde une copie)');
  });
  await t('envoi parallèle limité (3 morceaux au plus en même temps)', async () => {
    const M = G.magasinMemoire({ latence: 15 }); let act = 0, max = 0; const p0 = M.putChunk; M.putChunk = async function (k, u) { act++; max = Math.max(max, act); try { return await p0.call(this, k, u); } finally { act--; } }; await G.creerMoteur({ magasin: M }).upload(faux(12)); assert.strictEqual(max, 3);
  });
  await t('reprise après coupure : seuls les morceaux manquants sont renvoyés ; le fichier n’existe pas avant la fin', async () => {
    const f = faux(20), M = G.magasinMemoire(), E = G.creerMoteur({ magasin: M }); M.panne = (k, op, S) => op === 'put' && S.putChunk > 6; let err = null; try { await E.upload(f); } catch (e) { err = e; } assert(err, 'coupure'); const dejaEnvoyes = Object.keys(M._c).length; assert(dejaEnvoyes >= 5 && dejaEnvoyes < 10); assert.strictEqual(Object.keys(M._m).length, 0, 'pas de manifeste : le fichier n’est pas visible');
    M.panne = null; const puts0 = M._s.putChunk; const r = await E.upload(f, {}); assert.strictEqual(M._s.putChunk - puts0, 10 - dejaEnvoyes, 'seuls les manquants'); assert(E.stats.reprises >= dejaEnvoyes); assert(M._m[r.id]); assert.strictEqual(await sha(await (await E.fetch(r.id)).blob()), await sha(f));
  });
  await t('annulation : l’envoi s’arrête, aucun manifeste, les morceaux déjà envoyés servent à la reprise', async () => {
    const ac = new AbortController(), M = G.magasinMemoire({ latence: 10 }), E = G.creerMoteur({ magasin: M }); let err = null; const f = faux(20); setTimeout(() => ac.abort(), 60); try { await E.upload(f, { signal: ac.signal }); } catch (e) { err = e; } assert(err && err.code === 'annule'); assert.strictEqual(Object.keys(M._m).length, 0); const dej = Object.keys(M._c).length; assert(dej > 0 && dej < 10);
    const r = await E.upload(f); assert(M._m[r.id]);
  });
  await t('vérification d’empreinte : un morceau altéré ou manquant n’est jamais livré comme un fichier valide', async () => {
    const f = faux(6), M = G.magasinMemoire(), E = G.creerMoteur({ magasin: M }); const r = await E.upload(f); const k = Object.keys(M._c)[1]; const sauv = M._c[k]; const alt = new Uint8Array(sauv); alt[10] ^= 1; M._c[k] = alt; const o = await E.fetch(r.id); assert.strictEqual(o.ok, false); assert.strictEqual(o.erreur, 'empreinte'); assert(/corrompu/.test(o.message));
    delete M._c[k]; const o2 = await E.fetch(r.id); assert.strictEqual(o2.ok, false); assert.strictEqual(o2.erreur, 'morceau'); M._c[k] = sauv; assert((await E.fetch(r.id)).ok);
  });
  await t('même fichier envoyé deux fois : aucun doublon (déjà là)', async () => { const f = faux(5), M = G.magasinMemoire(), E = G.creerMoteur({ magasin: M }); await E.upload(f); const p = M._s.putChunk; const r = await E.upload(f); assert(r.dejaLa); assert.strictEqual(M._s.putChunk, p); });
  await t('hors connexion : copie locale, puis synchronisation au retour de la connexion ; lecture depuis la copie locale en attendant', async () => {
    let en = false; const L = localFaux(), M = G.magasinMemoire(), E = G.creerMoteur({ magasin: M, local: L, enLigne: () => en }); const f = faux(8, 'plan.dwfx'); const r = await E.upload(f); assert(r.local); assert.strictEqual(Object.keys(M._c).length, 0); assert.strictEqual((await E.enAttente()).length, 1);
    const o = await E.fetch(r.id); assert(o.ok && o.local); assert.strictEqual((await o.blob()).size, f.size); en = true; const s = await E.synchroniser(); assert.strictEqual(s.envoyes, 1); assert.strictEqual((await E.enAttente()).length, 0); assert(M._m[r.id]); const o2 = await E.fetch(r.id); assert(o2.ok && !o2.local); assert.strictEqual(await sha(await o2.blob()), await sha(f));
  });
  await t('coupure réseau en cours d’envoi : le fichier est gardé sur l’appareil, envoyé ensuite sans perdre les morceaux déjà partis', async () => {
    const L = localFaux(), M = G.magasinMemoire(), E = G.creerMoteur({ magasin: M, local: L }); M.panne = (k, op, S) => op === 'put' && S.putChunk > 4; const f = faux(16); const r = await E.upload(f); assert(r.local && r.coupure); M.panne = null; const avant = Object.keys(M._c).length; const s = await E.synchroniser(); assert.strictEqual(s.envoyes, 1); assert(M._m[r.id]); assert(E.stats.reprises >= avant - 1);
  });
  await t('requête trop grosse (413) : la taille des morceaux est réduite automatiquement', async () => {
    const M = G.magasinMemoire({ tailleMax: 700 * 1024 }), E = G.creerMoteur({ magasin: M }), ph = []; const f = faux(4); const r = await E.upload(f, { onProgress: p => ph.push(p.phase) }); assert(ph.includes('adaptation')); const man = M._m[r.id]; assert(man.csize <= 700 * 1024 && man.csize >= 256 * 1024); assert.strictEqual(await sha(await (await E.fetch(r.id)).blob()), await sha(f));
  });
  await t('limites : 100 Mo pour une maquette, 25 Mo pour les autres documents, vrais chiffres dans le message', async () => {
    const mk = (nom, mo) => ({ name: nom, size: mo * MO }); assert(G.limite(mk('a.ifc', 99.9)).ok); assert(G.limite(mk('a.dwfx', 100)).ok); assert(!G.limite(mk('a.dwfx', 101)).ok); assert(G.limite(mk('devis.pdf', 25)).ok); const l = G.limite(mk('gros.pdf', 26)); assert(!l.ok && /26 Mo/.test(l.message) && /25 Mo/.test(l.message) && /100 Mo/.test(l.message), l.message); assert(!G.limite(mk('a.ifc', 3), { enLigne: false }).ok && /2 Mo/.test(G.limite(mk('a.ifc', 3), { enLigne: false }).message)); assert(!G.limite(mk('a.ifc', 16), { fournisseur: 'sharepoint' }).ok); assert(G.limite(mk('a.rvt', 60)).genre === 'maquette');
    let err = null; try { await G.creerMoteur({ magasin: G.magasinMemoire() }).upload(mk('x.pdf', 30)); } catch (e) { err = e; } assert(err && err.code === 'limite');
  });
  await t('table « media » : morceaux en base64 et manifeste JSON, ancien format intact (simulation du client Supabase)', async () => {
    const rows = {}; const sb = { from: () => { let q = { f: {}, like: null }; const api = { upsert: async (r, o) => { rows[r.projet_id + '|' + r.id] = r; return { error: null }; }, select: () => api, eq: (c, v) => { q.f[c] = v; return api; }, like: (c, p) => { q.like = p.replace('%', ''); return api; }, range: async () => ({ data: Object.values(rows).filter(r => r.projet_id === q.f.projet_id && r.id.startsWith(q.like)).map(r => ({ id: r.id, data: r.data })), error: null }), maybeSingle: async () => ({ data: rows[q.f.projet_id + '|' + q.f.id] || null, error: null }) }; return api; } };
    rows['P|ancienid'] = { projet_id: 'P', id: 'ancienid', data: 'data:image/png;base64,AAAA' }; const E = G.creerMoteur({ magasin: G.magasinTable(sb, 'P') }); const f = faux(5); const r = await E.upload(f); const ids = Object.keys(rows).filter(k => k.includes(':')); assert(ids.some(k => k.startsWith('P|m:')) && ids.filter(k => k.startsWith('P|c:')).length === 3); const c0 = rows[ids.find(k => k.startsWith('P|c:'))]; assert(/^[A-Za-z0-9+/=]+$/.test(c0.data) && !c0.data.startsWith('data:'));
    assert.strictEqual(await sha(await (await E.fetch(r.id)).blob()), await sha(f)); assert.strictEqual(rows['P|ancienid'].data, 'data:image/png;base64,AAAA', 'ancienne ligne intacte');
  });
  console.log(n + ' tests, ' + bad + ' échec(s)'); process.exit(bad ? 1 : 0);
})();
