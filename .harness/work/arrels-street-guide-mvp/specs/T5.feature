Feature: Interfaz Frontoffice PWA local-first, filtros en URL y descarga PDF (T5)

  Scenario: Persistencia bidireccional de filtros en la URL y excepción de Servicios Sociales
    Given la guía abierta en / con varios distritos y categorías disponibles
    When el usuario filtra por distrito Ciutat Vella, servicio higiene y atributo mujeres
    Then los query params de la URL reflejan exactamente esa selección
    And el bloque de Servicios Sociales permanece visible independientemente de los filtros

  Scenario: Operación local-first sin conexión y evaluación local de Abierto ahora
    Given el catálogo sincronizado previamente en almacenamiento local / IndexedDB
    When el navegador pierde la conexión a internet
    Then la búsqueda, los filtros, la vista lista, el mapa vectorial offline de Barcelona y el estado Abierto ahora siguen funcionando
    And al pulsar descargar PDF offline se muestra un aviso claro indicando que la generación de PDF requiere conexión

  Scenario: Modo embebido limpio para WordPress
    Given la ruta /embed abierta con parámetros de filtro e idioma
    Then renderiza la guía funcional sin cabecera administrativa externa para integrarse en arrelsfundacio.org
