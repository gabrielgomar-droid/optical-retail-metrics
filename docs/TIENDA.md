# Tienda: ticket promedio y conversión de examen

Vista local de dos indicadores de óptica por tienda. Se calculan desde numeradores y denominadores que vienen en el mismo archivo, de modo que la cohorte es comparable por construcción. Abre `http://127.0.0.1:8765/tienda.html` con el servidor de la demo.

## CSV

```csv
tienda,moneda,ventas_importe,transacciones,examenes,examenes_con_venta
Tienda ficticia Centro,MXN,540000,180,150,96
Tienda ficticia Norte,MXN,312000,130,120,54
Tienda ficticia Sur,MXN,98000,40,,
```

UTF-8, coma o punto y coma, hasta 2 MiB y 10 000 filas. Encabezados reordenables, sin columnas extra. Una fila por tienda; se rechazan duplicados (sin distinguir mayúsculas ni espacios), subtotales y nombres vacíos. Un archivo con cualquier fila inválida se rechaza completo.

## Definiciones

Cada KPI sigue el contrato de `AGENTS.md`.

| | Ticket promedio | Conversión de examen |
|---|---|---|
| Grano | tienda en el periodo declarado | tienda en el periodo declarado |
| Población | transacciones de venta del periodo | exámenes de la vista realizados en el periodo |
| Numerador | `ventas_importe` | `examenes_con_venta`: exámenes del periodo que tuvieron venta dentro de la ventana |
| Denominador | `transacciones` | `examenes` |
| Periodo | fechas declaradas para todo el archivo | mismas fechas, aplicadas a la fecha del examen |
| Cohorte y madurez | no aplica | ventana de conversión declarada en días (1–365); exámenes cercanos al fin del periodo pueden no haber madurado |
| Ausente y cero | `transacciones` es obligatorio; 0 transacciones da N/D | ambas columnas vacías = no medido; 0 exámenes = cero medido y da N/D |

Totales de una selección: se suman numeradores y denominadores y luego se divide. Así el resultado queda ponderado y no es el promedio simple de las tasas de cada tienda. En el ejemplo, ticket = 950 000 ÷ 350 = 2 714,29 MXN y conversión = 150 ÷ 270 = 55,6 %. La Tienda ficticia Sur no mide exámenes: cuenta en el ticket y queda fuera de la conversión, con un aviso.

`examenes_con_venta` no puede superar `examenes`. Esto detecta numeradores de otra cohorte, pero no lo prueba: quien prepara el archivo debe asegurar que ambas columnas describen los mismos exámenes y que la ventana declarada es la usada en la fuente. Sin ventana válida, la vista y la exportación muestran la conversión como N/D; el ticket sigue disponible.

Moneda: un código ISO 4217 igual en todas las filas, sin conversión. Importes y conteos enteros, sin separadores de miles ni decimales. Se admiten importes negativos del origen.

## Fuera de alcance

No hay comparaciones entre periodos, metas, series de tiempo, intervalos de confianza ni atribución de la venta a un examen concreto. La aplicación no consulta el POS ni el BI y no verifica la completitud de la carga.

## Verificación

24 pruebas de lógica en `tienda-tests.html` (también `node tienda-tests.js`), con fixtures ficticios. La integración de navegador cubre navegación, el control del ejemplo y 375 px; no hay todavía una suite de interfaz propia como en los otros módulos.
