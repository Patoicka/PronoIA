# Plan de trabajo — Kronos (PronoIA)

Documento para retomar en el IDE. Vive en la **raíz del monorepo** (no dentro de `Pronosticos-front/` ni `Pronosticos-back/`).

**Rama principal:** `main`  
**Marca de producto:** Kronos (ProPredict = nombre legacy en tracking viejo)  
**Preferencias UI:** profesional, limpio, colores llamativos sin saturar, sin huecos muertos ni componentes que estorben (*Nightboard* denso).

## Prioridades vigentes — 2026-12-12

El bloque de octubre más abajo conserva el contexto de diseño, pero ya no representa
el estado actual de la rama. El rediseño claro/oscuro está en los commits de
`feat/rediseno-claro`; aún no está fusionado a `main`. La operación necesaria para
mostrar los primeros resultados reales se detalla en `PLAN-RESULTADOS.md`.

| Orden | Trabajo | Criterio para cerrarlo |
|---|---|---|
| 1 | Medición prospectiva | Publicar antes del inicio, liquidar y ejecutar `prospective_report.py` regularmente. Revisar `overdue`, `late`, `invalid`, log loss, Brier y calibración por versión y liga. |
| 2 | Frescura y calidad de datos | Confirmar partidos terminados recientes en `team_state_current.json`, alias pendientes y fecha del último histórico/modelo. Reconstruir y reevaluar el modelo con la siguiente fuente histórica completa. |
| 3 | Operación fiable | Programar prefetch, sincronización y actualización de equipos con logs y alertas. Distinguir fallos del proveedor de ligas sin partidos. Verificar copia/restauración de PostgreSQL y migraciones antes de desplegar. |
| 4 | Producto honesto | Separar cuotas y modelo, mostrar origen/versión del pronóstico y retirar o etiquetar los datos demo de tablas y estadísticas. No publicar mercados nuevos sin evidencia prospectiva. |
| 5 | Calidad de entrega | Resolver errores de lint, añadir CI para pruebas de backend y build/lint del frontend, documentar arranque de producción y proteger endpoints de diagnóstico. |

La decisión de ampliar mercados o calibrar probabilidades requiere datos posteriores
al entrenamiento; el backtest histórico por sí solo no la cierra.

### Rediseño claro/oscuro — rama `feat/rediseno-claro`

Fases 1–5 implementadas en la rama: tokens por tema y alternado, Predicciones,
modal del partido, resto de páginas y limpieza de alias. Los detalles de diseño
ya aplicados están en los commits y en `Pronosticos-front/CHANGELOG.md`. Pendiente:
revisión de la rama y fusión a `main`; el logo vectorial sigue como mejora futura.

### Mantenimiento de código — avance local

- [x] Separar contratos, catálogos y cliente API del frontend.
- [x] Retirar datos demo y dependencias sin consumidores; etiquetar vistas demo restantes.
- [x] Resolver lint y mantener build del frontend en verde.
- [x] Separar motor de predicción y composición de partidos de las rutas FastAPI.
- [x] Alinear el controlador PostgreSQL y fijar dependencias directas del backend.
- [ ] Conectar tablas de posiciones y fichas de equipo a datos reales o retirarlas.
- [x] Introducir migraciones de esquema y eliminar `create_all` del arranque; respaldo local verificado antes de migrar.
- [x] Automatizar pruebas de backend, build y lint del frontend en CI.
- [ ] Validar el flujo completo con PostgreSQL y proveedor simulado en un entorno de pruebas.

---

## Dónde estamos (en `main`)

### Ya mergeado

| Qué | PR | Notas |
|-----|-----|--------|
| Tokens / tipografía / spacing Nightboard | [#2](https://github.com/Patoicka/PronoIA/pull/2) | `index.css`, Layout, Navbar |
| Dashboard Kronos compacto | [#4](https://github.com/Patoicka/PronoIA/pull/4) | Home marca + CTA; sin KPI theater |
| Secrets + CORS desde env | [#1](https://github.com/Patoicka/PronoIA/pull/1) | `DATABASE_URL`, `SECRET_KEY`, `CORS_ORIGINS`, `.env.example` |
| Caché fixtures football-data | [#3](https://github.com/Patoicka/PronoIA/pull/3) | TTL memoria, 1 call/miss, tope `days_ahead` 45, headers HIT/MISS |

### Arranque local (back)

1. `cp Pronosticos-back/.env.example Pronosticos-back/.env` y rellenar.
2. `cd Pronosticos-back && docker compose up -d db`
3. API con vars de entorno cargadas (sin `.env` falla a propósito).

---

## Plan de octubre (referencia histórica)

Fuente de verdad detallada: plan de PRs del proyecto Cursor (espejo abajo). Resumen accionable:

### Ahora — siguientes

| # | Carril | Trabajo | Notas |
|---|--------|---------|--------|
| **A** | Back | **Odds API:** una región + health de cuota | No quemar créditos `markets × regions` |
| **B** | UI | **Predictions + MatchCard densos** | Sin card-madre; filas compactas; tabs sobrios |
| **C** | UI | **MatchModal jerarquizado** | 1X2 + pick primero; tabs Goles/Más/Análisis; sin emojis |
| **D** | Full | **DeepSeek lazy + caché por `match_id`** | No en `/matches/live`; 1ª carga al abrir análisis; **reabrir = cache hit, no regenerar** |
| **E** | UI | **Secundarias honestas** | Leagues disclaimer/empty; Stats stub/oculto; Profile/Login tokens |
| **F** | Docs | Tracking + README Kronos + runbook ML | Tras cerrar bloque Ahora |

**Paralelo útil:** A (Odds) ∥ B (Predictions).  
**Coordinar:** C (Modal) + D (DeepSeek) — el modal deja zona Análisis; DeepSeek la alimenta lazy+caché.

### Luego

- Cliente API único en front + limpiar Redux/axios muertos  
- Separar mercados **modelo vs bookmaker** (API + badges UI)  
- Atmósfera / motion / mobile polish  
- Routers FastAPI fuera de `main.py`  
- Standings reales → Leagues  
- Métricas ML (Brier/log-loss) + metadata de modelos  

### Futuro

- Compose `api`+`db`, puerto único  
- Persistencia predicciones del día + Stats reales  
- Picks de usuario (auth con valor; browse público)  
- Prefetch cron + rate-limit  
- CI smoke + tipos OpenAPI  

---

## Preferencias / invariantes

1. **DeepSeek:** lazy (solo al abrir modal/análisis) + **caché por `match_id`** (no regenerar al reabrir). Fallback rule-based.  
2. **Dashboard:** ya hecho en `main` — no reabrir como epic; solo bugs.  
3. **Diseño:** densidad profesional; cards solo si hay interacción; Kronos hero-level en home (ya); ámbar puntual.  
4. **No mezclar** en un mismo PR: secrets/caché back con rediseño UI (salvo conflicto de merge).  

---

## Links útiles

| Recurso | URL / ruta |
|---------|------------|
| Repo | https://github.com/Patoicka/PronoIA |
| PR #1 secrets | https://github.com/Patoicka/PronoIA/pull/1 |
| PR #2 tokens UI | https://github.com/Patoicka/PronoIA/pull/2 |
| PR #3 caché fixtures | https://github.com/Patoicka/PronoIA/pull/3 |
| PR #4 Dashboard | https://github.com/Patoicka/PronoIA/pull/4 |
| Front | `Pronosticos-front/` |
| Back | `Pronosticos-back/` |

Detalle de diseño y auditoría (Cursor Agent Store, si está montado):  
`docs/diseno-front.md`, `docs/audit-seguimiento.md`, `docs/plan-prs.md` — y espejo `docs/plan-trabajo.md`.

---

## Checklist “siguiente sesión IDE”

- [ ] `git checkout main && git pull`
- [ ] Confirmar `.env` back (post-#1)
- [ ] Elegir: **Odds (#A)** o **Predictions densas (#B)** (paralelo OK)
- [ ] Si tocas modal: dejar hook listo para DeepSeek lazy+caché (#D)
- [ ] Actualizar este archivo al cerrar cada PR

*Última actualización: 2026-10-22 — post-merge #1 y #3.*
