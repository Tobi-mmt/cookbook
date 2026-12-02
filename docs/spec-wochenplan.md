# Spec: Wochenplan

Status: **Entschieden**, in Umsetzung. Ergänzt [`spec-mehrbenutzer.md`](spec-mehrbenutzer.md).

## 1. Ziel

Wer angemeldet ist, plant, was es in der Woche zu essen gibt. In einen Tag kommt:

- ein Rezept aus den eigenen Kochbüchern,
- ein Rezept aus den Kochbüchern anderer Personen der Plattform,
- ein Link auf eine Seite im Internet,
- oder einfach ein Satz, z. B. „Nudeln mit Pesto“ oder „Reste“, für Gerichte, die man im Kopf hat.

Den Plan kann man wie ein Kochbuch mit anderen teilen, die ihn dann mit bearbeiten.

Leitlinie wie in der Hauptspec: so wenige Begriffe, Einstellungen und Schritte wie möglich. Der Plan soll in Sekunden befüllt sein.

## 2. Grundentscheidungen

1. **Der Wochenplan ist privat.** **Entschieden:** Das ist die einzige Ausnahme von Grundprinzip 1 der Hauptspec („Alles ist öffentlich“). Begründung: Rezepte sind Inhalte und öffentlich, der Wochenplan ist ein Werkzeug. Er verrät, wer wann zu Hause ist, und hat für andere keinen Nutzen. Nur die Mitglieder eines Plans sehen ihn. Dadurch braucht er keine Moderation, keinen Melden-Link, keine Lizenz, keine Sitemap und kein ISR.
2. **Ein fortlaufender Plan statt eines Plans pro Woche.** Man blättert mit ‹ › durch die Wochen. Es gibt nichts anzulegen, zu benennen oder jede Woche neu zu teilen.
3. **Ein Eingabefeld für alles.** Man wählt keinen Typ aus. Was man tippt, wird ein Rezept (Vorschlag ausgewählt), ein Link (eine Adresse) oder eine Notiz (alles andere).
4. **Pro Tag eine einfache Liste.** **Entschieden:** Es gibt keine Mahlzeiten wie Frühstück, Mittag oder Abend und keinen Bereich „ohne Tag“. Wer mehr will, schreibt „Mittag: …“.
5. **Einplanen kopiert nichts.** Ein Rezept auf dem Plan verweist nur auf das Rezept. Das ist kein „Merken“ im Sinne der Hauptspec, weil der Eintrag an einen Tag gebunden ist.

## 3. Begriffe

| Begriff        | Bedeutung                                                                                  |
| -------------- | ------------------------------------------------------------------------------------------ |
| **Wochenplan** | der fortlaufende Kalender einer oder mehrerer Personen                                     |
| **Eintrag**    | ein Rezept, ein Link oder eine Notiz an einem Tag                                          |
| **Mitglied**   | Person, die den Plan sieht und bearbeitet                                                  |
| **Besitzer**   | Mitglied, das den Plan angelegt hat, andere Mitglieder entfernen und den Plan löschen darf |

## 4. Rollen und Rechte

| Aktion                                         | Gast | Angemeldet | Mitglied | Besitzer |
| ---------------------------------------------- | :--: | :--------: | :------: | :------: |
| Plan ansehen                                   |  –   |     –      |    ✓     |    ✓     |
| Einträge anlegen, ändern, verschieben, löschen |  –   |     –      |    ✓     |    ✓     |
| Person einladen, Einladung widerrufen          |  –   |     –      |    ✓     |    ✓     |
| Plan verlassen                                 |  –   |     –      |    ✓     |    ✓     |
| Mitglieder entfernen, Plan löschen             |  –   |     –      |    –     |    ✓     |

- Die Rollen heißen in der Datenbank wie beim Kochbuch `owner` und `editor`, damit niemand etwas Neues lernen muss.
- Verlässt der Besitzer einen geteilten Plan, geht die Rolle an das am längsten beteiligte Mitglied.
- **Admins** sehen fremde Pläne nicht. Es gibt dafür nichts im Admin-Bereich.

## 5. Adressen

| Pfad                     | Inhalt                                                      | Login |
| ------------------------ | ----------------------------------------------------------- | ----- |
| `/wochenplan`            | die aktuelle Woche                                          | ✓     |
| `/wochenplan/2026-49`    | eine bestimmte Kalenderwoche (ISO, Woche beginnt am Montag) | ✓     |
| `…?plan={id}`            | ein bestimmter Plan, nur wenn man in mehreren Mitglied ist  | ✓     |
| `/einladung/{token}`     | Einladung annehmen, wie beim Kochbuch                       | ✓     |
| `/api/wochenplan/bild?…` | Vorschaubild eines Links, siehe Abschnitt 8                 | –     |
| `/einkaufsliste?…`       | Einkaufsliste einer Woche für Bring!, siehe Abschnitt 9     | –     |

- Gäste sehen unter `/wochenplan` einen kurzen Text, was der Wochenplan ist, und „Anmelden“.
- Alle Seiten werden dynamisch gerendert, nie gecacht, und tragen `noindex`. Der Tracker zählt sie nicht.
- `wochenplan` kommt in die Liste der reservierten Benutzernamen.

## 6. Seiten und Abläufe

### Wochenplan `/wochenplan`

```
 Wochenplan                                [Teilen]
 mit Mona

 ‹   KW 49 · 30. Nov – 6. Dez   ›

 Mo 30. Nov                                (grau, vorbei)
   Linsencurry · Unser Kochbuch
 Di 1. Dez
   Reste
 Mi 2. Dez  Heute
   [▣] Bärlauchsuppe · von @mona           ⋯
   [▣] Pasta alla Norma · smittenkitchen.com
   + Eintragen
 Do 3. Dez
   + Eintragen
 …
```

- **Kopf:** „Wochenplan“, darunter leise „mit Mona“ (die anderen Mitglieder), rechts „Teilen“.
- **Wochenwechsel:** ‹ und › blättern, dazwischen „KW 49 · 30. Nov – 6. Dez“. Ist man nicht in der aktuellen Woche, erscheint „Diese Woche“.
- **Tage:** Montag bis Sonntag untereinander, auch auf dem Desktop, mit begrenzter Breite. „Heute“ ist markiert, vergangene Tage sind grau, bleiben aber bearbeitbar.
- **Einträge:**
  - Rezept: kleines Bild (oder die Kategoriefarbe als Fläche), Titel, darunter leise das Kochbuch bzw. „von @mona“ bei fremden Rezepten. Ein Klick öffnet das Rezept.
  - Link: Vorschaubild der Seite (siehe Abschnitt 8), Titel der Seite, darunter die Domain. Ein Klick öffnet die Seite in einem neuen Tab.
  - Notiz: nur der Text.
- **Mehrere Pläne:** Ist man in mehr als einem Plan Mitglied, steht über der Woche eine Auswahl „Mein Plan“ / „Plan von @tobi“. Sonst sieht man davon nichts.
- **Leerzustand:** Die Woche mit „+ Eintragen“ an jedem Tag und ein Satz: „Plane deine Woche: Rezepte, Links oder einfach ein paar Worte. Rezepte kannst du auch direkt am Rezept mit „Einplanen“ eintragen.“

### Eintragen

„+ Eintragen“ öffnet unter dem Tag ein Eingabefeld mit dem Platzhalter „Rezept suchen, Link einfügen oder einfach hinschreiben“.

```
 [ Linsen                                         ]
   Meine Rezepte
     Linsencurry · Unser Kochbuch
   Alle Rezepte
     Linsencurry mit Kokos · @anna
   ↵  „Linsen“ als Notiz eintragen
```

- Ab zwei Zeichen erscheinen Vorschläge: zuerst aus den eigenen Kochbüchern (im Browser gefiltert), dann aus der globalen Suche. Pfeiltasten und Tippen wählen aus.
- **Enter ohne Auswahl** speichert den Text als Notiz. Ist der Text eine Adresse (`https://…`), wird er ein Link.
- Ein Link auf ein Rezept dieser Plattform wird automatisch ein Rezept-Eintrag.
- Escape oder ein Klick daneben schließt das Feld. Nach dem Speichern bleibt es offen, damit man mehrere Dinge eintragen kann.
- Der Eintrag erscheint sofort. Bei Links wird der Titel der Seite nachgeladen, bis dahin steht die Adresse da.

### Eintrag bearbeiten

Ein Tipp auf ⋯ öffnet einen kleinen Dialog:

- **Verschieben auf** mit den sieben Tagen der Woche als Chips und ‹ › für andere Wochen. Ein Tipp verschiebt, der Eintrag landet am Ende des Tages.
- **Text ändern**, bei Notizen und beim Titel von Links.
- **Ins Kochbuch importieren**, nur bei Links. Öffnet `/neu` mit dem Link im Import-Feld.
- **Entfernen.** Ohne Rückfrage, danach erscheint kurz „Entfernt · Rückgängig“.

Drag & Drop gibt es nicht, weil es auf dem Handy fummelig ist. Die Reihenfolge innerhalb eines Tages ist die, in der eingetragen wurde.

### Einplanen am Rezept

In der Leiste des Rezepts steht für Angemeldete „Einplanen“ (Icon Kalender), neben „In mein Kochbuch“ bzw. „Bearbeiten“.

```
 „Bärlauchsuppe“ einplanen
 [Heute] [Morgen] [Fr 4.] [Sa 5.] [So 6.] [Mo 7.] [Di 8.]
 ‹ ›
```

- Ein Tipp auf einen Tag trägt das Rezept ein und schließt den Dialog. Danach steht über dem Rezept „Für Donnerstag eingeplant · Rückgängig · Zum Wochenplan“.
- ‹ › verschieben die sieben Tage um eine Woche.
- Bei mehreren Plänen steht oben die Auswahl des Plans.
- Der Button lädt wie „In mein Kochbuch“ erst im Browser über `/api/me` nach, die Rezeptseite bleibt für alle gleich gecacht.
- Gäste sehen den Button nicht, damit die Leiste ruhig bleibt.

### Startseite: „Heute“

**Entschieden:** Wer angemeldet ist und für heute etwas geplant hat, sieht auf der Startseite über dem Umschalter „Meine Rezepte“ / „Entdecken“ eine Zeile:

> Heute: Bärlauchsuppe, Salat →

Sie führt zum Wochenplan. Ist für heute nichts geplant, fehlt die Zeile ganz. Weil die Startseite für alle gleich gecacht ist, lädt der Browser die Zeile nach. „Heute“ ist dabei das Datum im Browser.

### Teilen

„Teilen“ öffnet einen Dialog:

- **Mitglieder** mit „Besitzer“ bzw. „Mitglied“, für den Besitzer mit „Entfernen“.
- **Einladungslink erstellen** und „oder per E-Mail einladen“, wie beim Kochbuch. Ein Link gilt 7 Tage, ist mehrfach nutzbar und lässt sich widerrufen. Offene Einladungen stehen darunter mit „Widerrufen“.
- Hinweis: „Wer den Link hat, sieht euren Wochenplan und kann ihn bearbeiten.“
- Ganz unten „Plan verlassen“ (für Mitglieder und für den Besitzer, wenn es weitere Mitglieder gibt) oder „Plan löschen“ (Besitzer, mit Rückfrage).

Annehmen läuft über dieselbe Seite wie beim Kochbuch: „Wochenplan von @tobi beitreten?“ Danach landet man im Plan.

### Wann ein Plan entsteht

- Ein Plan wird **mit dem ersten Eintrag** angelegt, nicht bei der Registrierung. Wer nur eine Einladung annimmt, hat danach genau einen Plan.
- Haben beide schon eigene Pläne, ist man in zwei Plänen und sieht die Auswahl. Den eigenen kann man löschen.
- Ohne Auswahl öffnet `/wochenplan` den Plan, dem man zuletzt beigetreten ist. Nach dem Annehmen einer Einladung ist das der geteilte Plan.
- Ein Plan hat keinen Namen. Er heißt „Mein Plan“ oder „Plan von @tobi“.

### Menü

Im Menü der Top-Bar steht unter „Meine Rezepte“ der Eintrag „Wochenplan“.

## 7. Datenmodell

| Tabelle                 | Felder                                                                                                                                                                                                                                                                                         |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `meal_plans`            | `id`, `owner_id`, `servings` (Personen für die Einkaufsliste), `created_at`                                                                                                                                                                                                                    |
| `meal_plan_members`     | `plan_id`, `user_id`, `role` (`owner` oder `editor`), `joined_at`                                                                                                                                                                                                                              |
| `meal_plan_entries`     | `id`, `plan_id`, `day` (Datum ohne Uhrzeit), `position`, `kind` (`recipe`, `link`, `note`), `recipe_id` (bei Löschen des Rezepts `null`), `url`, `image_url`, `title`, `created_by`, `created_at`, `deleted_at` (für „Rückgängig“), `ingredients` (bei Links: Zutaten und Portionen der Seite) |
| `meal_plan_invitations` | wie `invitations`, aber mit `plan_id` statt `cookbook_id`                                                                                                                                                                                                                                      |

- `title` ist bei Rezepten der Titel beim Eintragen. Angezeigt wird der aktuelle Titel des Rezepts, `title` ist nur der Ersatz, wenn es das Rezept nicht mehr gibt.
- Entfernte Einträge bekommen `deleted_at` und lassen sich so mit „Rückgängig“ zurückholen. Der nächtliche Job löscht sie nach einem Tag endgültig.
- Einträge werden einzeln gespeichert, nie die ganze Woche. Zwei Personen können gleichzeitig planen, ohne sich zu überschreiben.
- Alte Wochen bleiben erhalten. Die Datenmengen sind winzig.

## 8. Vorschaubilder von Links

**Entschieden:** Links zeigen ein Vorschaubild. Es wird über unseren Server geholt und **nicht gespeichert**.

- **Beim Eintragen** lädt der Server die Seite und liest Titel und Bild aus den Rezeptdaten (schema.org), den Open-Graph-Angaben (`og:title`, `og:image`) oder dem `<title>`. Gespeichert wird nur die **Adresse** des Bildes.
- **Beim Anzeigen** lädt der Browser `/api/wochenplan/bild?u={adresse}&s={signatur}`. Der Server holt das Bild, verkleinert es auf 160 × 160 Pixel (WebP) und schickt es weiter.
- **Signatur:** ein HMAC der Adresse mit dem App-Secret. Nur Bilder, die wir selbst beim Eintragen gefunden haben, werden geholt. Sonst wäre die Route ein offener Proxy.
- **Zwischenspeicher:** Die Antwort darf das CDN von Vercel eine Woche lang halten (`s-maxage`). Datenbank und Blob bekommen das Bild nie, es zählt nicht gegen den Speicher einer Person.
- **Fehler:** Lässt sich das Bild nicht holen, antwortet die Route mit 404 und kurzer Cachezeit, und der Eintrag zeigt die neutrale Fläche wie ein Rezept ohne Foto.
- **Warum nicht direkt aus dem Browser:** Die Content-Security-Policy erlaubt nur Bilder von uns und aus Vercel Blob, die Datenschutzerklärung verspricht, dass alle Bilder von unserem Server kommen, und viele Seiten sperren eingebettete Bilder. Über den Server sieht die fremde Seite nur uns, nie die Mitglieder des Plans.
- **Urheberrecht:** Ein kleines Vorschaubild, das nur die Mitglieder eines privaten Plans sehen, ist keine öffentliche Wiedergabe. Es wird nicht dauerhaft gespeichert.

## 9. Einkaufsliste mit Bring!

**Entschieden:** Aus den Gerichten einer Woche entsteht eine Einkaufsliste, die man mit einem Klick an Bring! schickt. Bring! hat keine Schnittstelle, um Artikel direkt zu schicken. Es lädt eine Adresse und liest dort ein Rezept nach schema.org, wie bei unserem Bring!-Knopf am Rezept. Die Einkaufsliste ist deshalb eine Seite, die für Bring! wie ein Rezept aussieht: „Einkaufsliste KW 49“ mit allen Zutaten der Woche.

```
 Einkaufsliste                               ×
 Mi 2. – So 6. Dez

 Für  [−] 2 [+]  Personen

 [✓] Linsencurry                  12 Zutaten
 [✓] Pasta alla Norma              9 Zutaten
 [ ] Bärlauchsuppe                 7 Zutaten
     Reste                      keine Zutaten
     Pizza bei Luigi            keine Zutaten

 [An Bring! senden]     Liste ansehen
```

- **Knopf:** „Einkaufsliste“ im Kopf des Wochenplans, sobald die Woche ab heute etwas enthält. In vergangenen Wochen fehlt er.
- **Zeitraum:** in der aktuellen Woche von heute bis Sonntag, in künftigen Wochen Montag bis Sonntag.
- **Personen:** eine Zahl pro Plan, Standard 2, für alle Mitglieder gleich. Sie wird beim Ändern gespeichert.
- **Gerichte:** alle Einträge im Zeitraum mit Häkchen, um etwas abzuwählen, das man schon im Haus hat. Einträge ohne Zutaten (Notizen, Links ohne Rezeptdaten, nicht mehr verfügbare Rezepte) stehen grau darunter.
- **An Bring! senden:** öffnet Bring!s Import, dort kann man einzelne Artikel noch abwählen. **Liste ansehen:** dieselbe Liste als Seite, für alle ohne Bring!.

**Zutaten:**

- **Rezepte** liefern ihre Zutaten aus der Datenbank, Zwischenüberschriften fallen weg.
- **Links:** Beim Eintragen lesen wir neben Titel und Bild auch Zutaten und Portionen aus den Rezeptdaten der Seite und speichern sie als Text am Eintrag. Bring! soll beim Abruf nicht auf fremde Seiten warten. Links, die vor dieser Funktion eingetragen wurden, werden beim ersten Öffnen der Einkaufsliste einmal nachgeladen.
- **Umrechnen:** Rezepte in Portionen oder Personen werden auf die Personenzahl umgerechnet. Kuchen, Bleche, Brote und Links ohne lesbare Portionen kommen in der Originalmenge.
- **Zusammenzählen:** Gleiche Zutaten werden addiert, wenn Name und Einheit gleich sind (Groß- und Kleinschreibung egal). g und kg sowie ml und l werden ineinander umgerechnet. Zutaten ohne Menge („Salz“) stehen einmal drin und fallen weg, wenn es dieselbe Zutat mit Menge gibt. Einzahl und Mehrzahl zählen als dieselbe Zutat („Zwiebel“, „Zwiebeln“), kurze Wörter wie „Ei“ und „Eis“ nicht. Sonst verschieden geschriebene Zutaten („Zwiebel“, „rote Zwiebel“) bleiben getrennt.

**Die Seite für Bring!:**

- Adresse `/einkaufsliste?plan=…&von=…&bis=…&personen=…&ohne=…&gueltig=…&s=…`, signiert mit einem HMAC des App-Secrets. Die Parameter bestimmen den Inhalt, gespeichert wird nichts. Der Link gilt 7 Tage.
- Ohne Login abrufbar, weil Bring!s Server sie lädt. Nicht gecacht, `noindex`, nicht getrackt, nirgends verlinkt. Sie enthält Titel der Gerichte, Zutaten und Mengen, aber keine Namen von Mitgliedern.
- Ausgezeichnet als schema.org-Rezept wie unsere Rezeptseiten: Name „Einkaufsliste KW 49“, das Bild des ersten Gerichts, `recipeYield` mit der Personenzahl und eine `recipeIngredient` pro Zeile.
- „An Bring! senden“ führt über `/wochenplan/einkaufsliste?…`. Die Route prüft die Mitgliedschaft, signiert und leitet zu Bring!s Import weiter. Der Link entsteht also erst beim Klick und zeigt den aktuellen Stand.
- Abgelaufen oder falsch signiert: „Dieser Link zur Einkaufsliste ist abgelaufen.“

## 10. Edge Cases

| Fall                                                        | Verhalten                                                                                                                                             |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rezept umbenannt                                            | Der aktuelle Titel erscheint.                                                                                                                         |
| Rezept gelöscht, ausgeblendet oder im Papierkorb            | Der gemerkte Titel erscheint grau mit „nicht mehr verfügbar“, ohne Link. Wird es wiederhergestellt, ist es wieder normal da.                          |
| Rezept verschoben                                           | Der Eintrag verweist weiter darauf, die ID bleibt.                                                                                                    |
| Mitglied verlässt den Plan oder wird entfernt               | Die Einträge der Person bleiben.                                                                                                                      |
| Konto gelöscht                                              | Pläne, in denen die Person allein ist, werden gelöscht. Sonst geht die Besitzerrolle an das am längsten beteiligte Mitglied.                          |
| Zwei Personen planen gleichzeitig                           | Kein Konflikt, jeder Eintrag wird einzeln gespeichert. Kommt der Tab wieder in den Vordergrund, lädt der Plan neu.                                    |
| Einladungslink weitergeleitet                               | Er funktioniert wie beim Kochbuch. Der Dialog sagt deshalb deutlich, dass jeder mit dem Link den Plan sieht.                                          |
| Einladung abgelaufen, widerrufen oder Plan gelöscht         | „Diese Einladung ist abgelaufen oder wurde widerrufen. Bitte um einen neuen Link.“                                                                    |
| Schon Mitglied und Einladung geöffnet                       | Man landet direkt im Plan.                                                                                                                            |
| Seite des Links lädt nicht                                  | Titel ist die Domain, kein Bild. Den Titel kann man ändern.                                                                                           |
| Link auf eine interne Adresse (`localhost`, private IP)     | Wird nicht abgerufen, der Eintrag bekommt nur die Domain als Titel.                                                                                   |
| Zeitzone                                                    | Gespeichert wird ein reines Datum. „Heute“ und die aktuelle Woche rechnet der Server in Europe/Berlin, der Browser markiert den eigenen heutigen Tag. |
| Link zur Einkaufsliste weitergegeben                        | Wer ihn hat, sieht 7 Tage lang Gerichte und Zutaten des Zeitraums, mehr nicht.                                                                        |
| Plan ändert sich nach dem Senden                            | Bring! hat die Artikel schon. Ein neuer Klick auf „An Bring! senden“ schickt den neuen Stand.                                                         |
| Gleiche Zutat in Einheiten, die sich nicht umrechnen lassen | Zwei Zeilen, z. B. „1 Bund Petersilie“ und „2 EL Petersilie“.                                                                                         |
| Missbrauch                                                  | Höchstens 300 neue Einträge und 60 abgerufene Links pro Person und Stunde. Texte höchstens 200 Zeichen.                                               |

## 11. Datenschutz und Recht

- **Datenschutzerklärung:** neuer Abschnitt „Wochenplan“: Einträge sind privat und nur für die Mitglieder sichtbar. Links und ihre Vorschaubilder ruft unser Server ab, nicht der Browser. Die Bilder werden nur kurz zwischengespeichert. Wer die Einkaufsliste an Bring! schickt, gibt Bring! die Gerichte und Zutaten des Zeitraums, aber keine Namen.
- **Nutzungsbedingungen:** Einträge im Wochenplan sind nicht öffentlich und stehen nicht unter CC BY-SA.
- **Datenexport** unter „Konto“ enthält die Pläne mit allen Einträgen.
- **Konto löschen:** siehe Edge Cases.

## 12. Bewusst nicht enthalten

Portionen pro Eintrag, eine eigene Bring!-Liste pro Woche (nur über die inoffizielle Schnittstelle mit dem Bring!-Passwort), „Letzte Woche wiederholen“, wiederkehrende Einträge, Drag & Drop, Erinnerungen, Mahlzeiten-Slots, ein Bereich „ohne Tag“, Live-Synchronisation und ein Nur-Lesen-Link.
