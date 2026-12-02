using System;
using System.IO;
using Bina.Revit.Maj;
using Xunit;

namespace Bina.Revit.Maj.Tests
{
    /* Simulation locale d'un serveur de mises à jour (vrai HTTP, vraie signature). */
    public class ServeurTests
    {
        [Fact] public void MiseAJourReussie()
        {
            using (var s = new Serveur())
            {
                var d = s.Dossiers(); Journal j;
                Serveur.Installer(d, "0.4.0", "2025"); Demarrage.Preparer(d, "2025", new Journal(d.Journal));
                s.Publier("0.5.0", new[] { "2025", "2023" });
                var r = s.Maj(d, out j).Controler("2025");
                Assert.Equal(IssueMaj.Telechargee, r.Issue);
                Assert.True(d.EstInstallee("0.5.0", "2025")); Assert.False(d.EstInstallee("0.5.0", "2024"));
                var e = EtatAnnee.Lire(d.Etat("2025"));
                Assert.Equal("0.5.0", e.EnAttente); Assert.Equal("0.4.0", e.Active); Assert.Equal("0.5.0", e.DerniereDisponible); Assert.NotNull(e.DernierControleUtc);
                Assert.Equal("0.5.0", Demarrage.Preparer(d, "2025", j).Candidats[0]);
                Assert.Equal("0.5.0", EtatAnnee.Lire(d.Etat("2025")).Active);                /* activée au démarrage suivant */
                Assert.Equal(IssueMaj.AJour, s.Maj(d, out j).Controler("2025").Issue);        /* 2e contrôle : rien à refaire */
                Assert.Equal(1, s.Compteur["/revit/versions/0.5.0/coeur-0.5.0-revit2025.zip"]);
            }
        }

        [Fact] public void EmpreinteFausseRienNEstInstalle()
        {
            using (var s = new Serveur())
            {
                var d = s.Dossiers(); Journal j; Serveur.Installer(d, "0.4.0", "2025");
                s.Publier("0.5.0", new[] { "2025" }, mauvaiseEmpreinte: true);
                var r = s.Maj(d, out j).Controler("2025");
                Assert.Equal(IssueMaj.Refusee, r.Issue); Assert.Contains("empreinte", r.Message);
                Assert.False(d.EstInstallee("0.5.0", "2025")); Assert.Null(EtatAnnee.Lire(d.Etat("2025")).EnAttente);
            }
        }

        [Fact] public void PaquetAltereApresSignatureRefuse()
        {
            using (var s = new Serveur())
            {
                var d = s.Dossiers(); Journal j; s.Publier("0.5.0", new[] { "2025" });
                s.Fichiers["/revit/versions/0.5.0/coeur-0.5.0-revit2025.zip"] = Serveur.Zip(new System.Collections.Generic.Dictionary<string, string> { { "Bina.Revit.Addin.dll", "pirate" } });
                Assert.Equal(IssueMaj.Refusee, s.Maj(d, out j).Controler("2025").Issue);
                Assert.False(d.EstInstallee("0.5.0", "2025"));
            }
        }

        [Fact] public void SignatureFausseRefusee()
        {
            using (var s = new Serveur())
            {
                var d = s.Dossiers(); Journal j;
                s.Publier("0.5.0", new[] { "2025" }, mauvaiseSignature: true);
                var r = s.Maj(d, out j).Controler("2025");
                Assert.Equal(IssueMaj.Refusee, r.Issue); Assert.Contains("signature", r.Message);
                Assert.False(d.EstInstallee("0.5.0", "2025"));
                Assert.False(s.Compteur.ContainsKey("/revit/versions/0.5.0/coeur-0.5.0-revit2025.zip"));   /* rien téléchargé */
            }
        }

        [Fact] public void ManifesteSigneParUneAutreCleRefuse()
        {
            using (var s = new Serveur()) using (var autre = new Serveur(false))
            {
                var d = s.Dossiers(); Journal j; autre.Publier("0.5.0", new[] { "2025" });
                s.Fichiers["/revit/manifeste.json"] = autre.Fichiers["/revit/manifeste.json"]; s.Fichiers["/revit/manifeste.json.sig"] = autre.Fichiers["/revit/manifeste.json.sig"];
                Assert.Equal(IssueMaj.Refusee, s.Maj(d, out j).Controler("2025").Issue);
            }
        }

        [Fact] public void ServeurAbsentLePluginInstalleContinue()
        {
            using (var s = new Serveur(false))
            {
                var d = s.Dossiers(); Journal j; Serveur.Installer(d, "0.4.0", "2025");
                var r = s.Maj(d, out j).Controler("2025");
                Assert.Equal(IssueMaj.HorsConnexion, r.Issue); Assert.Contains("continue", r.Message);
                Assert.Equal("0.4.0", Demarrage.Preparer(d, "2025", j).Candidats[0]);
                Assert.NotNull(EtatAnnee.Lire(d.Etat("2025")).DernierControleUtc);
            }
        }

        [Fact] public void ServeurRepond404()
        {
            using (var s = new Serveur()) { var d = s.Dossiers(); Journal j; Assert.Equal(IssueMaj.HorsConnexion, s.Maj(d, out j).Controler("2025").Issue); }
        }

        [Fact] public void VersionIncompatibleAvecLeChargeur()
        {
            using (var s = new Serveur())
            {
                var d = s.Dossiers(); Journal j; s.Publier("2.0.0", new[] { "2025" }, chargeurMin: "2.0.0");
                var r = s.Maj(d, out j, "1.0.0").Controler("2025");
                Assert.Equal(IssueMaj.ChargeurTropAncien, r.Issue); Assert.Contains("réinstaller", r.Message);
                Assert.False(d.EstInstallee("2.0.0", "2025")); Assert.Equal("2.0.0", EtatAnnee.Lire(d.Etat("2025")).DerniereDisponible);
            }
        }

        [Fact] public void NouvelleAnneeSansVersionLeDitClairement()
        {
            using (var s = new Serveur())
            {
                var d = s.Dossiers(); Journal j; s.Publier("0.5.0", new[] { "2023", "2025" });
                var r = s.Maj(d, out j).Controler("2027");
                Assert.Equal(IssueMaj.AnneeSansVersion, r.Issue); Assert.Contains("Revit 2027", r.Message);
                s.Publier("0.6.0", new[] { "2023", "2025", "2027" });                         /* l'éditeur ajoute 2027 : sans réinstaller */
                Assert.Equal(IssueMaj.Telechargee, s.Maj(d, out j).Controler("2027").Issue);
                Assert.True(d.EstInstallee("0.6.0", "2027"));
            }
        }

        [Fact] public void RedirectionVersUneAutreOrigineRefusee()
        {
            using (var s = new Serveur())
            {
                var d = s.Dossiers(); Journal j; s.Publier("0.5.0", new[] { "2025" });
                s.Redirections["/revit/versions/0.5.0/coeur-0.5.0-revit2025.zip"] = "https://autre.example/x.zip";
                var r = s.Maj(d, out j).Controler("2025");
                Assert.NotEqual(IssueMaj.Telechargee, r.Issue); Assert.False(d.EstInstallee("0.5.0", "2025"));
            }
        }

        [Fact] public void ManifesteQuiCiteUneAutreOrigineRefuse()
        {
            using (var s = new Serveur())
            {
                var d = s.Dossiers(); Journal j; s.Publier("0.5.0", new[] { "2025" });
                string m = System.Text.Encoding.UTF8.GetString(s.Fichiers["/revit/manifeste.json"]).Replace("versions/0.5.0/", "https://autre.example/");
                byte[] b = System.Text.Encoding.UTF8.GetBytes(m);
                s.Fichiers["/revit/manifeste.json"] = b;
                s.Fichiers["/revit/manifeste.json.sig"] = System.Text.Encoding.ASCII.GetBytes(Convert.ToBase64String(s.Cle.SignData(b, System.Security.Cryptography.HashAlgorithmName.SHA256, System.Security.Cryptography.RSASignaturePadding.Pkcs1)));
                var r = s.Maj(d, out j).Controler("2025");
                Assert.NotEqual(IssueMaj.Telechargee, r.Issue); Assert.False(Directory.Exists(d.Versions) && Directory.GetDirectories(d.Versions).Length > 0);
            }
        }

        [Fact] public void PaquetSansLaDllPrincipaleRefuse()
        {
            using (var s = new Serveur())
            {
                var d = s.Dossiers(); Journal j;
                s.Publier("0.5.0", new[] { "2025" }, paquetPerso: Serveur.Zip(new System.Collections.Generic.Dictionary<string, string> { { "autre.dll", "x" } }));
                Assert.Equal(IssueMaj.Refusee, s.Maj(d, out j).Controler("2025").Issue);
                Assert.False(d.EstInstallee("0.5.0", "2025"));
            }
        }

        [Fact] public void VersionDejaEcarteeNEstPasRetelechargee()
        {
            using (var s = new Serveur())
            {
                var d = s.Dossiers(); Journal j; s.Publier("0.5.0", new[] { "2025" });
                var e = new EtatAnnee(); e.Marquer("0.5.0"); e.Ecrire(d.Etat("2025"));
                Assert.Equal(IssueMaj.AJour, s.Maj(d, out j).Controler("2025").Issue);
                Assert.False(s.Compteur.ContainsKey("/revit/versions/0.5.0/coeur-0.5.0-revit2025.zip"));
            }
        }

        [Fact] public void CrashApresMiseAJourPuisRetourArriereEtNouvelleVersionCorrigee()
        {
            using (var s = new Serveur())
            {
                var d = s.Dossiers(); Journal j;
                Serveur.Installer(d, "0.4.0", "2025"); Demarrage.Preparer(d, "2025", new Journal(d.Journal)); Demarrage.Confirmer(d, "2025", "0.4.0", new Journal(d.Journal));
                s.Publier("0.5.0", new[] { "2025" }); s.Maj(d, out j).Controler("2025");
                Demarrage.Preparer(d, "2025", j); Demarrage.Preparer(d, "2025", j);          /* Revit plante deux fois, jamais confirmé */
                Assert.Equal("0.4.0", Demarrage.Preparer(d, "2025", j).Candidats[0]);
                Assert.Equal(IssueMaj.AJour, s.Maj(d, out j).Controler("2025").Issue);        /* 0.5.0 est écartée : pas de boucle */
                s.Publier("0.5.1", new[] { "2025" }); Assert.Equal(IssueMaj.Telechargee, s.Maj(d, out j).Controler("2025").Issue);
                Assert.Equal("0.5.1", Demarrage.Preparer(d, "2025", j).Candidats[0]);
            }
        }

        [Fact] public void JournalSansDonneesPersonnelles()
        {
            using (var s = new Serveur())
            {
                var d = s.Dossiers(); Journal j; s.Publier("0.5.0", new[] { "2025" }); s.Maj(d, out j).Controler("2025");
                string txt = File.ReadAllText(d.Journal);
                Assert.Contains("Téléchargement", txt);
                Assert.DoesNotContain(Environment.UserName, txt, StringComparison.OrdinalIgnoreCase);
                Assert.DoesNotContain(Environment.MachineName, txt, StringComparison.OrdinalIgnoreCase);
                Assert.DoesNotContain(s.Dossier, txt);
            }
        }

        [Fact] public void LeServeurNeRecoitQueDesDemandesDeFichiers()
        {
            using (var s = new Serveur())
            {
                var d = s.Dossiers(); Journal j; s.Publier("0.5.0", new[] { "2025" }); s.Maj(d, out j).Controler("2025");
                foreach (string k in s.Compteur.Keys) Assert.StartsWith("/revit/", k);
            }
        }
    }
}
