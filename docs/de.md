# Rademacher HomePilot

Steuere die Rademacher-Geräte, die mit deinem **HomePilot** (HomePilot 9496,
Start2Smart, HomePilot Bridge) gekoppelt sind, aus Gladys: Rollläden und
Markisen, Garagentore, Schalter und Steckdosen, Dimmer und Leuchten,
Thermostate und Heizkörperstellantriebe, Sensoren und Wandsender.

Gladys spricht **direkt in deinem lokalen Netzwerk** mit dem HomePilot, über
dieselbe API wie die Weboberfläche des HomePilot. Ein Rademacher-Cloud-Konto
ist nicht nötig, und nichts verlässt dein Zuhause.

## Voraussetzungen

- Ein mit der Rademacher-App eingerichteter HomePilot, mit gekoppelten
  Geräten.
- HomePilot und Gladys im **selben lokalen Netzwerk**.
- Die **IP-Adresse** des HomePilot. Du findest sie in der HomePilot-App
  (Einstellungen > Netzwerk) oder in der Geräteliste deines Routers. Vergib
  ihm eine **feste Adresse** (DHCP-Reservierung), damit sie sich nicht ändert.
- Das **Passwort** der Weboberfläche des HomePilot, nur wenn du eines
  festgelegt hast.

## Konfiguration

1. Öffne den Tab **Konfiguration** der Integration.
2. Trage die **Adresse des HomePilot** ein, z. B. `192.168.1.20` (ein
   Hostname oder `http://192.168.1.20:80` funktionieren auch).
3. Trage das **Passwort** nur ein, wenn die Weboberfläche danach fragt.
4. Optional: Ändere das **Aktualisierungsintervall** (standardmäßig 30
   Sekunden, mindestens 5 Sekunden). So oft liest Gladys die Zustände deiner
   Geräte.
5. Speichern. Der Status oben auf der Seite wechselt zu „Verbunden“, und deine
   Geräte erscheinen im Tab **Erkennung**: Füge die gewünschten hinzu.

Die Schaltfläche **Verbindung testen** prüft die Verbindung: Sie zeigt die
Anzahl der gefundenen Geräte und Szenen sowie die Firmware-Version.

## Was du in Gladys bekommst

| HomePilot-Gerät                                     | In Gladys                                                                    |
| --------------------------------------------------- | ---------------------------------------------------------------------------- |
| Rollladen, Markise, Jalousie (RolloTron, Rohrmotor) | Rollladen: öffnen / schließen / stopp, Position 0–100 % (100 = offen)        |
| Jalousie mit Lamellen                               | Ebenso, plus Lamellenposition                                                |
| Garagentorantrieb                                   | Rollladen (öffnen / schließen / stopp, Position falls verfügbar)             |
| Schaltaktor, Zwischenstecker                        | Schalter an/aus                                                              |
| Dimmer, Leuchte                                     | Licht an/aus, Helligkeit, Farbe (Farbleuchten)                               |
| Thermostat, Heizkörperstellantrieb                  | Solltemperatur (°C), gemessene Temperatur, Batterie                          |
| Wetter- / Sonnensensor                              | Temperatur, Windgeschwindigkeit, Helligkeit, Sonnenhöhe und -richtung, Regen |
| Tür-/Fensterkontakt                                 | Öffnungssensor (ein gekipptes Fenster zählt als offen), Batterie             |
| Bewegungsmelder                                     | Bewegungssensor, Batterie                                                    |
| Rauchmelder                                         | Rauchsensor, Batterie                                                        |
| Wandsender, Fernbedienung                           | Eine Taste pro Kanal, Batterie schwach                                       |

Jedes Gerät zeigt ein Abzeichen **lokal**, solange der HomePilot antwortet,
und **nicht erreichbar**, wenn der HomePilot (oder das Gerät, laut HomePilot)
nicht antwortet.

## Szenen

### Auslöser

- **Wandsender-Taste gedrückt**: Eine Taste eines DuoFern-Wandsenders oder
  einer Fernbedienung wurde gedrückt. Filtere nach Sender und Tastennummer;
  die Szene kann `device_name` und `channel` lesen. Der Tastendruck wird bei
  der nächsten Aktualisierung erkannt: Halte das Intervall kurz (5–10 s), wenn
  du ihn nutzt. Mehrere Tastendrücke zwischen zwei Abfragen zählen als einer.
- **Rollladen blockiert**: Ein Rollladen hat an einem Hindernis gestoppt oder
  sein Motor ist blockiert (nur bei Motoren, die das melden).
- **HomePilot-Verbindung geändert**: Der HomePilot antwortet nicht mehr
  (`lost`) oder wieder (`restored`). Praktisch für eine Benachrichtigung.

### Aktionen

- **HomePilot-Szene starten**: Startet eine im HomePilot gespeicherte Szene,
  über ihren Namen (wie in der App) oder ihre Nummer. Die Schaltfläche
  **Szenen auflisten** im Tab Konfiguration zeigt sie an. Standardmäßig können
  nur Szenen gestartet werden, die in der HomePilot-App für den „manuellen
  Start“ erlaubt sind; aktiviere **Alle HomePilot-Szenen erlauben**, um auch
  die anderen zu starten. Ausgaben: `executed`, `scene_name`.
- **HomePilot-Szene aktivieren oder deaktivieren**: Schaltet die automatische
  Auslösung einer Szene ein oder aus (z. B. „Aufwachen“ im Urlaub aus).
- **Automatikbetrieb eines Geräts**: Schaltet die HomePilot-Automatiken eines
  Geräts (Zeiten, Sonne, Dämmerung, Morgendämmerung…) ein oder aus. Die Ausgabe
  `applied` ist `false`, wenn das Gerät keinen Automatikbetrieb hat.
- **Alle Rollläden fahren**: Öffnet, schließt oder stoppt alle Rollläden auf
  einmal. Garagentore werden von dieser Aktion nie bewegt. Ausgaben: `moved`,
  `failed`.

## Dashboard-Widget

Das Widget **HomePilot** zeigt, ob der HomePilot erreichbar ist, die Anzahl der
Geräte, wie viele Rollläden offen sind und die Firmware-Version. Seine
Schaltflächen öffnen oder schließen alle Rollläden und starten eine
HomePilot-Szene (Name oder Nummer eingeben).

## Fehlerbehebung

- **„Der HomePilot ist nicht erreichbar“**: Prüfe die IP-Adresse, ob der
  HomePilot eingeschaltet ist und ob du `http://<Adresse>` im Browser aus
  demselben Netzwerk wie Gladys öffnen kannst.
- **„Der HomePilot hat das Passwort abgelehnt“**: Gib das Passwort der
  Weboberfläche erneut ein. Es ist nicht das Passwort deines Rademacher-Kontos.
- **„Diese Adresse antwortet, aber nicht wie ein HomePilot“**: Ein anderes
  Gerät nutzt diese Adresse; prüfe sie in deinem Router.
- **Ein Gerät fehlt**: Nur die oben aufgeführten Gerätefamilien werden
  angezeigt. Ein nach dem Start gekoppeltes Gerät erscheint innerhalb von 10
  Minuten im Tab Erkennung, oder sofort mit **Verbindung testen**.
- **Die Position eines Rollladens hinkt hinterher**: Der HomePilot meldet die
  Position eines fahrenden Motors verzögert. Gladys liest sie 2 und 10 Sekunden
  nach jedem Befehl erneut, danach bei jeder Aktualisierung.
- **Logs**: Öffne in Gladys die Logs der Integration. Passwörter werden dort
  nie geschrieben.
