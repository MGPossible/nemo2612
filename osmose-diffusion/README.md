# MG Possible Lab · Osmose und Diffusion

Interaktive Lernsimulation zu Osmose und Diffusion mit zwei Kammern, bewegten Teilchen, Messwerten und Diagrammen.

## So veröffentlichst du die Simulation (ohne Vorkenntnisse)

Du brauchst nur einen kostenlosen GitHub-Account und einen Browser. Es werden keine Programme installiert und keine Befehle eingegeben.

1. **Repository anlegen:** Auf github.com „New repository“ klicken, einen beliebigen Namen wählen, **Public** auswählen, „Create repository“ klicken.
2. **Dateien hochladen:** Im neuen Repository „Add file → Upload files“ wählen. Alle Dateien und Ordner aus dem entpackten ZIP in das Fenster ziehen (die Ordner `src` und `public` gehören dazu). Dann „Commit changes“ klicken.
3. **Workflow-Datei anlegen (wichtig):** „Add file → Create new file“ wählen. Als Dateinamen genau `.github/workflows/deploy.yml` eintippen (die Schrägstriche erzeugen die Ordner). Den Inhalt der Datei `deploy-workflow-zum-kopieren.txt` einfügen und „Commit changes“ klicken. Ordner, die mit einem Punkt beginnen, werden beim Hochladen oft nicht mitgenommen – deshalb dieser Schritt. Ist die Datei schon vorhanden, ist alles in Ordnung.
4. **GitHub Pages einschalten:** „Settings → Pages → Build and deployment → Source“ auf **GitHub Actions** stellen.
5. **Warten:** Den Reiter **Actions** öffnen. Sobald der Lauf einen grünen Haken zeigt (ca. 1 bis 3 Minuten), ist die Seite online. Falls der Lauf nicht startet: „Actions → Deploy → Run workflow“ klicken.

Die Adresse lautet `https://BENUTZERNAME.github.io/REPOSITORYNAME/` und steht auch unter „Settings → Pages“.

## Fehlerhilfe

| Meldung / Beobachtung | Ursache | Lösung |
|---|---|---|
| Seite zeigt 404 | Pages-Quelle nicht auf „GitHub Actions“ gestellt | „Settings → Pages → Source“ auf **GitHub Actions** stellen, danach „Actions → Deploy → Run workflow“ |
| Workflow startet nicht | `deploy.yml` liegt nicht exakt unter `.github/workflows/`, oder der Branch heißt anders als `main`/`master` | Datei neu anlegen (Schritt 3), Schreibweise prüfen |
| Roter Haken beim Schritt „Build“ | Fehler im Programmcode | Lauf öffnen, Fehlermeldung kopieren und an die KI zurückgeben |
| Gelbe Warnung bei „Typprüfung“ oder „Tests“ | Kleiner Fehler, der die Veröffentlichung nicht verhindert | Seite wird trotzdem veröffentlicht; Hinweis an die KI weitergeben |
| „Resource not accessible by integration“ oder 403 | Pages-Quelle nicht umgestellt, oder das Repository ist privat | „Public“ wählen (oder passenden GitHub-Plan prüfen) und Schritt 4 ausführen |
| Leere weiße Seite | Alte Version im Browser-Zwischenspeicher | Strg + F5 drücken oder eine Minute warten |

## Bedienung

Wähle oben **Osmose** oder **Diffusion**. Der Button **Start/Pause** steuert die Animation; **Zurücksetzen** bringt den Ausgangszustand zurück und pausiert, **Standardwerte** stellt alle Regler zurück. Die Auswahl **Animationsgeschwindigkeit** ändert nur die Simulationszeit pro Echtzeit, nicht den Rechen-Schritt.

Jeder Parameter hat einen Regler und ein synchronisiertes Zahlenfeld. Komma und Punkt werden als Dezimaltrennzeichen akzeptiert. Eine Parameteränderung setzt das Experiment zurück; bei laufender Osmose beginnt es mit den neuen Werten weiter, bei Diffusion mit derselben Zufallsfolge. Messwerte stehen immer als Text mit Einheit neben den Balken und Diagrammen. Die Aufklappbereiche enthalten Variablen, Gleichungen, Modellgrenzen und drei Experimente.

## Technik

TypeScript, React, Vite und Canvas 2D. Läuft vollständig im Browser, ohne Server, CDN, Tracking oder Cookies. Berechnung (`src/simulation/`) und Darstellung (`src/ui/`) sind getrennt.

## Projektstruktur

```
index.html            Einstiegsseite
src/main.tsx, App.tsx Start und Oberfläche
src/simulation/       Rechenkern (reines TypeScript) mit Tests
src/ui/               Bedienelemente, Zeichenfunktionen, Logo
src/styles.css        Design (MG Possible Lab)
.github/workflows/    Automatische Veröffentlichung (deploy.yml)
```

## Wissenschaftliche Grundlagen

**Osmose:** Für ideale, verdünnte Lösungen gilt van-’t-Hoff `Π = i·c·R·T` mit `i = 1`. Die Stoffmengen in den Kammern bleiben konstant, das Gesamtvolumen ebenfalls. Der didaktisch gewählte Transportkoeffizient `k` bestimmt `q = k·(ΠL − ΠR)`; positives `q` bedeutet Wasserfluss von rechts nach links. RK4 rechnet mit festem `Δt = 0,002 s`. Das Modell ist kein Zell- oder Lysismodell.

**Diffusion:** Die Farbstoffteilchen folgen der zweidimensionalen Euler–Maruyama-Brownsche-Bewegung `Δx = √(2·D·Δt)·N(0,1)` mit festem `Δt = 0,005 s` und festem Seed. Äußere Wände reflektieren; die Membran ist für den Farbstoff permeabel. Im unbeschränkten 2D-Raum gilt `⟨r²⟩ = 4·D·t`. Die Zuordnung `1 Punkt ≙ 1 mmol/L` ist eine didaktische Vereinfachung bei gleich großen Kammern. Einzelne Zählwerte schwanken zufällig.

## Für Interessierte: lokale Entwicklung

Voraussetzung: Node.js 20 oder neuer.

```
npm install
npm run dev        # Entwicklungsserver
npm test           # Tests der Berechnungslogik
npm run build      # Produktionsbuild in dist/
```
