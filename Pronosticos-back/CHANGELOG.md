# Changelog - Pronosticos Backend

Todas las mejoras notables de la Inteligencia Artificial y la API se documentarán en este archivo.

## [Sin publicar] - Plan operativo de Resultados
- `/api/predictions/results` y `/api/predictions/stats` cuentan solo la sugerencia principal
  de cada partido (cuota capturada antes del inicio), en `prediction_stats.primary_pick`.
  Los partidos sin sugerencia no entran. Cada fila trae `status` (`won`/`lost`/`pending`)
  y `pick`; ya no se devuelven los mercados completos.
- `RESULTS_SINCE=AAAA-MM-DD` (opcional) deja fuera de Resultados e Inicio lo anterior a esa
  fecha sin borrar datos, para empezar de cero tras reentrenar.
- Migración `0008_drop_unused_schema`: retira las tablas sin uso (`managers`, `players`,
  `referees`, `player_match_stats`, `predictions`), 17 columnas de `matches` que el ETL no
  escribe, `teams.city/stadium_name/altitude/market_value` y `users.apellidos/telefono/
  fecha_nacimiento`. `is_active` se conserva. Probada de ida y vuelta en una base temporal;
  respaldo previo en `data/backups/pronosticos_before_0008_2026-12-14.dump`.
- Registro y perfil solo manejan nombre y correo; `PUT /api/auth/me` rechaza un nombre vacío.
  Las Políticas pasan a la versión `2026-12-14` (sección de datos actualizada).
- Retirado `GET /api/matches` (histórico del ETL), que el front no usaba. `etl.py` solo carga
  id y nombre de los equipos.
- Base local: borrados los 10 usuarios de prueba; queda solo la cuenta más reciente.
- Nuevo `GET /api/matches/{id}/analysis/stored` (con sesión): devuelve el análisis de IA ya
  guardado o `null`. Solo lee la base de datos; nunca llama a DeepSeek ni cuenta para los
  límites. Generar sigue siendo exclusivo de `/analysis`, una vez por partido.
- Mercado Under 3.5 entrenado y publicado con versión y hora propias; el
  backtest temporal registra log loss 0,620 frente a 0,627 de referencia.
- Sugerencias por 1X2, goles y doble oportunidad con cuota mínima 1,30,
  categorías de valor/confianza y capturas de cuota inmutables antes del inicio.
- Migraciones aditivas 0005–0007; respaldo PostgreSQL local verificado antes de
  aplicarlas. Captura prospectiva de 25 listas iniciales y 7 alternativas.
- Liquidados 29 pronósticos locales con marcadores `FINISHED` del proveedor y
  comprobada la repetición sin nuevas liquidaciones. Actualizado el estado de
  equipos con 705 partidos; último resultado del 14 de diciembre de 2026.
- Añadido `period=all` a estadísticas para mostrar la efectividad histórica y
  excluidas publicaciones tardías de la API de resultados y estadísticas.
- Añadido `run_results_cycle.py` para registrar en un JSON fechado la
  sincronización, actualización de equipos e informe prospectivo, con error
  de proceso si falla algún paso.
- Documentado en `PLAN-RESULTADOS.md` el recorrido de publicación prepartido, sincronización de
  marcadores `FINISHED`, verificación de los endpoints y criterios para el primer resultado real.
- Identificada la programación y observación de `prefetch_predictions.py`, `sync_results.py`,
  `prospective_report.py` y `refresh_team_state.py` como trabajo operativo pendiente; este
  cambio de documentación no activa ni ejecuta esos procesos.

## [Sin publicar] - Organización para mantenimiento
- Separado el motor de inferencia (`prediction_engine.py`) y el flujo de fixtures/publicación (`live_matches_service.py`) de las rutas FastAPI.
- Aislado el cliente DeepSeek pendiente de integración bajo demanda.
- Retirados perfiles de selecciones y mercados simulados sin consumidores, además del endpoint de goleadores estimados.
- Dependencias directas fijadas a versiones verificadas localmente; PostgreSQL usa `psycopg` compatible con el entorno actual.
- Migraciones Alembic para el esquema inicial y `kickoff_at`; API y trabajos dejan de crear tablas al iniciar.

## [Sin publicar] - Evaluación y pronósticos prepartido
- Informe prospectivo con log loss, Brier, acierto y calibración por versión y liga; excluye publicaciones tardías e inválidas.
- Prefetch falla si faltan artefactos o fixtures; los errores de fixtures ya no se almacenan como una liga vacía.
- Sincronización marca error operativo si alguna competición no pudo consultarse.
- Comprobación de frescura usando la fecha del último resultado del estado, separada de la fecha de ejecución.
- Contrato compartido de variables entre histórico e inferencia; sin asociación aproximada de clubes.
- Backtest cronológico con reserva final, log loss, Brier, calibración diagnóstica y referencia por frecuencia.
- Manifiesto de procedencia y controles básicos de calidad del histórico.
- Pronósticos publicados una sola vez antes del inicio, con versión de modelo y resultado final separado.
- Procesos de publicación anticipada, sincronización de resultados y reconstrucción de Elo/rachas.
- Probabilidades del modelo separadas de las cuotas; córners, tarjetas y otras proyecciones sin validar fuera de la respuesta pública.
- Importador CC0 de OpenFootball y backtest inicial de 24 508 partidos; 1X2 usa el modelo sencillo seleccionado en ventanas previas, más de 2.5 goles usa XGBoost, ambos anotan queda sin publicar.

## [V3.3] - Caché de fixtures football-data
### Agregado (Added)
- **Caché en memoria** de fixtures keyed por `(league_id, days_ahead)` con TTL 5–15 min (`FIXTURES_CACHE_TTL`, default 600s).
- **Headers** en `/api/matches/live`: `X-Fixtures-Cache` (HIT/MISS), `X-Fixtures-Cache-TTL`, `X-Fixtures-Days-Ahead`, `X-Fixtures-Upstream-Calls`.
- **`/api/health`**: bloque `fixtures_cache` (hits/misses/entries/last_fetch).

### Cambiado (Changed)
- **Una sola llamada** a football-data por miss (filtro de status en cliente) en lugar de 4 requests por status.
- **`days_ahead`**: default 35, tope `MAX_DAYS_AHEAD=45` (ignora ventanas tipo 90 del cliente).

## [V3.2] - Secrets y CORS desde entorno
### Cambiado (Changed)
- **DATABASE_URL**: ya no hay password de Postgres hardcodeada en `database.py`; se lee de `.env`.
- **SECRET_KEY**: obligatorio vía entorno (sin default de producción en `auth.py`).
- **CORS**: `CORS_ORIGINS` (lista separada por comas); default local Vite, sin `*`.
- **docker-compose**: credenciales desde variables / `.env`.
- **Registro / cambio de contraseña**: mínimo 8 caracteres.

### Agregado (Added)
- **`.env.example`**: plantilla sin secretos reales.
- **DB dump docs**: aviso explícito de no commitear passwords ni `.env`.


## [V3.1] - Diagnóstico de API-Football y temporada actual
### Agregado (Added)
- **Endpoint de salud**: Se agregó `/api/health` para confirmar qué `main.py`, carpeta de trabajo y rutas está ejecutando realmente FastAPI.
- **Endpoint de diagnóstico**: Se agregó `/api/debug/matches-live` y el alias `/api/matches/live/debug` para revisar la temporada calculada, URLs usadas contra API-Football y muestra cruda de fixtures.
- **Headers de depuración**: `/api/matches/live` ahora expone headers `X-Matches-Live-*` con temporada, fuente de datos, cantidad cruda y cantidad devuelta.
- **Logs de backend**: Se añadieron logs de arranque y de consulta para detectar procesos viejos, rutas incorrectas o respuestas inesperadas de API-Football.

### Cambiado (Changed)
- **Temporada actual forzada**: `/api/matches/live` calcula la temporada europea actual automáticamente (`25/26` -> `season=2025`) y no usa PostgreSQL ni CSV.
- **Backend limpio en puerto 8001**: Se detectaron varias instancias viejas de uvicorn en `8000`; para aislar el problema se levantó la API actualizada en `http://127.0.0.1:8001`.
- **Fallback de mercados**: Si no existen modelos `.pkl`, el endpoint live devuelve mercados neutros para que la UI pueda mostrar partidos sin romper.

### Diagnóstico
- **Causa de partidos desactualizados**: El puerto `8000` seguía atendido por procesos viejos de uvicorn que devolvían fixtures de mayo de 2024.
- **Limitación externa**: API-Football respondió que el plan gratis no tiene acceso a `season=2025`: `Free plans do not have access to this season, try from 2022 to 2024.`
- **Conclusión**: Para mostrar datos reales de la temporada `25/26` se necesita un plan/API con acceso a `season=2025`, o usar temporalmente una temporada permitida (`2022` a `2024`) sabiendo que no es actual.

## [V3.0] - Arquitectura Multi-Mercado & Nivel Profesional
### Agregado (Added)
- **Motor Elo Rating**: Implementación de algoritmo dinámico en `feature_engineering.py` para medir la fuerza real de los equipos.
- **Factor de Fatiga**: Cálculo de días de descanso entre partidos.
- **Entrenamiento Paralelo**: Creación de 6 "Cerebros" XGBoost independientes para abarcar el panel completo de apuestas.
- **API Buffet**: El endpoint `/api/predict/{match_id}` en `main.py` ahora carga los 6 modelos simultáneamente y devuelve el porcentaje exacto para Goles, Ambos Anotan y Doble Oportunidad.

## [V2.0] - Modelo Experto
### Agregado (Added)
- Extracción masiva de CSVs (25,000 partidos) de las 5 grandes ligas.
- Feature engineering enfocado en Rachas (últimos 5 partidos) y Paternidad (H2H Win Rate).
