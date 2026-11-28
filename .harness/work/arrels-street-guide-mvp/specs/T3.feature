Feature: API pública y generador de PDF en blanco y negro con QR estático (T3)

  Scenario: Catálogo público cumple invariantes de acceso directo y Servicios Sociales
    Given centros publicados con servicios directos, servicios con derivación y centros SIS/SAIER/CUESB
    When se consulta GET /api/public/catalog
    Then el JSON pesa menos de 200 KB y no contiene campos internos ni servicios de derivación
    And la sección socialServices incluye los recursos de Servicios Sociales activos

  Scenario: Generación de PDF personalizado en modos completo, filtrado y selección individual
    Given centros publicados y al menos un recurso en el bloque de Servicios Sociales
    When se solicita GET /api/public/pdf en modo full, modo filtered por distrito/servicio y modo selected
    Then cada respuesta devuelve código 200 con Content-Type application/pdf y cabecera válida %PDF-
    And el documento incluye fecha de generación, mapa numerado en B&N, QR estático y el bloque de Servicios Sociales incluso con filtros restrictivos
