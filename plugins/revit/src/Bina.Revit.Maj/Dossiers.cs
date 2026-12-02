using System;
using System.Collections.Generic;
using System.IO;
using System.Text.RegularExpressions;

namespace Bina.Revit.Maj
{
    /* Emplacements sur le disque. Tout est dans le profil de l'utilisateur, aucun droit administrateur. */
    public class Dossiers
    {
        static readonly Regex AnneeOk = new Regex(@"^20\d\d$");
        public readonly string Racine, Ombre;

        public Dossiers(string racine, string ombre) { Racine = racine; Ombre = ombre; }

        public static Dossiers Defaut()
        {
            return new Dossiers(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Bina"),
                                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Bina", "ombre"));
        }

        public string FichierReglages { get { return Path.Combine(Racine, "maj.json"); } }
        public string Journal { get { return Path.Combine(Racine, "journal-maj.txt"); } }
        public string Versions { get { return Path.Combine(Racine, "versions"); } }
        public string Etat(string annee) { return Path.Combine(Racine, "etat-" + Verifier(annee) + ".json"); }

        public string Coeur(string version, string annee)
        {
            if (!VersionBina.Valide(version)) throw new ArgumentException("Numéro de version invalide.");
            return Path.Combine(Versions, version, Verifier(annee));
        }

        public static string Verifier(string annee)
        {
            if (annee == null || !AnneeOk.IsMatch(annee)) throw new ArgumentException("Année de Revit invalide.");
            return annee;
        }

        /* Versions du cœur réellement présentes pour une année (la DLL principale doit exister), de la plus récente à la plus ancienne. */
        public List<string> Installees(string annee)
        {
            var l = new List<string>();
            if (!Directory.Exists(Versions)) return l;
            foreach (string d in Directory.GetDirectories(Versions))
            {
                string v = Path.GetFileName(d);
                if (VersionBina.Valide(v) && File.Exists(Path.Combine(Coeur(v, annee), "Bina.Revit.Addin.dll"))) l.Add(v);
            }
            l.Sort((a, b) => VersionBina.Comparer(b, a));
            return l;
        }

        public bool EstInstallee(string version, string annee) { return VersionBina.Valide(version) && File.Exists(Path.Combine(Coeur(version, annee), "Bina.Revit.Addin.dll")); }
    }

    public static class VersionBina
    {
        static readonly Regex Ok = new Regex(@"^\d{1,5}(\.\d{1,5}){1,3}$");

        /* Numéro strict : sert aussi de nom de dossier, donc aucun caractère de chemin n'est accepté. */
        public static bool Valide(string v) { return v != null && v.Length <= 24 && Ok.IsMatch(v); }

        public static int Comparer(string a, string b)
        {
            string[] x = a.Split('.'), y = b.Split('.');
            for (int i = 0; i < 4; i++)
            {
                int p = i < x.Length ? int.Parse(x[i]) : 0, q = i < y.Length ? int.Parse(y[i]) : 0;
                if (p != q) return p < q ? -1 : 1;
            }
            return 0;
        }
    }
}
