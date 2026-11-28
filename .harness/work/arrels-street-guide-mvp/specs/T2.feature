Feature: APIs de Backoffice, formulario externo pre-rellenado y cola ordenada por diff (T2)

  Scenario: Rutas de Backoffice requieren autenticación válida
    Given una petición sin cookie de sesión a GET /api/backoffice/revisions
    When el servidor procesa la petición
    Then responde con código 401

  Scenario: Formulario externo expone solo datos públicos y no sobrescribe lo publicado
    Given un centro publicado con datos internos y un external_edit_token válido
    When una entidad consulta GET /api/external/form/[token]
    Then recibe sus datos públicos pre-rellenados sin ningún campo interno
    When la entidad envía una modificación por POST /api/external/form/[token]
    Then se crea una revisión en estado pending_review
    And la versión publicada del centro permanece intacta hasta la aprobación de Arrels

  Scenario: Bandeja de pendientes de revisión ordenada al inicio por mayor diff
    Given múltiples revisiones en estado pending_review con distintos valores de diffScore
    When se consulta GET /api/backoffice/revisions?status=pending_review
    Then los elementos devueltos aparecen ordenados estrictamente de mayor a menor diffScore

  Scenario: Validación y publicación genera snapshot histórico inmutable
    Given una revisión pending_review pendiente de aprobar
    When un usuario autenticado de Arrels llama a POST /api/backoffice/revisions/[id]/approve
    Then la revisión pasa a approved y actualiza centers.published_json y last_reviewed_at
    And GET /api/backoffice/centers/[id]/history incluye un nuevo snapshot inmutable
