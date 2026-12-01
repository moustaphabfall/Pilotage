using System.Drawing;
using System.Windows.Forms;

namespace Bina.Revit
{
    /* Fenêtre de confirmation obligatoire avant toute écriture dans le modèle. */
    public class ApercuForm : Form
    {
        public ApercuForm(string titre, string texte, string boutonOk)
        {
            Text = titre; StartPosition = FormStartPosition.CenterScreen; Width = 760; Height = 620; MinimizeBox = false; MaximizeBox = true; ShowInTaskbar = false;
            var zone = new TextBox { Multiline = true, ReadOnly = true, ScrollBars = ScrollBars.Both, WordWrap = false, Dock = DockStyle.Fill, Font = new Font("Consolas", 9.5f), Text = texte.Replace("\n", "\r\n"), BackColor = SystemColors.Window };
            var bas = new FlowLayoutPanel { Dock = DockStyle.Bottom, FlowDirection = FlowDirection.RightToLeft, Height = 52, Padding = new Padding(10) };
            var annuler = new Button { Text = "Annuler", DialogResult = DialogResult.Cancel, Width = 120, Height = 32 };
            var ok = new Button { Text = boutonOk, DialogResult = DialogResult.OK, Width = 220, Height = 32 };
            bas.Controls.Add(annuler); bas.Controls.Add(ok);
            Controls.Add(zone); Controls.Add(bas);
            AcceptButton = null; CancelButton = annuler;
            zone.SelectionStart = 0; zone.SelectionLength = 0;
        }
    }
}
