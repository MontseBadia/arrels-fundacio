Feature: Fundación de dominio, horarios estructurados, diff y migración Excel (T1)

  Scenario: Proyección pública excluye datos internos y servicios con derivación obligatoria
    Given un centro activo y publicado con un servicio de acceso directo y otro que requiere derivación
    And el centro contiene datos internos de contacto y notas de llamadas
    When se genera la proyección pública con toPublicCenter
    Then solo el servicio de acceso directo aparece en el resultado
    And ningún campo interno está presente en la salida pública

  Scenario: Evaluación local de Abierto ahora con horarios estructurados y cruce de medianoche
    Given un servicio con franja nocturna de lunes 20:00 a 08:00 y otro marcado como 24h
    When se consulta su estado el lunes a las 22:30 y el martes a las 07:15 en Europe/Madrid
    Then ambos servicios figuran como abiertos en ambas horas
    And el servicio nocturno figura como cerrado el martes a las 12:00

  Scenario: Cálculo determinista de diffScore ordena primero los cambios mayores
    Given una versión publicada de un centro y dos propuestas con distinto alcance de cambios
    When se calcula computeCenterDiff para ambas propuestas
    Then la propuesta con cambios en servicios y dirección obtiene mayor diffScore que una corrección menor de teléfono

  Scenario: Importador Excel normaliza recursos reales y deriva el distrito de Barcelona
    Given el fichero real docs/local/BDD Recursos - Guia de carrer.xlsx
    When se ejecuta el importador sobre SQLite
    Then se filtran las filas de prueba y se crean centros publicados de acceso directo con distrito válido de Barcelona
    And existen revisiones pendientes de revisión listas para validar en Backoffice
