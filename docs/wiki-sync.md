# Wiki Sync

Die Dateien unter `wiki/` sind absichtlich im Hauptrepository versioniert. Dadurch sind sie wiederherstellbar, reviewbar und koennen bei Bedarf in ein GitHub Wiki kopiert oder automatisiert synchronisiert werden.

Manueller Sync in ein bestehendes GitHub Wiki:

```powershell
git clone https://github.com/<owner>/<repo>.wiki.git ../WeatherBalloon.wiki
Copy-Item wiki\*.md ..\WeatherBalloon.wiki\ -Force
Set-Location ..\WeatherBalloon.wiki
git add .
git commit -m "Update weather balloon wiki"
git push
```

Ein automatischer Sync sollte erst aktiviert werden, wenn das Zielrepository feststeht und klar ist, ob das GitHub Wiki genutzt werden soll oder ob `wiki/` als versionierte Projektdoku ausreicht.

