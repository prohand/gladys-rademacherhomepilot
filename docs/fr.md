# Rademacher HomePilot

Pilotez depuis Gladys les appareils Rademacher appairés à votre box
**HomePilot** (HomePilot 9496, Start2Smart, HomePilot bridge) : volets roulants
et stores, portes de garage, interrupteurs et prises, variateurs et lumières,
thermostats et têtes thermostatiques, capteurs et émetteurs muraux.

Gladys dialogue avec la box **directement sur votre réseau local**, avec la
même API que l'interface web du HomePilot. Aucun compte cloud Rademacher
n'est nécessaire, et rien ne sort de chez vous.

## Prérequis

- Un HomePilot déjà installé avec l'application Rademacher, avec vos appareils
  appairés.
- Le HomePilot et Gladys sur le **même réseau local**.
- L'**adresse IP** du HomePilot. Vous la trouvez dans l'application HomePilot
  (Réglages > Réseau) ou dans la liste des appareils de votre box internet.
  Donnez-lui une **adresse fixe** (réservation DHCP), pour qu'elle ne change
  pas.
- Le **mot de passe** de l'interface web du HomePilot, seulement si vous en
  avez défini un.

## Configuration

1. Ouvrez l'onglet **Configuration** de l'intégration.
2. Renseignez l'**adresse du HomePilot**, par exemple `192.168.1.20` (un nom
   d'hôte ou `http://192.168.1.20:80` fonctionnent aussi).
3. Renseignez le **mot de passe** seulement si l'interface web de la box en
   demande un.
4. Facultatif : changez l'**intervalle de rafraîchissement** (30 secondes par
   défaut, 5 secondes au minimum). C'est la fréquence à laquelle Gladys lit
   l'état de vos appareils.
5. Enregistrez. Le statut en haut de la page passe à « Connecté », et vos
   appareils apparaissent dans l'onglet **Découverte** : ajoutez ceux que vous
   voulez.

Le bouton **Tester la connexion** vérifie le lien : il indique le nombre
d'appareils et de scènes trouvés, et la version du micrologiciel de la box.

## Ce que vous obtenez dans Gladys

| Appareil HomePilot                                   | Dans Gladys                                                                 |
| ---------------------------------------------------- | --------------------------------------------------------------------------- |
| Volet roulant, store, banne (RolloTron, moteur tube) | Volet : ouvrir / fermer / stop, position 0–100 % (100 = ouvert)             |
| Volet à lames orientables                            | Pareil, plus la position des lames                                          |
| Motorisation de porte de garage                      | Volet (ouvrir / fermer / stop, position si disponible)                      |
| Actionneur de commutation, prise connectée           | Interrupteur marche/arrêt                                                   |
| Variateur, lumière                                   | Lumière marche/arrêt, luminosité, couleur (lumières couleur)                |
| Thermostat, tête thermostatique                      | Consigne (°C), température mesurée, batterie                                |
| Capteur météo / soleil                               | Température, vitesse du vent, luminosité, hauteur et angle du soleil, pluie |
| Contact de porte/fenêtre                             | Capteur d'ouverture (une fenêtre basculée compte comme ouverte), batterie   |
| Détecteur de mouvement                               | Capteur de mouvement, batterie                                              |
| Détecteur de fumée                                   | Capteur de fumée, batterie                                                  |
| Émetteur mural, télécommande                         | Un bouton par touche, batterie faible                                       |

Chaque appareil affiche un badge **local** tant que la box répond, et
**injoignable** quand la box (ou l'appareil, pour la box) ne répond pas.

## Scènes

### Déclencheurs

- **Bouton d'émetteur mural appuyé** : une touche d'un émetteur mural ou
  d'une télécommande DuoFern a été appuyée. Filtrez sur l'émetteur et le
  numéro de bouton ; la scène peut lire `device_name` et `channel`. L'appui
  est vu au rafraîchissement suivant : gardez un intervalle court (5 à 10 s)
  si vous l'utilisez. Plusieurs appuis entre deux lectures comptent pour un.
- **Volet bloqué** : un volet s'est arrêté sur un obstacle, ou son moteur est
  bloqué (seulement pour les moteurs qui le signalent).
- **Connexion au HomePilot modifiée** : la box ne répond plus (`lost`), ou
  répond à nouveau (`restored`). Pratique pour recevoir une notification.

### Actions

- **Lancer une scène HomePilot** : lance une scène enregistrée dans le
  HomePilot, par son nom (comme dans l'application) ou son numéro. Le bouton
  **Lister les scènes** de l'onglet Configuration les affiche. Par défaut,
  seules les scènes autorisées au « lancement manuel » dans l'application
  HomePilot peuvent être lancées ; activez **Autoriser toutes les scènes
  HomePilot** pour lancer aussi les autres. Sorties : `executed`,
  `scene_name`.
- **Activer ou désactiver une scène HomePilot** : active ou coupe le
  déclenchement automatique d'une scène (par exemple couper « Réveil »
  pendant les vacances).
- **Mode automatique d'un appareil** : active ou coupe les automatismes
  HomePilot d'un appareil (horaires, soleil, crépuscule, aube…). La sortie
  `applied` vaut `false` si l'appareil n'a pas de mode automatique.
- **Bouger tous les volets** : ouvre, ferme ou arrête tous les volets d'un
  coup. Les portes de garage ne sont jamais bougées par cette action.
  Sorties : `moved`, `failed`.

## Widget du tableau de bord

Le widget **HomePilot** indique si la box répond, le nombre d'appareils, le
nombre de volets ouverts et la version du micrologiciel. Ses boutons ouvrent
ou ferment tous les volets, et lancent une scène HomePilot (tapez son nom ou
son numéro).

## Dépannage

- **« Le HomePilot est injoignable »** : vérifiez l'adresse IP, que la box est
  allumée, et que vous pouvez ouvrir `http://<adresse>` dans un navigateur
  depuis le même réseau que Gladys.
- **« Le HomePilot a refusé le mot de passe »** : saisissez à nouveau le mot
  de passe de l'interface web de la box. Ce n'est pas le mot de passe de votre
  compte Rademacher.
- **« Cette adresse répond, mais pas comme un HomePilot »** : un autre
  appareil utilise cette adresse ; vérifiez-la dans votre box internet.
- **Un appareil manque** : seules les familles d'appareils listées plus haut
  sont affichées. Un appareil appairé après le démarrage apparaît dans
  l'onglet Découverte sous 10 minutes, ou tout de suite avec **Tester la
  connexion**.
- **La position d'un volet est en retard** : le HomePilot donne la position
  d'un moteur en mouvement avec du retard. Gladys la relit 2 et 10 secondes
  après chaque ordre, puis à chaque rafraîchissement.
- **Logs** : dans Gladys, ouvrez les logs de l'intégration. Les mots de passe
  n'y sont jamais écrits.
