using System;
using System.IO;
using Bina.Revit.Maj;
using Xunit;

namespace Bina.Revit.Maj.Tests
{
    /* Choix de version et retour arrière, sans réseau. */
    public class DemarrageTests : IDisposable
    {
        readonly string racine = Path.Combine(Path.GetTempPath(), "bina-dem-" + Guid.NewGuid().ToString("N"));
        readonly Dossiers d; readonly Journal j;
        public DemarrageTests() { d = new Dossiers(Path.Combine(racine, "r"), Path.Combine(racine, "o")); j = new Journal(d.Journal); }
        public void Dispose() { try { Directory.Delete(racine, true); } catch (Exception) { } }

        [Fact] public void AucuneVersionInstallee()
        {
            var p = Demarrage.Preparer(d, "2025", j);
            Assert.Empty(p.Candidats); Assert.Contains("Aucune version", p.Message);
        }

        [Fact] public void PremierDemarrageChoisitLaPlusRecente()
        {
            Serveur.Installer(d, "0.4.0", "2025"); Serveur.Installer(d, "0.5.0", "2025"); Serveur.Installer(d, "0.9.0", "2023");
            var p = Demarrage.Preparer(d, "2025", j);
            Assert.Equal("0.5.0", p.Candidats[0]); Assert.Equal("0.5.0", p.Etat.Active);
            Assert.Empty(Demarrage.Preparer(d, "2024", j).Candidats);
        }

        [Fact] public void VersionEnAttenteActiveAuDemarrageSuivantPuisConfirmee()
        {
            Serveur.Installer(d, "0.4.0", "2025"); Demarrage.Preparer(d, "2025", j);
            Serveur.Installer(d, "0.5.0", "2025");
            var e = EtatAnnee.Lire(d.Etat("2025")); e.EnAttente = "0.5.0"; e.Ecrire(d.Etat("2025"));
            var p = Demarrage.Preparer(d, "2025", j);
            Assert.Equal("0.5.0", p.Candidats[0]); Assert.Equal("0.4.0", p.Candidats[1]);
            Assert.Equal("0.5.0", p.Etat.EssaiVersion); Assert.Null(p.Etat.EnAttente);
            Demarrage.Confirmer(d, "2025", "0.5.0", j);
            var e2 = EtatAnnee.Lire(d.Etat("2025"));
            Assert.Null(e2.EssaiVersion); Assert.Equal("0.5.0", e2.Active); Assert.Equal("0.4.0", e2.Precedente);
        }

        [Fact] public void PlantageApresMiseAJourRetourArriereAutomatique()
        {
            Serveur.Installer(d, "0.4.0", "2025"); Demarrage.Preparer(d, "2025", j); Demarrage.Confirmer(d, "2025", "0.4.0", j);
            Serveur.Installer(d, "0.5.0", "2025");
            var e = EtatAnnee.Lire(d.Etat("2025")); e.EnAttente = "0.5.0"; e.Ecrire(d.Etat("2025"));
            Assert.Equal("0.5.0", Demarrage.Preparer(d, "2025", j).Candidats[0]);     /* 1er démarrage : jamais confirmé (Revit a planté) */
            Assert.Equal("0.5.0", Demarrage.Preparer(d, "2025", j).Candidats[0]);     /* 2e démarrage : encore à l'essai */
            var p = Demarrage.Preparer(d, "2025", j);                                  /* 3e : retour arrière */
            Assert.Equal("0.4.0", p.Candidats[0]); Assert.DoesNotContain("0.5.0", p.Candidats);
            Assert.Contains("Retour arrière", p.Message); Assert.True(p.Etat.EstMauvaise("0.5.0"));
            Assert.Equal("0.4.0", Demarrage.Preparer(d, "2025", j).Candidats[0]);     /* et ça reste ainsi */
        }

        [Fact] public void ChargementImpossibleEcarteTouteDeSuite()
        {
            Serveur.Installer(d, "0.4.0", "2025"); Demarrage.Preparer(d, "2025", j); Demarrage.Confirmer(d, "2025", "0.4.0", j);
            Serveur.Installer(d, "0.5.0", "2025");
            var e = EtatAnnee.Lire(d.Etat("2025")); e.EnAttente = "0.5.0"; e.Ecrire(d.Etat("2025"));
            Demarrage.Preparer(d, "2025", j);
            Demarrage.SignalerEchec(d, "2025", "0.5.0", "DLL abîmée", j);
            var e2 = EtatAnnee.Lire(d.Etat("2025"));
            Assert.Equal("0.4.0", e2.Active); Assert.True(e2.EstMauvaise("0.5.0")); Assert.Null(e2.EssaiVersion);
            Assert.Equal("0.4.0", Demarrage.Preparer(d, "2025", j).Candidats[0]);
        }

        [Fact] public void VersionMoinsRecenteEnAttenteIgnoree()
        {
            Serveur.Installer(d, "0.5.0", "2025"); Demarrage.Preparer(d, "2025", j); Serveur.Installer(d, "0.3.0", "2025");
            var e = EtatAnnee.Lire(d.Etat("2025")); e.EnAttente = "0.3.0"; e.Ecrire(d.Etat("2025"));
            Assert.Equal("0.5.0", Demarrage.Preparer(d, "2025", j).Candidats[0]);
        }

        [Fact] public void EtatAbimeNeBloquePas()
        {
            Serveur.Installer(d, "0.5.0", "2025"); Directory.CreateDirectory(d.Racine); File.WriteAllText(d.Etat("2025"), "{{{ pas du json");
            Assert.Equal("0.5.0", Demarrage.Preparer(d, "2025", j).Candidats[0]);
        }

        [Fact] public void ReglageAutomatiqueEtVariable()
        {
            Assert.True(Reglages.AutomatiqueActive(d));
            Reglages.FixerAutomatique(d, false); Assert.False(Reglages.AutomatiqueActive(d));
            Reglages.FixerAutomatique(d, true); Assert.True(Reglages.AutomatiqueActive(d));
        }

        [Fact] public void CopieDOmbreLaisseLaVersionLibre()
        {
            Serveur.Installer(d, "0.5.0", "2025");
            string o = Ombre.Copier(d, "0.5.0", "2025");
            Assert.True(File.Exists(Path.Combine(o, "Bina.Revit.Addin.dll")));
            Assert.StartsWith(d.Ombre, o);
            Directory.Delete(d.Coeur("0.5.0", "2025"), true);          /* la version installée peut être supprimée pendant que la copie est chargée */
            Assert.True(File.Exists(Path.Combine(o, "Bina.Revit.Addin.dll")));
        }
    }
}
