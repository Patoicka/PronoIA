# Frontend Kronos

React, TypeScript y Vite. Ejecuta `npm ci`, `npm run dev`, `npm run build` y
`npm run lint` desde esta carpeta.

`VITE_API_URL` configura el backend; su valor local por defecto es
`http://127.0.0.1:8002`. Copia `.env.example` a `.env.local` para cambiarlo.
La URL y el manejo JSON están en `src/lib/api.ts`; `src/lib/matchesApi.ts`
centraliza la consulta y adaptación de partidos.

Los tipos de partido y respuesta del backend viven en `src/types/match.ts`;
`src/lib/mapApiMatch.ts` adapta esa respuesta a la interfaz. El catálogo y los
IDs de ligas viven en `src/data/leagues.ts`. `src/data/mockData.ts` se usa solo
en tablas y fichas de equipo de demostración; esas vistas deben conectarse a
datos reales antes de presentarlas como clasificaciones actuales.
