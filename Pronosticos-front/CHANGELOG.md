# Changelog - Pronosticos Frontend

Todas las mejoras visuales y de conexión con la IA se documentarán en este archivo.

## [Sin publicar] - Documentación de Resultados
- Nuevo `PLAN-RESULTADOS.md`: describe cómo verificar los primeros partidos liquidados desde
  `/api/predictions/results` hasta la pantalla y distingue los pronósticos pendientes de los
  resultados confirmados. La página conserva el estado vacío mientras no haya filas liquidadas.
- Retirado el plan de rediseño ya implementado; las decisiones de interfaz permanecen en este
  registro y en los commits de la rama.

## [Sin publicar] - Rediseño claro/oscuro (rama `feat/rediseno-claro`)
- Tema claro por defecto (blanco sobre grises fríos) y tema oscuro equivalente; se cambia con la luna/sol de la barra o en Perfil › Apariencia y se recuerda en el navegador, sin parpadeo al cargar.
- Colores por significado: azul sólido = pronóstico del modelo; verde = valor y aciertos; rojo = fallos; el ámbar queda solo para la marca. Ningún dato depende solo del color.
- Etiquetas de valor con el mercado: «Alto valor en 1», «Con valor en +2.5 goles».
- Escala tipográfica en rem (título de página 26–32 px, lectura 16 px, etiquetas ≥ 12 px) y objetivos táctiles de 44 px.
- Predicciones: cabecera con orden segmentado, jornada con flechas y «Actual», leyenda breve, filas con tres celdas 1/X/2 y columna +2.5 goles, en una sola columna.
- Orden: «Confianza» y «Valor» ordenan toda la jornada en una lista con día y hora en cada fila; «Fecha» mantiene las tarjetas por día. «Valor» solo se activa si algún partido llega a valor medio y, si no, explica por qué; si deja de haberlo al cambiar de jornada o liga, vuelve a «Fecha» y lo avisa.
- Modal del partido: pestañas según los datos (Resumen, Goles con datos ampliados, Equipos con proyecciones, Análisis); el análisis con IA se pide al abrir su pestaña; centrado en escritorio y hoja a pantalla completa en móvil.
- Inicio con portada oscura fija y titular en Outfit (Syne solo en «Kronos»); Resultados por día con la misma retícula que Predicciones; Políticas como documento con índice; contenido y barra alineados a 1200 px.
- Navegación de escritorio desde 1024 px (antes 768 px, se solapaba con el logo).

## [Sin publicar] - Detalles visuales
- Móvil: el selector de orden ocupa la fila y su flecha queda pegada al borde (el ancho inline la dejaba separada).
- Móvil: en la lista de partidos el escudo va arriba y el nombre en hasta dos líneas; los nombres largos ya no se cortan.
- Tamaño mínimo de texto de 12 px en toda la app (etiquetas, pills y rótulos que estaban en 10–11 px).

## [Sin publicar] - Cuenta (bloque 4)
- La sesión guardada se valida al abrir la app: si el token venció o el servidor lo rechaza, se cierra y aparece un aviso con «Iniciar sesión». También se cierra sola al vencer con la app abierta.
- El perfil trata un 401 como sesión caducada (aviso y vuelta al inicio) en vez de mostrar «Token inválido o expirado».
- Registro sin promesas que no existen («guarda tus picks»); campos opcionales marcados, contraseña con mínimo de 8 caracteres indicado de antemano y aviso de «Cuenta creada».
- En móvil, las iniciales del usuario junto al menú llevan al perfil y el menú indica con qué cuenta hay sesión.
- El menú de usuario se cierra al hacer clic fuera o con Escape.

## [Sin publicar] - Caché por liga (bloque 3)
- Caché en memoria por liga compartida por Inicio y Predicciones: volver a una liga ya vista es instantáneo y no repite la petición.
- Pasados 5 minutos se muestran los datos guardados al momento y se refrescan en segundo plano, sin loader; un refresco fallido no borra lo que hay en pantalla.
- Peticiones simultáneas de la misma liga comparten una sola llamada.

## [Sin publicar] - Confianza y claridad (bloque 2)
- Inicio muestra el acierto histórico del modelo (backtest 1X2) junto a la referencia de elegir siempre al local, con enlace a Metodología.
- «Kronos en números» solo cuenta partidos ya empezados en el periodo (lo corrige el back); textos aclaran qué se mide y cuándo aún no hay partidos terminados.
- Modal del partido sin jerga: «Resultado», «Pronóstico del modelo», «Gana o empata», cuotas como «cuota 1.85» y explicaciones breves de cada mercado y del xG.
- «Apuestas sugeridas» pasa a «Lo más probable según el modelo», con aviso de juego responsable.
- Pie de página global con aviso de que son estimaciones, no consejos de apuesta.

## [Sin publicar] - Fluidez del flujo de usuario (bloque 1)
- «Mayor confianza» ordena de verdad: el agrupado por día ya no reordena por hora.
- El partido abierto vive en la URL (`?match=<id>`): «atrás» cierra el modal y el enlace se puede compartir.
- Partido destacado elegido entre los próximos 7 días y sin equipos con pocos datos.
- Loader en línea en la sección que carga; navbar, hero y pestañas siguen visibles.
- Resultados con estado de carga, error con «Reintentar» y estado vacío con enlace a Predicciones.
- Página 404 dentro del layout.

## [Sin publicar] - Organización para mantenimiento
- Tipos de partido, catálogo de ligas, logos y cliente API separados de los datos de demostración.
- Retirados partidos y métricas demo sin consumidores, incluida la pantalla de estadísticas no enrutada.
- Pantallas de ligas y equipos identificadas como demostración.
- Corregidos los errores de lint de modales, contexto de autenticación y selección de jornadas.
- Eliminadas dependencias frontend sin importaciones en el proyecto.

## [V2.1] - Predicciones conectadas a backend limpio
### Agregado (Added)
- **Base URL configurable**: `Predictions.tsx` usa `VITE_API_URL` si existe; por defecto apunta a `http://127.0.0.1:8001` para evitar el puerto `8000` contaminado por procesos viejos.
- **Manejo de errores de API**: La pantalla de predicciones muestra errores claros cuando el backend o API-Football rechazan la consulta.
- **Agrupación por jornada**: Los partidos se agrupan por `jornada` y `total_jornadas` devueltos por el backend.
- **Indicador de temporada**: La UI muestra la temporada API usada cuando el backend devuelve `api_season`.

### Cambiado (Changed)
- **Cache busting**: Las peticiones a `/api/matches/live` usan `cache: 'no-store'` y un parámetro `_` para evitar respuestas cacheadas.
- **Puerto de backend**: El frontend quedó alineado con el backend actualizado en `8001`, porque `8000` estaba respondiendo con una instancia vieja.

### Diagnóstico
- **No era un problema de CSV**: La pantalla de predicciones consume `/api/matches/live`, que viene de API-Football y no de la base local cargada desde CSV.
- **Por qué no aparecen datos recientes**: El backend limpio confirmó que API-Football bloquea `season=2025` en el plan gratis (`25/26`), por lo que la UI no puede mostrar datos actuales reales hasta cambiar de plan/API o usar una temporada permitida.

## [V2.0] - Rediseño Multi-Mercado y Modal Premium
### Cambiado (Changed)
- **MatchModal.tsx**: Rediseño arquitectónico. Se pasó de un formato apilado a una vista de 2 columnas (Estilo Dashboard Premium).
- **MarketCards**: Se rediseñaron las tarjetas de predicción para incorporar íconos y etiquetas de recomendación "TOP" (probabilidad >70%).
- **Solución de Bug**: Se arregló un problema de re-renderizado (`Math.random()`) que causaba parpadeos en las cuotas; ahora se calculan estáticamente en base a la IA.
- **Predictions.tsx**: Se cambió la vista de tarjetas de cuadrícula a un formato de **lista vertical** más ordenado.
- **MatchCard.tsx**: Se añadió un badge informativo indicando la "Jornada" del partido.
