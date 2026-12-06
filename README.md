# Etiquetas NFC para botes de té

Portaetiquetas redondo, impreso en 3D, para la tapa de un bote de té. Debajo lleva un NFC: al acercar
el móvil se abre la página de ese té, con su temperatura, lo que lleva y un temporizador de infusión.

**[Ver la carta de tés](https://enheragu.github.io/tea_tag/)**

![Carta y temporizador: antes de empezar, hasta el mínimo, en su punto y alarma](media/web.png)

## Pieza

| Despiece | Montada | Por debajo |
|:----:|:----:|:----:|
| <img src="media/model_exploded.png" width="260" alt="Aro, etiqueta, base y NFC por separado"/> | <img src="media/model_assembly.png" width="260" alt="Pieza montada con su etiqueta"/> | <img src="media/model_bottom.png" width="260" alt="Hueco del NFC en la base"/> |

Los STL de `model/stl/` están en posición de impresión y no necesitan soportes:

| Pieza | Qué es |
|---|---|
| `tea_tag_base.stl` | Va pegada a la tapa, con el hueco del NFC hacia abajo |
| `tea_tag_ring.stl` | Aro a presión que sujeta la etiqueta. Se saca con la uña por la muesca |
| `tea_tag_cutting_template.stl` | Plantilla: se ve lo que quedará a la vista y se marca el borde para recortar |

Medidas: 54 mm de diámetro, 3 mm de alto, etiqueta de 50 mm (47 visibles), NFC de 25 × 0,8 mm.

Para cambiarlas, edita `model/tea_tag.scad` y ejecuta `model/export.sh`, que regenera los STL y las imágenes de la pieza.
Si el aro queda flojo, sube `snap_interference` de 0,05 en 0,05; si cuesta ponerlo, bájalo.

## Web

```bash
python3 build.py                          # teas.yaml -> docs/  (necesita pyyaml y jinja2)
python3 -m http.server -d docs 8000       # verla en http://localhost:8000
```

- Para añadir un té, copia un bloque en `teas.yaml` y vuelve a generar. Los campos están explicados en el propio archivo.
- Si dejas de tener un té, ponle `activo: false`: se queda en el archivo, pero desaparece de la carta y se borra su página.
- `docs/` es lo que publica GitHub Pages (*Settings → Pages → Deploy from a branch → `main`, `/docs`*). No lo edites a mano: los cambios van en `teas.yaml` y `templates/`.

### Alarma

Con un rango de tiempo, suena un aviso suave al llegar al mínimo y la alarma al llegar al máximo.
En Android además vibra, si la página está a la vista. En iPhone las webs no pueden vibrar.

Para probarla sin esperar, añade `?segundos=20` a la dirección de un té. En ese modo aparece un registro
que dice si el navegador cortó el audio con la pantalla bloqueada. Algunos de Android lo hacen: la página lo detecta
al volver y la siguiente vez avisa de que no bloquees el móvil. Publicada con https, además mantiene la pantalla encendida.

## NFC

Graba un registro de tipo URL con la dirección que muestra `build.py` (por ejemplo, con la app NFC Tools).
No bloquees la etiqueta contra escritura: así puedes regrabarla sin despegarla si cambias de té.
