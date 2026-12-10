/* Commandes proposées par l'IA pour une « demande » : serveur (outil proposer_commandes, schéma strict, Claude simulé) et module client CommandesIA (validation, doublons, plafond, exécution, annulation).
   Aucun réseau, aucune base. Lancer : node --experimental-strip-types tests/commandes-ia.test.mjs */
import { handle, nettoyerCommandes, COMMANDES } from '../supabase/fiche-ia.ts';
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
let n = 0, ko = 0;
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { ko++; console.log('ECHEC', m, 'attendu', JSON.stringify(b), 'recu', JSON.stringify(a)); } };
const vrai = (c, m) => eq(!!c, true, m);
/* ---------- module client, lu dans index.html ---------- */
const h = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'index.html'), 'utf8');
const i0 = h.indexOf('<script id="commandesIaJs">'), j0 = h.indexOf('</script>', i0);
globalThis.window = globalThis; new Function(h.slice(i0 + '<script id="commandesIaJs">'.length, j0))();
const CI = globalThis.CommandesIA;
const LOTS = [{ id: 'l1', nom: 'Gros œuvre' }, { id: 'l2', nom: 'Électricité' }], TYPES = [{ id: 'TS1', nom: 'Poteaux & structures verticales' }, { id: 'TS2', nom: 'Poutres & éléments horizontaux' }];
const mkState = () => ({ niveaux: ['RDC', 'L2', 'R+1'], nextNum: 1, tasks: [{ id: 'T-900', quoi: 'Dalle', niveau: 'RDC' }] });
const ctxDe = (S) => CI.contexte(S, LOTS, TYPES);
const mkEnv = (S, over) => Object.assign({ state: S, nextTaskId: () => { const id = 'T-' + String(S.nextNum).padStart(3, '0'); S.nextNum++; return id; }, taskBase: (id, quoi, niveau, extra) => Object.assign({ id, quoi, niveau, historique: [] }, extra), persist: () => { S.persisted = (S.persisted || 0) + 1; }, peut: true, lots: LOTS, types: TYPES, lot: 'IA-1', demande: 'test', date: '2026-12-10' }, over || {});

/* --- commandes valides --- */
let S = mkState(), V = CI.valider([{ action: 'creer_ouvrage', nom: 'Poteau', type: 'Poteaux', niveau: 'l2', lot: 'gros oeuvre', nombre: 3 }], ctxDe(S));
eq(V.lignes.length, 1, 'une ligne'); vrai(V.lignes[0].ok, 'commande valide'); eq(V.nItems, 3, '3 ouvrages prévus');
eq(V.lignes[0].items.map((x) => x.nom), ['Poteau 1', 'Poteau 2', 'Poteau 3'], 'noms numérotés');
eq([V.lignes[0].items[0].niveau, V.lignes[0].items[0].lotId, V.lignes[0].items[0].typeId], ['L2', 'l1', 'TS1'], 'niveau, lot et type résolus sur les valeurs du projet');
vrai(/Créer 3 ouvrages/.test(V.lignes[0].texte) && /niveau L2/.test(V.lignes[0].texte), 'libellé lisible');
V = CI.valider([{ action: 'creer_ouvrage', nom: 'Poutre' }], ctxDe(S)); eq(V.lignes[0].items[0].nom, 'Poutre', 'un seul : pas de numéro'); eq(V.lignes[0].items[0].niveau, '', 'niveau absent accepté');
V = CI.valider([{ action: 'creer_ouvrage', nom: 'Voile', type: 'Voiles inventés', quantite: 12.5, unite: 'm2', parametres: { epaisseur_cm: 20, porteur: true, matiere: 'béton' } }], ctxDe(S));
vrai(V.lignes[0].ok, 'type inconnu accepté comme libellé'); eq(V.lignes[0].items[0].typeId, null, 'type non rattaché'); vrai(V.lignes[0].avert.some((a) => /non reconnu/.test(a)), 'type non reconnu signalé');

/* --- commandes invalides : refusées avec la raison, jamais devinées --- */
const refus = (c, re, m) => { const v = CI.valider([c], ctxDe(S)); eq(v.lignes[0].ok, false, m + ' : refusée'); vrai(re.test(v.lignes[0].raison), m + ' : raison « ' + v.lignes[0].raison + ' »'); eq(v.nItems, 0, m + ' : rien de prévu'); };
refus({ action: 'supprimer_projet', nom: 'x' }, /commande inconnue/, 'action inconnue');
refus({ action: 'constructor', nom: 'x' }, /commande inconnue/, 'action héritée du prototype');
refus({ action: 'creer_ouvrage' }, /nom manquant/, 'nom manquant');
refus({ action: 'creer_ouvrage', nom: 'P', niveau: 'L9' }, /niveau « L9 » inconnu/, 'niveau inconnu');
refus({ action: 'creer_ouvrage', nom: 'P', lot: 'Plomberie' }, /lot « Plomberie » inconnu/, 'lot inconnu');
refus({ action: 'creer_ouvrage', nom: 'P', nombre: 0 }, /nombre hors limites/, 'nombre nul');
refus({ action: 'creer_ouvrage', nom: 'P', nombre: 51 }, /nombre hors limites/, 'nombre trop grand');
refus({ action: 'creer_ouvrage', nom: 'P', nombre: 2.5 }, /nombre hors limites/, 'nombre non entier');
refus({ action: 'creer_ouvrage', nom: 'P', quantite: -3 }, /quantité illisible/, 'quantité négative');
refus({ action: 'creer_ouvrage', nom: 'P', quantite: 'beaucoup' }, /quantité illisible/, 'quantité texte');
refus({ action: 'creer_ouvrage', nom: 'P', parametres: { a: { b: 1 } } }, /illisible/, 'paramètre objet');
refus({ action: 'creer_ouvrage', nom: 'P', script: 'alert(1)' }, /champ inconnu/, 'champ hors schéma');
refus('creer_ouvrage', /illisible/, 'commande texte'); refus(null, /illisible/, 'commande nulle'); refus([1], /illisible/, 'commande tableau');
V = CI.valider([{ action: 'creer_ouvrage', nom: '<img src=x onerror=alert(1)>Poteau\u0000' }], ctxDe(S)); eq(V.lignes[0].items[0].nom, 'img src=x onerror=alert(1) Poteau', 'balises et caractères de contrôle retirés (texte jamais interprété)');

/* --- doublons --- */
S = mkState(); S.tasks.push({ id: 'T-901', quoi: 'Poteau 1', niveau: 'L2', typeStructureId: 'TS1' });
V = CI.valider([{ action: 'creer_ouvrage', nom: 'Poteau', type: 'Poteaux', niveau: 'L2', nombre: 3 }], ctxDe(S));
eq(V.lignes[0].items.map((x) => x.nom), ['Poteau 2', 'Poteau 3'], 'doublon avec un ouvrage existant ignoré'); eq(V.lignes[0].doublons, ['Poteau 1'], 'doublon signalé'); vrai(V.lignes[0].avert.some((a) => /doublon/.test(a)), 'avertissement doublon');
V = CI.valider([{ action: 'creer_ouvrage', nom: 'Dalle', niveau: 'RDC' }], ctxDe(S)); eq(V.lignes[0].ok, false, 'tout en doublon : refusée'); vrai(/doublon/.test(V.lignes[0].raison), 'raison doublon');
V = CI.valider([{ action: 'creer_ouvrage', nom: 'Dalle', niveau: 'R+1' }, { action: 'creer_ouvrage', nom: 'dalle', niveau: 'r+1' }], ctxDe(S)); eq([V.lignes[0].ok, V.lignes[1].ok], [true, false], 'doublon dans la même liste (casse et accents ignorés)');
V = CI.valider([{ action: 'creer_ouvrage', nom: 'Dalle', niveau: 'L2' }], ctxDe(S)); vrai(V.lignes[0].ok, 'même nom sur un autre niveau : pas un doublon');

/* --- plafond --- */
S = mkState(); const longue = []; for (let i = 0; i < 230; i++) longue.push({ action: 'creer_ouvrage', nom: 'Ouvrage ' + i });
V = CI.valider(longue, ctxDe(S)); eq(V.lignes.filter((l) => l.ok).length, 200, 'plafond : 200 commandes acceptées'); eq(V.lignes.filter((l) => !l.ok).length, 30, 'plafond : les autres refusées'); vrai(/plafond/.test(V.lignes[250 > 229 ? 229 : 229].raison), 'raison plafond'); eq(V.nItems, 200, 'plafond : 200 ouvrages au plus');
V = CI.valider([{ action: 'creer_ouvrage', nom: 'A', nombre: 50 }, { action: 'creer_ouvrage', nom: 'B', nombre: 50 }, { action: 'creer_ouvrage', nom: 'C', nombre: 50 }, { action: 'creer_ouvrage', nom: 'D', nombre: 50 }, { action: 'creer_ouvrage', nom: 'E', nombre: 10 }], ctxDe(S));
eq(V.nItems, 200, 'plafond en ouvrages : 200'); eq(V.lignes[4].ok, false, 'au-delà du plafond en ouvrages : refusée'); vrai(/plafond/.test(V.lignes[4].raison), 'raison plafond ouvrages');
eq(CI.lire({ commandes: new Array(500).fill({}) }).commandes.length <= 250, true, 'lecture bornée');

/* --- exécution : seulement ce qui est coché, avec les fonctions existantes, bilan --- */
S = mkState(); const cmds = [{ action: 'creer_ouvrage', nom: 'Poteau', type: 'Poteaux', niveau: 'L2', lot: 'Gros œuvre', nombre: 3, quantite: 3, unite: 'u' }, { action: 'creer_ouvrage', nom: 'Poutre', niveau: 'L9' }, { action: 'creer_ouvrage', nom: 'Mur', niveau: 'RDC' }, { action: 'detruire', nom: 'x' }];
const avant = JSON.stringify(S.tasks);
let B = CI.executer(cmds, { 0: true, 1: true, 2: false, 3: true }, mkEnv(S));
eq(B.crees.map((x) => x.nom), ['Poteau 1', 'Poteau 2', 'Poteau 3'], '3 ouvrages créés'); eq(B.refuses.length, 2, '2 refusées (niveau inconnu, commande inconnue)'); eq(S.tasks.length, 4, 'état : 3 ajoutés, « Mur » décoché non créé');
eq(S.tasks.filter((t) => t.iaStatut === 'a_valider').length, 3, 'créés « à valider »'); eq(S.tasks[1].lotId, 'l1', 'lot'); eq(S.tasks[1].typeStructureId, 'TS1', 'type'); eq(S.tasks[1].iaCree.lot, 'IA-1', 'marque du lot de création'); vrai(/Quantité : 3 u/.test(S.tasks[1].notes), 'quantité gardée en note');
eq(S.persisted, 1, 'enregistré une fois'); eq(JSON.stringify(S.tasks.slice(0, 1)), avant, 'ouvrage existant inchangé');
B = CI.executer(cmds, { 0: true }, mkEnv(S, { lot: 'IA-2' })); eq(B.crees.length, 0, 'second Valider : rien en doublon'); eq(B.refuses.length, 1, 'doublons signalés comme refus'); vrai(/doublon/.test(B.refuses[0].raison), 'raison doublon au second passage'); eq(S.tasks.length, 4, 'état inchangé au second passage');
S = mkState(); B = CI.executer(cmds, null, mkEnv(S, { peut: false })); eq(B.crees.length, 0, 'sans droit : rien créé'); vrai(B.refuses.some((r) => /droits/.test(r.raison)), 'raison droits'); eq(S.tasks.length, 1, 'sans droit : état inchangé');
S = mkState(); B = CI.executer([], null, mkEnv(S)); eq(B.crees.length, 0, 'liste vide : rien'); eq(S.persisted, undefined, 'rien à enregistrer');

/* --- annulation du lot : seulement les ouvrages encore « à valider » --- */
S = mkState(); CI.executer(cmds, { 0: true }, mkEnv(S)); S.tasks[1].iaStatut = 'valide';
let supprimes = []; let R = CI.annulerLot(S, 'IA-1', (ids) => { supprimes = ids; S.tasks = S.tasks.filter((t) => ids.indexOf(t.id) < 0); });
eq(R, { retires: 2, gardes: 1 }, 'annulation : 2 retirés, 1 validé gardé'); eq(S.tasks.length, 2, 'état après annulation'); eq(CI.validerLot(S, 'IA-1', 'd'), 0, 'plus rien à valider');
eq(CI.annulerLot(S, 'AUTRE', () => { throw new Error('ne doit pas être appelé'); }), { retires: 0, gardes: 0 }, 'lot inconnu : rien');

/* --- serveur : nettoyage strict --- */
let nc = nettoyerCommandes([{ action: 'creer_ouvrage', nom: ' Poteau ', niveau: 'L2', nombre: 3, parametres: { 'épaisseur': 20, 'x<y': 1, bad: {} } }, { action: 'rm', nom: 'x' }, { action: 'creer_ouvrage', nom: '' }, 'texte', { action: 'creer_ouvrage', nom: 'A', nombre: 99 }]);
eq(nc.commandes.length, 1, 'serveur : une seule commande valide'); eq(nc.commandes[0].parametres, { 'épaisseur': 20, 'x y': 1 }, 'serveur : paramètres nettoyés (balises retirées), objet refusé'); eq(nc.ignorees.length, 4, 'serveur : 4 ignorées');
eq(nettoyerCommandes(new Array(300).fill({ action: 'creer_ouvrage', nom: 'A' })).commandes.length, COMMANDES.max, 'serveur : plafond'); eq(nettoyerCommandes('pas un tableau').commandes, [], 'serveur : pas un tableau');

/* --- serveur : mode action / demande avec Claude simulé --- */
const ETAT = { projet: { nom: 'Résidence Test' }, niveaux: ['RDC', 'L2'], lotsProjet: [{ id: 'l1', nom: 'Gros œuvre' }], typesStructure: [{ id: 'TS1', nom: 'Poteaux & structures verticales' }], tasks: [{ id: 'T1', quoi: 'Dalle', niveau: 'RDC' }] };
const js = JSON.stringify(ETAT);
const w = { dernier: null, reponse: null, outils: null };
const d = {
  apiKey: 'k',
  fetch: async (url, init) => { w.dernier = JSON.parse(init.body); w.outils = w.dernier.tools.map((t) => t.name); return new Response(JSON.stringify({ content: [{ type: 'tool_use', input: w.reponse }] }), { status: 200 }); },
  getUser: async (t) => (t === 'tM' ? { id: 'uM', email: 'm@x', nom: 'M' } : null), getProfile: async () => ({ role: 'user', approuve: true }), isMember: async () => true,
  consommer: async () => ({ statut: 'accepte', limite: 10, utilise: 1, autorise: true, cree: false }), rembourser: async () => {},
  lireProjet: async () => ({ projet: { id: 'P1', nom: 'Résidence Test' }, meta: { n: 1 }, resume: null, morceaux: [js], demandes: [], erreurs: [] }), today: () => '2026-12-10',
};
const req = (body) => new Request('http://x', { method: 'POST', headers: { Authorization: 'Bearer tM' }, body: JSON.stringify(body) });
const BASE = { mode: 'action', action: 'demande', domaines: ['Technique'], type: 'Ajouter un ouvrage', description: 'Crée 3 poteaux au niveau L2', projet: 'P1', perimetre: { batiment: '', niveau: 'Tous les niveaux', lot: 'Tous les lots' } };
w.reponse = { type_reponse: 'texte', texte: 'Je propose de créer 3 poteaux au niveau L2.', donnees_manquantes: [], images_lues: false, commandes: [{ action: 'creer_ouvrage', nom: 'Poteau', type: 'Poteaux & structures verticales', niveau: 'L2', nombre: 3 }, { action: 'formater_disque', nom: 'x' }] };
let r = await handle(req(BASE), d), j = await r.json();
eq(r.status, 200, 'demande : 200'); eq(w.outils, ['proposer_commandes'], 'demande : outil structuré proposer_commandes'); eq(j.data.commandes.length, 1, 'demande : commande valide renvoyée'); eq(j.data.commandes_ignorees.length, 1, 'demande : commande inconnue ignorée et comptée');
eq(j.data.type_reponse, 'texte', 'demande : type de réponse gardé'); const ct = w.dernier.messages[0].content.map((b) => b.text || '').join('\n'); vrai(/Niveaux : RDC ; L2/.test(ct) && /Poteaux & structures verticales/.test(ct), 'demande : contexte (niveaux, types) donné à l’IA'); vrai(/Ouvrages déjà présents/.test(ct), 'demande : ouvrages existants donnés');
vrai(/aucun accès|aucune base/i.test(w.dernier.system), 'consigne : aucun accès en écriture');
w.reponse = { type_reponse: 'texte', texte: '', donnees_manquantes: [], images_lues: false, commandes: [{ action: 'creer_ouvrage', nom: 'Poteau' }] }; r = await handle(req(BASE), d); j = await r.json(); eq(r.status, 200, 'texte vide mais commandes : accepté'); vrai(/relisez/.test(j.data.texte), 'texte de repli');
w.reponse = { type_reponse: 'document', titre: 'Plan', resume: 'Trois poteaux.', sections: [], ecarts: [], actions: [{ action: 'Créer 3 poteaux' }], conclusion: '', donnees_manquantes: [], images_lues: false, commandes: [{ action: 'creer_ouvrage', nom: 'Poteau', nombre: 3 }] }; r = await handle(req(BASE), d); j = await r.json(); eq(j.data.type_reponse, 'document', 'document + commandes'); eq(j.data.commandes.length, 1, 'document : commandes présentes');
w.reponse = { type_reponse: 'texte', texte: 'Un rapport.', donnees_manquantes: [], images_lues: false, commandes: [{ action: 'creer_ouvrage', nom: 'X' }] }; r = await handle(req(Object.assign({}, BASE, { action: 'rapport' })), d); j = await r.json();
eq(w.outils, ['repondre_action'], 'rapport : outil sans commandes'); eq(j.data.commandes, undefined, 'rapport : jamais de commandes (un rapport ne modifie pas le projet)');
w.reponse = { type_reponse: 'texte', texte: 'Pas de création.', donnees_manquantes: [], images_lues: false }; r = await handle(req(BASE), d); j = await r.json(); eq(j.data.commandes, [], 'demande sans commande : liste vide');
console.log(n + ' vérifications, ' + ko + ' échec(s)'); process.exit(ko ? 1 : 0);
