# Los Talas

La aplicacion tiene como proposito guardar las campañas de cultivo en el campo Los Talas.

## 1. Descripción general

Se requeria de una aplicacion web para poder registrar las campañas de cultivo en el campo, que fuera accesible rapidamente desde cualquier dispositivo; La aplicacion fue diseñada en base al excel que se utilizaba previamente para el mismo proposito. 

## 2. Funcionalidades

- Crear, modificar y leer una campaña.
- Agregar y borrar cultivos con limitaciones para evitar conflictos.
- Modificar cada campo de informacion de los potreros de manera congruente.
- Un mapa dinamico altamente modificable mediante puntos manipulables y un modo avanzado con coordenadas precisas.
- Usuarios de lectura y edicion.

## 3. Tecnologías utilizadas

| Tecnología | Utilización |
|---|---|
| Javascript / CSS3 / HTML| Frontend |
| PHP | Backend |

## 4. Requisitos previos

- PHP 8.0 o superior
- Un servidor local que soporte apache y PHP.

## 5. Instalación y ejecución

1. Clonar el repositorio.
2. Levantar el servidor local.
3. Ejecutar el localhost en el navegador o la url local configurada.

## 6. Estructura del proyecto

```text
Los Talas/
 ├── privado/
 │   ├── backups/
 │   |── datos
 |   |── logs
 |   └── usuarios
 └── publico_html/
     ├── api/
     |── css/
     |── js/
     └── index.html
```

## 7. Arquitectura

Los ficheros dentro de privado comprenden los elementos de datos almacenado y los archivos del servidor que no seran visibles en la web. Los ficheros publico_html son los elementos que comprenden el frontend de la aplicacion y la api.

## 8. Base de datos

Utiliza un .json con todas las campañas, cultivos, superficies y datos de cada uno de los mapas.

## 9. API / Endpoints

| Método | Descripción |
|---|---|---|
| GET | Obtener la web y cargar los datos |
| PUT | Modificar el json, unicamente por usuarios de tipo "editor" |