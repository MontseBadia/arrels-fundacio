# Backoffice — Ingesta, Ciclo de Vida y Validación (Fase 1 MVP)

Espacio interno de gestión que sustituye el flujo actual (Jotform + Excel + Word + carga manual en WordPress) por una única plataforma conectada al modelo canónico definido en `.harness/topics/domain-model/index.md`.

## Alcance: Fase 1 (MVP)

---

## Perfiles y Seguridad

1. **Equipo Arrels (autenticado)**:
   - Acceso protegido mediante autenticación para personal y voluntariado autorizado de Arrels.
   - Permisos para crear, editar, revisar, validar/publicar, desactivar recursos/servicios y consultar el histórico.
2. **Entidades externas (sin cuenta)**:
   - No requieren registro ni contraseña.
   - Acceden mediante un **enlace único con token** generado por Arrels para su centro (o un enlace de propuesta de alta nueva).
   - El enlace abre un formulario pre-rellenado **únicamente con los datos públicos** vigentes de ese centro (nunca expone campos internos).

---

## Capacidades de Fase 1

### 1. Migración Inicial desde el Excel
- Importador determinista para [BDD Recursos - Guia de carrer.xlsx](file:///Users/alejandrogarciaserna/Documents/github/arrels-fundacio/docs/local/BDD%20Recursos%20-%20Guia%20de%20carrer.xlsx):
  - Normaliza las 172 columnas al esquema `Center → Services[]` (incluyendo ubicaciones múltiples en servicios itinerantes).
  - Detecta/agrupa envíos duplicados y aísla filas de prueba para evitar contaminar la guía.
  - Calcula automáticamente el **distrito de Barcelona** desde las coordenadas (`Estat / Província`).
  - Convierte horarios estructurables y conserva los ambiguos en `exceptions_note` marcando `needs_schedule_review = true`.
  - Importa las fichas en estado revisable sin publicar nada automáticamente sin validación de Arrels.

### 2. Gestión Interna de Centros y Servicios (Ingesta Interna)
- **Panel de recursos** con búsqueda por texto y filtros por: estado (`Publicado`, `Pendiente de revisión`, `Borrador`, `Desactivado`), distrito, categoría de servicio, acceso directo vs. derivación y fecha de `last_reviewed_at`.
- **Editor de Centro + Servicios**:
  - Diseñado para agilizar la actualización en directo durante **llamadas telefónicas**.
  - Separación visual explícita entre **Información Pública** e **Información Interna** (`Qui truca`, contacto interno, notas internas, servicios solo por derivación).
  - **Editor visual de horarios estructurados** (días `L..D`, franjas horarias, `24h`, y nota de excepciones estacionales) + selector de políticas de mujeres, mascotas y cita previa.
  - Soporte para añadir/editar múltiples servicios por centro y múltiples ubicaciones cuando un servicio es móvil.
- **Activación / Desactivación (soft-toggle)**:
  - Permite desactivar un centro completo o un servicio individual cuando cierre temporalmente o deje de ser de acceso directo, preservando todos sus datos e historial.

### 3. Ingesta Externa (Formulario para Entidades)
- Arrels puede copiar o enviar un **enlace único con token** por centro.
- La entidad ve sus datos públicos actuales **pre-rellenados** para corregir únicamente lo que haya cambiado (horarios, condiciones, servicios activos), sin tener que rellenar el formulario completo desde cero.
- También existe flujo para proponer un centro nuevo.
- Al enviar, la propuesta queda guardada en estado **`pending_review`** y genera un aviso en la bandeja de revisión **sin alterar en ningún caso la versión publicada**.

### 4. Ciclo de Vida, Bandeja de Revisión y Ordenación por Diff
- **Estados**: `draft` → `pending_review` → `published` → `inactive` (o descartado).
- **Regla de ordenación por defecto en Pendientes de Revisión**:
  - La lista de centros pendientes de revisión se muestra **ordenada al inicio por aquellos centros que tengan mayor diff con su versión publicada**.
  - **Cálculo del tamaño de diff**: suma ponderada/conteo determinista de diferencias entre la propuesta y la versión publicada vigente (campos del centro modificados + servicios añadidos, eliminados o modificados en atributos/horarios).
  - **Desempate y altas nuevas**: a igualdad de diff, desempata por antigüedad de `pending_review` (más reciente o más antigua de forma consistente) y la interfaz distingue claramente si se trata de una actualización sobre ficha publicada o de un alta nueva (sin versión publicada previa).
- **Vista comparativa (Diff lado a lado)**:
  - Muestra *Versión publicada actual* frente a *Propuesta pendiente*, resaltando cada campo y servicio cambiado.
- **Acciones del revisor de Arrels**:
  - Editar directamente sobre la propuesta antes de aprobar (por ejemplo, estructurar un horario o ajustar una redacción).
  - **Validar y Publicar**: convierte la propuesta en la nueva versión `published`, actualiza `last_reviewed_at` y propaga el cambio al catálogo del Frontoffice y al generador de PDF al instante.
  - **Rechazar / Descartar**: cierra la propuesta registrando opcionalmente un motivo en las notas internas, manteniendo intacta la versión publicada.

### 5. Histórico y Trazabilidad
- Cada publicación crea un **snapshot inmutable** que registra:
  - Fecha y hora de publicación.
  - Usuario de Arrels que validó el cambio.
  - Origen del cambio (`internal` | `external_form` | `excel_import`).
  - Diff / resumen respecto a la versión anterior.
- Permite consultar la línea temporal de cambios de cualquier centro en el tiempo.

---

## Fuera de Fase 1 (Backoffice)
- Recordatorios automáticos periódicos por correo/cron según antigüedad de `last_reviewed_at`.
- Cuadro de mando analítico avanzado (mapas de calor de cobertura por distrito/género/necesidad).
- Detección automática avanzada de duplicados/inconsistencias entre entidades nuevas.
- Traducción asistida por IA dentro del editor.
- Exportaciones analíticas avanzadas en múltiples formatos (Excel/CSV) más allá de la copia de seguridad básica de datos.
