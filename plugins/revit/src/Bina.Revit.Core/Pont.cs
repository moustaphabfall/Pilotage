using System;
using System.Collections.Generic;
using System.Globalization;
using System.Text;

namespace Bina.Revit.Core
{
    /* Pont entre la page Bina (fenêtre web intégrée) et le plugin : messages JSON dans les deux sens (voir docs/pont-hote.md).
       Page vers plugin : { "id": 1, "type": "vues.liste" | "elements.lire" | "resultats.appliquer" | "hote.info", ... }
       Plugin vers page : { "id": 1, "ok": true, "data": ... } ou { "id": 1, "ok": false, "erreur": "..." } */
    public static class ContratPont
    {
        public const string Protocole = "1.0";
        public const string HoteInfo = "hote.info";
        public const string VuesListe = "vues.liste";
        public const string ElementsLire = "elements.lire";
        public const string ResultatsAppliquer = "resultats.appliquer";
        public static readonly string[] Types = { HoteInfo, VuesListe, ElementsLire, ResultatsAppliquer };
        public const int MaxVues = 50;
        public const int MaxTailleMessage = 64 * 1024 * 1024;
    }

    public class RequetePont
    {
        public long Id;
        public string Type;
        public List<string> VueIds = new List<string>();
        public string Document; /* texte JSON d'un fichier de résultats, tel quel */
    }

    public class LecturePont
    {
        public RequetePont Requete;
        public string Erreur;
        public long Id;
        public bool Ok { get { return Erreur == null && Requete != null; } }
    }

    public class VueInfo
    {
        public string Id;       /* UniqueId de la vue */
        public string Nom;
        public string Type;     /* plan, coupe, elevation, 3d, autre */
        public string Niveau;
        public bool Ouverte;
        public bool Active;
    }

    public static class PontMessages
    {
        public static LecturePont Lire(string json)
        {
            var r = new LecturePont();
            if (json != null && json.Length > ContratPont.MaxTailleMessage) { r.Erreur = "Message trop gros."; return r; }
            object racine;
            try { racine = JsonLecture.Lire(json); }
            catch (FormatException ex) { r.Erreur = ex.Message; return r; }
            var o = JsonLecture.Obj(racine);
            if (o == null) { r.Erreur = "Le message doit être un objet JSON."; return r; }
            object idv = JsonLecture.Champ(o, "id");
            if (!(idv is double) || (double)idv < 0 || (double)idv != Math.Floor((double)idv) || (double)idv > 9007199254740991.0) { r.Erreur = "Identifiant de message absent ou invalide."; return r; }
            r.Id = (long)(double)idv;
            string type = JsonLecture.Txt(JsonLecture.Champ(o, "type"));
            if (type == null || Array.IndexOf(ContratPont.Types, type) < 0) { r.Erreur = "Type de message inconnu : « " + type + " »."; return r; }
            var q = new RequetePont { Id = r.Id, Type = type };
            if (type == ContratPont.ElementsLire)
            {
                var vs = JsonLecture.Tab(JsonLecture.Champ(o, "vues"));
                if (vs == null || vs.Count == 0) { r.Erreur = "Aucune vue demandée."; return r; }
                if (vs.Count > ContratPont.MaxVues) { r.Erreur = "Trop de vues demandées (" + vs.Count + ", au plus " + ContratPont.MaxVues + ")."; return r; }
                foreach (var v in vs)
                {
                    string s = v as string;
                    if (string.IsNullOrWhiteSpace(s)) { r.Erreur = "Identifiant de vue invalide."; return r; }
                    q.VueIds.Add(s);
                }
            }
            if (type == ContratPont.ResultatsAppliquer)
            {
                string d = JsonLecture.Txt(JsonLecture.Champ(o, "document"));
                if (string.IsNullOrWhiteSpace(d)) { r.Erreur = "Document de résultats absent."; return r; }
                q.Document = d;
            }
            r.Requete = q;
            return r;
        }

        /* donneesJson : JSON déjà écrit, inséré tel quel. */
        public static string Ok(long id, string donneesJson)
        {
            return "{\"id\":" + id.ToString(CultureInfo.InvariantCulture) + ",\"ok\":true,\"data\":" + (string.IsNullOrEmpty(donneesJson) ? "null" : donneesJson) + "}";
        }

        public static string Erreur(long id, string message)
        {
            return "{\"id\":" + id.ToString(CultureInfo.InvariantCulture) + ",\"ok\":false,\"erreur\":" + JsonEcriture.Texte(message ?? "Erreur.") + "}";
        }

        public static string InfoHote(string version, string versionPlugin, string document)
        {
            var sb = new StringBuilder("{\"hote\":\"revit\",\"nom\":\"Revit\",\"protocole\":");
            sb.Append(JsonEcriture.Texte(ContratPont.Protocole));
            if (!string.IsNullOrWhiteSpace(version)) sb.Append(",\"version_outil\":").Append(JsonEcriture.Texte(version));
            if (!string.IsNullOrWhiteSpace(versionPlugin)) sb.Append(",\"version_plugin\":").Append(JsonEcriture.Texte(versionPlugin));
            if (!string.IsNullOrWhiteSpace(document)) sb.Append(",\"document\":").Append(JsonEcriture.Texte(document));
            return sb.Append("}").ToString();
        }

        public static string Vues(IList<VueInfo> vues)
        {
            var sb = new StringBuilder("{\"vues\":[");
            for (int i = 0; i < vues.Count; i++)
            {
                var v = vues[i];
                if (i > 0) sb.Append(',');
                sb.Append("{\"id\":").Append(JsonEcriture.Texte(v.Id)).Append(",\"nom\":").Append(JsonEcriture.Texte(v.Nom)).Append(",\"type\":").Append(JsonEcriture.Texte(v.Type ?? "autre"));
                if (!string.IsNullOrWhiteSpace(v.Niveau)) sb.Append(",\"niveau\":").Append(JsonEcriture.Texte(v.Niveau));
                sb.Append(",\"ouverte\":").Append(v.Ouverte ? "true" : "false").Append(",\"active\":").Append(v.Active ? "true" : "false").Append('}');
            }
            return sb.Append("]}").ToString();
        }

        /* Rapport d'application des résultats renvoyé à la page. */
        public static string RapportApplication(bool annule, int ecrits, int elements, IList<string> problemes)
        {
            var sb = new StringBuilder("{\"annule\":").Append(annule ? "true" : "false");
            sb.Append(",\"ecrits\":").Append(ecrits.ToString(CultureInfo.InvariantCulture));
            sb.Append(",\"elements\":").Append(elements.ToString(CultureInfo.InvariantCulture)).Append(",\"problemes\":[");
            for (int i = 0; i < problemes.Count; i++) { if (i > 0) sb.Append(','); sb.Append(JsonEcriture.Texte(problemes[i])); }
            return sb.Append("]}").ToString();
        }
    }

    /* Réglage du plugin : %AppData%\Bina\config.json  { "url": "https://…" }. Seules les adresses https (ou http en local) sont acceptées. */
    public static class ConfigPlugin
    {
        public const string UrlParDefaut = "https://been11.com/";

        public static string LireUrl(string json)
        {
            if (string.IsNullOrWhiteSpace(json)) return UrlParDefaut;
            try
            {
                string u = JsonLecture.Txt(JsonLecture.Champ(JsonLecture.Obj(JsonLecture.Lire(json)), "url"));
                return UrlAcceptee(u) ? u : UrlParDefaut;
            }
            catch (FormatException) { return UrlParDefaut; }
        }

        public static bool UrlAcceptee(string u)
        {
            Uri uri;
            if (string.IsNullOrWhiteSpace(u) || !Uri.TryCreate(u, UriKind.Absolute, out uri)) return false;
            if (uri.Scheme == Uri.UriSchemeHttps) return true;
            return uri.Scheme == Uri.UriSchemeHttp && (uri.Host == "localhost" || uri.Host == "127.0.0.1");
        }

        /* Adresses de page autorisées à parler à la passerelle locale : celles par défaut, l'adresse configurée, et la liste facultative « origines » du fichier de réglage. */
        public static List<string> LireOrigines(string json)
        {
            var res = new List<string>(ContratPasserelle.OriginesParDefaut);
            if (string.IsNullOrWhiteSpace(json)) return res;
            try
            {
                var o = JsonLecture.Obj(JsonLecture.Lire(json));
                string u = JsonLecture.Txt(JsonLecture.Champ(o, "url"));
                if (UrlAcceptee(u)) Ajouter(res, Origine(u));
                var l = JsonLecture.Tab(JsonLecture.Champ(o, "origines"));
                if (l != null) foreach (object x in l) { string t = x as string; if (UrlAcceptee(t)) Ajouter(res, Origine(t)); }
            }
            catch (FormatException) { }
            return res;
        }

        static void Ajouter(List<string> l, string o) { if (!string.IsNullOrEmpty(o) && !l.Contains(o)) l.Add(o); }

        /* Origine (schéma + hôte + port) : la page n'est écoutée et la navigation permise que pour cette origine. */
        public static string Origine(string u)
        {
            Uri uri; if (!Uri.TryCreate(u, UriKind.Absolute, out uri)) return "";
            return uri.GetLeftPart(UriPartial.Authority);
        }

        public static bool MemeOrigine(string url, string origine)
        {
            return !string.IsNullOrEmpty(origine) && string.Equals(Origine(url), origine, StringComparison.OrdinalIgnoreCase);
        }
    }
}
