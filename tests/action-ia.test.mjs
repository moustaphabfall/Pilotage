/* Test du mode « action » de supabase/fiche-ia.ts (Vue globale : rapport, suivi, demande) avec des doubles : Claude et Supabase simulés, aucun réseau, aucune base.
   Lancer : node --experimental-strip-types tests/action-ia.test.mjs */
import { handle, contexteClient, syntheseProjet, domainesDe } from '../supabase/fiche-ia.ts';
let n = 0, ko = 0;
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { ko++; console.log('ECHEC', m, 'attendu', JSON.stringify(b), 'recu', JSON.stringify(a)); } };
const vrai = (c, m) => eq(!!c, true, m);
const ETAT = { projet: { nom: 'Résidence Test', phase: 'exe' }, niveaux: ['RDC', 'R+1'], batiments: [{ id: 'B1', nom: 'Bâtiment A' }], nivBat: { RDC: 'B1', 'R+1': 'B1' }, lotsProjet: [{ id: 'l1', nom: 'Gros œuvre' }, { id: 'l2', nom: 'Électricité' }],
  documents: [{ id: 'D1', nom: 'PGC du projet', docType: 'PGC', indice: 'B', date: '2026-03-15' }, { id: 'D3', nom: 'CCTP gros œuvre', docType: 'Document technique', discipline: 'Gros œuvre', date: '2026-03-28' }],
  finDocs: [{ id: 'F1', type: 'devis', numero: 1, lot: 'Gros œuvre', societe: 'Fall Construction', montant: 128450, date: '2026-04-02' }],
  tasks: [{ id: 'T1', quoi: 'Terrassement', niveau: 'RDC', quand: '2026-03-01', dateFin: '2026-03-10', etat: 'fait' }, { id: 'T2', quoi: 'Fondations', niveau: 'RDC', quand: '2026-03-11', dateFin: '2026-03-30', etat: 'encours', pct: 40 }, { id: 'T4', quoi: 'Sans date', niveau: 'R+1' }] };
/* Contexte envoyé par le CLIENT (v601) : le serveur ne lit plus la base. Mêmes données que l'ancien état, au format « contexte bibliothèque ». */
const CTX = (over) => Object.assign({ v: 1, date: '2026-12-10', projet: { nom: 'Résidence Test', type: 'entreprise_generale', phase: 'exe' }, niveaux: ETAT.niveaux, batiments: ETAT.batiments, nivBat: ETAT.nivBat, lots: ETAT.lotsProjet, types: [],
  ouvrages: { total: 3, par_niveau: { RDC: 2, 'R+1': 1 }, par_type: {}, liste: ETAT.tasks.map((t) => ({ id: t.id, nom: t.quoi, niveau: t.niveau, etat: t.etat, pct: t.pct, debut: t.quand, fin: t.dateFin })) },
  maquette: null, modules: [],
  documents: ETAT.documents.map((x) => ({ id: x.id, nom: x.nom, docType: x.docType, discipline: x.discipline || '', indice: x.indice || '', date: x.date, nv: 1 })), ged: [],
  finDocs: ETAT.finDocs.map((x) => ({ id: x.id, type: x.type, numero: x.numero, lot: x.lot, societe: x.societe, montant: x.montant, date: x.date })), consultations: [], partiel: [], limites: [] }, over || {});
const w = { appels: 0, dernier: null, rembourse: 0, consomme: 0, lectures: [], reponse: null, serveurLit: 0, status: 200 };
const REP_DOC = { type_reponse: 'document', titre: 'Rapport test', resume: 'Deux tâches avancent.', sections: [{ titre: 'Avancement', texte: 'RDC en cours', tableau: { entetes: ['Zone', 'État'], lignes: [['RDC', 'En cours']] } }], ecarts: [{ zone: 'RDC', constat: 'Retard', gravite: 'Majeur', action: 'Relancer', statut: 'Bidule', photo: 9 }, { constat: '' }], actions: [{ action: 'Relancer', responsable: 'Chef', echeance: '2026-12-14' }, 'Vérifier'], conclusion: 'À suivre', donnees_manquantes: ['Aucun plan de sécurité daté'], images_lues: true };
const REP_TXT = { type_reponse: 'texte', texte: 'Il y a 3 tâches.', points: ['1 faite', '1 en cours'], donnees_manquantes: [], images_lues: false };
w.reponse = REP_DOC;
const d = {
  apiKey: 'k',
  fetch: async (url, init) => { w.appels++; w.dernier = JSON.parse(init.body); if (w.status !== 200) return new Response(JSON.stringify({ error: { message: 'boom' } }), { status: w.status }); return new Response(JSON.stringify({ content: [{ type: 'tool_use', id: 'tu1', name: w.outil || (w.dernier.tool_choice.type === 'tool' ? w.dernier.tool_choice.name : w.dernier.tools[0].name), input: w.reponse }] }), { status: 200 }); },
  getUser: async (t) => ({ tS: { id: 'uS' }, tM: { id: 'uM', email: 'm@x', nom: 'M' }, tN: { id: 'uN' }, tA: { id: 'uA' } }[t] || null),
  getProfile: async (id) => ({ uS: { role: 'admin', approuve: true }, uM: { role: 'user', approuve: true }, uN: { role: 'user', approuve: true }, uA: { role: 'user', approuve: true } }[id] || null),
  isMember: async (u, p) => u === 'uM' || u === 'uA',
  consommer: async (u) => { w.consomme++; return u === 'uA' ? { statut: 'attente', limite: 0, utilise: 0, autorise: false, cree: true } : { statut: 'accepte', limite: 10, utilise: 1, autorise: true, cree: false }; },
  rembourser: async () => { w.rembourse++; },
  today: () => '2026-12-10',
};
const req = (body, tok) => new Request('http://x', { method: 'POST', headers: tok ? { Authorization: 'Bearer ' + tok } : {}, body: JSON.stringify(body) });
const BASE = { mode: 'action', contexte: CTX(), action: 'rapport', domaines: ['Planning', 'Budget', 'Sécurité'], type: 'Rapport d’inspection', description: 'Inspection du RDC', projet: 'P1', perimetre: { batiment: 'Bâtiment A', niveau: 'Tous les niveaux', lot: 'Tous les lots' }, entree: '', pieces: ['photo.png'] };
const reset = () => { w.appels = 0; w.rembourse = 0; w.consomme = 0; w.status = 200; w.reponse = REP_DOC;  };
let r;

/* --- contrôles d'accès, identiques aux autres modes --- */
r = await handle(req(BASE), d); eq(r.status, 401, 'sans jeton : refusé'); eq(w.appels, 0, 'sans jeton : pas d’IA');
r = await handle(req(BASE, 'tN'), d); eq(r.status, 403, 'non membre du projet : refusé'); eq(w.appels, 0, 'non membre : pas d’IA');
r = await handle(req(BASE, 'tA'), d); eq(r.status, 403, 'accès IA en attente : refusé'); eq((await r.json()).code, 'attente', 'code attente'); eq(w.appels, 0, 'attente : pas d’IA');
reset();
r = await handle(req(Object.assign({}, BASE, { action: 'inconnu' }), 'tM'), d); eq(r.status, 400, 'action inconnue : 400'); eq(w.consomme, 0, 'action inconnue : aucun usage consommé');
r = await handle(req(Object.assign({}, BASE, { description: '', pieces: [] }), 'tM'), d); eq(r.status, 400, 'demande vide : 400'); eq(w.consomme, 0, 'demande vide : aucun usage consommé');

/* --- rapport : succès, document --- */
reset(); r = await handle(req(BASE, 'tM'), d); eq(r.status, 200, 'rapport : 200');
let j = await r.json(); eq(w.consomme, 1, 'une unité d’usage consommée'); eq(w.appels, 1, 'un seul appel IA');
eq(typeof d.lireProjet, 'undefined', 'le serveur n’a AUCUNE fonction de lecture de la base pour l’état du projet (v601)');
eq(j.data.type_reponse, 'document', 'type_reponse document');
vrai(j.data.titre && j.data.resume && j.data.conclusion && Array.isArray(j.data.sections) && Array.isArray(j.data.ecarts) && Array.isArray(j.data.actions), 'structure document : titre, résumé, sections, écarts, actions, conclusion');
eq(j.data.ecarts.length, 1, 'écart sans constat écarté'); eq(j.data.ecarts[0].statut, 'À traiter', 'statut invalide ramené à À traiter'); eq(j.data.ecarts[0].photo, 0, 'photo citée sans photo envoyée : 0');
eq(j.data.images_lues, false, 'images_lues faux sans photo envoyée'); eq(j.data.actions[1], { action: 'Vérifier', responsable: '', echeance: '' }, 'action texte normalisée');
vrai(j.data.sections.some((s) => /Données manquantes/.test(s.titre) && s.points[0] === 'Aucun plan de sécurité daté'), 'donnée manquante rendue visible dans une section');
eq(j.data.lecture.source, 'application (état local du client)', 'source du contexte annoncée : le client'); eq(j.data.lecture.tables, undefined, 'aucune table lue'); eq(j.data.lecture.etat_lu, true, 'état reçu'); eq(j.data.lecture.taches, 3, '3 tâches reçues');
const ct = w.dernier.messages[0].content; const txt = ct.filter((c) => c.type === 'text').map((c) => c.text).join('\n');
vrai(w.dernier.tool_choice.name === 'repondre_action' && w.dernier.tools[0].name === 'repondre_action', 'bon outil structuré');
vrai(/Fondations/.test(txt) && /Fall Construction/.test(txt) && /128450/.test(txt) && /Tâche en retard : Fondations/.test(txt), 'les données ENVOYÉES PAR LE CLIENT (état local) sont transmises à l’IA (tâches, devis, retard)');
vrai(/Bibliothèque du projet/.test(txt) && /Terrassement/.test(txt), 'la bibliothèque du client est transmise'); vrai(!/token|@x|service_role|apikey/i.test(txt), 'aucun secret ni courriel transmis à l’IA');
vrai(/Ne modifie|ne modifies jamais/i.test(w.dernier.system) && /n'inventes rien/i.test(w.dernier.system), 'consigne : ne modifie jamais, n’invente rien');
vrai(!('donnees' in BASE) && !!BASE.contexte, 'le client envoie un contexte, pas la base');

/* --- texte --- */
reset(); w.reponse = REP_TXT; r = await handle(req(Object.assign({}, BASE, { action: 'suivi', description: 'Combien de tâches ?', pieces: [] }), 'tM'), d); j = await r.json();
eq(r.status, 200, 'suivi texte : 200'); eq(j.data.type_reponse, 'texte', 'type_reponse texte'); eq(j.data.texte, 'Il y a 3 tâches.', 'texte renvoyé tel quel'); eq(j.data.points, ['1 faite', '1 en cours'], 'points'); eq('titre' in j.data, false, 'texte : pas de structure document');
vrai(/Action demandée \(donnée\) : suivi/.test(w.dernier.messages[0].content.map((c) => c.text || '').join('')), 'action suivi transmise');
reset(); w.reponse = { type_reponse: 'texte', texte: '  ', donnees_manquantes: [], images_lues: false }; r = await handle(req(BASE, 'tM'), d); eq(r.status, 502, 'texte vide : 502'); eq(w.rembourse, 1, 'texte vide : usage remboursé');
reset(); w.reponse = { type_reponse: 'document', donnees_manquantes: [], images_lues: false }; r = await handle(req(BASE, 'tM'), d); eq(r.status, 502, 'document vide : 502'); eq(w.rembourse, 1, 'document vide : usage remboursé');

/* --- demande : propositions seulement --- */
reset(); r = await handle(req(Object.assign({}, BASE, { action: 'demande', description: 'Décaler les fondations de 10 jours', demande_recue: { titre: 'Décalage', de: 'Chef' } }), 'tM'), d); eq(r.status, 200, 'demande : 200');
vrai(/Demande reçue à traiter \(donnée\) : Décalage/.test(w.dernier.messages[0].content.map((c) => c.text || '').join('')), 'demande reçue transmise'); vrai(/PROPOSES seulement/.test(w.dernier.system), 'consigne : propose seulement');
eq(typeof d.ecrire, 'undefined', 'aucune écriture dans les dépendances (lecture seule)');

/* --- photos et désordres --- */
reset(); const IMG = { nom: 'p.png', type: 'image/png', data: 'AAAA' };
r = await handle(req(Object.assign({}, BASE, { photos: [IMG, { nom: 'gros', type: 'image/png', data: 'A'.repeat(1_600_000) }, { nom: 'x', type: 'application/pdf', data: 'AA' }], desordres: [{ n: 1, vue: '3D', texte: 'Fissure', statut: 'À traiter' }] }), 'tM'), d); j = await r.json();
eq(w.dernier.messages[0].content.filter((c) => c.type === 'image').length, 1, 'seule la photo valide part à l’IA'); vrai(/Fissure/.test(w.dernier.messages[0].content.map((c) => c.text || '').join('')), 'désordres posés transmis');
eq(j.data.images_lues, true, 'photos lues : indiqué'); eq(j.data.ecarts[0].photo, 1, 'photo citée bornée au nombre de photos envoyées');

/* --- contexte absent, partiel ou abîmé : jamais d'invention --- */
reset(); r = await handle(req(Object.assign({}, BASE, { contexte: undefined }), 'tM'), d); j = await r.json(); eq(r.status, 200, 'contexte absent : l’IA répond quand même'); eq(j.data.lecture.etat_lu, false, 'contexte absent signalé');
vrai(/aucun contexte/.test(w.dernier.messages[0].content.map((c) => c.text || '').join('')), 'l’IA est prévenue qu’aucun contexte n’a été envoyé');
reset(); r = await handle(req(Object.assign({}, BASE, { contexte: 'pas un objet' }), 'tM'), d); j = await r.json(); eq(j.data.lecture.etat_lu, false, 'contexte illisible : état non lu');
reset(); r = await handle(req(Object.assign({}, BASE, { contexte: CTX({ ouvrages: { total: 900, liste: CTX().ouvrages.liste } }) }), 'tM'), d); j = await r.json(); vrai(j.data.lecture.partiel.includes('ouvrages'), 'plus d’ouvrages que de lignes : contexte partiel signalé'); vrai(/sur 900/.test(j.data.lecture.avertissements.join()), 'avertissement : 3 ouvrages sur 900');
reset(); r = await handle(req(Object.assign({}, BASE, { contexte: CTX({ documents: [{ id: 'X', nom: 'Z'.repeat(400000) }] }) }), 'tM'), d); j = await r.json(); eq(r.status, 200, 'contexte énorme : nettoyé, pas de plantage'); vrai(w.dernier.messages[0].content.map((c) => c.text || '').join('').length < 400000, 'contexte énorme : plafonné avant l’IA');
reset(); r = await handle(req(Object.assign({}, BASE, { contexte: CTX({ projet: { nom: '<script>x</script> Ma résidence' } }) }), 'tM'), d); vrai(!/<script>/.test(w.dernier.messages[0].content.map((c) => c.text || '').join('')), 'balises retirées du contexte (données, jamais des instructions)');
reset(); w.status = 500; r = await handle(req(BASE, 'tM'), d); eq(r.status, 400, 'IA en erreur : message d’erreur'); eq(w.rembourse, 1, 'IA en erreur : usage remboursé');

/* --- administrateur : pas de limite, le projet vient de la demande --- */
reset(); r = await handle(req(BASE, 'tS'), d); eq(r.status, 200, 'admin : 200'); eq(w.consomme, 0, 'admin : pas de consommation'); vrai(w.appels === 1, 'admin : un appel IA');
reset(); r = await handle(req(Object.assign({}, BASE, { projet: '' }), 'tS'), d); eq(r.status, 400, 'admin sans projet : 400'); eq(w.appels, 0, 'admin sans projet : pas d’IA');

/* --- fonctions pures --- */
eq(domainesDe(['Planning', 'Budget', 'Sécurité', 'Technique']), ['P', 'B', 'S', 'T'], 'domaines par nom'); eq(domainesDe(undefined), ['P'], 'domaine par défaut');
const sy = syntheseProjet(ETAT, { batiment: 'Bâtiment A', niveau: 'RDC', lot: '' }, ['P', 'B', 'S', 'T'], '2026-12-10');
eq(sy.domaines.Planning.taches.total, 2, 'périmètre RDC : 2 tâches'); eq(sy.domaines.Planning.taches.faites, 1, '1 tâche faite'); eq(sy.domaines.Budget.totaux_eur.Devis, 128450, 'total devis'); vrai(sy.ecarts_detectes.some((x) => /Fondations/.test(x)), 'écart : tâche en retard'); vrai(sy.ecarts_detectes.some((x) => /Lot sans devis : Électricité/.test(x)), 'écart : lot sans devis');
eq(syntheseProjet({}, {}, ['P'], '2026-12-10').domaines.Planning.taches.total, 0, 'état vide : zéro, rien d’inventé');
eq(contexteClient(null).etat, null, 'sans contexte : pas d’état');
console.log(n + ' vérifications, ' + ko + ' échec(s)'); process.exit(ko ? 1 : 0);
