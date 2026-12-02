using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Text;
using Bina.Revit.Core;

namespace Bina.Revit.Maj
{
    /* Mémoire de la mise à jour, un fichier par année de Revit (etat-2025.json). */
    public class EtatAnnee
    {
        public string Active, Precedente, EnAttente, EssaiVersion, DerniereDisponible, Resultat = "", Message = "";
        public int EssaiTentatives;
        public List<string> Mauvaises = new List<string>();
        public DateTime? DernierControleUtc;

        public bool EstMauvaise(string v) { return v != null && Mauvaises.Contains(v); }
        public void Marquer(string v) { if (v != null && !Mauvaises.Contains(v)) Mauvaises.Add(v); }

        public static EtatAnnee Lire(string fichier)
        {
            var e = new EtatAnnee();
            try
            {
                if (!File.Exists(fichier)) return e;
                var o = JsonLecture.Obj(JsonLecture.Lire(File.ReadAllText(fichier)));
                if (o == null) return e;
                e.Active = V(JsonLecture.Txt(JsonLecture.Champ(o, "active")));
                e.Precedente = V(JsonLecture.Txt(JsonLecture.Champ(o, "precedente")));
                e.EnAttente = V(JsonLecture.Txt(JsonLecture.Champ(o, "en_attente")));
                e.EssaiVersion = V(JsonLecture.Txt(JsonLecture.Champ(o, "essai_version")));
                object t = JsonLecture.Champ(o, "essai_tentatives"); e.EssaiTentatives = t is double ? (int)(double)t : 0;
                e.DerniereDisponible = V(JsonLecture.Txt(JsonLecture.Champ(o, "derniere_disponible")));
                e.Resultat = JsonLecture.Txt(JsonLecture.Champ(o, "resultat")) ?? "";
                e.Message = JsonLecture.Txt(JsonLecture.Champ(o, "message")) ?? "";
                var m = JsonLecture.Tab(JsonLecture.Champ(o, "mauvaises"));
                if (m != null) foreach (object x in m) { string s = V(JsonLecture.Txt(x)); if (s != null) e.Mauvaises.Add(s); }
                DateTime d;
                if (DateTime.TryParse(JsonLecture.Txt(JsonLecture.Champ(o, "dernier_controle")), CultureInfo.InvariantCulture, DateTimeStyles.AdjustToUniversal | DateTimeStyles.AssumeUniversal, out d)) e.DernierControleUtc = d;
            }
            catch (Exception) { /* fichier abîmé : on repart d'un état vide, les versions installées restent utilisables */ return new EtatAnnee(); }
            return e;
        }

        static string V(string s) { return VersionBina.Valide(s) ? s : null; }

        public void Ecrire(string fichier)
        {
            var sb = new StringBuilder("{\n");
            Champ(sb, "active", Active); Champ(sb, "precedente", Precedente); Champ(sb, "en_attente", EnAttente);
            Champ(sb, "essai_version", EssaiVersion);
            sb.Append("  \"essai_tentatives\": ").Append(EssaiTentatives).Append(",\n");
            Champ(sb, "derniere_disponible", DerniereDisponible); Champ(sb, "resultat", Resultat); Champ(sb, "message", Message);
            Champ(sb, "dernier_controle", DernierControleUtc.HasValue ? DernierControleUtc.Value.ToString("yyyy-MM-ddTHH:mm:ssZ", CultureInfo.InvariantCulture) : null);
            sb.Append("  \"mauvaises\": [");
            for (int i = 0; i < Mauvaises.Count; i++) sb.Append(i > 0 ? ", " : "").Append(JsonEcriture.Texte(Mauvaises[i]));
            sb.Append("]\n}\n");
            Directory.CreateDirectory(Path.GetDirectoryName(fichier));
            string tmp = fichier + ".tmp";
            File.WriteAllText(tmp, sb.ToString(), new UTF8Encoding(false));
            if (File.Exists(fichier)) File.Delete(fichier);
            File.Move(tmp, fichier);
        }

        static void Champ(StringBuilder sb, string nom, string val) { sb.Append("  ").Append(JsonEcriture.Texte(nom)).Append(": ").Append(val == null ? "null" : JsonEcriture.Texte(val)).Append(",\n"); }
    }
}
