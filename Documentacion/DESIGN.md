---
name: Sistema Métrico Obsidiana (Obsidian Metric System)
colors:
  surface: '#131313'
  surface-dim: '#131313'
  surface-bright: '#393939'
  surface-container-lowest: '#0e0e0e'
  surface-container-low: '#1c1b1b'
  surface-container: '#201f1f'
  surface-container-high: '#2a2a2a'
  surface-container-highest: '#353534'
  on-surface: '#e5e2e1'
  on-surface-variant: '#e2beba'
  inverse-surface: '#e5e2e1'
  inverse-on-surface: '#313030'
  outline: '#a98985'
  outline-variant: '#5a413d'
  surface-tint: '#ffb4aa'
  primary: '#ffb4aa'
  on-primary: '#690004'
  primary-container: '#ff5f52'
  on-primary-container: '#640004'
  inverse-primary: '#b32822'
  secondary: '#ffb961'
  on-secondary: '#472a00'
  secondary-container: '#e49102'
  on-secondary-container: '#533200'
  tertiary: '#83da85'
  on-tertiary: '#00390e'
  tertiary-container: '#53a759'
  on-tertiary-container: '#00360d'
  error: '#ffb4ab'
  on-error: '#690005'
  error-container: '#93000a'
  on-error-container: '#ffdad6'
  primary-fixed: '#ffdad5'
  primary-fixed-dim: '#ffb4aa'
  on-primary-fixed: '#410002'
  on-primary-fixed-variant: '#910a0e'
  secondary-fixed: '#ffddb9'
  secondary-fixed-dim: '#ffb961'
  on-secondary-fixed: '#2b1700'
  on-secondary-fixed-variant: '#663e00'
  tertiary-fixed: '#9ff79f'
  tertiary-fixed-dim: '#83da85'
  on-tertiary-fixed: '#002105'
  on-tertiary-fixed-variant: '#005318'
  background: '#131313'
  on-background: '#e5e2e1'
  surface-variant: '#353534'
typography:
  display-lg:
    fontFamily: Manrope
    fontSize: 28px
    fontWeight: '800'
    lineHeight: 36px
    letterSpacing: -0.02em
  headline-md:
    fontFamily: Manrope
    fontSize: 22px
    fontWeight: '700'
    lineHeight: 28px
  metric-xl:
    fontFamily: Inter
    fontSize: 24px
    fontWeight: '700'
    lineHeight: 32px
  label-caps:
    fontFamily: Inter
    fontSize: 11px
    fontWeight: '700'
    lineHeight: 16px
    letterSpacing: 0.1em
  body-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  body-sm:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  container-padding: 1.5rem
  stack-gap: 1rem
  item-gap: 0.5rem
  section-margin: 2rem
  grid-gutter: 1rem
---

## Marca y Estilo

Este sistema de diseño está pensado para productividad de alto rendimiento y monitoreo de datos. Adopta un estilo **Corporativo / Moderno** con filosofía *dark-mode first*, utilizando superficies obsidiana profundas para que los colores de acento vibrantes guíen la atención del usuario.

La personalidad de la marca es clara pero alentadora, usando colores de estado de alto contraste (naranja, verde, rojo) para comunicar progreso y urgencia de forma efectiva. La estética es limpia y estructurada, priorizando la legibilidad y la densidad de información para flujos analíticos. Transmite foco, precisión y dinamismo.

## Colores

La paleta está optimizada para entornos de baja luz y alto contraste.

- **Primario (Acción/Alerta):** Un rojo coral vibrante usado para las llamadas a la acción principales y estados críticos.
- **Secundario (Advertencia/Progreso):** Un naranja ámbar cálido usado para alertas preventivas, progreso activo y métricas intermedias.
- **Terciario (Éxito):** Un verde menta nítido reservado para tareas completadas e indicadores de tendencia positiva.
- **Neutro/Fondo:** El sistema se apoya en un fondo negro profundo (`#000000`) con superficies elevadas en tonos carbón y grafito para crear contenedores visuales bien diferenciados.
- **Texto:** El texto de mayor jerarquía usa blanco puro, mientras que los metadatos secundarios usan un gris atenuado para mantener la jerarquía visual.

## Tipografía

El sistema tipográfico utiliza **Manrope** para los encabezados estructurales, aportando un carácter geométrico y moderno, mientras que **Inter** se usa para todos los datos funcionales y texto de cuerpo por su excelente legibilidad en tamaños pequeños.

- **Encabezados de dashboard:** Usar pesos en negrita con espaciado entre letras ajustado para crear un anclaje fuerte en cada sección.
- **Tarjetas de métricas:** Los datos numéricos deben destacarse, usando habitualmente `metric-xl` o `headline-md` para que el valor principal sea lo primero que vea el usuario.
- **Etiquetas:** Las etiquetas del sistema usan mayúsculas con mayor espaciado (*tracking*) para diferenciarlas del contenido interactivo.

## Diseño y Espaciado

Este sistema de diseño utiliza un enfoque de **Grilla Fija** para tableros de escritorio, centrando el contenido en una columna estructurada para mantener el foco.

- **Ritmo:** Una escala lineal de 8px gobierna todo el espaciado.
- **Contenedores:** Los módulos del dashboard viven dentro de tarjetas con relleno interno consistente (24px).
- **Comportamiento responsivo:**
  - **Escritorio:** Diseño multicolumna para tarjetas de métricas, que pasa a una sola columna para tablas detalladas.
  - **Tablet:** Grilla de 2 columnas para métricas y ancho completo para tablas.
  - **Móvil:** Pila de una sola columna con márgenes horizontales reducidos a 16px.

## Elevación y Profundidad

La jerarquía se establece mediante **Capas Tonales** y **contornos sutiles de bajo contraste**, en lugar de sombras pesadas.

- **Nivel 0 (Fondo):** Negro puro (`#000000`).
- **Nivel 1 (Tarjetas de sección):** Grafito oscuro (`#1A1A1A`) con un borde sutil de 1px (`#2A2A2A`) para definir el perímetro.
- **Nivel 2 (Elementos anidados):** Las listas internas o barras de progreso usan una superficie levemente más clara o una superposición translúcida para verse integradas sobre la tarjeta.
- **Estados interactivos:** Al pasar el cursor sobre ítems de lista o botones se aclara suavemente el fondo o se muestra un acento de borde izquierdo coloreado.

## Formas

El lenguaje de formas es consistentemente **Redondeado**.

- **Contenedores principales:** Usan un radio de 16px (`1rem`) para una apariencia amigable y profesional.
- **Elementos internos:** Botones, barras de progreso y píldoras de estado usan un radio de 8px (`0.5rem`).
- **Bandas indicadoras:** Las barras verticales de acento (en el lado izquierdo de las tarjetas) tienen extremos redondeados que acompañan la curvatura del contenedor.

## Componentes

### Tarjetas de Métricas
Las tarjetas de métricas muestran una cifra grande, una etiqueta en mayúsculas en la parte superior y un relleno sutil de fondo. Para métricas críticas, aplicar un borde vertical de acento de 4px en el lado izquierdo con el color de estado correspondiente (naranja/verde/rojo).

### Tablas de Datos
Las tablas deben ser minimalistas, únicamente con divisores horizontales. La altura de fila debe ser generosa (mínimo 48px). Usar texto coloreado por estado para el dato principal de cada fila para facilitar la lectura rápida.

### Indicadores de Estado y Chips
- **Píldoras de estado:** Contenedores pequeños redondeados con fondo tintado de baja opacidad (15%) y texto al 100% de opacidad.
- **Barras de progreso:** Delgadas (8px de alto), con un color de pista de fondo y un relleno vibrante en primer plano.

### Botones de Acción
Los botones primarios usan el color de acento principal (rojo coral) con texto blanco centrado y un ícono final. Los botones secundarios llevan contorno con borde gris claro.

### Bloques de Feedback
Los recuadros de aviso (como feedback de mentora o advertencias críticas) usan un borde ámbar y un espacio dedicado para el ícono a la izquierda para separarlos de las tarjetas de datos estándar.