/* Test de supabase/push-rappels.ts avec des doubles : aucun réseau, aucune base, aucun vrai web-push.
   Lancer : node --experimental-strip-types tests/push-rappels.test.mjs */
import { handle, executer, classer, heureParis, dansPlage, destinataires, estGestion, charge, cleDedoublonnage } from '../supabase/push-rappels.ts';
let n = 0, ko = 0;
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { ko++; console.log('ECHEC', m, 'attendu', JSON.stringify(b), 'recu', JSON.stringify(a)); } };
/* heure de Paris : 06:00 UTC en été = 08:00, en hiver = 07:00 */
eq(heureParis(new Date('2026-07-01T06:00:00Z')), { date: '2026-07-01', heure: 8 }, 'été : 6 h UTC = 8 h Paris');
eq(heureParis(new Date('2026-01-15T06:00:00Z')), { date: '2026-01-15', heure: 7 }, 'hiver : 6 h UTC = 7 h Paris');
eq(heureParis(new Date('2026-06-30T22:30:00Z')), { date: '2026-07-01', heure: 0 }, 'minuit passé : date de Paris');
eq([7, 8, 18, 19, 23, 0].map(dansPlage), [false, true, true, false, false, false], 'plage 8 h - 19 h');
/* classement */
const A = '2026-06-15'; const it = (s, e, r) => ({ id: 'x', s, e, r });
eq([classer(it('afaire', '2026-06-14'), A), classer(it('attente', '2026-06-18'), A), classer(it('attente', '2026-06-19'), A), classer(it('attente', '2026-06-19', 5), A), classer(it('accordee', '2026-06-14'), A), classer(it('afaire', ''), A), classer(it('afaire', '2026-05-01'), A)], ['retard', 'bientot', null, 'bientot', null, null, null], 'classement retard / bientôt / rien / trop ancien');
/* destinataires */
const M = [
  { user_id: 'dir', role: 'editeur', fonctions: { _role: 'Directeur de travaux' }, actif: true, nom: 'Dora', email: 'dora@x.fr' },
  { user_id: 'cond', role: 'editeur', fonctions: { _role: 'Conducteur de travaux' }, actif: true, nom: 'Paul', email: 'paul@x.fr' },
  { user_id: 'chef', role: 'editeur', fonctions: { _role: 'Chef de chantier' }, actif: true, nom: 'Awa', email: 'awa@x.fr' },
  { user_id: 'pos', role: 'editeur', fonctions: { _role: 'Poseur' }, actif: true, nom: 'Poseur', email: 'p@x.fr' },
  { user_id: 'cli', role: 'editeur', fonctions: { _role: 'Client' }, actif: true, nom: 'Client', email: 'c@x.fr' },
  { user_id: 'lec', role: 'lecteur', fonctions: {}, actif: true, nom: 'Lecteur', email: 'l@x.fr' },
  { user_id: 'adm', role: 'admin', fonctions: {}, actif: true, nom: 'Admin', email: 'a@x.fr' },
  { user_id: 'old', role: 'admin', fonctions: {}, actif: false, nom: 'Parti', email: 'o@x.fr' },
];
eq(M.filter(estGestion).map((m) => m.user_id), ['dir', 'cond', 'adm'], 'rôles de gestion (pas chef de chantier, pas lecteur, pas inactif)');
eq(destinataires({ id: 'd', re: 'AWA@x.fr' }, M).sort(), ['adm', 'chef', 'cond', 'dir'], 'responsable (e-mail) + gestion');
eq(destinataires({ id: 'd', rn: 'awa' }, M).sort(), ['adm', 'chef', 'cond', 'dir'], 'responsable (nom) + gestion');
eq(destinataires({ id: 'd', re: 'c@x.fr' }, M).includes('cli'), false, 'un client n\'est jamais prévenu');
eq(destinataires({ id: 'd', re: 'l@x.fr' }, M).includes('lec'), true, 'un lecteur responsable est prévenu (il peut consulter)');
eq(estGestion({ user_id: 'z', role: 'editeur', fonctions: { 'demarches.edit': false }, actif: true }), false, 'exception individuelle : retirée');
/* texte : générique et court */
const c = charge('P1', { id: 'D1', t: 'Prolongation de délai lot gros œuvre très long très long très long très long', e: '2026-06-18' }, 'bientot');
eq([c.t, c.b.length < 100, /^Échéance proche : /.test(c.b), c.url, c.tag], ['Been11 · Démarches', true, true, './?dem=D1&p=P1', 'dem-bientot-D1'], 'texte court, titre générique, lien vers la démarche');
eq(/montant|adresse|@/i.test(JSON.stringify(c)), false, 'rien de sensible');
/* monde simulé */
function monde(o = {}) {
  const w = { envois: [], supprimes: [], journal: new Set(), notes: [], liberes: [], nettoyages: 0, now: o.now || new Date('2026-06-15T07:00:00Z') };
  const items = o.items || [{ id: 'D1', t: 'Autorisation mairie', e: '2026-06-17', s: 'attente', re: 'awa@x.fr' }, { id: 'D2', t: 'Levée de réserves', e: '2026-06-10', s: 'afaire', rn: 'Paul' }, { id: 'D3', t: 'Loin', e: '2026-09-01', s: 'afaire' }, { id: 'D4', t: 'Fini', e: '2026-06-01', s: 'cloturee' }];
  const abos = o.abos || [
    { id: 'a1', user_id: 'dir', endpoint: 'https://push/dir', p256dh: 'k', auth: 'a', types: ['echeance', 'retard'], actif: true },
    { id: 'a2', user_id: 'chef', endpoint: 'https://push/chef', p256dh: 'k', auth: 'a', types: ['echeance'], actif: true },
    { id: 'a3', user_id: 'chef', endpoint: 'https://push/chef2', p256dh: 'k', auth: 'a', types: ['retard'], actif: true },
    { id: 'a4', user_id: 'cond', endpoint: 'https://push/cond', p256dh: 'k', auth: 'a', types: ['echeance', 'retard'], actif: false },
  ];
  const d = {
    now: () => w.now, cronSecret: 'sec',
    getUser: async (t) => ({ tA: { id: 'uA' }, tS: { id: 'uS' } }[t] || null),
    getProfile: async (id) => ({ uA: { role: 'editeur', approuve: true }, uS: { role: 'admin', approuve: true } }[id] || null),
    projets: async () => ['P1'], rappels: async () => items, membres: async () => M, abonnements: async (us) => abos.filter((a) => us.includes(a.user_id)),
    reserver: async (cle) => { if (w.journal.has(cle)) return false; w.journal.add(cle); return true; },
    liberer: async (cle) => { w.journal.delete(cle); w.liberes.push(cle); },
    envoyer: async (a, p) => { if (o.expire && o.expire.includes(a.id)) return { ok: false, gone: true }; if (o.panne) return { ok: false, erreur: 'x' }; w.envois.push({ a: a.id, p }); return { ok: true }; },
    supprimerAbo: async (id) => { w.supprimes.push(id); }, noterEnvoi: async (id) => { w.notes.push(id); }, nettoyer: async () => { w.nettoyages++; },
  };
  return { d, w };
}
const run = async (m, o = {}) => executer(m.d, o);
{ const m = monde(); const b = await run(m);
  /* D1 (bientôt) : dir, adm (sans abo), cond (abo inactif), chef (abo a2 = échéances) ; D2 (retard, responsable Paul) : dir, cond, adm ; chef n'est pas concerné par D2 */
  const par = (id) => m.w.envois.filter((e) => e.a === id).map((e) => e.p.tag).sort();
  eq(par('a1'), ['dem-bientot-D1', 'dem-retard-D2'], 'direction : échéance proche + retard');
  eq(par('a2'), ['dem-bientot-D1'], 'chef : abonné aux échéances seulement');
  eq(par('a3'), [], 'chef, appareil « retard » : D1 n\'est pas un retard, rien');
  eq(par('a4'), [], 'abonnement inactif : rien');
  eq(b.envoyes, 3, 'trois envois'); eq(m.w.nettoyages, 1, 'journal nettoyé');
  /* déduplication : un deuxième passage le même jour n'envoie rien */
  const b2 = await run(m); eq([b2.envoyes, m.w.envois.length, b2.ignores_doublon > 0], [0, 3, true], 'jamais deux fois la même'); }
{ /* retard : une fois par jour ; bientôt : une fois par échéance */
  const m = monde(); await run(m); m.w.now = new Date('2026-06-16T07:00:00Z'); const b = await run(m);
  eq(m.w.envois.slice(3).filter((e) => e.p.tag === 'dem-bientot-D1').length, 0, 'échéance proche : pas de répétition le lendemain'); eq(m.w.envois.slice(3).some((e) => e.p.tag === 'dem-retard-D2'), true, 'retard : rappel le lendemain'); }
{ /* plage horaire */
  const m = monde({ now: new Date('2026-06-15T21:30:00Z') }); const b = await run(m); eq([b.hors_plage, b.envoyes, m.w.envois.length, m.w.journal.size], [true, 0, 0, 0], 'la nuit : rien, rien de réservé');
  const m2 = monde({ now: new Date('2026-06-15T21:30:00Z') }); const b2 = await run(m2, { ignorerPlage: true }); eq(b2.envoyes > 0, true, 'à la demande (super administrateur) : plage ignorée'); }
{ /* abonnement expiré */
  const m = monde({ expire: ['a1'] }); const b = await run(m); eq([m.w.supprimes, b.supprimes], [['a1', 'a1'], 2], 'abonnement expiré (410) supprimé'); eq(m.w.envois.some((e) => e.a === 'a1'), false, 'rien envoyé à l\'expiré'); }
{ /* panne passagère : clés libérées pour réessayer */
  const m = monde({ panne: true }); const b = await run(m); eq([b.envoyes, b.erreurs > 0, m.w.journal.size], [0, true, 0], 'panne : clés libérées'); }
{ /* désactivé : aucun abonnement actif -> aucun envoi ; type absent -> aucun envoi */
  const m = monde({ abos: [] }); const b = await run(m); eq([b.envoyes, b.sans_abonnement > 0], [0, true], 'pas d\'abonnement : rien'); 
  const m2 = monde({ abos: [{ id: 'z', user_id: 'dir', endpoint: 'https://p', p256dh: 'k', auth: 'a', types: ['retard'], actif: true }], items: [{ id: 'D1', t: 'T', e: '2026-06-17', s: 'afaire' }] }); const b2 = await run(m2); eq(b2.envoyes, 0, 'type « échéances » désactivé : rien'); }
{ /* regroupement */
  const items = [1, 2, 3, 4, 5].map((i) => ({ id: 'G' + i, t: 'T' + i, e: '2026-06-10', s: 'afaire' }));
  const m = monde({ items, abos: [{ id: 'a1', user_id: 'dir', endpoint: 'https://p', p256dh: 'k', auth: 'a', types: ['echeance', 'retard'], actif: true }] }); await run(m); eq([m.w.envois.length, /5 démarches/.test(m.w.envois[0].p.b)], [1, true], 'beaucoup de démarches : une seule notification'); }
{ /* essai : rien envoyé, rien réservé */
  const m = monde(); const b = await run(m, { essai: true }); eq([m.w.envois.length, m.w.journal.size, b.prevus > 0], [0, 0, true], 'essai à blanc'); }
/* accès : planification, super administrateur, autres */
const rq = (h, body) => new Request('http://x/push-rappels', { method: 'POST', headers: { 'Content-Type': 'application/json', ...h }, body: JSON.stringify(body || {}) });
{ const m = monde();
  eq((await handle(rq({}), m.d)).status, 401, 'sans jeton : refusé');
  eq((await handle(rq({ 'x-cron-secret': 'faux' }), m.d)).status, 401, 'mauvais secret : refusé');
  eq((await handle(rq({ Authorization: 'Bearer tA' }), m.d)).status, 401, 'utilisateur ordinaire : refusé');
  eq((await handle(rq({ Authorization: 'Bearer inconnu' }), m.d)).status, 401, 'jeton inconnu : refusé');
  eq((await handle(rq({ 'x-cron-secret': 'sec' }), m.d)).status, 200, 'planification : accepté');
  const m2 = monde({ now: new Date('2026-06-15T21:30:00Z') });
  const r1 = await (await handle(rq({ 'x-cron-secret': 'sec' }, { ignorerPlage: true }), m2.d)).json(); eq(r1.hors_plage, true, 'la planification ne peut pas ignorer la plage');
  const r2 = await (await handle(rq({ Authorization: 'Bearer tS' }, { ignorerPlage: true }), m2.d)).json(); eq(r2.hors_plage, undefined, 'le super administrateur le peut');
  eq((await handle(new Request('http://x/', { method: 'GET' }), m.d)).status, 405, 'GET refusé'); eq((await handle(new Request('http://x/', { method: 'OPTIONS' }), m.d)).status, 200, 'OPTIONS ok'); }
eq(cleDedoublonnage('P', { id: 'D', e: '2026-06-17' }, 'bientot', '2026-06-15', 'u'), 'P|D|bientot|2026-06-17|u', 'clé : bientôt = par échéance');
eq(cleDedoublonnage('P', { id: 'D', e: '2026-06-17' }, 'retard', '2026-06-20', 'u'), 'P|D|retard|2026-06-20|u', 'clé : retard = par jour');
console.log(n - ko + '/' + n + ' tests' + (ko ? ' ECHECS ' + ko : ' ok')); process.exit(ko ? 1 : 0);
