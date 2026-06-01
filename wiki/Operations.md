# Operations

## Umgebung wiederherstellen

```powershell
conda env create -f environment.yml
conda activate weatherballoon
npm ci
```

## Lokal entwickeln

```powershell
npm run dev
```

## Build pruefen

```powershell
npm run build
```

## GitHub Pages

1. Repository zu GitHub pushen.
2. Unter `Settings -> Pages` die Quelle `GitHub Actions` auswaehlen.
3. Auf `main` pushen oder den Workflow manuell starten.

Der Workflow `.github/workflows/pages.yml` baut die App und deployed `dist/`.
