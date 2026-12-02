using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;

namespace Bina.Revit.Maj
{
    public enum IssueMaj { AJour, Telechargee, HorsConnexion, Refusee, ChargeurTropAncien, AnneeSansVersion }

    public class ResultatMaj
    {
        public IssueMaj Issue;
        public string Message = "";
        public string Version;
    }

    /* Contrôle en ligne et téléchargement d'une nouvelle version du cœur. Ne touche JAMAIS à la version active : la nouvelle version est seulement posée dans
       versions\<version>\<année>\ et marquée « en attente » ; elle sera activée au démarrage suivant par Demarrage.Preparer.
       Rien n'est posé sans : origine HTTPS épinglée, signature du manifeste valide (clé intégrée), empreinte SHA-256 du paquet égale à celle du manifeste. */
    public class MiseAJour
    {
        static readonly string[] ExtensionsRefusees = { ".exe", ".bat", ".cmd", ".ps1", ".vbs", ".js", ".msi", ".scr", ".com", ".lnk", ".hta", ".jar" };
        const int EntreesMax = 400;
        const long TailleTotaleMax = 400L * 1024 * 1024;

        readonly Dossiers dossiers; readonly Reglages reglages; readonly Journal journal; readonly IRecuperateur reseau; readonly string versionChargeur;

        public MiseAJour(Dossiers d, Reglages r, Journal j, IRecuperateur reseau, string versionChargeur)
        {
            dossiers = d; reglages = r; journal = j; this.reseau = reseau; this.versionChargeur = versionChargeur;
        }

        public ResultatMaj Controler(string annee)
        {
            Dossiers.Verifier(annee);
            var res = new ResultatMaj();
            try
            {
                res = ControlerInterne(annee);
            }
            catch (ReseauException ex)
            {
                res.Issue = IssueMaj.HorsConnexion;
                res.Message = "Pas de connexion au serveur de mises à jour (" + ex.Message + ") Le plugin installé continue de fonctionner.";
                journal.Avertir("Contrôle impossible : " + ex.Message);
            }
            catch (ManifesteInvalide ex)
            {
                res.Issue = IssueMaj.Refusee;
                res.Message = "Mise à jour refusée : " + ex.Message;
                journal.Erreur(res.Message);
            }
            catch (Exception ex)
            {
                res.Issue = IssueMaj.Refusee;
                res.Message = "Mise à jour abandonnée (" + ex.GetType().Name + "). Le plugin installé continue de fonctionner.";
                journal.Erreur("Mise à jour abandonnée : " + ex.GetType().Name + " " + ex.Message);
            }
            Noter(annee, res);
            return res;
        }

        void Noter(string annee, ResultatMaj res)
        {
            var e = EtatAnnee.Lire(dossiers.Etat(annee));
            e.DernierControleUtc = DateTime.UtcNow;
            e.Resultat = res.Issue.ToString();
            e.Message = res.Message;
            if (res.Issue == IssueMaj.Telechargee && res.Version != null) { if (e.Active == null || VersionBina.Comparer(res.Version, e.Active) > 0) e.EnAttente = res.Version; }
            if (res.Version != null && (res.Issue == IssueMaj.AJour || res.Issue == IssueMaj.Telechargee || res.Issue == IssueMaj.ChargeurTropAncien || res.Issue == IssueMaj.AnneeSansVersion)) e.DerniereDisponible = res.Version;
            Demarrage.Sauver(dossiers, annee, e, journal);
        }

        ResultatMaj ControlerInterne(string annee)
        {
            var res = new ResultatMaj();
            if (!reglages.CleDisponible)
            {
                res.Issue = IssueMaj.Refusee;
                res.Message = "Aucune clé de signature n'est intégrée à ce chargeur : les mises à jour en ligne sont refusées par sécurité.";
                return res;
            }
            var pol = new Politique(reglages.ManifesteUrl, reglages.AutoriserHttpLocal);
            byte[] contenu = reseau.Telecharger(pol.Resoudre(reglages.ManifesteUrl), reglages.TailleMaxManifeste, reglages.DelaiManifesteSec);
            byte[] sigOctets = reseau.Telecharger(pol.Resoudre(reglages.SignatureUrl), 4096, reglages.DelaiManifesteSec);
            string sig = System.Text.Encoding.ASCII.GetString(sigOctets);
            if (!Manifeste.SignatureValide(contenu, sig, reglages.CleVerif)) throw new ManifesteInvalide("la signature du manifeste n'est pas valide (le manifeste n'est pas utilisé).");
            Manifeste m = Manifeste.Analyser(contenu);
            res.Version = m.Version;

            if (VersionBina.Comparer(m.ChargeurMinimum, versionChargeur) > 0)
            {
                res.Issue = IssueMaj.ChargeurTropAncien;
                res.Message = "La version " + m.Version + " demande un chargeur plus récent (" + m.ChargeurMinimum + ", vous avez " + versionChargeur + "). Il faut réinstaller le pack Bina une fois.";
                journal.Avertir(res.Message);
                return res;
            }
            EntreeAnnee entree;
            if (!m.Annees.TryGetValue(annee, out entree))
            {
                res.Issue = IssueMaj.AnneeSansVersion;
                res.Message = "Il n'existe pas encore de version du plugin Bina pour Revit " + annee + " (dernière version publiée : " + m.Version + "). La version actuelle reste en place.";
                journal.Avertir(res.Message);
                return res;
            }

            var etat = EtatAnnee.Lire(dossiers.Etat(annee));
            if (etat.EstMauvaise(m.Version))
            {
                res.Issue = IssueMaj.AJour;
                res.Message = "La version " + m.Version + " a déjà échoué sur cet ordinateur : elle est ignorée.";
                return res;
            }
            string plusRecente = dossiers.Installees(annee).Count > 0 ? dossiers.Installees(annee)[0] : null;
            if (dossiers.EstInstallee(m.Version, annee) || (plusRecente != null && VersionBina.Comparer(m.Version, plusRecente) <= 0))
            {
                res.Issue = IssueMaj.AJour;
                res.Message = "Le plugin est à jour (version " + (plusRecente ?? m.Version) + ").";
                journal.Info(res.Message);
                return res;
            }

            journal.Info("Téléchargement de la version " + m.Version + " pour Revit " + annee + ".");
            long max = entree.Taille > 0 ? Math.Min(reglages.TailleMaxPaquet, entree.Taille + 1024) : reglages.TailleMaxPaquet;
            byte[] paquet = reseau.Telecharger(pol.Resoudre(entree.Url), max, reglages.DelaiPaquetSec);
            string calc = Empreinte.Sha256Hex(paquet);
            if (!Empreinte.Egales(calc, entree.Sha256))
            {
                res.Issue = IssueMaj.Refusee;
                res.Message = "Le fichier téléchargé ne correspond pas à l'empreinte annoncée : il est jeté, rien n'est installé.";
                journal.Erreur(res.Message);
                return res;
            }
            Poser(paquet, m.Version, annee);
            res.Issue = IssueMaj.Telechargee;
            res.Message = "La version " + m.Version + " est téléchargée. Elle sera utilisée au prochain démarrage de Revit.";
            journal.Info(res.Message);
            Nettoyer(annee, etat);
            return res;
        }

        void Poser(byte[] zip, string version, string annee)
        {
            string final = dossiers.Coeur(version, annee);
            Directory.CreateDirectory(dossiers.Versions);
            string tmp = Path.Combine(dossiers.Versions, ".tmp-" + Guid.NewGuid().ToString("N"));
            try
            {
                Extraire(zip, tmp);
                if (!File.Exists(Path.Combine(tmp, "Bina.Revit.Addin.dll"))) throw new ManifesteInvalide("le paquet ne contient pas Bina.Revit.Addin.dll.");
                Directory.CreateDirectory(Path.GetDirectoryName(final));
                if (Directory.Exists(final)) Directory.Delete(final, true);
                Directory.Move(tmp, final);
            }
            finally
            {
                try { if (Directory.Exists(tmp)) Directory.Delete(tmp, true); } catch (Exception) { }
            }
        }

        public static void Extraire(byte[] zip, string dest)
        {
            string racine = Path.GetFullPath(dest).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
            long total = 0; int n = 0;
            using (var ms = new MemoryStream(zip))
            using (var za = new ZipArchive(ms, ZipArchiveMode.Read))
            {
                foreach (ZipArchiveEntry en in za.Entries)
                {
                    string nom = en.FullName.Replace('\\', '/');
                    if (nom.EndsWith("/")) continue;
                    if (++n > EntreesMax) throw new ManifesteInvalide("le paquet contient trop de fichiers.");
                    foreach (string seg in nom.Split('/')) if (seg == ".." || seg == "." || seg.Length == 0) throw new ManifesteInvalide("le paquet contient un chemin interdit.");
                    if (nom.StartsWith("/") || nom.Contains(":")) throw new ManifesteInvalide("le paquet contient un chemin interdit.");
                    string ext = Path.GetExtension(nom).ToLowerInvariant();
                    if (Array.IndexOf(ExtensionsRefusees, ext) >= 0) throw new ManifesteInvalide("le paquet contient un type de fichier interdit (" + ext + ").");
                    string cible = Path.GetFullPath(Path.Combine(dest, nom.Replace('/', Path.DirectorySeparatorChar)));
                    if (!cible.StartsWith(racine, StringComparison.OrdinalIgnoreCase)) throw new ManifesteInvalide("le paquet contient un chemin interdit.");
                    Directory.CreateDirectory(Path.GetDirectoryName(cible));
                    using (var s = en.Open())
                    using (var o = File.Create(cible))
                    {
                        var buf = new byte[81920]; int k;
                        while ((k = s.Read(buf, 0, buf.Length)) > 0)
                        {
                            total += k;
                            if (total > TailleTotaleMax) throw new ManifesteInvalide("le paquet décompressé est trop gros.");
                            o.Write(buf, 0, k);
                        }
                    }
                }
            }
        }

        /* Garde la version active, la précédente, l'en-attente et les 3 plus récentes ; supprime le reste (cette année de Revit seulement). */
        void Nettoyer(string annee, EtatAnnee e)
        {
            try
            {
                List<string> inst = dossiers.Installees(annee);
                for (int i = 0; i < inst.Count; i++)
                {
                    string v = inst[i];
                    if (i < 3 || v == e.Active || v == e.Precedente || v == e.EnAttente) continue;
                    try { Directory.Delete(dossiers.Coeur(v, annee), true); journal.Info("Ancienne version " + v + " supprimée."); } catch (Exception) { }
                }
                if (Directory.Exists(dossiers.Versions))
                    foreach (string t in Directory.GetDirectories(dossiers.Versions, ".tmp-*"))
                        if (DateTime.UtcNow - Directory.GetCreationTimeUtc(t) > TimeSpan.FromDays(1)) try { Directory.Delete(t, true); } catch (Exception) { }
            }
            catch (Exception ex) { journal.Avertir("Nettoyage impossible : " + ex.GetType().Name); }
        }
    }
}
