# Backtest inicial — OpenFootball CC0

Fuente: `openfootball/football.json`, commit
`3b8066e9c5825a84536185b8f11482cee3c7cb97` ([repositorio](https://github.com/openfootball/football.json)).
El importador aceptó 68 temporadas de liga completas, 24 508 partidos entre
2010-08-14 y 2026-05-24, y descartó temporadas faltantes o incompletas.
El bloque final reservado contiene 4 440 partidos desde mayo de 2023.

| Mercado | Modelo elegido con ventanas anteriores | Accuracy final | Log loss final | Brier final | Log loss frecuencia histórica |
|---|---|---:|---:|---:|---:|
| 1X2 | Regresión logística con diferencia Elo | 52.1 % | 0.987 | 0.589 | 1.075 |
| Más de 2.5 goles | XGBoost | 54.8 % | 0.682 | 0.244 | 0.690 |
| Ambos anotan | Regresión logística; **no publicado** | 54.5 % | 0.688 | 0.247 | 0.689 |

Estos números describen el backtest, no el rendimiento futuro. La mejora de
«ambos anotan» es muy pequeña; se conserva para investigación y no se muestra
como pronóstico. La calibración se reporta en `evaluation.json`, pero no se ha
aplicado una corrección automática. Hace falta seguimiento prospectivo de
pronósticos publicados para confirmar la calidad fuera del histórico.

La fuente no incluye hora de inicio en todos los partidos. Cuando falta, la
importación usa las 00:00 de la fecha y puede haber ambigüedad de orden dentro
de un mismo día. Tampoco se evaluaron los Elo estáticos de selecciones nacionales.
