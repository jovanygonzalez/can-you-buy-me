# Piezas

Cada carpeta es una pieza: su texto (`pieza.yaml`) y sus fotos. Aquí no van precio, reloj ni estado; eso vive en Postgres.

## Agregar una pieza

1. Elegir el `id` de la subasta. Es el mismo en Postgres, en el nombre de la carpeta y en la dirección: `09-nombre` se publica en `/drops/9` (`/br/drops/9` si es de Brasil).
2. Crear la carpeta con sus fotos y un `pieza.yaml`:

   ```yaml
   country: MX
   title: Volcán al atardecer
   summary: Óleo sobre lino con marco de madera. 120 × 90 cm.
   category: Pinturas
   cover:
     src: ./frente.webp
     alt: Pintura enmarcada de un volcán nevado al atardecer
   card:
     palette: volcan
   specs:
     - { label: Lote, value: "09" }
     - { label: Técnica, value: Óleo sobre lino }
   ```

3. Construir con `npm run build`. Si falta un dato, una foto o hay un campo mal escrito, se detiene y dice cuál.
4. Desplegar **antes** de abrir la subasta. Los pasos completos están en [`api/docs/DATABASE.md`](../../../../api/docs/DATABASE.md).

Al cerrar la subasta no hay que cambiar nada aquí.

## Campos

Los textos van en el idioma del país.

| Campo                          |             | Para qué                                                                 |
| ------------------------------ | ----------- | ------------------------------------------------------------------------ |
| `country`                      | Obligatorio | `MX` o `BR`                                                              |
| `title`                        | Obligatorio | Nombre de la pieza                                                       |
| `summary`                      | Obligatorio | Una línea para el catálogo                                               |
| `category`                     | Obligatorio | Se usa en el buscador                                                    |
| `cover`                        | Obligatorio | Foto principal, recortada                                                |
| `card.palette`                 | Obligatorio | Colores de la pieza                                                      |
| `specs`                        | Obligatorio | Ficha: lista de `label` y `value`                                        |
| `subtitle`                     |             | Línea bajo el título; sin ella, una pieza cerrada muestra `summary`      |
| `description`                  |             | Texto para Google y WhatsApp; sin él se usa `summary`                    |
| `names`                        |             | Nombre en el idioma del otro país, por ejemplo `BR: Vaso de barro preto` |
| `keywords`                     |             | Palabras extra para el buscador                                          |
| `facts`                        |             | Datos destacados con ícono                                               |
| `story`, `closeUps`, `process` |             | Secciones con fotos; la que falte no se muestra                          |
| `disclosure`                   |             | Advertencia propia de la pieza                                           |
| `turntable`                    |             | Fotos del giro; sin él se muestra `cover`                                |
| `card.style`                   |             | Estilo del card de puja; por defecto `filo`                              |
| `card.art`                     |             | Imágenes que piden los estilos `textura`, `vitrina` y `asomada`          |

`07-mascara-maya` usa casi todos. Las reglas y las opciones de cada lista están en `src/content.config.ts`.

## Al escribir

- Los números van entre comillas: `value: "2026"`.
- Un texto con dos puntos o con comas dentro de `{ }` también va entre comillas.
- `alt` describe la foto para quien no la ve.
