# NEXO

NEXO es una PWA academica estatica conectada a Firebase Auth y Firestore.

## Hosting en Vercel

La app no necesita build. En Vercel usa:

- Framework Preset: Other
- Root Directory: `.`
- Build Command: vacio
- Output Directory: `.`
- Install Command: vacio, si Vercel lo permite

`vercel.json` mantiene el fallback a `index.html` para rutas internas y evita cache agresivo en `sw.js`.

## Firebase

El backend sigue siendo el proyecto Firebase `nexo-clases`.

Antes de usar el dominio final de Vercel con Google Sign-In, agrega ese dominio en:

- Firebase Console -> Authentication -> Settings -> Authorized domains

Si se usa redirect con `authDomain` `nexo-clases.firebaseapp.com`, la URI OAuth esperada sigue siendo:

```text
https://nexo-clases.firebaseapp.com/__/auth/handler
```

No se debe desplegar nada en JSCharts desde este repo.
