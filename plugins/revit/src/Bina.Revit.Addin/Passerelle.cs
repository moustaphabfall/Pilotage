using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using Autodesk.Revit.Attributes;
using Autodesk.Revit.DB;
using Autodesk.Revit.UI;
using TaskDialog = Autodesk.Revit.UI.TaskDialog;
using Bina.Revit.Core;

namespace Bina.Revit
{
    /* Démarre au lancement de Revit la passerelle locale (127.0.0.1 seulement) et écrit un petit fichier d'état lisible par l'utilisateur. */
    public static class Passerelle
    {
        public static ServiceLocal Service;
        public static string Erreur = "";
        public static List<string> Origines = new List<string>();

        static string Dossier { get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Bina"); } }
        public static string FichierEtat { get { return Path.Combine(Dossier, "passerelle-" + System.Diagnostics.Process.GetCurrentProcess().Id + ".json"); } }

        public static void Demarrer(string versionOutil)
        {
            try
            {
                Directory.CreateDirectory(Dossier);
                string cfg = Path.Combine(Dossier, "config.json");
                Origines = ConfigPlugin.LireOrigines(File.Exists(cfg) ? File.ReadAllText(cfg) : null);
                Nettoyer();
                Service = new ServiceLocal(q => PontRevit.Instance.Soumettre(q), Origines, ServiceLocal.NouveauJeton())
                {
                    VersionOutil = versionOutil ?? "",
                    VersionPlugin = typeof(Passerelle).Assembly.GetName().Version.ToString(3)
                };
                int port = Service.Demarrer(ContratPasserelle.PortMin, ContratPasserelle.PortMax);
                var sb = new StringBuilder("{\"port\":").Append(port).Append(",\"jeton\":").Append(JsonEcriture.Texte(Service.Jeton));
                sb.Append(",\"origines\":[").Append(string.Join(",", Origines.Select(JsonEcriture.Texte))).Append("],\"processus\":").Append(System.Diagnostics.Process.GetCurrentProcess().Id).Append("}");
                File.WriteAllText(FichierEtat, sb.ToString(), new UTF8Encoding(false));
            }
            catch (Exception ex) { Erreur = ex.Message; Service = null; }
        }

        public static void Arreter()
        {
            try { if (Service != null) Service.Dispose(); } catch (Exception) { }
            try { if (File.Exists(FichierEtat)) File.Delete(FichierEtat); } catch (Exception) { }
        }

        /* Supprime les fichiers d'état de processus Revit qui n'existent plus. */
        static void Nettoyer()
        {
            try
            {
                foreach (string f in Directory.GetFiles(Dossier, "passerelle-*.json"))
                {
                    string n = Path.GetFileNameWithoutExtension(f).Substring("passerelle-".Length); int pid;
                    if (!int.TryParse(n, out pid)) continue;
                    bool vivant = false; try { System.Diagnostics.Process.GetProcessById(pid); vivant = true; } catch (Exception) { }
                    if (!vivant) File.Delete(f);
                }
            }
            catch (Exception) { }
        }
    }

    /* Bouton « État de la connexion Bina » : montre si le service local tourne, sur quel port, pour quelle adresse, et la dernière demande reçue. */
    [Transaction(TransactionMode.ReadOnly)]
    public class EtatConnexionCommand : IExternalCommand
    {
        public Result Execute(ExternalCommandData data, ref string message, ElementSet elements)
        {
            var s = Passerelle.Service; var sb = new StringBuilder();
            if (s == null)
            {
                sb.Append("La connexion avec l'application Bina est ARRÊTÉE.\n\n");
                sb.Append("Raison : ").Append(string.IsNullOrEmpty(Passerelle.Erreur) ? "le service n'a pas démarré." : Passerelle.Erreur).Append("\n\n");
                sb.Append("Essayez : fermer puis rouvrir Revit ; vérifier qu'un pare-feu ou un antivirus ne bloque pas Revit sur cet ordinateur ; utiliser les boutons « par fichier » de l'onglet Bina.");
            }
            else
            {
                sb.Append("La connexion avec l'application Bina est ACTIVE.\n\n");
                sb.Append("Port : ").Append(s.Port).Append("   (service local, cet ordinateur seulement)\n");
                sb.Append("Adresses de l'application autorisées :\n");
                foreach (string o in s.Origines) sb.Append("   - ").Append(o).Append('\n');
                sb.Append("Jeton : ").Append(s.Jeton).Append("\n");
                sb.Append("Fichier d'état : ").Append(Passerelle.FichierEtat).Append("\n\n");
                sb.Append("Demandes reçues : ").Append(s.NbDemandes).Append('\n');
                sb.Append("Dernière demande : ").Append(s.DerniereDemandeUtc.HasValue ? s.DerniereDemande + " à " + s.DerniereDemandeUtc.Value.ToLocalTime().ToString("HH:mm:ss") : "aucune pour l'instant").Append("\n\n");
                sb.Append("Si l'application ne trouve pas Revit : vérifiez que son adresse figure dans la liste ci-dessus (sinon ajoutez-la dans %AppData%\\Bina\\config.json, champ « origines »).");
            }
            TaskDialog.Show("État de la connexion Bina", sb.ToString());
            return Result.Succeeded;
        }
    }
}
