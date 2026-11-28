# Domain Model — Guía de Calle Arrels Fundació (Fase 1 MVP)

Núcleo de datos e invariantes compartidos (*Single Source of Truth*) para el reto **Hack the Map** de Arrels Fundació (`#nadiedurmiendoenlacalle`). Garantiza que un único conjunto de datos validados alimente el Backoffice, el catálogo local-first del Frontoffice y la generación de PDFs imprimibles.

## Alcance: Fase 1 (MVP)

Este topic define el modelo canónico de datos, reglas de visibilidad, estructura de horarios y peculiaridades reales de los datos de partida.

---

## Modelo Canónico de Entidades

### 1. `Center` (Recurso / Entidad)
Representa un equipamiento o punto de atención físico (o entidad coordinadora).

- **Campos públicos** (visibles en Frontoffice y PDF cuando el centro está publicado y tiene al menos un servicio público):
  - `id` (UUID)
  - `name` (nombre del recurso)
  - `address` (calle, número, piso)
  - `postal_code`
  - `city` (por defecto `Barcelona`)
  - `latitude`, `longitude`
  - `district`: uno de los **10 distritos de Barcelona** (*Ciutat Vella, Eixample, Sants-Montjuïc, Les Corts, Sarrià-Sant Gervasi, Gràcia, Horta-Guinardó, Nou Barris, Sant Andreu, Sant Martí*), **derivado automáticamente** por punto-en-polígono a partir de las coordenadas (editable manualmente si procede).
  - `public_transport`: indicaciones de Metro / Bus (ej. líneas y paradas).
  - `google_maps_url`: enlace directo a ubicación en Google Maps.
  - `public_contact`: teléfono / email / web de atención pública.
  - `social_services_block`: enum / flag (`SIS` | `SAIER` | `CUESB` | `none`) para identificar los recursos obligatorios del bloque de Servicios Sociales.
  - `status`: `active` | `inactive` (activación/desactivación lógica sin borrado).
  - `last_reviewed_at`: fecha de última validación por Arrels.
- **Campos internos** (solo visibles en Backoffice autenticado):
  - `internal_caller` (*Qui truca* — voluntario/técnico que recogió el dato).
  - `internal_contact_name`, `internal_contact_email`, `internal_contact_phone`.
  - `internal_notes` (incidencias, contexto de llamadas, observaciones no publicables).
  - `external_edit_token` (token único revocable para el enlace de actualización de la entidad).

### 2. `Service` (Servicio ofrecido por un `Center`)
Relación `Center 1 → N Services`. Cada centro puede ofrecer múltiples servicios con horarios, requisitos y políticas independientes.

- **Taxonomía (10 categorías reales del formulario)**:
  1. `dormir` (Dormir / alojamiento)
  2. `descansar` (Descansar / punto de encuentro / sala de estar)
  3. `alimentacion` (Alimentación: desayuno, comida, merienda, cena; plato frío/caliente; para comer dentro o para llevar)
  4. `higiene` (Higiene: duchas, ropero, peluquería, lavandería, podología)
  5. `consigna` (Consigna: custodia por horas/día/sin límite, correspondencia)
  6. `asesoramiento` (Asesoramiento: jurídico, social, sanitario, vivienda, etc.)
  7. `insercion_laboral` (Inserción laboral: CV, orientación, formación, acceso a PC/internet)
  8. `drogodependencias` (Drogodependencias: salas de venopunción, espacio inhalado, reducción de daños)
  9. `atencion_sanitaria` (Atención sanitaria: acceso y cuidados de salud)
  10. `otros` (Otros servicios relevantes)
- **Atributos clave**:
  - `sub_services[]`: etiquetas específicas dentro de la categoría.
  - `access_type`: `direct_access` | `referral_required`.
  - `status`: `active` | `inactive` (soft-toggle independiente del centro).
  - `schedule`: objeto `Schedule` estructurado (ver abajo).
  - `appointment_policy`: `none` | `in_person_educator` | `in_person_other_day` | `phone_or_web` | `depends_on_urgency`.
  - `appointment_notes`: texto breve de cómo pedir cita o acceder.
  - `waiting_list`: booleano / desconocido + nota.
  - `health_card_required` / `documentation_notes`: si exige tarjeta sanitaria o documentación específica.
  - `women_policy`: `women_only` | `separate_space_or_hours` | `none`.
  - `women_schedule`: objeto `Schedule` opcional y notas del espacio específico para mujeres.
  - `pet_policy`: `allowed_inside` | `wait_outside` | `takeaway_only` | `restricted` | `not_allowed`.
  - `pet_schedule`: objeto `Schedule` opcional y notas para acceso con animal de companyia.
  - `locations[]` *(opcional)*: para **servicios móviles o itinerantes** (detectado especialmente en `atencion_sanitaria`, donde un mismo servicio atiende en direcciones y horarios distintos según el día de la semana). Cada ubicación tiene su dirección, coordenadas, distrito, transporte y franja horaria.
  - `public_notes` / `seasonal_exceptions`: aclaraciones públicas y excepcionalidades (verano/invierno/festivos).

### 3. `Schedule` (Horario Estructurado)
Permite evaluar **"Abierto ahora"** localmente sin conexión y renderizar horarios consistentes en CA/ES y en el PDF.

- `is_24h`: booleano.
- `slots[]`: lista de franjas semanales `{ day: mon|tue|wed|thu|fri|sat|sun, open: "HH:MM", close: "HH:MM" }` (soporta múltiples franjas en un mismo día, ej. mañana y tarde, o cruce de medianoche).
- `exceptions_note`: texto complementario para excepciones estacionales o reglas complejas (ej. *"Del 1 de diciembre al 31 de marzo"*, *"Agosto cerrado por falta de voluntariado"*).
- `needs_schedule_review`: booleano utilizado durante la migración inicial para señalar horarios importados de texto libre ambiguo pendientes de estructurar por Arrels.

### 4. `Revision` / `Snapshot` (Ciclo de Vida e Histórico)
- **Estados del flujo**: `draft` | `pending_review` | `published` | `archived` (o `inactive` en entidad publicada).
- `source`: `internal` | `external_form` | `excel_import`.
- `payload`: instantánea completa de `Center` + `Services[]` de esa revisión.
- `published_snapshot_id`: referencia a la versión publicada sobre la que se creó la propuesta (para calcular el **diff exacto**).
- `diff_summary`: métricas y campos modificados respecto a la versión publicada vigente.
- `reviewed_by`, `reviewed_at`, `created_at`, `review_note`.

---

## Invariantes de Negocio (No Negociables)

1. **Solo acceso directo en la guía pública**: Únicamente los servicios con `access_type == direct_access` y `status == active` (pertenecientes a un `Center` `active` y publicado) se exponen en el Frontoffice y en el PDF. Los servicios con `referral_required` se conservan en el Backoffice para consulta interna, nunca en la guía pública.
2. **Bloque Servicios Sociales siempre visible**: Todo recurso marcado en `social_services_block` (`SIS`, `SAIER`, `CUESB`) debe permanecer **siempre visible** tanto en el Frontoffice como en cualquier PDF generado, sin importar los filtros aplicados.
3. **Frontera estricta Público vs. Interno**: Ningún campo interno (`internal_*`, tokens, notas de revisión, borradores o propuestas `pending_review`) puede filtrarse en los endpoints públicos, en el JSON cacheado offline del Frontoffice ni en los PDFs.
4. **Validación humana obligatoria**: Ninguna edición interna en borrador ni envío del formulario externo sobrescribe la versión publicada. Toda modificación pública requiere aprobación explícita de Arrels.
5. **Preservación histórica**: Desactivar un centro o servicio nunca elimina sus registros ni rompe el histórico inmutable de publicaciones anteriores.

---

## Gotchas del Dataset Real (`BDD Recursos - Guia de carrer.xlsx`)

Análisis directo del Excel actual (`222` filas de respuesta, `172` columnas, `~173` nombres de entidad únicos frente a `~40` recursos y `76` servicios publicados finalmente):

- **Coordenadas mal ubicadas**: Las coordenadas (`lat, lng`) están guardadas actualmente en la columna `Estat / Província` (y en `Coordenades a Google Maps *` para ubicaciones secundarias).
- **Transporte sin etiqueta**: Las indicaciones de Metro/Bus están en la columna `No Label`.
- **Sin columna de distrito**: El Excel no incluye distrito de Barcelona; debe calcularse automáticamente a partir de `lat, lng` (y validarse para los casos con código postal parcial tipo `8018`).
- **Ruido y duplicados**: Existen filas de prueba (ej. texto aleatorio tipo `"dfdsf"`, `"cvcv..."`, `"PROVA DUPLICAT FORMULARI"`), entidades repetidas con múltiples envíos y columnas duplicadas de Jotform (`Nom de l'entitat 2`, bloques repetidos numerados `2..13`).
- **Servicios itinerantes**: En atención sanitaria existen hasta 6 ubicaciones adicionales en el mismo registro con dirección, transporte, coordenadas y horario propios por día.
- **Horarios en texto libre**: Contienen formatos heterogéneos en catalán y castellano con notas estacionales mezcladas; el importador debe conservar el texto original en `exceptions_note` y marcar `needs_schedule_review = true` cuando no sea parseable con certeza.
