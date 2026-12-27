# Planer 2027

Osobni digitalni planer kao PWA na hrvatskom. Radi offline, a podaci ostaju u
pregledniku (IndexedDB).

React, TypeScript, Vite, Tailwind CSS i Dexie.

```
npm install
npm run dev      # razvoj
npm test         # jedinični testovi
npm run build    # provjera tipova i produkcijska verzija
npm run e2e      # Playwright, nakon npm run build
```

Ponašanje se provjerava u WebKitu na uspravnom iPadu, oznaka `@oba` dodaje
Chromium, a `@sve` i ostale veličine. Tijekom rada je dovoljno
`npx playwright test e2e/<datoteka> --project=webkit-ipad-portrait`.

Prijelaz sa starije verzije provjerava `e2e/update.spec.ts` ako je zadana mapa s
njezinim izgrađenim datotekama: `PREVIOUS_DIST=<mapa> npm run e2e`.

Push na `main` pokreće testove i objavu na GitHub Pages.
