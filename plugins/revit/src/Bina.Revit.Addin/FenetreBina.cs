using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Windows.Forms;
using TaskDialog = Autodesk.Revit.UI.TaskDialog;
using View = Autodesk.Revit.DB.View;
using Autodesk.Revit.UI;
using Bina.Revit.Core;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace Bina.Revit
{
    /* Fenêtre qui ouvre l'application Bina dans Revit (WebView2) et la relie au plugin par le pont de messages JSON.
       Exige le « WebView2 Runtime » de Microsoft sur le poste (déjà là sur Windows 11 et avec Microsoft 365 ; sinon installation gratuite). */
    public class FenetreBina : Form
    {
        static FenetreBina ouverte;
        readonly WebView2 web = new WebView2();
        readonly string url, origine;

        class Poignee : IWin32Window { public IntPtr Handle { get; set; } }

        public static void Ouvrir(UIApplication app)
        {
            if (ouverte != null && !ouverte.IsDisposed) { ouverte.Show(); ouverte.Activate(); return; }
            string cfg = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Bina", "config.json");
            string url = ConfigPlugin.LireUrl(File.Exists(cfg) ? File.ReadAllText(cfg) : null);
            ouverte = new FenetreBina(url);
            ouverte.Show(new Poignee { Handle = app.MainWindowHandle });
        }

        FenetreBina(string adresse)
        {
            url = adresse; origine = ConfigPlugin.Origine(adresse);
            Text = "Bina"; StartPosition = FormStartPosition.CenterScreen; Width = 1280; Height = 860; MinimumSize = new Size(480, 480);
            web.Dock = DockStyle.Fill; Controls.Add(web);
            Load += async (s, e) => await Demarrer();
        }

        async System.Threading.Tasks.Task Demarrer()
        {
            try
            {
                string dossier = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Bina", "WebView2");
                CoreWebView2Environment env = await CoreWebView2Environment.CreateAsync(null, dossier);
                await web.EnsureCoreWebView2Async(env);
                CoreWebView2 c = web.CoreWebView2;
                c.Settings.AreDevToolsEnabled = false;
                c.Settings.IsStatusBarEnabled = false;
                string script = "if(location.origin===" + JsonEcriture.Texte(origine) + "){window.binaHote={id:'revit',nom:'Revit',protocole:" + JsonEcriture.Texte(ContratPont.Protocole) + ",version_plugin:" + JsonEcriture.Texte(typeof(FenetreBina).Assembly.GetName().Version.ToString(3)) + "};}";
                await c.AddScriptToExecuteOnDocumentCreatedAsync(script);
                c.WebMessageReceived += (s, e) =>
                {
                    if (!ConfigPlugin.MemeOrigine(e.Source, origine)) return;
                    Recevoir(e.WebMessageAsJson);
                };
                c.NavigationStarting += (s, e) =>
                {
                    if (!ConfigPlugin.MemeOrigine(e.Uri, origine) && !e.Uri.StartsWith("about:", StringComparison.OrdinalIgnoreCase)) { e.Cancel = true; try { Process.Start(new ProcessStartInfo(e.Uri) { UseShellExecute = true }); } catch (Exception) { } }
                };
                c.NewWindowRequested += (s, e) => { e.Handled = true; try { Process.Start(new ProcessStartInfo(e.Uri) { UseShellExecute = true }); } catch (Exception) { } };
                c.Navigate(url);
            }
            catch (Exception ex)
            {
                TaskDialog.Show("Bina", "La fenêtre Bina n'a pas pu s'ouvrir.\n\nIl faut le « WebView2 Runtime » de Microsoft (gratuit : https://developer.microsoft.com/microsoft-edge/webview2/).\nVous pouvez toujours utiliser les boutons « fichier » de l'onglet Bina.\n\n" + ex.Message);
                Close();
            }
        }

        void Recevoir(string json)
        {
            LecturePont l = PontMessages.Lire(json);
            if (!l.Ok) { Repondre(PontMessages.Erreur(l.Id, l.Erreur)); return; }
            PontRevit.Instance.Soumettre(l.Requete).ContinueWith(t => Repondre(t.IsFaulted ? PontMessages.Erreur(l.Id, "Revit n'a pas pu faire cette demande.") : t.Result));
        }

        void Repondre(string json)
        {
            if (IsDisposed || web.CoreWebView2 == null) return;
            if (InvokeRequired) BeginInvoke(new Action(() => web.CoreWebView2.PostWebMessageAsJson(json)));
            else web.CoreWebView2.PostWebMessageAsJson(json);
        }

        protected override void OnFormClosed(FormClosedEventArgs e) { ouverte = null; base.OnFormClosed(e); }
    }

    [Autodesk.Revit.Attributes.Transaction(Autodesk.Revit.Attributes.TransactionMode.ReadOnly)]
    public class OuvrirBinaCommand : Autodesk.Revit.UI.IExternalCommand
    {
        public Result Execute(ExternalCommandData data, ref string message, Autodesk.Revit.DB.ElementSet elements)
        {
            try { FenetreBina.Ouvrir(data.Application); return Result.Succeeded; }
            catch (Exception ex) { message = ex.Message; TaskDialog.Show("Bina", "La fenêtre Bina n'a pas pu s'ouvrir.\n\n" + ex.Message); return Result.Failed; }
        }
    }
}
