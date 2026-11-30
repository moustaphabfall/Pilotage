/* Devis de chauffage multi-niveaux, tel que l'agent le rendrait (jeu d'essai des tests « devis »). */
const L=(batiment,niveau,titre,sous_titre,prestation,designation,unite,quantite,prix_unitaire,montant,extra)=>Object.assign({batiment,niveau,titre,sous_titre,prestation,designation,unite,quantite,prix_unitaire,montant},extra||{});
const lecture={
  message:'Devis de chauffage lu. Quelques lignes sont à confirmer.',est_devis:'oui',raison:'Le document chiffre des travaux avec des prix unitaires.',
  devis:{entreprise:'Chauffage Dupont',lot_ou_systeme:'Production',reference:'D-2026-114',date:'2026-10-12',batiments:['Bâtiment A'],niveaux:['RDC','R+1'],
    lignes:[
      L('Bâtiment A','','Production','Chaufferie','Chaudière gaz','Fourniture chaudière gaz à condensation','u',1,8500,8500),
      L('Bâtiment A','','Production','Chaufferie','Chaudière gaz','Raccordement hydraulique','ens',1,1200,1200),
      L('Bâtiment A','','Production','Chaufferie','Chaudière gaz','Mise en service',undefined,undefined,undefined,undefined),
      L('Bâtiment A','RDC','Distribution','Réseau hydraulique','Colonnes','Tube multicouche DN20','ml',60,14.5,870),
      L('Bâtiment A','RDC','Distribution','Réseau hydraulique','Colonnes','Calorifuge','ml',60,4,240),
      L('Bâtiment A','RDC','Distribution','Émission','Radiateurs','Radiateur acier 600x1000','u',6,210,1260),
      L('Bâtiment A','RDC','Distribution','Émission','Radiateurs','Robinet thermostatique','u',6,38.5,231),
      L('Bâtiment A','RDC','Distribution','Émission','Radiateurs','Purgeur automatique','u',6,9,54),
      L('Bâtiment A','R+1','Distribution','Émission','Radiateurs','Radiateur acier 600x1000','u',8,210,1680),
      L('Bâtiment A','R+1','Distribution','Émission','Radiateurs','Robinet thermostatique','u',8,38.5,308),
      L('Bâtiment A','R+1','Distribution','Émission','Radiateurs','Purgeur automatique','u',8,9,72),
      L('Bâtiment A','R+1','Distribution','Réseau hydraulique','Colonnes','Tube multicouche DN20','ml',45,14.5,652.5),
      L('Bâtiment A','R+1','Distribution','Réseau hydraulique','Colonnes','Calorifuge','ml',45,4,180,{a_confirmer:true}),
    ],
    totaux:{total_ht:15247.5,tva:3049.5,total_ttc:18297}}};
module.exports={lecture,L};
