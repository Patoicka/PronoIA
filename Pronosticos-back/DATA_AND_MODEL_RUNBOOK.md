# Datos, entrenamiento y publicación

## Preparación del histórico

Los CSV de `data/` no están en el repositorio. La opción reproducible ya
integrada es OpenFootball CC0. Desde `Pronosticos-back/`:

```powershell
git clone https://github.com/openfootball/football.json.git data/openfootball
git -C data/openfootball checkout 3b8066e9c5825a84536185b8f11482cee3c7cb97
python import_openfootball.py
```

El importador acepta solo temporadas con todos los marcadores y partidos
esperados; escribe los tres CSV, `data/source.json`, el commit y la lista de
temporadas excluidas. Si usas otro histórico, coloca `competitions.csv`,
`clubs.csv` y `games.csv` en `data/`, y crea `data/source.json`:

```json
{
  "source": "URL o nombre del proveedor y fecha de descarga",
  "license": "licencia y condiciones aplicables"
}
```

`etl.py` valida identificadores, marcadores y campos obligatorios y escribe
`data/processed/source_manifest.json` con hashes SHA-256, tamaño y rango de fechas.
El ETL actual inserta en tablas vacías; no lo repitas sobre las mismas filas. Conserva
una copia del histórico original para poder reconstruir los resultados.

Desde `Pronosticos-back/`, con PostgreSQL y `.env` configurados, aplica las
migraciones antes de arrancar la API o los trabajos:

```powershell
python init_db.py
python etl.py
python feature_engineering.py
python train_model.py
```

`train_model.py` guarda el informe en `data/processed/models/evaluation.json`.
Incluye tres ventanas cronológicas, una reserva final del 20 % de fechas,
accuracy, log loss, Brier, calibración de los mercados binarios y comparación
con frecuencias históricas y con un modelo sencillo. Selecciona entre el
modelo sencillo y XGBoost usando solo las ventanas previas a la reserva final.
También informa por competición/temporada cuando
hay al menos 20 partidos. Compara el bloque final antes de publicar una versión.
El entrenamiento no aplica calibración automática: primero debe comprobarse
con este informe si mejora en datos posteriores y reservar datos separados para ajustarla.
El mercado «ambos anotan» se evalúa pero no se publica porque su mejora frente
a las referencias no fue suficientemente clara en el backtest inicial.

## Operación

Programa `python prefetch_predictions.py` varias veces al día, siempre antes
del inicio de los partidos. Publica una sola vez por ID del proveedor y no
consume créditos de cuotas. La primera publicación queda fija en la tabla
`published_predictions`.

Programa `python sync_results.py` una vez por hora o después de los partidos.
Solo incorpora resultados con estado `FINISHED`. Ejecuta
`python refresh_team_state.py` tras los resultados para actualizar Elo y rachas
de clubes; reconstruye el estado desde el artefacto base, por lo que repetirlo
no duplica partidos. Con `FOOTBALL_DATA_TOKEN` usa la API; si no hay token, usa
la última temporada disponible en `data/openfootball` (actualiza primero el
checkout con `git pull`). El backend recarga el archivo actualizado automáticamente.

Para ejecutar y registrar ambos pasos como una sola tarea periódica, usa
`python run_results_cycle.py` desde este directorio. Sale con error si falla la
sincronización o la actualización de equipos; guarda un JSON fechado en
`data/processed/operations/` con conteos e informe prospectivo. La salida JSON
del proceso permite que el programador registre cada ejecución y avise si el
código de salida es distinto de cero. Reconstruye el estado aunque no se haya
liquidado ningún pronóstico: otros partidos de la liga también aportan datos
para los próximos. Comparte las descargas `FINISHED` entre liquidación y estado
para consultar cada liga una sola vez por ciclo. Programa aparte `prefetch_predictions.py`
varias veces al día, antes de los inicios; necesita modelos y estado fresco.

En Windows, `register_scheduled_task.ps1` crea la tarea «Kronos - Actualizar
resultados», que ejecuta `scheduled_update.py` cada hora con la sesión iniciada:
arranca Docker si la base no responde, corre `run_results_cycle.py` y después
`prefetch_predictions.py`. El registro queda en `data/logs/scheduled_update.log`.
La tarea «Kronos - Capturar cuotas» ejecuta
`scheduled_update.py --odds` martes y viernes a las 12:30, sin reintentos.

`prefetch_recommendations.py` captura una vez las cuotas de 1X2 y goles y,
para hasta dos eventos próximos por liga, consulta líneas alternativas y doble
oportunidad. Publica opciones solo con cuota decimal de al menos 1.30. Marca
«Valor» cuando el valor esperado estimado supera 3 %; si no hay opción de valor,
la principal es la de mayor probabilidad y se clasifica por confianza: alta
desde 70 %, media desde 55 %, arriesgada por debajo. Las
opciones y sus cuotas se guardan antes del inicio y no se reemplazan por cuotas
posteriores. El proveedor cobra créditos por mercado y región: una ejecución
puede consumir hasta unos 30 créditos; revisa el saldo antes de programarla y
no la ejecutes cada hora con el plan gratuito.

El modelo Under 3.5 se evaluó en el bloque temporal reservado y se publica con
fecha y versión propias cuando el 1X2 del partido ya existía. Esto permite
medirlo prospectivamente sin modificar las probabilidades originales. Las
opciones de valor son hipótesis del modelo, no rentabilidad demostrada: registra
acierto, rendimiento por unidad y resultado por mercado y cuota en los siguientes
partidos finalizados. `prospective_report.py` informa estas medidas por mercado,
categoría y opción principal; mientras `n=0`, no hay rendimiento observado.

DeepSeek queda limitado a explicar los datos publicados. Un proveedor de texto
distinto, como Groq, necesita una evaluación prospectiva separada antes de
modificar probabilidades o elegir cuotas; cambiar de API no demuestra mejora.

Cuando el proveedor use un nombre distinto al CSV, añade un mapeo exacto en
`data/team_aliases.json`, por ejemplo `{"Manchester City FC": "Manchester City"}`.
Los equipos nuevos parten de Elo 1500 y quedan marcados como `model_cold_start`;
revisa `cold_start_teams` y añade alias cuando un nombre ya existe en el
histórico. No se usa emparejamiento aproximado de clubes.

El endpoint `/api/predictions/results` entrega la sugerencia principal de cada
partido (la opción con cuota capturada antes del inicio) con su estado: acertada,
fallada o pendiente. `/api/predictions/stats` cuenta solo esas sugerencias; los
partidos sin sugerencia no entran. Los resultados son posteriores; no cambian los
porcentajes ni las cuotas guardadas.

Para empezar a contar de cero (por ejemplo, tras reentrenar el modelo) define
`RESULTS_SINCE=AAAA-MM-DD` en `.env`: los partidos anteriores dejan de contar en
Resultados e Inicio, pero no se borran. Reinicia la API para aplicarlo.

### Seguimiento de calidad prospectiva

Ejecuta `python prospective_report.py` después de `sync_results.py`. El informe
JSON usa solo pronósticos publicados **antes** del inicio y con marcador final.
Entrega acierto, log loss y Brier de 1X2, más de 2.5 y menos de 3.5 goles, además de resultados
por versión de modelo y competición. `calibration_over25` agrupa probabilidad
pronosticada y frecuencia observada en diez intervalos; las celdas con pocos
partidos no permiten conclusiones estables.

Comprueba `pending` y `overdue` en cada ejecución. `late` e `invalid` quedan
excluidos de las métricas y requieren investigación. Un informe vacío indica
que todavía no hay evidencia prospectiva, no que el modelo esté calibrado.
Guarda los informes con fecha fuera de Git para comparar periodos posteriores.

Ejecuta `python check_data_freshness.py` antes de operar o preparar una versión.
Compara la fecha del último resultado dentro del estado de equipos con la fecha
actual (límite configurable con `--max-lag-days`). Sale con código 1 si supera
el límite; la fecha `refreshed_at` por sí sola no demuestra datos recientes.
En una pausa real de temporada, revisa el calendario y ajusta el límite de forma
explícita. La fecha final del entrenamiento también se muestra para decidir cuándo
reentrenar.

`prefetch_predictions.py` ahora falla si faltan modelos/estado o si el proveedor
de fixtures falla. Una liga sin partidos sigue siendo una respuesta válida.
`sync_results.py` falla si alguna competición no pudo consultarse, incluso si
otras sí se liquidaron; vuelve a ejecutarlo tras resolver el fallo.

## Límites actuales

- Los CSV y modelos entrenados están ignorados por Git. En otro checkout debes
  ejecutar el importador y el entrenamiento antes de que aparezcan predicciones nuevas.
- La fuente histórica no aporta hora en todos los partidos. Cuando falta, se
  usa 00:00 local para ordenarlos; esos casos requieren revisión para una
  evaluación estricta de la información disponible antes del inicio.
- Las selecciones nacionales no reciben pronósticos del modelo actual. Requieren
  una fuente histórica y una evaluación independientes antes de habilitarlas.
- El esquema se actualiza con `python init_db.py` (Alembic). La API y los trabajos
  no crean tablas automáticamente. Haz una copia de seguridad de la base antes
  de aplicar nuevas migraciones. Ejecuta `python -m alembic check` para detectar
  diferencias entre modelos y esquema después de migrar.
- El modelo histórico actual termina en mayo de 2026. Revisa la fecha real del
  último partido en `team_state_current.json` y la cobertura del proveedor antes
  de confiar en un pronóstico para la temporada en curso.
