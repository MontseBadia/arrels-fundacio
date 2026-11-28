# Dudas Resueltas por Preferencia y Puntos para Revisión

Este documento registra las decisiones y supuestos adoptados durante el diseño e implementación de la Fase 1 MVP cuando existían múltiples opciones válidas o ambigüedad en los datos de partida. **Revisar juntos tras la entrega.**

---

## 1. Arquitectura Hexagonal + DDD en `src/backend/`
- **Decisión tomada**: Estructurar el backend en dos Bounded Contexts (`catalog` y `auth`) más `shared/domain`, aislando completamente `domain/` y `application/` de `infrastructure/` (`better-sqlite3`, `xlsx`, `pdfkit`, `next/*`). Los Route Handlers de `src/app/api/**` actúan solo como adaptadores HTTP finos conectados mediante `backoffice-container.ts` y `frontoffice-container.ts`.
- **Guardrail determinista**: Se añadió el check `hexagonal-boundaries` en `.harness/checks.yaml` para evitar acoplamientos accidentales entre dominio/aplicación e infraestructura.

## 2. Paleta de colores y tipografía de Arrels Fundació
- **Duda**: No había un PDF adjunto de identidad visual en `docs/`, pero sí la referencia a `arrelsfundacio.org`.
- **Decisión tomada**: Se inspeccionó el CSS en producción de `arrelsfundacio.org` (`understrap-child/css/child-theme.min.css`) y se adoptaron los tokens oficiales reales:
  - Primario Terracota Arrels: `#8A2003` (hover `#581402`, profundo `#481102`, suave `#FAF3F0`, borde `#DEC1B8`).
  - Tinta principal: `#1D1D1B`.
  - Éxito / Abierto: `#28A745` (`#155724`).
  - Aviso / Ámbar: `#C65500`.
  - Info / Secundario: `#17A2B8` (`#117A8B`).
  - Tipografía: serif editorial para encabezados (evocando *Stag*) + `Verdana` / sans-serif legible para cuerpo.
- **Cómo revisar**: Si Arrels facilita su manual oficial impreso con códigos Pantone/CMYK o fuentes licenciadas, basta actualizar `tailwind.config.ts` y `src/app/globals.css`.

## 3. Generador de PDF en servidor (`pdfkit` vs Playwright)
- **Duda**: Cómo generar el PDF B&N con mapa numerado en servidor manteniendo sostenibilidad económica y operativa para Arrels.
- **Decisión tomada**: Usar **`pdfkit` + `qrcode`** dentro del adaptador `PdfKitGuideGenerator` en lugar de levantar Chromium/Playwright.
- **Motivo**: Cero binarios de navegador (~300 MB menos), consumo mínimo de RAM, arranque instantáneo en cualquier hosting barato y dibujo vectorial nítido en B&N de los 10 distritos de Barcelona + marcadores numerados.

## 4. Cálculo de `diffScore` y ordenación de "Pendientes de revisión"
- **Duda**: Cómo cuantificar "mayor diff con su versión publicada" para ordenar la bandeja de pendientes de revisión.
- **Decisión tomada**: Se define un `diffScore` determinista y ponderado en `CenterDiffService`:
  - Altas nuevas sin versión publicada previa: puntuación base `100 + 15 * num_servicios` y badge explícito `Alta nueva`.
  - Actualizaciones sobre ficha publicada: suma ponderada de cambios críticos (`+15` dirección/distrito/estado/bloque SS, `+20` servicio añadido/eliminado, `+15` cambio acceso directo↔derivación o estado servicio, `+12` cambio horario, `+8` nombre/contacto/transporte/políticas mujeres/mascotas/cita).
  - Desempate: `created_at ASC` (más antiguo primero a igual magnitud).

## 5. Importación del Excel real (`BDD Recursos - Guia de carrer.xlsx`)
- **Duda**: El Excel contiene 222 filas (con duplicados, pruebas tipo `"dfdsf"`, `"PROVA DUPLICAT FORMULARI"`, filas sin coordenadas o solo con derivación) frente a los ~40 recursos de acceso directo que aparecen en la guía impresa.
- **Decisión tomada**:
  - Filtrar filas de prueba evidentes y agrupar duplicados por nombre de entidad conservando el registro más completo/reciente.
  - Marcar como `published` los recursos válidos de acceso directo geolocalizados y el bloque de Servicios Sociales (`SIS`, `SAIER`, `CUESB`).
  - Crear un conjunto representativo de revisiones `pending_review` con distintos valores de `diffScore` para demostrar la bandeja ordenada por mayor diff.
  - Horarios no parseables con certeza automática: se conserva el texto original en `exceptionsNote` y se marca `needsScheduleReview = true`.

## 6. Autenticación del Backoffice en Fase 1 MVP
- **Decisión tomada**: Autenticación en el Bounded Context `auth` sobre `staff_users` en SQLite con contraseña hasheada (`scrypt`) y cookie `HttpOnly` firmada HMAC-SHA256 (`AUTH_SECRET`). Cuenta demo sembrada: `admin@arrelsfundacio.org` / `arrels2026`.

## 7. QR estático en el PDF — URL destino
- **Decisión tomada**: Configurable mediante `NEXT_PUBLIC_GUIDE_URL` (por defecto `https://www.arrelsfundacio.org/es/guia-practica/`).

## 8. Decisiones del Bounded Context Backoffice + Auth (T2)
- **Pre-rellenado seguro en `/api/external/form/[token]`**: El formulario externo devuelve únicamente propiedades públicas saneadas (`sanitizeCenterPublicFields`); si el centro aún está en `draft_only` sin `published_json`, toma la última revisión no rechazada como base pública sin exponer jamás `internal_*`.
- **Normalización automática en envíos externos**: Si el formulario externo omite `id` o `district`, se resuelven automáticamente con `resolveDistrict()`, forzando siempre el `centerId` del token y descartando cualquier campo `internal` enviado desde fuera (en altas nuevas externas solo se aceptan datos básicos de contacto para verificación).
- **Preservación de histórico en SQLite**: Se corrigió `SqliteCenterRepository.save()` sustituyendo `INSERT OR REPLACE` por `INSERT ... ON CONFLICT(id) DO UPDATE`, evitando el `DELETE` implícito que habría disparado `ON DELETE CASCADE` sobre `snapshots`.

## 9. Decisiones del Bounded Context Frontoffice + PDF (T3)
- **Compactación del catálogo offline (`< 200 KB`)**: El catálogo completo del Excel real (105 centros / 277 servicios) alcanzaba ~363 KB en bruto. `GetPublicCatalogUseCase` compacta texto redundante (`rawScheduleText` cuando existen `slots` estructurados, `womenSchedule`/`petSchedule` duplicados, URLs largas de Google Maps y notas narrativas extensas) manteniendo el JSON `< 195 KB` para caché instantánea en móviles sin datos, mientras `GenerateGuidePdfUseCase` conserva el texto completo para el PDF.
- **Filtro `pets=true`**: Incluye cualquier política compatible (`allowed_inside`, `wait_outside`, `takeaway_only`, `restricted`), excluyendo únicamente `not_allowed`.
- **Bloque Servicios Sociales en PDF**: En modos `full` y `filtered`, `SIS`/`SAIER`/`CUESB` se presentan en su bloque obligatorio destacado (y marcador `[S]` en mapa) sin duplicarse en la numeración `#1..#N`; en `mode=selected` pueden seleccionarse también individualmente.

## 10. Decisiones de UI Backoffice e Ingesta Externa (T4)
- **Publicación directa desde editor de centro**: Al pulsar "Publicar directamente", el editor crea una revisión (`POST /api/backoffice/revisions`) y la aprueba atómicamente (`POST /api/backoffice/revisions/[id]/approve`) para mantener un único camino auditable que siempre genera `Snapshot` y actualiza `lastReviewedAt`.
- **Filtro por antigüedad de revisión**: Disponible en el listado de centros (`Cualquiera`, `Más de 90 días`, `Nunca revisado`) para priorizar llamadas de seguimiento.
- **Separación de contacto en `/actualizar/nuevo`**: Las altas externas permiten indicar datos de contacto opcionales para verificación de Arrels sin mezclarlos con la ficha pública; `/actualizar/[token]` nunca expone ni solicita campos internos.

## 11. Decisiones de UI Frontoffice PWA Local-First (T5)
- **Iconos PWA en SVG (`public/icons/icon-192.svg`, `icon-512.svg`)**: Iconos vectoriales (< 1 KB) sin binarios pesados; si se requiere `apple-touch-icon` PNG para iOS antiguos, pueden exportarse fácilmente a partir del mismo SVG.
- **Numeración 1-a-1 entre UI y PDF**: `filterPublicCatalog` mantiene `SIS`/`SAIER`/`CUESB` en `socialServices` (siempre visibles arriba) y numera `#1..#N` los recursos regulares en `centers`, coincidiendo exactamente con la numeración del mapa y las fichas del PDF.
- **Service Worker (`public/sw.js`) con fallback por `url.pathname`**: Garantiza que recargar o abrir una URL con query params de filtros (`/?districts=...&services=...`) funcione offline devolviendo el app shell cacheado.

## 12. Ajuste en Cookie de Sesión en Producción Local (T6 E2E)
- **Cookie `arrels_session` en HTTP local vs HTTPS**: Se reemplazó `secure: process.env.NODE_ENV === 'production'` por `shouldUseSecureCookie(request)` (evalúa `COOKIE_SECURE`, `x-forwarded-proto` o esquema `https://`) en `src/app/api/backoffice/_http.ts`. Esto permite que el login de Backoffice funcione tanto bajo HTTPS en producción como al evaluar el build de producción (`next start`) en `http://localhost` / `http://127.0.0.1`.
