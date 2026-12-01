using System;
using System.Collections.Generic;
using System.Globalization;
using System.Text;

namespace Bina.Revit.Core
{
    /* Format d'échange « bina-revit-elements » version 1.0 : les éléments de la vue Revit ouverte avec leurs caractéristiques
       (voir docs/plugin-revit-elements.md). Lecture seule côté Revit. Unités converties : m, m2, m3, deg, kN... ; champ vide = absent. */
    public static class ContratElements
    {
        public const string Format = "bina-revit-elements";
        public const string Version = "1.0";
        public const int MaxElements = 20000;
        public const int MaxParametres = 600;
        public static readonly string[] Portees = { "instance", "type", "nomenclature" };
        public static readonly string[] Genres = { "longueur", "surface", "volume", "angle", "force", "nombre", "entier", "texte", "oui_non" };
    }

    public class ParametreElement
    {
        public string Nom;
        public string Groupe;
        public string Portee;   /* instance, type ou nomenclature (groupe = nom de la nomenclature) */
        public string Genre;
        public string Unite;    /* m, m2, m3, deg, kN, kN/m, kN/m2, kN.m, kg/m3, MPa ; absent pour nombre, texte */
        public object Valeur;   /* double, string ou bool ; jamais null */
    }

    public class ElementRevit
    {
        public string Uid;
        public long? IdRevit;
        public string Nom;
        public string Categorie;
        public string Famille;
        public string TypeNom;
        public string Niveau;
        public string Batiment;
        public List<ParametreElement> Parametres = new List<ParametreElement>();
    }

    public class DocElements
    {
        public string Outil = "Revit";
        public string VersionOutil;
        public string VersionPlugin;
        public string DateExport;
        public string ProjetNom;
        public string VueNom;
        public string VueType;  /* plan, coupe, elevation, 3d, autre */
        public List<ElementRevit> Elements = new List<ElementRevit>();
        public List<string> Avertissements = new List<string>();  /* notes du plugin (unités non converties, éléments ignorés) montrées par l'application */
    }

    public static class ElementsControle
    {
        /* Mêmes règles que le contrôle de l'application. Liste vide = fichier valide. */
        public static List<string> Verifier(DocElements d)
        {
            var e = new List<string>();
            if (string.IsNullOrWhiteSpace(d.ProjetNom)) e.Add("Le nom du projet est vide.");
            if (d.Elements.Count == 0) e.Add("Aucun élément dans la vue.");
            if (d.Elements.Count > ContratElements.MaxElements) e.Add("Trop d'éléments (" + d.Elements.Count + ", au plus " + ContratElements.MaxElements + "). Réduisez la vue.");
            var vus = new HashSet<string>(StringComparer.Ordinal);
            foreach (var el in d.Elements)
            {
                string t = "Élément « " + (el.Nom ?? el.Uid) + " » : ";
                if (string.IsNullOrWhiteSpace(el.Uid)) { e.Add(t + "identifiant Revit absent."); continue; }
                if (!vus.Add(el.Uid)) e.Add(t + "identifiant Revit en double.");
                if (string.IsNullOrWhiteSpace(el.Categorie)) e.Add(t + "catégorie absente.");
                if (el.Parametres.Count > ContratElements.MaxParametres) e.Add(t + "trop de caractéristiques.");
                var cles = new HashSet<string>(StringComparer.Ordinal);
                foreach (var p in el.Parametres)
                {
                    if (string.IsNullOrWhiteSpace(p.Nom)) { e.Add(t + "une caractéristique n'a pas de nom."); continue; }
                    if (Array.IndexOf(ContratElements.Portees, p.Portee) < 0) e.Add(t + "« " + p.Nom + " » : portée inconnue.");
                    if (Array.IndexOf(ContratElements.Genres, p.Genre) < 0) e.Add(t + "« " + p.Nom + " » : genre inconnu.");
                    if (p.Valeur == null) e.Add(t + "« " + p.Nom + " » : valeur absente (un champ vide ne s'écrit pas).");
                    if (p.Valeur is double && (double.IsNaN((double)p.Valeur) || double.IsInfinity((double)p.Valeur))) e.Add(t + "« " + p.Nom + " » : nombre non fini.");
                    if (!cles.Add((p.Portee ?? "") + "|" + (p.Groupe ?? "") + "|" + p.Nom)) e.Add(t + "« " + p.Nom + " » : caractéristique en double.");
                }
            }
            return e;
        }
    }

    public static class ElementsEcriture
    {
        /* Nombre avec 6 décimales au plus : de quoi garder des valeurs en m très petites. */
        public static string Nombre(double v)
        {
            if (double.IsNaN(v) || double.IsInfinity(v)) throw new ArgumentException("Nombre non fini");
            double r = Math.Round(v, 6);
            if (r == 0) r = 0;
            return r.ToString("0.######", CultureInfo.InvariantCulture);
        }

        static string Valeur(object v)
        {
            if (v is bool) return (bool)v ? "true" : "false";
            if (v is double) return Nombre((double)v);
            return JsonEcriture.Texte(Convert.ToString(v, CultureInfo.InvariantCulture));
        }

        public static string Ecrire(DocElements d)
        {
            var sb = new StringBuilder();
            sb.Append("{\n");
            sb.Append("\"format\":").Append(JsonEcriture.Texte(ContratElements.Format)).Append(",\n");
            sb.Append("\"version\":").Append(JsonEcriture.Texte(ContratElements.Version)).Append(",\n");
            var src = new List<string> { "\"outil\":" + JsonEcriture.Texte(d.Outil ?? "Revit") };
            if (!string.IsNullOrWhiteSpace(d.VersionOutil)) src.Add("\"version_outil\":" + JsonEcriture.Texte(d.VersionOutil));
            if (!string.IsNullOrWhiteSpace(d.VersionPlugin)) src.Add("\"version_plugin\":" + JsonEcriture.Texte(d.VersionPlugin));
            sb.Append("\"source\":{").Append(string.Join(",", src)).Append("},\n");
            if (!string.IsNullOrWhiteSpace(d.DateExport)) sb.Append("\"date_export\":").Append(JsonEcriture.Texte(d.DateExport)).Append(",\n");
            sb.Append("\"projet\":{\"nom\":").Append(JsonEcriture.Texte(d.ProjetNom)).Append("},\n");
            var vue = new List<string>();
            if (!string.IsNullOrWhiteSpace(d.VueNom)) vue.Add("\"nom\":" + JsonEcriture.Texte(d.VueNom));
            if (!string.IsNullOrWhiteSpace(d.VueType)) vue.Add("\"type\":" + JsonEcriture.Texte(d.VueType));
            if (vue.Count > 0) sb.Append("\"vue\":{").Append(string.Join(",", vue)).Append("},\n");
            if (d.Avertissements.Count > 0)
            {
                sb.Append("\"avertissements\":[");
                for (int i = 0; i < d.Avertissements.Count && i < 50; i++) sb.Append(i > 0 ? "," : "").Append(JsonEcriture.Texte(d.Avertissements[i]));
                sb.Append("],\n");
            }
            sb.Append("\"elements\":[\n");
            for (int i = 0; i < d.Elements.Count; i++)
            {
                var e = d.Elements[i];
                sb.Append("{\"uid\":").Append(JsonEcriture.Texte(e.Uid));
                if (e.IdRevit.HasValue) sb.Append(",\"id_revit\":").Append(e.IdRevit.Value.ToString(CultureInfo.InvariantCulture));
                if (!string.IsNullOrWhiteSpace(e.Nom)) sb.Append(",\"nom\":").Append(JsonEcriture.Texte(e.Nom));
                sb.Append(",\"categorie\":").Append(JsonEcriture.Texte(e.Categorie));
                if (!string.IsNullOrWhiteSpace(e.Famille)) sb.Append(",\"famille\":").Append(JsonEcriture.Texte(e.Famille));
                if (!string.IsNullOrWhiteSpace(e.TypeNom)) sb.Append(",\"type\":").Append(JsonEcriture.Texte(e.TypeNom));
                if (!string.IsNullOrWhiteSpace(e.Niveau)) sb.Append(",\"niveau\":").Append(JsonEcriture.Texte(e.Niveau));
                if (!string.IsNullOrWhiteSpace(e.Batiment)) sb.Append(",\"batiment\":").Append(JsonEcriture.Texte(e.Batiment));
                sb.Append(",\"parametres\":[");
                for (int k = 0; k < e.Parametres.Count; k++)
                {
                    var p = e.Parametres[k];
                    sb.Append(k == 0 ? "\n" : ",\n");
                    sb.Append("{\"nom\":").Append(JsonEcriture.Texte(p.Nom));
                    if (!string.IsNullOrWhiteSpace(p.Groupe)) sb.Append(",\"groupe\":").Append(JsonEcriture.Texte(p.Groupe));
                    sb.Append(",\"portee\":").Append(JsonEcriture.Texte(p.Portee)).Append(",\"genre\":").Append(JsonEcriture.Texte(p.Genre));
                    sb.Append(",\"valeur\":").Append(Valeur(p.Valeur));
                    if (!string.IsNullOrWhiteSpace(p.Unite)) sb.Append(",\"unite\":").Append(JsonEcriture.Texte(p.Unite));
                    sb.Append("}");
                }
                sb.Append(e.Parametres.Count > 0 ? "\n]}" : "]}");
                sb.Append(i < d.Elements.Count - 1 ? ",\n" : "\n");
            }
            sb.Append("]\n}\n");
            return sb.ToString();
        }
    }
}
