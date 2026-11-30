/* Devis de chauffage en arbre de pièces, tel que l'agent le rendrait : cinq niveaux d'imbrication et plus, un niveau absent par endroits, des lignes posées à côté de sous-pièces (jeu d'essai des tests « pièces de devis »). */
const F=(titre,unite,quantite,prix_unitaire,montant,extra)=>Object.assign({titre,unite,quantite,prix_unitaire,montant},extra||{});
const P=(titre,enfants)=>({titre,enfants});
const lecture={
  message:'Devis de chauffage lu en arbre.',est_devis:'oui',raison:'Le document chiffre des travaux.',
  devis:{entreprise:'Chauffage Dupont',lot_ou_systeme:'Chauffage',reference:'D-2026-200',date:'2026-10-12',batiments:['Bâtiment A'],niveaux:['RDC','R+1'],
    pieces:[
      P('Bâtiment A',[
        P('Production',[
          P('Chaufferie',[
            P('Chaudière gaz',[
              P('Raccordements',[
                P('Hydraulique',[ F('Raccord départ','u',2,45,90), F('Raccord retour','u',2,45,90) ]),
                F('Évacuation fumées','ens',1,600,600)
              ]),
              F('Fourniture chaudière gaz à condensation','u',1,8500,8500),
              F('Mise en service')
            ])
          ])
        ]),
        P('RDC',[
          P('Distribution',[
            P('Réseau hydraulique',[ F('Tube multicouche DN20','ml',60,14.5,870), F('Calorifuge','ml',60,4,240) ]),
            P('Émission',[ P('Radiateurs',[ F('Radiateur acier 600x1000','u',6,210,1260), F('Robinet thermostatique','u',6,38.5,231) ]) ])
          ])
        ]),
        P('R+1',[
          P('Distribution',[
            P('Émission',[ P('Radiateurs',[ F('Radiateur acier 600x1000','u',8,210,1680,{a_confirmer:true}), F('Robinet thermostatique','u',8,38.5,308) ]) ])
          ])
        ])
      ])
    ],
    totaux:{total_ht:13869,tva:2773.8,total_ttc:16642.8}}};
module.exports={lecture,F,P};
