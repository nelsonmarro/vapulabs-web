# Del caos al orden: animación de la creación

**Aprobado por Nelson el 2026-12-01.** Alude a la creación divina como luz que ordena el vacío, aplicada a cómo
Marro Labs crea software. Tono corporativo: sin figuras religiosas ni versículos, sin violencia ni historia personal.

## Secciones

| Sección | Momento | Animación |
|---|---|---|
| Hero | Hágase la luz | De la misma materia nace cualquier sistema: operación, plataforma, app móvil o agente de IA |
| Verith | La luz revela | Barrido de luz: del plano de líneas a la captura real |
| Servicios | Separación | Un bloque se divide en cuatro tarjetas |
| IA | Aliento | Un pulso enciende los patrones |
| Proyectos | Lo creado | La segunda captura emerge de la primera |
| Proceso | Los días de la obra | Línea de luz ligada al scroll |
| Filosofía, FAQ | Descanso | Sin animación |
| Contacto | El toque | Dos puntos de luz que se unen al enviar con éxito |

## Sistema visual

- Color, rojo que se calienta hasta ser luz: vacío `#0B0708`, rojo `#D41F1F`, brasa `#FF5A47`,
  incandescente `#FFB199`, luz `#FFF1E8`, alba `#F6F3F4`. Texto con contraste mínimo 4,5:1.
- Tipografía: Ysabeau (titulares), Geist (texto), Geist Mono (datos). Alojadas en el propio sitio.
- Se retiran las manchas del fondo, los puntos que parpadean, la consola y las rayas de las etiquetas.

## Hero

**Cambio aprobado el 2026-12-01:** la factura se retira porque daba a entender que Marro Labs solo hace facturación.

Cuatro sistemas de ejemplo, con siluetas distintas, formados por los mismos caracteres: **Operación** (tablero de
pedidos), **Plataforma** (portal de cursos), **App móvil** (visitas de un técnico) y **Agente de IA** (compra con
aprobación humana). Datos ficticios marcados «Ejemplo»; sin facturas ni nada dental. Cada partícula es un carácter real
del DOM; las que sobran dibujan el contorno.

- Primera carga: vacío, luz, forma, vida (5,5 s). Después se presentan los otros tres, una vez, y vuelve a Operación.
- «¿Qué quieres crear?»: pestañas accesibles. Elegir detiene la presentación y reordena los caracteres en 1,8 s.
  Un cambio a mitad de vuelo continúa desde la posición y la velocidad actuales, sin saltos.
- «Detener» durante la presentación y «Ver de nuevo» al final. La presentación espera con el cursor encima, fuera de
  pantalla y con la pestaña oculta.
- En reposo no se consumen cuadros. Cada mota mezcla dos celdas del atlas en la GPU; no se crean partículas al cambiar.
- Con movimiento reducido o sin WebGL las pestañas cambian al instante. Sin JS se ve el primer sistema.
- Si el equipo no mantiene el ritmo, baja la resolución y, en último caso, salta al final.
- Línea de tiempo pura en `timeline.mts`, con pruebas de llegada exacta, suavidad e interrupción.

## Orden

1. Hero, color y tipografía: aprobado por Nelson el 2026-12-01.
2. Secciones: plan en `docs/superpowers/plans/2026-12-01-escenas-secciones.md`. Cada escena se reproduce una vez al
   entrar en vista (Proceso sigue el scroll), solo con `transform` y `opacity`, y sin JS todo queda en su estado final.
3. Nada se publica sin el visto bueno de Nelson.
