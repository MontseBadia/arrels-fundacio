Feature: Verificación E2E de integración completa del reto Arrels (T6)

  Scenario: Flujo completo desde envío externo hasta catálogo digital y PDF personalizado
    Given la aplicación compilada en producción y ejecutándose con la base de datos SQLite importada del Excel
    When una entidad externa propone un cambio en su ficha vía /api/external/form/[token]
    Then el catálogo público /api/public/catalog no cambia todavía
    When Arrels consulta la cola ordenada por mayor diff y aprueba la revisión
    Then /api/public/catalog refleja el cambio publicado y queda registrado en el histórico del centro
    And /api/public/pdf genera un documento PDF válido con el recurso actualizado, el mapa B&N, Servicios Sociales y QR estático
