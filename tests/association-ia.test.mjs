/* Test du mode « association_devis » de supabase/fiche-ia.ts avec des doubles (aucun réseau, aucune base).
   Lancer : node --experimental-strip-types tests/association-ia.test.mjs */
import { handle } from '../supabase/fiche-ia.ts';
let n = 0, ko = 0;
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { ko++; console.log('ECHEC', m, 'attendu', JSON.stringify(b), 'recu', JSON.stringify(a)); } };
const w = { appels: 0, dernier: null };
const d = {
  apiKey: 'k',
  fetch: async (url, init) => { w.appels++; w.dernier = JSON.parse(init.body); return new Response(JSON.stringify({ content: [{ type: 'tool_use', input: { message: 'ok', associations: [{ ligne_id: 'L1', ouvrage_ids: ['T1', 'INCONNU'], confiance: 'haute', raison: 'mêmes noms' }, { ligne_id: 'FAUX', ouvrage_ids: ['T1'], confiance: 'haute' }, { ligne_id: 'L2', ouvrage_ids: ['INCONNU'], confiance: 'haute' }] } }] }), { status: 200 }); },
  getUser: async (t) => (t === 'tS' ? { id: 'uS' } : null),
  getProfile: async (id) => (id === 'uS' ? { role: 'admin', approuve: true } : null),
  isMember: async () => true,
  consommer: async () => ({ statut: 'accepte', limite: 10, utilise: 1, autorise: true, cree: false }),
  rembourser: async () => {},
};
const req = (body, tok) => new Request('http://x', { method: 'POST', headers: tok ? { Authorization: 'Bearer ' + tok } : {}, body: JSON.stringify(body) });
const lignes = [{ id: 'L1', niveau: 'RDC', designation: 'Échangeur', groupe: 'Local technique' }, { id: 'L2', niveau: 'RDC', designation: 'Radiateur' }];
const ouvrages = [{ id: 'T1', nom: 'Échangeur chaufferie', niveau: 'RDC', piece: 'Chaufferie' }];
let r = await handle(req({ mode: 'association_devis', lignes, ouvrages }), d);
eq(r.status, 401, 'sans jeton : refusé'); eq(w.appels, 0, 'sans jeton : aucun appel à l’IA');
r = await handle(req({ mode: 'association_devis', lignes: [], ouvrages }, 'tS'), d);
eq(r.status, 400, 'sans ligne : refusé'); eq(w.appels, 0, 'sans ligne : aucun appel');
r = await handle(req({ mode: 'association_devis', lignes, ouvrages }, 'tS'), d);
eq(r.status, 200, 'avec jeton : accepté');
const j = await r.json();
eq(j.data.associations.length, 1, 'ligne inconnue et ouvrages inconnus écartés');
eq(j.data.associations[0].ouvrage_ids, ['T1'], 'seuls les ouvrages connus restent');
eq(w.appels, 1, 'un seul appel'); eq(w.dernier.tools[0].name, 'proposer_associations', 'bon outil');
eq(w.dernier.messages[0].content.every((c) => c.type === 'text'), true, 'texte seul, aucun fichier');
eq(/^Tu aides à relier un devis/.test(w.dernier.system), true, 'consigne du mode association');
eq(/N'invente rien/.test(w.dernier.system) && /identifiants des listes/.test(w.dernier.system), true, 'consigne : rien d’inventé, identifiants connus');
console.log(n + ' tests, ' + ko + ' echec(s)'); process.exit(ko ? 1 : 0);
