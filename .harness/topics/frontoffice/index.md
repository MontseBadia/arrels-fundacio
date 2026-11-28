# Frontoffice — Guía Digital Local-First y PDF Personalizado (Fase 1 MVP)

Guía pública interactiva de recursos de **acceso directo** en Barcelona y generador automático de versiones imprimibles personalizadas, alimentados en tiempo real por los datos validados en el Backoffice (`.harness/topics/domain-model/index.md`).

## Alcance: Fase 1 (MVP)

---

## Perfiles, Privacidad y Principios UX

- **Perfiles destinatarios**:
  1. **Personas en situación de calle**: a menudo sin tarifa de datos, con móviles básicos o sin dominio del catalán/castellano.
  2. **Profesionales y voluntarios de Arrels y otras entidades**: consultan la guía y generan hojas impresas a medida durante la atención presencial.
  3. **Ciudadanía general**.
- **Privacidad y cero fricción**:
  - Consulta, filtrado y descarga de PDF **sin registro ni inicio de sesión**.
  - **Cero recogida de datos personales (PII)** ni seguimiento invasivo de las personas que consultan la guía.
- **Accesibilidad e identidad visual**:
  - Diseño responsive (móvil, tablet, escritorio) con colores corporativos y tipografía de Arrels, logotipo oficial y lema `#nadiedurmiendoenlacalle`.
  - Lenguaje llano, tamaños de fuente legibles, alto contraste, **iconos acompañados de texto** (la información nunca depende únicamente del color).
- **Idiomas**: **Catalán y Español** en Fase 1 (arquitectura i18n preparada para incorporar nuevos idiomas sin duplicar gestión).
- **Integración**: accesible desde **URL propia independiente** y preparada para **embeberse o enlazarse** desde `https://www.arrelsfundacio.org/es/guia-practica/`.

---

## Arquitectura Local-First / Offline-First (PWA)

- Instalable como **PWA** mediante Service Worker + persistencia local (IndexedDB / Cache Storage).
- **Sincronización ligera**: al abrir con conexión, descarga el catálogo público completo validado (`< 200 KB` en JSON) junto con la fecha/hora de sincronización.
- **Operación 100% offline**:
  - Búsqueda por texto, todos los filtros, cambio Mapa ↔ Lista, visualización completa de fichas y cálculo de **"Abierto ahora"** se ejecutan localmente en el dispositivo sin necesidad de red.
  - Indicador visible del estado de conexión y de la fecha de última sincronización (*"Datos actualizados el [fecha]"*).

---

## Mapa Interactivo y Vista Lista (Estrategia Offline B)

- **Con conexión**:
  - Mapa interactivo de Barcelona con marcadores claros y diferenciados por forma/icono (no solo color) y vista previa rápida al seleccionar un recurso.
- **Sin conexión (fallback vectorial ligero < 1 MB)**:
  - Mapa GeoJSON/SVG empaquetado localmente con los límites de los **10 distritos de Barcelona**, ejes viarios principales y paradas de metro de referencia, pintando los mismos marcadores interactivos y respetando los filtros activos.
- **Vista Lista sincronizada**:
  - Conmutador inmediato **Mapa ↔ Lista** (y vista combinada en escritorio) para quienes prefieran consultar tarjetas ordenadas en lugar de mapa.

---

## Filtros, Persistencia en URL y Bloque Servicios Sociales

- **Filtros combinables**:
  - **Tipo de servicio** (selección múltiple: dormir, comer, higiene/ducha, consigna, descansar, asesoramiento, inserción laboral, drogodependencias, salud, otros).
  - **Distrito de Barcelona** (selección múltiple de los 10 distritos).
  - **Atributos clave**: adaptado/exclusivo para **mujeres**, **admite mascotas** y **"Abierto ahora"** (evaluado localmente en tiempo real con el horario estructurado del dispositivo).
  - **Buscador por texto** (nombre del centro, servicio o dirección).
- **Estado de filtros guardado en la URL**:
  - Sincronización bidireccional entre el estado de los filtros (categorías, distritos, mujeres, mascotas, abierto ahora, búsqueda, vista activa) y los **parámetros de consulta (query params)** de la URL.
  - Permite recargar sin perder la búsqueda, navegar atrás/adelante con el historial del navegador, marcar favoritos y **compartir una selección filtrada** copiando la URL (y facilita pasar exactamente la misma selección al endpoint de PDF).
- **Excepción obligatoria — Servicios Sociales siempre visibles**:
  - Los recursos del bloque **Servicios Sociales (`SIS`, `SAIER`, `CUESB`)** permanecen **siempre visibles** en una sección fija/destacada, independientemente de qué filtros estén activos.

---

## Ficha de Recurso

Cada centro publicado muestra:
- Nombre, dirección completa, distrito de Barcelona y cómo llegar en transporte público (Metro/Bus).
- Botón directo para abrir la ubicación en **Google Maps** y contacto público.
- Listado de **servicios de acceso directo** activos, cada uno con:
  - Insignia de estado **Abierto ahora / Cerrado** (calculada localmente).
  - Horario estructurado legible por días + notas de excepciones estacionales.
  - Condiciones de acceso (cita previa, cómo solicitarla, tarjeta sanitaria/documentación).
  - Indicadores claros (icono + texto) de **servicio específico/adaptado para mujeres** (y su horario si difiere) y de **política de mascotas**.
  - Ubicaciones diferenciadas si se trata de un servicio móvil/itinerante.

---

## Generación de Guía Imprimible Personalizada (PDF en Servidor — Opción B)

Integrada directamente en el Frontoffice mediante botón **"Descargar / Imprimir guía"**, sin requerir acceso al Backoffice.

- **3 modos de generación**:
  1. **Guía completa**: todos los recursos de acceso directo publicados en ese momento.
  2. **Guía filtrada**: únicamente los recursos que cumplen los filtros activos (reutilizando el estado de filtros de la URL).
  3. **Selección individual**: posibilidad de marcar/desmarcar centros concretos manualmente (ej. un técnico de Arrels selecciona 3 recursos específicos para la persona a la que está atendiendo).
- **Requisitos del PDF generado**:
  - Formato **PDF listo para imprimir en blanco y negro** (alto contraste, sin depender de colores para interpretar iconos o el mapa).
  - Incluye el logotipo de Arrels Fundació, lema `#nadiedurmiendoenlacalle` y **fecha de generación** visible.
  - **Mapa limpio de Barcelona en B&N** con los recursos seleccionados numerados (`1, 2, 3...`) emparejados con el índice de fichas.
  - Fichas impresas con dirección, transporte público, horarios, servicios, condiciones de acceso, mujeres y mascotas.
  - **Bloque de Servicios Sociales (`SIS`, `SAIER`, `CUESB`) incluido siempre** en todo PDF generado.
  - **QR estático en el PDF** apuntando a la URL pública de la guía digital actualizada para que quien reciba el papel (o un acompañante/educador) pueda consultar cambios posteriores.
- **Comportamiento offline**:
  - Si el dispositivo está sin conexión al solicitar la descarga del PDF, se muestra un aviso claro indicando que la generación del PDF requiere conexión (manteniendo toda la guía digital local totalmente operativa).

---

## Fuera de Fase 1 (Frontoffice)
- Cálculo de rutas paso a paso integrado dentro de la app (se delega en el enlace a Google Maps).
- Múltiples formatos/plantillas de PDF (versión bolsillo compacta vs. extendida).
- Traducción automática por IA a terceros idiomas (inglés, francés, árabe, etc.) tanto en web como en PDF.
- QR dinámico por selección filtrada en el PDF (en Fase 1 el QR del PDF es estático hacia la guía digital).
