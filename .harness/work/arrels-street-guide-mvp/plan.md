# Plan de Implementación — Guía de Calle Arrels Fundació (Fase 1 MVP)

**Change ID**: `arrels-street-guide-mvp`  
**Topics afectados**:
- `.harness/topics/domain-model/`
- `.harness/topics/backoffice/`
- `.harness/topics/frontoffice/`

---

## Resultados Observables (WHAT)

1. **Modelo Único e Importación Real**:
   - Base de datos SQLite alimentada desde [BDD Recursos - Guia de carrer.xlsx](file:///Users/alejandrogarciaserna/Documents/github/arrels-fundacio/docs/local/BDD%20Recursos%20-%20Guia%20de%20carrer.xlsx), normalizando centros, servicios de acceso directo vs. derivación, horarios estructurados, políticas de mujeres/mascotas/cita y distrito de Barcelona derivado desde coordenadas.
   - Separación estricta entre versión publicada, borradores/propuestas pendientes e información interna.

2. **Vertical Backoffice (`/backoffice`, `/actualizar/[token]`)**:
   - Acceso autenticado para el equipo de Arrels y enlaces únicos con token para entidades externas (pre-rellenados solo con datos públicos).
   - Bandeja de **Pendientes de revisión ordenada al inicio por mayor diff respecto a la versión publicada**, con vista comparativa lado a lado, edición previa, aprobación/publicación no destructiva, rechazo con nota e histórico inmutable de versiones.
   - Editor interno ágil para llamadas telefónicas con editor visual de horarios estructurados y soft-toggle activar/desactivar por centro o servicio.

3. **Vertical Frontoffice PWA Local-First (`/`, `/embed`) + PDF en Servidor**:
   - Guía accesible en **Catalán y Español** con la paleta oficial de Arrels (`#8A2003`, `#1D1D1B`, `#FAF3F0`, `#C65500`), sin registro ni recolección de PII.
   - Mapa interactivo online (Leaflet) + fallback vectorial ligero offline (<1 MB) de los 10 distritos de Barcelona + vista lista sincronizada.
   - Filtros combinables (categoría, distrito, mujeres, mascotas, *"Abierto ahora"* local y texto) **guardados en la URL**.
   - Bloque **Servicios Sociales (`SIS`, `SAIER`, `CUESB`) siempre visible** independientemente de los filtros.
   - Generación en servidor de **PDF listo para imprimir en B&N** (modos completo, filtrado o selección manual) con mapa numerado, fecha de generación, Servicios Sociales siempre incluidos y **QR estático** hacia la guía digital.

---

## No-Objetivos Explícitos (Fuera de Fase 1)

- Recordatorios automáticos periódicos por email/cron a entidades.
- Analítica avanzada / mapas de calor de cobertura en Backoffice.
- Traducción automática por IA a terceros idiomas (EN, FR, AR).
- Plantillas múltiples de PDF (bolsillo vs. extendida) o QR dinámico por selección filtrada.
- Rutas paso a paso dentro de la app (se enlaza a Google Maps).
