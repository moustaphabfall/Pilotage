using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;

namespace Bina.Revit.Core
{
    /* Format « bina-revit-resultats » version 1.0 : les résultats de calcul que Bina renvoie à Revit (voir docs/plugin-revit-elements.md).
       Une ligne = un élément (UniqueId Revit) + un paramètre réservé « Bina_… » + une valeur + une unité. */
    public static class ContratResultats
    {
        public const string Format = "bina-revit-resultats";
        public const string Version = "1.0";
        public const int MajeureAcceptee = 1;
        public const int MaxLignes = 200000;
        public const string Prefixe = "Bina_";
        public static readonly Regex NomParametre = new Regex("^Bina_[A-Za-z0-9_]{1,56}$", RegexOptions.CultureInvariant);
    }

    public class LigneResultat
    {
        public string Uid;
        public string Ouvrage;     /* nom de l'ouvrage dans Bina, pour lisibilité seulement */
        public string Parametre;   /* Bina_… */
        public object Valeur;      /* double ou string */
        public string Unite;
    }

    public class DocResultats
    {
        public string Outil;
        public string DateExport;
        public string ProjetNom;
        public List<LigneResultat> Lignes = new List<LigneResultat>();
    }

    public class LectureResultats
    {
        public DocResultats Doc;
        public List<string> Erreurs = new List<string>();
        public List<string> Avertissements = new List<string>();
        public bool Ok { get { return Erreurs.Count == 0 && Doc != null; } }
    }

    public static class ResultatsLecture
    {
        public static LectureResultats Lire(string json)
        {
            var r = new LectureResultats();
            object racine;
            try { racine = JsonLecture.Lire(json); }
            catch (FormatException ex) { r.Erreurs.Add(ex.Message); return r; }
            var o = JsonLecture.Obj(racine);
            if (o == null) { r.Erreurs.Add("Le fichier doit contenir un objet JSON."); return r; }
            if (JsonLecture.Txt(JsonLecture.Champ(o, "format")) != ContratResultats.Format) { r.Erreurs.Add("Ce fichier n'est pas un fichier de résultats Bina (format attendu « " + ContratResultats.Format + " »)."); return r; }
            string v = JsonLecture.Txt(JsonLecture.Champ(o, "version"));
            var m = v == null ? null : Regex.Match(v, "^(\\d+)\\.(\\d+)$");
            if (m == null || !m.Success) { r.Erreurs.Add("La version du fichier est absente ou illisible."); return r; }
            if (int.Parse(m.Groups[1].Value, CultureInfo.InvariantCulture) != ContratResultats.MajeureAcceptee) { r.Erreurs.Add("Version " + v + " non prise en charge par ce plugin : mettez à jour le plugin ou l'application."); return r; }
            if (v != ContratResultats.Version) r.Avertissements.Add("Le fichier est en version " + v + " (le plugin lit la " + ContratResultats.Version + ") : les champs inconnus sont ignorés.");

            var d = new DocResultats();
            var src = JsonLecture.Obj(JsonLecture.Champ(o, "source"));
            d.Outil = JsonLecture.Txt(JsonLecture.Champ(src, "outil"));
            d.DateExport = JsonLecture.Txt(JsonLecture.Champ(o, "date_export"));
            d.ProjetNom = JsonLecture.Txt(JsonLecture.Champ(JsonLecture.Obj(JsonLecture.Champ(o, "projet")), "nom"));
            var lignes = JsonLecture.Tab(JsonLecture.Champ(o, "lignes"));
            if (lignes == null) { r.Erreurs.Add("Le fichier ne contient pas de liste « lignes »."); return r; }
            if (lignes.Count == 0) { r.Erreurs.Add("Le fichier ne contient aucun résultat."); return r; }
            if (lignes.Count > ContratResultats.MaxLignes) { r.Erreurs.Add("Trop de lignes (" + lignes.Count + ")."); return r; }
            var vues = new HashSet<string>(StringComparer.Ordinal);
            for (int i = 0; i < lignes.Count; i++)
            {
                string t = "Ligne " + (i + 1) + " : ";
                var l = JsonLecture.Obj(lignes[i]);
                if (l == null) { r.Erreurs.Add(t + "ce n'est pas un objet."); continue; }
                var lg = new LigneResultat
                {
                    Uid = JsonLecture.Txt(JsonLecture.Champ(l, "uid")),
                    Ouvrage = JsonLecture.Txt(JsonLecture.Champ(l, "ouvrage")),
                    Parametre = JsonLecture.Txt(JsonLecture.Champ(l, "parametre")),
                    Unite = JsonLecture.Txt(JsonLecture.Champ(l, "unite"))
                };
                object val = JsonLecture.Champ(l, "valeur");
                if (string.IsNullOrWhiteSpace(lg.Uid)) { r.Erreurs.Add(t + "identifiant Revit (uid) absent."); continue; }
                if (lg.Parametre == null || !ContratResultats.NomParametre.IsMatch(lg.Parametre)) { r.Erreurs.Add(t + "nom de paramètre refusé « " + lg.Parametre + " » : il doit commencer par Bina_ (lettres, chiffres et _ ensuite). Les paramètres d'origine de Revit ne sont jamais modifiés."); continue; }
                if (val is double) { if (double.IsNaN((double)val) || double.IsInfinity((double)val)) { r.Erreurs.Add(t + "nombre non fini."); continue; } }
                else if (val is string) { if (((string)val).Length == 0 || ((string)val).Length > 255) { r.Erreurs.Add(t + "texte vide ou trop long."); continue; } }
                else { r.Erreurs.Add(t + "la valeur doit être un nombre ou un texte."); continue; }
                lg.Valeur = val;
                if (!vues.Add(lg.Uid + "\u0001" + lg.Parametre)) { r.Erreurs.Add(t + "le paramètre " + lg.Parametre + " est donné deux fois pour le même élément."); continue; }
                d.Lignes.Add(lg);
            }
            if (r.Erreurs.Count == 0) r.Doc = d;
            return r;
        }
    }

    /* Ce que le plugin sait dire d'un élément du modèle, sans dépendre de l'API Revit (testable). */
    public class CibleElement
    {
        public string Etiquette;
        public string Categorie;
        public bool Verrouille;
        public string RaisonVerrou;
    }

    public class EcritureApercu
    {
        public string Uid, Etiquette, Parametre, Unite, Categorie;
        public object Valeur;
        public bool EstNombre { get { return Valeur is double; } }
        public string ValeurTexte { get { return Valeur is double ? ElementsEcriture.Nombre((double)Valeur) : Convert.ToString(Valeur, CultureInfo.InvariantCulture); } }
    }

    public class ProblemeApplication
    {
        public string Uid, Etiquette, Parametre, Raison;
    }

    public class ParametreACreer
    {
        public string Nom;
        public bool Nombre;
        public string Unite;
        public HashSet<string> Categories = new HashSet<string>(StringComparer.Ordinal);
    }

    public class PlanApplication
    {
        public List<EcritureApercu> Ecritures = new List<EcritureApercu>();
        public List<ProblemeApplication> Problemes = new List<ProblemeApplication>();
        public Dictionary<string, ParametreACreer> Parametres = new Dictionary<string, ParametreACreer>(StringComparer.Ordinal);

        public int NbElements { get { return Ecritures.Select(e => e.Uid).Distinct().Count(); } }

        /* Texte montré dans la fenêtre de confirmation : rien n'est écrit avant que l'utilisateur ait validé. */
        public string Texte()
        {
            var sb = new StringBuilder();
            sb.Append("Voici ce qui sera écrit dans le modèle Revit.\n");
            sb.Append("Seuls des paramètres partagés réservés (préfixe Bina_) sont créés ou remplis. Aucun paramètre d'origine de Revit n'est modifié.\n");
            sb.Append("Tout sera annulable d'un seul Ctrl+Z.\n\n");
            sb.Append(Ecritures.Count).Append(" valeur(s) sur ").Append(NbElements).Append(" élément(s).\n\n");
            sb.Append("Paramètres :\n");
            foreach (var p in Parametres.Values.OrderBy(x => x.Nom, StringComparer.Ordinal))
            {
                int n = Ecritures.Count(e => e.Parametre == p.Nom);
                if (n == 0) continue;
                sb.Append("  - ").Append(p.Nom).Append(p.Nombre ? " (nombre" + (string.IsNullOrEmpty(p.Unite) ? "" : ", " + p.Unite) + ")" : " (texte)").Append(" : ").Append(n).Append(" élément(s)\n");
            }
            sb.Append("\nDétail par élément :\n");
            foreach (var g in Ecritures.GroupBy(e => e.Uid))
            {
                var premier = g.First();
                sb.Append("  ").Append(premier.Etiquette).Append('\n');
                foreach (var e in g) sb.Append("      ").Append(e.Parametre).Append(" = ").Append(e.ValeurTexte).Append(string.IsNullOrEmpty(e.Unite) ? "" : " " + e.Unite).Append('\n');
            }
            if (Problemes.Count > 0)
            {
                sb.Append("\nNe sera PAS écrit (").Append(Problemes.Count).Append(") :\n");
                foreach (var p in Problemes) sb.Append("  - ").Append(p.Etiquette ?? p.Uid).Append(string.IsNullOrEmpty(p.Parametre) ? "" : " [" + p.Parametre + "]").Append(" : ").Append(p.Raison).Append('\n');
            }
            return sb.ToString();
        }
    }

    public static class ApplicationResultats
    {
        /* trouver(uid) rend null si l'élément n'existe pas dans le modèle ouvert. Un élément introuvable ou verrouillé est listé dans Problemes, jamais ignoré en silence. */
        public static PlanApplication Construire(DocResultats d, Func<string, CibleElement> trouver)
        {
            var plan = new PlanApplication();
            var genres = new Dictionary<string, bool>(StringComparer.Ordinal);
            var unites = new Dictionary<string, string>(StringComparer.Ordinal);
            var incoherents = new HashSet<string>(StringComparer.Ordinal);
            foreach (var l in d.Lignes)
            {
                bool nombre = l.Valeur is double;
                bool prec;
                if (genres.TryGetValue(l.Parametre, out prec)) { if (prec != nombre) incoherents.Add(l.Parametre); }
                else { genres[l.Parametre] = nombre; unites[l.Parametre] = l.Unite; }
            }
            var cache = new Dictionary<string, CibleElement>(StringComparer.Ordinal);
            foreach (var l in d.Lignes)
            {
                CibleElement c;
                if (!cache.TryGetValue(l.Uid, out c)) { c = trouver(l.Uid); cache[l.Uid] = c; }
                string nomEl = !string.IsNullOrWhiteSpace(l.Ouvrage) ? l.Ouvrage : l.Uid;
                if (c == null) { plan.Problemes.Add(new ProblemeApplication { Uid = l.Uid, Etiquette = nomEl, Parametre = l.Parametre, Raison = "élément introuvable dans le modèle ouvert (supprimé, ou autre maquette)" }); continue; }
                if (c.Verrouille) { plan.Problemes.Add(new ProblemeApplication { Uid = l.Uid, Etiquette = c.Etiquette, Parametre = l.Parametre, Raison = string.IsNullOrEmpty(c.RaisonVerrou) ? "élément verrouillé" : c.RaisonVerrou }); continue; }
                if (incoherents.Contains(l.Parametre)) { plan.Problemes.Add(new ProblemeApplication { Uid = l.Uid, Etiquette = c.Etiquette, Parametre = l.Parametre, Raison = "ce paramètre mélange nombres et textes dans le fichier" }); continue; }
                plan.Ecritures.Add(new EcritureApercu { Uid = l.Uid, Etiquette = c.Etiquette, Categorie = c.Categorie, Parametre = l.Parametre, Valeur = l.Valeur, Unite = l.Unite });
                ParametreACreer p;
                if (!plan.Parametres.TryGetValue(l.Parametre, out p)) { p = new ParametreACreer { Nom = l.Parametre, Nombre = genres[l.Parametre], Unite = unites[l.Parametre] }; plan.Parametres[l.Parametre] = p; }
                if (!string.IsNullOrEmpty(c.Categorie)) p.Categories.Add(c.Categorie);
            }
            return plan;
        }
    }
}
