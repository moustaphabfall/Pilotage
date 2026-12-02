using System;
using System.IO;
using System.Text;

namespace Bina.Revit.Maj
{
    /* Journal local lisible (%AppData%\Bina\journal-maj.txt). Aucune donnée personnelle : ni nom d'utilisateur, ni nom de machine, ni nom de projet, ni chemin complet. */
    public class Journal
    {
        readonly string fichier;
        readonly object verrou = new object();
        public Journal(string f) { fichier = f; }

        public void Info(string m) { Ecrire("INFO", m); }
        public void Avertir(string m) { Ecrire("ATTENTION", m); }
        public void Erreur(string m) { Ecrire("ERREUR", m); }

        void Ecrire(string niveau, string m)
        {
            try
            {
                lock (verrou)
                {
                    Directory.CreateDirectory(Path.GetDirectoryName(fichier));
                    var fi = new FileInfo(fichier);
                    if (fi.Exists && fi.Length > 200 * 1024) { string vieux = fichier + ".ancien"; if (File.Exists(vieux)) File.Delete(vieux); File.Move(fichier, vieux); }
                    File.AppendAllText(fichier, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + " [" + niveau + "] " + (m ?? "").Replace('\r', ' ').Replace('\n', ' ') + "\n", new UTF8Encoding(false));
                }
            }
            catch (Exception) { /* le journal ne doit jamais gêner Revit */ }
        }
    }
}
