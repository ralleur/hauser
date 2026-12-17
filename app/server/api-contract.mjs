/* API-Vertrag der Hauser-Serverfläche.

   Eine Route pro Eintrag: Kennung, Methoden, Pfadmuster, Bereich, Zugangs-
   klasse und ein kurzer Zweck. Pfadparameter stehen als `:name`. Der Vertrag
   ist die einzige Quelle für `src/lib/api/contract.generated.ts` (Browser-
   Client) und für den Drift-Test, der jede `/api/...`-Literalstelle in Server
   und Oberfläche gegen diese Liste prüft.

   Zugangsklassen:
   - `public`   — ohne Origin-Prüfung erreichbar (Health, Build-Info, Ambient).
   - `origin`   — Browser-Anfrage von einer freigegebenen Origin (Trusted LAN).
   - `admin`    — hinter dem Hotel-Admin-Gate, wenn Hotel Mode eingerichtet ist.
   - `session`  — verlangt eine zuvor freigegebene Sitzung.
   - `guest`    — für Hotelgäste ohne Adminsitzung erreichbar.

   Im geschützten Supervisor-Betrieb gilt zusätzlich die Geräteprüfung vor
   allen Routen. Begrenzte Geräte nutzen nur ihre Sitzungsprojektion, die
   gefilterten App-Zustände und Befehle sowie das gefilterte Gateway.
   Antworttypen (`response`) verweisen auf Namen in `src/lib/api/types.ts`;
   ohne Angabe ist die Antwort für den Client `unknown`. */

export const API_CONTRACT_VERSION = 1;

/** @typedef {'GET'|'HEAD'|'POST'|'PUT'|'PATCH'|'DELETE'} ApiMethod */
/** `cacheable: true` markiert eine Leseroute, deren Antwort der Server mit
    einem schwachen ETag versieht (Paket 11): eine wiederholte Anfrage mit
    passendem `if-none-match` bekommt 304 statt des Rumpfs. Bewusst eine
    Eigenschaft des Vertrags und nicht der Route — hier steht, was gespeichert
    werden darf. Alles ohne Markierung bleibt `no-store`. */

/** @typedef {{ id: string, methods: ApiMethod[], path: string, area: string, access: 'public'|'origin'|'admin'|'session'|'guest', purpose: string, response?: string, cacheable?: boolean }} ApiRoute */

/** @type {ApiRoute[]} */
export const API_ROUTES = [
  /* ── Kern ── */
  { id: 'health', methods: ['GET'], path: '/api/health', area: 'core', access: 'public', purpose: 'Readiness des Servers und der Haushaltskonfiguration.', response: 'HealthResponse' },
  { id: 'buildInfo', methods: ['GET'], path: '/api/build-info', area: 'core', access: 'public', purpose: 'Version, Revision, Lizenz und Quellcode-Adresse (AGPL §13).', response: 'BuildInfoResponse', cacheable: true },
  { id: 'haConnection', methods: ['GET'], path: '/api/ha/connection', area: 'core', access: 'origin', purpose: 'Betriebsart des Home-Assistant-Zugangs (direct/supervisor).', response: 'HaConnectionResponse' },
  { id: 'haGateway', methods: ['GET'], path: '/api/websocket', area: 'core', access: 'origin', purpose: 'Same-Origin-WebSocket-Relais zu Home Assistant im Supervisor-Modus (Upgrade).' },
  { id: 'haCameraProxy', methods: ['GET'], path: '/api/camera_proxy/:entityId', area: 'core', access: 'origin', purpose: 'Kamerabild aus Home Assistant im Supervisor-Modus.' },
  { id: 'haCameraProxyStream', methods: ['GET'], path: '/api/camera_proxy_stream/:entityId', area: 'core', access: 'origin', purpose: 'Kamerastrom aus Home Assistant im Supervisor-Modus.' },
  { id: 'feedback', methods: ['POST'], path: '/api/feedback', area: 'core', access: 'origin', purpose: 'Problem oder Vorschlag aus der App an das Postfach weiterreichen (R40).' },
  { id: 'errors', methods: ['GET', 'POST'], path: '/api/errors', area: 'core', access: 'origin', purpose: 'Fehlerbuch: Oberfläche und App tragen ein, das Fragezeichen zeigt, was mitgehen würde (R58).' },
  { id: 'haCaldavFlow', methods: ['POST'], path: '/api/ha/caldav-flow', area: 'core', access: 'origin', purpose: 'iCloud-Kalender über den HA-Config-Flow einrichten.' },

  /* ── Konfiguration ── */
  { id: 'config', methods: ['GET', 'PUT'], path: '/api/config', area: 'config', access: 'origin', purpose: 'Geteilte Gerätekonfiguration (ETag-geschützt).', response: 'SharedConfigResponse' },
  { id: 'backup', methods: ['GET'], path: '/api/backup', area: 'config', access: 'origin', purpose: 'Sicherung des Haushalts samt Raumbildern als Datei, ohne Zugangsdaten.' },
  { id: 'backupRestore', methods: ['POST'], path: '/api/backup/restore', area: 'config', access: 'origin', purpose: 'Sicherung wiederherstellen; der alte Stand bleibt unter backups/, danach Neustart.', response: 'BackupRestoreResponse' },
  { id: 'householdConfigMode', methods: ['GET'], path: '/api/household-config-mode', area: 'config', access: 'origin', purpose: 'Aktiver oder Schattenmodus der Haushaltskonfiguration.', response: 'HouseholdConfigModeResponse' },
  { id: 'householdConfig', methods: ['GET', 'HEAD'], path: '/api/household-config', area: 'config', access: 'origin', purpose: 'Versionierte Haushaltskonfiguration (ETag-geschützt).', cacheable: true },
  { id: 'householdModuleToggle', methods: ['PUT'], path: '/api/household-modules/:moduleId', area: 'config', access: 'origin', purpose: 'Optionales Modul ein- oder ausschalten.' },
  { id: 'householdEnergy', methods: ['PUT'], path: '/api/household-energy', area: 'config', access: 'origin', purpose: 'Energie-Sensorauswahl speichern.' },
  { id: 'householdEnergyMarks', methods: ['PUT'], path: '/api/household-energy-marks', area: 'config', access: 'origin', purpose: 'Zettelplätze des Energie-Screens speichern oder zurücknehmen.' },
  { id: 'householdRoomCreate', methods: ['POST'], path: '/api/household-room', area: 'config', access: 'origin', purpose: 'Einen Raum für einen neuen HA-Bereich anlegen.' },
  { id: 'householdRoomName', methods: ['PUT'], path: '/api/household-room-name', area: 'config', access: 'origin', purpose: 'Einen Raum umbenennen.' },
  { id: 'setupDiscovery', methods: ['GET'], path: '/api/setup/discovery', area: 'setup', access: 'origin', purpose: 'Areas und Entitäten aus Home Assistant für den Wizard lesen.' },
  { id: 'setupActivate', methods: ['POST'], path: '/api/setup/activate', area: 'setup', access: 'origin', purpose: 'Haushaltskonfiguration validieren und atomar aktivieren.' },

  /* ── Benachrichtigungen und Wäsche ── */
  { id: 'notificationRules', methods: ['GET', 'PUT'], path: '/api/notifications/rules', area: 'notifications', access: 'origin', purpose: 'Regeln der Benachrichtigungskategorien.', response: 'NotificationRulesResponse', cacheable: true },
  { id: 'laundryExistingValidate', methods: ['POST'], path: '/api/laundry/existing/validate', area: 'laundry', access: 'origin', purpose: 'Vorhandene Statusentität prüfen.' },
  { id: 'laundryExistingApply', methods: ['POST'], path: '/api/laundry/existing/apply', area: 'laundry', access: 'origin', purpose: 'Vorhandene Statusentität übernehmen.' },
  { id: 'laundryBlueprintPreview', methods: ['POST'], path: '/api/laundry/blueprint/preview', area: 'laundry', access: 'origin', purpose: 'Blueprint-Objekte vor dem Anlegen zeigen.' },
  { id: 'laundryBlueprintApply', methods: ['POST'], path: '/api/laundry/blueprint/apply', area: 'laundry', access: 'origin', purpose: 'Blueprint-Objekte in Home Assistant anlegen.' },
  { id: 'laundryDisablePreview', methods: ['POST'], path: '/api/laundry/disable/preview', area: 'laundry', access: 'origin', purpose: 'Rückbau vorab zeigen.' },
  { id: 'laundryDisableApply', methods: ['POST'], path: '/api/laundry/disable/apply', area: 'laundry', access: 'origin', purpose: 'Wäsche-Adapter deaktivieren.' },

  /* ── Familiendaten ── */
  { id: 'reminders', methods: ['GET', 'POST'], path: '/api/reminders', area: 'family', access: 'origin', purpose: 'Zentrale Erinnerungen lesen und anlegen.', response: 'RemindersResponse', cacheable: true },
  { id: 'reminderComplete', methods: ['POST'], path: '/api/reminders/:id/complete', area: 'family', access: 'origin', purpose: 'Erinnerung als erledigt markieren.' },
  { id: 'reminderUpdate', methods: ['PATCH'], path: '/api/reminders/:id', area: 'family', access: 'origin', purpose: 'Erinnerung ändern.' },
  { id: 'reminderDelete', methods: ['DELETE'], path: '/api/reminders/:id', area: 'family', access: 'origin', purpose: 'Erinnerung löschen.' },
  { id: 'shopping', methods: ['GET'], path: '/api/shopping', area: 'family', access: 'origin', purpose: 'Einkaufsliste lesen.', response: 'ShoppingResponse' },
  { id: 'shoppingItems', methods: ['POST'], path: '/api/shopping/items', area: 'family', access: 'origin', purpose: 'Eintrag anlegen.' },
  { id: 'shoppingItemUpdate', methods: ['PATCH'], path: '/api/shopping/items/:id', area: 'family', access: 'origin', purpose: 'Eintrag ändern oder abhaken.' },
  { id: 'shoppingStores', methods: ['POST'], path: '/api/shopping/stores', area: 'family', access: 'origin', purpose: 'Geschäft anlegen.' },
  { id: 'shoppingStoreDelete', methods: ['DELETE'], path: '/api/shopping/stores/:storeId', area: 'family', access: 'origin', purpose: 'Geschäft entfernen.' },
  { id: 'shoppingHaList', methods: ['POST'], path: '/api/shopping/ha-list', area: 'family', access: 'origin', purpose: 'Neue Einkaufsliste als todo-Entität in Home Assistant anlegen.' },
  { id: 'shoppingNotion', methods: ['GET'], path: '/api/shopping/notion', area: 'family', access: 'origin', purpose: 'Einkaufsliste aus der Notion-Seite lesen.', response: 'ShoppingResponse', cacheable: true },
  { id: 'shoppingNotionItems', methods: ['POST'], path: '/api/shopping/notion/items', area: 'family', access: 'origin', purpose: 'Eintrag auf der Notion-Seite anlegen.' },
  { id: 'shoppingNotionItemUpdate', methods: ['PATCH'], path: '/api/shopping/notion/items/:id', area: 'family', access: 'origin', purpose: 'Notion-Eintrag abhaken.' },
  { id: 'weatherRadar', methods: ['GET'], path: '/api/weather/radar', area: 'family', access: 'origin', purpose: 'Beobachtete Regenradar-Bilder im 100-km-Ausschnitt um den Lockscreen-Standort, ohne Koordinaten in der Antwort.' },
  { id: 'weatherRadarFrame', methods: ['GET'], path: '/api/weather/radar/:frame', area: 'family', access: 'origin', purpose: 'Regionales Karten- oder Radarbild mit identischem 100-km-Ausschnitt.' },
  { id: 'weather', methods: ['GET'], path: '/api/weather', area: 'family', access: 'origin', purpose: 'Außenwetter für den Heimatort aus Home Assistant (Open-Meteo, serverseitig, ohne Koordinaten in der Antwort).', cacheable: true },
  { id: 'moments', methods: ['GET'], path: '/api/moments', area: 'family', access: 'origin', purpose: 'Kalendermomente des Tages (Geburtstag, fester Tag, erster Schnee).', response: 'MomentsResponse', cacheable: true },

  /* ── Raumbilder ── */
  { id: 'roomImageCapability', methods: ['GET', 'HEAD'], path: '/api/room-images/capability', area: 'room-images', access: 'origin', purpose: 'Sanitisierter Funktionsstatus des Raumbild-Wizards.' },
  { id: 'roomImageCapabilityDetails', methods: ['GET', 'HEAD'], path: '/api/room-images/capability/details', area: 'room-images', access: 'admin', purpose: 'Detailstatus für die Einstellungen.' },
  { id: 'roomImageProbe', methods: ['POST'], path: '/api/room-images/probe', area: 'room-images', access: 'admin', purpose: 'Provider-Zugang prüfen.' },
  { id: 'hauserUpdate', methods: ['GET'], path: '/api/hauser-update', area: 'core', access: 'public', purpose: 'Liegt im Add-on eine neuere Hauser-Fassung bereit? Aus der Update-Entität von Home Assistant (0.49.0).' },
  { id: 'roomImageMaintenance', methods: ['GET'], path: '/api/room-images/maintenance', area: 'room-images', access: 'public', purpose: 'Nacharbeit an alten eigenen Raumbildern (Abend und Nacht nachrechnen): läuft sie, oder ist sie in den letzten 24 Stunden fertig geworden (0.37.0)?' },
  { id: 'roomImageAccess', methods: ['GET', 'DELETE'], path: '/api/room-images/access', area: 'room-images', access: 'admin', purpose: 'Provider-Zugang lesen oder entfernen.' },
  { id: 'roomImageAccessApiKey', methods: ['POST'], path: '/api/room-images/access/api-key', area: 'room-images', access: 'admin', purpose: 'OpenAI-Schlüssel hinterlegen.' },
  { id: 'roomImageAccessCloudflare', methods: ['POST'], path: '/api/room-images/access/cloudflare', area: 'room-images', access: 'admin', purpose: 'Cloudflare-Konto-ID und -Token hinterlegen (Workers AI, freies Tageskontingent).' },
  { id: 'roomImageAccessChatGptStart', methods: ['POST'], path: '/api/room-images/access/chatgpt/start', area: 'room-images', access: 'admin', purpose: 'ChatGPT-Anmeldung starten.' },
  { id: 'roomImageAccessChatGptPoll', methods: ['POST'], path: '/api/room-images/access/chatgpt/poll', area: 'room-images', access: 'admin', purpose: 'ChatGPT-Anmeldung abfragen.' },
  { id: 'roomImageUploads', methods: ['POST'], path: '/api/room-image-uploads', area: 'room-images', access: 'admin', purpose: 'Quellfoto hochladen.' },
  { id: 'roomImageUploadDelete', methods: ['DELETE'], path: '/api/room-image-uploads/:uploadId', area: 'room-images', access: 'admin', purpose: 'Quellfoto verwerfen.' },
  { id: 'roomImageJobs', methods: ['POST'], path: '/api/room-image-jobs', area: 'room-images', access: 'admin', purpose: 'Generierungsauftrag anlegen.' },
  { id: 'roomImageJob', methods: ['GET'], path: '/api/room-image-jobs/:jobId', area: 'room-images', access: 'admin', purpose: 'Auftragsstatus lesen.' },
  { id: 'roomImageJobPublish', methods: ['POST'], path: '/api/room-image-jobs/:jobId/publish', area: 'room-images', access: 'admin', purpose: 'Ergebnis in die Bibliothek übernehmen.' },
  { id: 'roomImageJobRetry', methods: ['POST'], path: '/api/room-image-jobs/:jobId/retry', area: 'room-images', access: 'admin', purpose: 'Fehlgeschlagenen Auftrag wiederholen.' },
  { id: 'roomImageJobDiscard', methods: ['POST'], path: '/api/room-image-jobs/:jobId/discard', area: 'room-images', access: 'admin', purpose: 'Auftrag verwerfen.' },
  { id: 'roomImageJobCancel', methods: ['POST'], path: '/api/room-image-jobs/:jobId/cancel', area: 'room-images', access: 'admin', purpose: 'Auftrag abbrechen.' },
  { id: 'roomImageJobSourcePreview', methods: ['GET', 'HEAD'], path: '/api/room-image-jobs/:jobId/source-preview', area: 'room-images', access: 'admin', purpose: 'Vorschau des Quellfotos.' },
  { id: 'roomImageJobCandidatePreview', methods: ['GET', 'HEAD'], path: '/api/room-image-jobs/:jobId/previews/:candidateId', area: 'room-images', access: 'admin', purpose: 'Vorschau einer Variante.' },
  { id: 'roomImageJobFinalPreview', methods: ['GET', 'HEAD'], path: '/api/room-image-jobs/:jobId/final-previews/:variant', area: 'room-images', access: 'admin', purpose: 'Vorschau des finalen Satzes (light, dark, dark-off).' },
  { id: 'roomScene', methods: ['GET'], path: '/api/room-images/scenes/:roomId', area: 'room-images', access: 'admin', purpose: 'Aktive Bildszene mit Version und Gerätezuordnung.' },
  { id: 'roomSceneLightMap', methods: ['POST'], path: '/api/room-image-assets/:assetId/light-map', area: 'room-images', access: 'admin', purpose: 'Lichtkarte für eine markierte Lampe lokal berechnen, ohne den Raum zu ändern.' },
  { id: 'roomSceneSave', methods: ['PUT'], path: '/api/room-image-assets/:assetId/scenes/:roomId', area: 'room-images', access: 'admin', purpose: 'Bildszene vor der Zuweisung eines neuen Bildsets speichern.' },
  { id: 'roomSceneTransition', methods: ['POST'], path: '/api/room-image-assets/:assetId/scenes/:roomId/transition', area: 'room-images', access: 'admin', purpose: 'Entwurf prüfen, nach Bestätigung für genau diesen Raum aktivieren oder die vorige Fassung wiederherstellen.' },
  { id: 'roomDesigns', methods: ['GET','POST'], path: '/api/room-images/designs', area: 'room-images', access: 'admin', purpose: 'Verfügbare Kunststile lesen oder bestätigte Neuzeichnungen für ausgewählte Raumbilder starten.' },
  { id: 'roomSceneDesign', methods: ['GET'], path: '/api/room-image-assets/:assetId/designs/:style', area: 'room-images', access: 'admin', purpose: 'Fertige Neuzeichnung aus der Bildbibliothek, optional als Kachel.' },
  { id: 'roomSceneMap', methods: ['GET'], path: '/api/room-image-assets/:assetId/maps/:digest', area: 'room-images', access: 'admin', purpose: 'Geprüfte Bilddatei einer Szene oder Kachel.' },
  { id: 'roomImageAssets', methods: ['GET'], path: '/api/room-image-assets', area: 'room-images', access: 'origin', purpose: 'Bibliothek der Bildsets.', cacheable: true },
  { id: 'roomImageOvercast', methods: ['POST'], path: '/api/room-image-assets/:assetId/overcast', area: 'room-images', access: 'admin', purpose: 'Trübe Bildvariante eines Bildsets erzeugen und dazulegen.' },
  { id: 'roomImageRegions', methods: ['POST', 'PUT'], path: '/api/room-image-assets/:assetId/regions', area: 'room-images', access: 'admin', purpose: 'Flächen eines Bildsets erkennen (POST; Fenster, Sitzflächen, Tische …) oder von Hand setzen (PUT) und im Katalog festhalten.' },
  { id: 'roomImageAssetDelete', methods: ['DELETE'], path: '/api/room-image-assets/:assetId', area: 'room-images', access: 'admin', purpose: 'Bildset löschen.' },
  { id: 'roomImageAssignment', methods: ['PUT'], path: '/api/room-image-assignments/:roomId', area: 'room-images', access: 'admin', purpose: 'Bildset einem Raum zuweisen.' },
  { id: 'roomBackground', methods: ['POST', 'DELETE'], path: '/api/room-backgrounds/:roomId', area: 'room-images', access: 'admin', purpose: 'Eigenes Raumbild setzen oder auf den Projekt-Fallback zurückgehen; mit `?variant=dark|dark-off|overcast` eine einzelne Fassung ersetzen oder zurücksetzen; DELETE mit `derive=1` leitet auch trüb lokal aus Tag ab, ohne `derive` entfernt DELETE die trübe Fassung.' },
  { id: 'roomImageAssignmentLegacy', methods: ['PUT'], path: '/api/rooms/:roomId/room-image-assignment', area: 'room-images', access: 'admin', purpose: 'Ältere Zuweisungsroute; bleibt für bestehende Clients beantwortet.' },

  /* ── Ambient ── */
  { id: 'commute', methods: ['GET'], path: '/api/commute', area: 'ambient', access: 'origin', purpose: 'Arbeitsweg aus der HA-TomTom-Integration, ohne Anbieterzugangsdaten.' },
  { id: 'commuteAdmin', methods: ['GET', 'PUT'], path: '/api/admin/commute', area: 'ambient', access: 'admin', purpose: 'HA-Route, Bürotage, Morgenfenster und Ankunftszeiten wählen.' },
  { id: 'commutePreview', methods: ['POST'], path: '/api/admin/commute/preview', area: 'ambient', access: 'admin', purpose: 'Aktuelle HA-TomTom-Daten für die Arbeitsweg-Vorschau auch außerhalb des Zeitfensters laden.' },
  { id: 'commutePlaces', methods: ['GET'], path: '/api/admin/commute/places', area: 'ambient', access: 'admin', purpose: 'Adressen über die HA-TomTom-Integration suchen.' },
  { id: 'commuteRoute', methods: ['GET', 'PUT'], path: '/api/admin/commute/route', area: 'ambient', access: 'admin', purpose: 'Start und Arbeitsort einer HA-TomTom-Route lesen, anlegen und bearbeiten.' },
  { id: 'ambientMap', methods: ['GET', 'HEAD'], path: '/api/ambient-map', area: 'ambient', access: 'public', purpose: 'Sanitisierter Status des Stadtplan-Hintergrunds.' },
  { id: 'ambientMapAdmin', methods: ['GET', 'HEAD'], path: '/api/admin/ambient-map', area: 'ambient', access: 'admin', purpose: 'Vollständiger Status mit Ort.' },
  { id: 'ambientMapLocation', methods: ['PUT', 'DELETE'], path: '/api/admin/ambient-map/location', area: 'ambient', access: 'admin', purpose: 'Ort setzen oder entfernen.' },
  { id: 'ambientMapSearch', methods: ['GET'], path: '/api/admin/ambient-map/search', area: 'ambient', access: 'admin', purpose: 'Ortssuche über den Server.' },
  { id: 'ambientMapRegenerate', methods: ['POST'], path: '/api/admin/ambient-map/regenerate', area: 'ambient', access: 'admin', purpose: 'Karte neu rendern.' },

  /* ── Hotel Mode ── */
  { id: 'hotelSession', methods: ['GET'], path: '/api/hotel-mode/session', area: 'hotel', access: 'guest', purpose: 'Adminsitzung des Aufrufers.' },
  { id: 'hotelStatus', methods: ['GET'], path: '/api/hotel-mode/status', area: 'hotel', access: 'guest', purpose: 'Aktivierungs- und Aufenthaltsstatus.' },
  { id: 'hotelEntities', methods: ['GET'], path: '/api/hotel-mode/entities', area: 'hotel', access: 'guest', purpose: 'Für den Gast sichtbare Entitäten.' },
  { id: 'hotelCommand', methods: ['POST'], path: '/api/hotel-mode/command', area: 'hotel', access: 'guest', purpose: 'Freigegebene Geräteaktion des Gasts.' },
  { id: 'hotelCheckout', methods: ['POST'], path: '/api/hotel-mode/checkout', area: 'hotel', access: 'guest', purpose: 'Auschecken.' },
  { id: 'hotelActivation', methods: ['GET'], path: '/api/hotel-mode/activation', area: 'hotel', access: 'admin', purpose: 'Aktivierungs-Vorprüfung.' },
  { id: 'hotelSettings', methods: ['GET', 'PUT'], path: '/api/hotel-mode/settings', area: 'hotel', access: 'admin', purpose: 'Hotel-Mode-Einstellungen.' },
  { id: 'hotelStay', methods: ['GET'], path: '/api/hotel-mode/stay', area: 'hotel', access: 'admin', purpose: 'Aktueller Aufenthalt.' },
  { id: 'hotelOverride', methods: ['POST'], path: '/api/hotel-mode/override', area: 'hotel', access: 'admin', purpose: 'Manueller Aufenthalt.' },
  { id: 'hotelPin', methods: ['POST'], path: '/api/hotel-mode/pin', area: 'hotel', access: 'admin', purpose: 'Admin-PIN setzen.' },
  { id: 'hotelUnlock', methods: ['POST'], path: '/api/hotel-mode/unlock', area: 'hotel', access: 'guest', purpose: 'Adminsitzung per PIN öffnen.' },
  { id: 'hotelLock', methods: ['POST'], path: '/api/hotel-mode/lock', area: 'hotel', access: 'guest', purpose: 'Adminsitzung schließen.' },

  /* ── Companion-App (Plan 21) ── */
  { id: 'pairingStart', methods: ['POST'], path: '/api/pairing/start', area: 'app', access: 'origin', purpose: 'Einmalcode für die Kopplung eines Telefons (nur im LAN).', response: 'PairingStartResponse' },
  { id: 'pairingLimited', methods: ['POST'], path: '/api/pairing/limited', area: 'app', access: 'origin', purpose: 'Einzellichter zum Anzeigen oder Schalten koppeln. Erstmalig die Kopplungspflicht im Heimnetz ausdrücklich bestätigen.', response: 'PairingStartResponse' },
  { id: 'pairingSession', methods: ['GET'], path: '/api/pairing/session', area: 'app', access: 'public', purpose: 'Zugangsart dieses Geräts und nur ihm freigegebene Lichter.', response: 'PairingSessionResponse' },
  { id: 'pairingWebSession', methods: ['POST'], path: '/api/pairing/web-session', area: 'app', access: 'session', purpose: 'Gültigen Gerätetoken in eine HttpOnly-WebView-Sitzung tauschen.' },
  { id: 'pairingClaim', methods: ['POST'], path: '/api/pairing/claim', area: 'app', access: 'public', purpose: 'Code einlösen, Gerätetoken erhalten (nur im LAN).', response: 'PairingClaimResponse' },
  { id: 'pairingDevices', methods: ['GET'], path: '/api/pairing/devices', area: 'app', access: 'origin', purpose: 'Gekoppelte Geräte.', response: 'PairingDevicesResponse' },
  { id: 'pairingDeviceRevoke', methods: ['DELETE', 'PATCH'], path: '/api/pairing/devices/:deviceId', area: 'app', access: 'origin', purpose: 'Gerät widerrufen oder seine Person setzen.' },
  { id: 'appPersons', methods: ['GET'], path: '/api/app/persons', area: 'app', access: 'origin', purpose: 'Bewohner aus Home Assistant für die Personen-Kopplung.' },
  { id: 'appBundle', methods: ['GET', 'HEAD'], path: '/api/app/bundle', area: 'app', access: 'origin', purpose: 'Dateiliste des Phone-Bundles mit Hashes (ETag).', response: 'AppFileListResponse' },
  { id: 'remoteStatus', methods: ['GET'], path: '/api/remote', area: 'app', access: 'origin', purpose: 'Zustand des Fernzugriffs (tsnet-Sidecar) und eigene Adresse.', response: 'RemoteStatusResponse' },
  { id: 'remoteReset', methods: ['POST'], path: '/api/remote/reset', area: 'app', access: 'origin', purpose: 'Tunnel-Knoten neu anmelden.' },
  { id: 'appCommand', methods: ['POST'], path: '/api/app/command', area: 'app', access: 'origin', purpose: 'Geräteaktion für Widgets und Kurzbefehle (HA-Service über REST).' },
  { id: 'appStates', methods: ['GET'], path: '/api/app/states', area: 'app', access: 'origin', purpose: 'Zustände ausgewählter Entitäten für Widgets.', response: 'AppStatesResponse' },
  { id: 'appTodo', methods: ['GET'], path: '/api/app/todo', area: 'app', access: 'origin', purpose: 'Home-Assistant-Listen (`todo.*`) und deren Einträge für die App, die keinen WebSocket hat.' },
  { id: 'appManifest', methods: ['GET', 'HEAD'], path: '/api/app/manifest', area: 'app', access: 'origin', purpose: 'Phone-Varianten der Raumbilder mit Hashes (ETag).', response: 'AppFileListResponse' },
  { id: 'appHero', methods: ['GET', 'HEAD'], path: '/api/app/hero/:roomId/:variant', area: 'app', access: 'origin', purpose: 'Raumbild eines Raums (light, dark, dark-off, overcast) als JPEG in Wunschbreite (?w=) für Geräte ohne AVIF, etwa die Uhr.', cacheable: true },
  { id: 'hotelTouch', methods: ['POST'], path: '/api/hotel-mode/touch', area: 'hotel', access: 'guest', purpose: 'Adminsitzung verlängern.' },

  /* ── Ablage (Paperless) ── */
  { id: 'ablageStatus', methods: ['GET'], path: '/api/ablage/status', area: 'ablage', access: 'origin', purpose: 'Konfigurations- und Freigabestatus.' },
  { id: 'ablageUnlock', methods: ['POST'], path: '/api/ablage/unlock', area: 'ablage', access: 'origin', purpose: 'PIN-Freigabe.' },
  { id: 'ablageLock', methods: ['POST'], path: '/api/ablage/lock', area: 'ablage', access: 'origin', purpose: 'Freigabe beenden.' },
  { id: 'ablageDocuments', methods: ['GET'], path: '/api/ablage/documents', area: 'ablage', access: 'session', purpose: 'Dokumentensuche.' },
  { id: 'ablageDocumentImport', methods: ['POST'], path: '/api/ablage/documents/import', area: 'ablage', access: 'session', purpose: 'Datei an Paperless übergeben.' },
  { id: 'ablageTasks', methods: ['GET'], path: '/api/ablage/tasks', area: 'ablage', access: 'session', purpose: 'Laufende Verarbeitungen.' },
  { id: 'ablageDocumentFile', methods: ['GET'], path: '/api/ablage/documents/:documentId/:kind', area: 'ablage', access: 'session', purpose: 'Thumbnail, Vorschau oder Download eines Dokuments.' },

  /* ── Songs (privater AceStep-Pfad) ── */
  { id: 'songsHealth', methods: ['GET'], path: '/api/songs/health', area: 'songs', access: 'origin', purpose: 'Erreichbarkeit des Songdienstes.' },
  { id: 'songsGenerate', methods: ['POST'], path: '/api/songs/generate', area: 'songs', access: 'origin', purpose: 'Song erzeugen.' },
  { id: 'songsStatus', methods: ['POST'], path: '/api/songs/status', area: 'songs', access: 'origin', purpose: 'Erzeugungsstatus.' },
  { id: 'songsAudio', methods: ['GET'], path: '/api/songs/audio', area: 'songs', access: 'origin', purpose: 'Audio des Dienstes durchreichen.' },
  { id: 'songsLibrary', methods: ['GET', 'POST'], path: '/api/songs/library', area: 'songs', access: 'origin', purpose: 'Lokale Songbibliothek.' },
  { id: 'songsLibraryItem', methods: ['PATCH', 'DELETE'], path: '/api/songs/library/:songId', area: 'songs', access: 'origin', purpose: 'Song umbenennen oder löschen.' },
  { id: 'songsLibraryAudio', methods: ['GET', 'HEAD'], path: '/api/songs/library/:songId/audio', area: 'songs', access: 'origin', purpose: 'Audio eines gespeicherten Songs.' },
];

/* `/api/...`-Literale im Serverquelltext, die keine Hauser-Routen sind, sondern
   Pfade fremder Dienste (Home Assistant Core, Paperless, Hermes), an die der
   Server weiterreicht. Der Drift-Test kennt sie, damit sie nicht als fehlende
   Vertragsrouten gelten. */
export const UPSTREAM_API_PATHS = [
  '/api/history/period',
  '/api/states',
  '/api/states/',
  '/api/calendars',
  '/api/calendars/',
  '/api/template',
  '/api/config/config_entries/',
  '/api/config/config_entries/flow',
  '/api/config/config_entries/flow/',
  '/api/config/automation/config/',
  '/api/documents/',
  '/api/documents/post_document/',
  '/api/tasks/',
  '/api/sessions',
  '/api/sessions/',
];

const PARAM_PATTERN = /:([A-Za-z]+)/g;

/** Kompiliert ein Pfadmuster zu einem RegExp; Parameter matchen ein Segment. */
export function routePattern(path) {
  const source = path
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(PARAM_PATTERN, '([^/]+)');
  return new RegExp(`^${source}$`);
}

/** Findet die Vertragsroute zu einer Methode und einem Pfad (ohne Query). */
export function matchApiRoute(method, pathname) {
  for (const route of API_ROUTES) {
    if (!routePattern(route.path).test(pathname)) continue;
    if (method && !route.methods.includes(method)) continue;
    return route;
  }
  return null;
}

/** Prüft, ob ein Literal aus dem Quelltext von einer Vertragsroute abgedeckt ist.
    Präfixe (`/api/hotel-mode/`) gelten als abgedeckt, wenn eine Route darunter liegt. */
export function literalCoveredByContract(literal) {
  const clean = literal.replace(/\?.*$/, '');
  if (UPSTREAM_API_PATHS.includes(clean)) return true;
  for (const route of API_ROUTES) {
    if (route.path === clean) return true;
    if (routePattern(route.path).test(clean)) return true;
    const prefix = clean.endsWith('/') ? clean : `${clean}/`;
    if (route.path.startsWith(prefix)) return true;
  }
  return false;
}
