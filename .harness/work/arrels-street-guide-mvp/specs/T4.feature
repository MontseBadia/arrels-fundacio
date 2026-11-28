Feature: Interfaz de Backoffice y formulario externo (T4)

  Scenario: Flujo de inicio de sesión y visualización de pendientes ordenados por mayor diff
    Given un usuario del equipo Arrels en /backoffice/login
    When inicia sesión con credenciales válidas y accede a /backoffice
    Then visualiza la cola de Pendientes de revisión ordenada de mayor a menor diffScore
    And puede abrir la comparativa lado a lado en /backoffice/reviews/[id]

  Scenario: Edición telefónica con separación Público vs Interno y formulario externo
    Given un centro abierto en /backoffice/centers/[id]
    When el usuario edita servicios u horarios estructurados o copia el enlace externo
    Then los bloques Público e Interno están claramente diferenciados y el historial de versiones es consultable
    And el enlace /actualizar/[token] permite a una entidad proponer cambios sin cuenta previa
