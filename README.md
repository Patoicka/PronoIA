# Kronos (PronoIA)

Aplicación de pronósticos de fútbol. `Pronosticos-front/` contiene React y Vite;
`Pronosticos-back/` contiene FastAPI, PostgreSQL y el pipeline de datos/modelos.

## Estructura

| Ruta | Responsabilidad |
|---|---|
| `Pronosticos-front/src/types/` | Contratos de datos de la interfaz y la API. |
| `Pronosticos-front/src/lib/api.ts` | URL base y lectura JSON del backend. |
| `Pronosticos-front/src/lib/matchesApi.ts` | Consulta y conversión de partidos para las vistas. |
| `Pronosticos-front/src/data/` | Catálogo de ligas y datos de demostración identificados como tales. |
| `Pronosticos-back/main.py` | Aplicación FastAPI y rutas. |
| `Pronosticos-back/live_matches_service.py` | Consulta de fixtures, publicación de pronósticos y cuotas opcionales. |
| `Pronosticos-back/prediction_engine.py` | Artefactos del modelo, estado de equipos e inferencia. |
| `Pronosticos-back/migrations/` | Revisiones del esquema con Alembic. |
| `Pronosticos-back/deepseek_client.py` | Cliente narrativo reservado para análisis bajo demanda; todavía no está conectado a una ruta. |
| `Pronosticos-back/*_predictions.py`, `sync_results.py`, `refresh_team_state.py` | Trabajos de publicación y actualización. |

## Arranque local

1. Copia `Pronosticos-back/.env.example` a `Pronosticos-back/.env` y configura
   PostgreSQL y `SECRET_KEY`. El archivo `.env` está ignorado por Git.
2. En `Pronosticos-back/`, inicia PostgreSQL con `docker compose up -d db`.
   Si el puerto 5432 está ocupado, usa otro `POSTGRES_PORT` en `.env` y actualiza
   `DATABASE_URL` con el mismo puerto.
3. Instala `requirements.txt` en un entorno virtual (`.venv`) y, desde esa carpeta,
   ejecuta `python init_db.py`. Después arranca la API con recarga automática, para
   que cada cambio en el código se aplique sin reiniciarla a mano:

   ```
   .venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8002 --reload --timeout-graceful-shutdown 3
   ```

   `--timeout-graceful-shutdown` evita que la recarga se quede esperando a conexiones
   abiertas del navegador (en Windows el proceso viejo seguía atendiendo sin recargar).

   En macOS/Linux, el intérprete es `.venv/bin/python`.
4. En `Pronosticos-front/`, ejecuta `npm ci` y `npm run dev`. Configura
   `VITE_API_URL` en un `.env.local` si la API usa otra dirección.

Los datos y modelos entrenados no se guardan en Git. Consulta
[`Pronosticos-back/DATA_AND_MODEL_RUNBOOK.md`](Pronosticos-back/DATA_AND_MODEL_RUNBOOK.md)
para importarlos, entrenar y programar los trabajos.
Para poner en marcha los primeros resultados reales y verificar su publicación,
consulta [`PLAN-RESULTADOS.md`](PLAN-RESULTADOS.md).
El esquema PostgreSQL se versiona en `Pronosticos-back/migrations/`; respalda la
base antes de aplicar revisiones nuevas.

## Demo de portafolio

`npm run build:demo` compila el front con una copia de los datos (`src/demo/`), sin
API, cuentas ni claves; `npm run dev:demo` la abre en local. Para renovar la copia,
ejecuta `python export_demo.py` en `Pronosticos-back/` (no gasta créditos de cuotas)
y sube los cambios de `Pronosticos-front/src/demo/`.

En Vercel, importa el repositorio con **Root Directory** `Pronosticos-front`; el resto
de la configuración está en `Pronosticos-front/vercel.json`.

## Comprobaciones

```powershell
cd Pronosticos-front
npm run build
npm run lint

cd ../Pronosticos-back
.\.venv\Scripts\python.exe -m unittest discover -p 'test_*.py'
.\.venv\Scripts\python.exe check_data_freshness.py
```

La pantalla de ligas y sus fichas de equipo aún muestran datos de demostración.
Las probabilidades publicadas proceden de los mercados 1X2 y más de 2.5 goles;
el cliente DeepSeek todavía no participa en ese flujo.
