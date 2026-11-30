/* Aide des tests navigateur : fixe le drapeau « démarches » (vrai ou faux) en remplaçant config.js à la volée, sans modifier le dépôt. */
const fs=require('fs'), path=require('path');
const CONFIG=fs.readFileSync(path.join(__dirname,'..','config.js'),'utf8');
async function drapeau(cible,valeur){ await cible.route('**/config.js',r=>r.fulfill({status:200,contentType:'application/javascript',body:CONFIG+'\nwindow.PILOTAGE_CONFIG.fonctions={demarches:'+(valeur?'true':'false')+'};\n'})); }
module.exports={drapeau};
