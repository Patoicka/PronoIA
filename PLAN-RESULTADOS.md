# Plan operativo — primeros resultados reales de Kronos

## Avance verificado el 14 de diciembre de 2026

### Sugerencias por mercado

- Resultados separa 1X2, doble oportunidad, goles y sugerencias con cuota. Las
  29 filas históricas siguen evaluando solo probabilidades; no se les asignan
  cuotas retrospectivas.
- Under 3.5 se entrenó como mercado independiente: log loss 0,620 frente a
  0,627 de la referencia por frecuencia en 4 440 partidos reservados. Hay 204
  pronósticos nuevos de ese mercado publicados antes del inicio, con reloj y
  versión separados del 1X2 anterior.
- Se guardaron 25 listas iniciales (74 opciones) y 7 capturas alternativas
  (17 opciones de Under 3.5 y doble oportunidad), todas antes del inicio y con
  cuota mínima 1,30. La opción principal se elige por valor estimado y, si
  ninguna cumple, por probabilidad; las demás se muestran por categoría.
- Las cuotas alternativas requieren una consulta por evento. El trabajo limita
  esas consultas a dos partidos próximos por liga y ejecución. Antes de
  automatizarlo hay que fijar un presupuesto mensual de créditos y observar el
  consumo real. La eficacia de estas sugerencias permanece sin evaluar hasta
  que terminen los partidos prospectivos.
- El informe prospectivo ya separa opciones por mercado y categoría y calcula
  acierto y retorno por unidad con la cuota capturada. Aún indica `n=0` para
  sugerencias liquidadas; no hay evidencia de rentabilidad hasta que termine
  alguno de esos partidos.

- La base local pasó de 281 pendientes a **29 liquidados y 252 pendientes** al ejecutar
  `sync_results.py` con el proveedor. Hubo 0 competiciones indisponibles. La segunda
  ejecución liquidó 0, sin duplicar ni cambiar los marcadores.
- `prospective_report.py` registra 29 pronósticos 1X2 válidos, 0 tardíos, 0 inválidos y
  0 pendientes con inicio pasado. Acierto: **9/29 (31,0 %)**; log loss: **1,204**;
  Brier: **0,735**. Todos pertenecen a la versión `2026-05-24-c0bfe5411ef2`.
- La ruta de Resultados entrega 29 filas publicadas antes del inicio, con marcador
  numérico; `/api/predictions/stats?period=all` devuelve 29 evaluados y 9 aciertos.
  La página muestra ahora ese resumen real, independiente del límite de 100 filas.
- `refresh_team_state.py` aplicó 705 partidos confirmados. El control de frescura
  sitúa el último resultado el 14 de diciembre, con 0 días de retraso y 0 equipos
  nuevos sin historial.
- `run_results_cycle.py` quedó preparado para sincronizar, actualizar equipos
  y guardar un informe fechado bajo `data/`. Comparte las consultas al
  proveedor entre ambos pasos para reducirlas a una por liga. El ciclo
  optimizado terminó con 0 nuevos liquidados, 705 partidos aplicados al estado
  e informe de 29 evaluados; una prueba anterior sin reutilización recibió
  HTTP 429. Un error del proveedor debe disparar aviso y reintento posterior.
  Aún hay que programarlo en el entorno permanente y conectar su código de error
  con un aviso operativo. `prefetch_predictions.py` necesita una tarea separada.
- En esta muestra, 15/29 partidos terminaron con victoria local. Esa referencia
  simple (51,7 %) supera el 31,0 % observado del modelo, pero 29 partidos son
  insuficientes para concluir que un ajuste específico mejore fuera de muestra.
  Seguir midiendo por versión y liga antes de recalibrar o reentrenar.

**Estado de cierre:** la sección Resultados ya muestra datos reales y el recorrido
manual de publicación, liquidación, API e informe quedó comprobado. Falta fijar
el entorno que ejecutará los trabajos periódicos, con logs y aviso de fallos;
hasta entonces el criterio de operación continua sigue pendiente.

## Objetivo

Mostrar en Resultados únicamente partidos cuyo pronóstico quedó publicado **antes del inicio**
y cuyo marcador final fue confirmado después por el proveedor. No crear pronósticos retrospectivos
para llenar la página: no serían una medición prospectiva válida.

Este plan cubre la operación y la verificación del flujo existente. No requiere cambiar la página
ni introducir marcadores manualmente para obtener el primer resultado.

## Estado observado en el entorno local

Diagnóstico del **12 de diciembre de 2026, alrededor de las 21:00 (Ciudad de México)**. Es una
fotografía de esta base local; repetir las consultas antes de actuar en otro entorno.

| Comprobación | Resultado |
|---|---|
| `/api/health` | API activa, modelos listos y ruta `/api/predictions/results` disponible. |
| Variables de entorno | `DATABASE_URL` y `FOOTBALL_DATA_TOKEN` configuradas; no se registran sus valores. |
| `prospective_report.py` | 281 pronósticos publicados, 281 pendientes, 0 liquidados, 0 tardíos y 0 inválidos. |
| Pronósticos con inicio pasado | 6; el informe los cuenta como `overdue` desde el inicio, aunque aún podrían estar en curso. |
| `/api/predictions/stats?period=30d` | 6 pronósticos iniciados en el periodo, 0 evaluados. |
| `/api/predictions/results?limit=1` | Lista vacía. |

La publicación previa funciona. Falta confirmar cuándo el proveedor marca esos partidos como
`FINISHED` y ejecutar correctamente la liquidación. No se ha confirmado una programación de
trabajos fuera del repositorio; la CI actual solo construye y prueba código.

## Flujo que ya existe

1. `Pronosticos-back/prefetch_predictions.py` publica probabilidades futuras mediante
   `published_predictions.get_or_publish`. La primera publicación por ID de proveedor queda fija.
2. `Pronosticos-back/sync_results.py` consulta partidos `FINISHED` por competición e incorpora
   el marcador a los pronósticos pendientes. Si falla alguna competición, termina con error para
   que pueda reintentarse; las filas ya liquidadas no se vuelven a modificar.
3. `Pronosticos-back/main.py` expone `/api/predictions/results` con las filas liquidadas y
   `/api/predictions/stats` con los aciertos 1X2.
4. `Pronosticos-front/src/pages/Results.tsx` consulta los últimos 100 resultados, agrupados por
   día, y ya muestra estados de carga, error y vacío.

## Trabajo pendiente y orden de ejecución

### 1. Confirmar el estado de los partidos iniciados

- Comparar los seis IDs pendientes con el proveedor y comprobar `status=FINISHED` y
  `score.fullTime.home/away` numéricos. El inicio pasado, por sí solo, no autoriza a liquidar.
- Si ninguno figura como finalizado, esperar la actualización del proveedor. Registrar si el
  proveedor responde con error o si el partido fue aplazado, suspendido o anulado.
- Si ya hay partidos finalizados pero siguen pendientes, continuar con el paso 2.

### 2. Ejecutar una sincronización controlada

Desde `Pronosticos-back/`, con el entorno y la base correctos:

```powershell
.\.venv\Scripts\python.exe sync_results.py
```

- Revisar `pending`, `settled` y `unavailable` de la salida. `settled > 0` permite que aparezca
  el primer resultado. Si `unavailable > 0`, resolver el error del proveedor y repetir; el
  proceso puede haber liquidado otras competiciones antes de fallar.
- No ejecutar contra una base distinta de la utilizada por la API que sirve el frontend.
- Después, ejecutar `refresh_team_state.py` según el runbook para actualizar Elo y rachas; esto
  es importante para pronósticos futuros, aunque la página Resultados no depende de ello.

### 3. Verificar de la base a la pantalla

```powershell
.\.venv\Scripts\python.exe prospective_report.py
Invoke-RestMethod 'http://127.0.0.1:8002/api/predictions/results?limit=1'
Invoke-RestMethod 'http://127.0.0.1:8002/api/predictions/stats?period=30d'
```

- Confirmar `markets.1x2`, `published_at < kickoff_at`, marcador final y cálculo de
  `correct` en una fila real. El informe debe mostrar `markets.1x2.n > 0` y `late = invalid = 0`.
- Abrir Resultados sin sesión y comprobar nombres, fecha local, marcador, pronóstico y etiqueta
  «Acertado»/«Fallado». Comprobar también que «Kronos en números» actualice evaluados y aciertos.
- Si el informe contiene liquidados pero la página sigue vacía, comprobar la URL de API del
  frontend (`VITE_API_URL`) y que ambos procesos apunten a la misma base.

### 4. Automatizar y observar

- Programar `prefetch_predictions.py` varias veces al día, siempre antes de los partidos.
- Programar `sync_results.py` aproximadamente una vez por hora y ejecutar
  `prospective_report.py` después. Registrar fecha, duración, `settled`, `unavailable`,
  `pending`, `overdue`, `late` e `invalid`; alertar sobre fallos y pendientes que sigan sin
  liquidar **después de que el proveedor confirme `FINISHED`**. `overdue` empieza al kickoff y
  no debe interpretarse por sí solo como un fallo.
- Ejecutar `refresh_team_state.py` tras liquidar resultados, según
  `Pronosticos-back/DATA_AND_MODEL_RUNBOOK.md`.
- Definir y documentar en qué máquina o servicio corre cada trabajo y qué `DATABASE_URL` usa.
  No hay un programador de estos trabajos versionado en el repositorio.

## Criterios de cierre

- Al menos un partido publicado antes del inicio y confirmado `FINISHED` aparece en Resultados
  sin introducir datos manuales.
- `/api/predictions/results` devuelve la misma fila, `/api/predictions/stats` cuenta al menos un
  evaluado y `prospective_report.py` la incluye sin `late` ni `invalid`.
- Una segunda ejecución de `sync_results.py` no cambia el marcador ni duplica la fila.
- La sincronización periódica tiene responsable, logs y mecanismo de aviso ante fallos.

## Después del primer resultado

- La página pide `limit=100` y no ofrece paginación. Añadirla cuando haya más de 100 resultados
  si se desea consultar todo el historial.
- Mantener separados los resultados prospectivos del backtest histórico. Reportar acierto,
  log loss, Brier y calibración solo con muestras suficientes y por versión de modelo y liga.
- Consultar `Pronosticos-back/DATA_AND_MODEL_RUNBOOK.md` para los límites de la fuente y el
  seguimiento de calidad.
