using System;
using System.Diagnostics;
using System.IO;

namespace Bina.Revit.Maj
{
    /* Copie d'ombre : Revit verrouille les fichiers qu'il charge. Le chargeur ne charge donc jamais le dossier des versions, mais une copie
       dans %LocalAppData%\Bina\ombre\<version>\<année>\<horodatage>. Ainsi la version installée reste libre (suppression, retour arrière). */
    public static class Ombre
    {
        public static string Copier(Dossiers d, string version, string annee)
        {
            string source = d.Coeur(version, annee);
            if (!Directory.Exists(source)) throw new DirectoryNotFoundException("Version absente du disque.");
            string pid = "0";
            try { pid = Process.GetCurrentProcess().Id.ToString(); } catch (Exception) { }
            string dest = Path.Combine(d.Ombre, version, Dossiers.Verifier(annee), DateTime.Now.ToString("yyyyMMddHHmmss") + "-" + pid);
            CopierDossier(source, dest);
            return dest;
        }

        public static void CopierDossier(string source, string dest)
        {
            Directory.CreateDirectory(dest);
            foreach (string f in Directory.GetFiles(source)) File.Copy(f, Path.Combine(dest, Path.GetFileName(f)), true);
            foreach (string sd in Directory.GetDirectories(source)) CopierDossier(sd, Path.Combine(dest, Path.GetFileName(sd)));
        }

        /* Supprime les copies de plus de 2 jours (celles d'un Revit encore ouvert sont verrouillées : l'erreur est ignorée, on réessaiera). */
        public static void Nettoyer(Dossiers d, string conserver, Journal j)
        {
            try
            {
                if (!Directory.Exists(d.Ombre)) return;
                foreach (string v in Directory.GetDirectories(d.Ombre))
                    foreach (string a in Directory.GetDirectories(v))
                        foreach (string c in Directory.GetDirectories(a))
                        {
                            if (string.Equals(c, conserver, StringComparison.OrdinalIgnoreCase)) continue;
                            if (DateTime.UtcNow - Directory.GetCreationTimeUtc(c) < TimeSpan.FromDays(2)) continue;
                            try { Directory.Delete(c, true); } catch (Exception) { }
                        }
            }
            catch (Exception ex) { j.Avertir("Nettoyage des copies d'ombre impossible : " + ex.GetType().Name); }
        }
    }
}
