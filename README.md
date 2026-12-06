# NFC labels for tea jars

A round, 3D printed label holder for the lid of a tea jar, with an NFC tag underneath. Hold your phone close
to it and the page for that tea opens, with its water temperature, what is in it and a brewing timer.

**[See the tea menu](https://enheragu.github.io/tea_tag/)** (the website is in Spanish)

![Tea menu and timer: before starting, until the minimum time, ready, and alarm](media/web.png)

## Printed part

| Exploded view | Assembled | From below |
|:----:|:----:|:----:|
| <img src="media/model_exploded.png" width="260" alt="Ring, label, base and NFC tag, separated"/> | <img src="media/model_assembly.png" width="260" alt="Assembled part with its label"/> | <img src="media/model_bottom.png" width="260" alt="NFC pocket in the base"/> |

The STL files in `model/stl/` are already in print position and need no supports:

| Part | What it is |
|---|---|
| `tea_tag_base.stl` | Glued to the lid, with the NFC pocket facing down |
| `tea_tag_ring.stl` | Snap-on ring that holds the label. Lift it with a fingernail at the notch |
| `tea_tag_cutting_template.stl` | Template for cutting the label: it frames what will be visible, and you draw around its edge |

Dimensions: 54 mm in diameter, 3 mm high, 50 mm label (47 mm visible), 25 × 0.8 mm NFC tag.

To change them, edit `model/tea_tag.scad` and run `model/export.sh`, which regenerates the STL files and the images of the part.
If the ring is loose, increase `snap_interference` in steps of 0.05; if it is hard to fit, decrease it.

A regular NFC tag does not usually work on a metal lid. Use an "on-metal" tag there, and adjust `nfc_thickness` to it.

## Website

The teas are listed in [`teas.yaml`](teas.yaml). When it changes on `main`, also if you edit it on GitHub, a GitHub Action
builds one page per tea and publishes the site. If the file has a mistake, the action fails with an explanation and the published site stays as it was.

- The menu can be filtered by loose tea or tea bags (`bolsita: true`).
- To add a tea, copy a block in `teas.yaml`. The fields are explained in the file itself.
- If you run out of a tea, set `activo: false`: it stays in the file, but it disappears from the menu and its page is deleted.
- The design is in `templates/`, and the icons and link preview image in `static/`. The built site is not stored in the repository.
- GitHub Pages must be set to *Settings → Pages → Source → GitHub Actions*.

To see the changes on your computer before pushing them:

```bash
python3 build.py                          # teas.yaml -> _site/  (needs pyyaml and jinja2)
python3 -m http.server -d _site 8000      # see it at http://localhost:8000
```

### Alarm

When a tea has a time range, a soft chime sounds at the minimum time and the alarm at the maximum.
On Android the phone also vibrates, as long as the page is visible. Websites cannot make an iPhone vibrate.

To test it without waiting, add `?segundos=20` to the address of a tea. This also shows a log that says whether
the browser cut the audio while the screen was locked. Some Android browsers may do so: the page detects it when you
come back, and next time it warns you not to lock the phone. Over https, it also keeps the screen on while brewing.

## NFC

Write a URL record with the address that `build.py` prints for each tea (for example, with the NFC Tools app).
For tea bags, a single tag on their box is enough: write the address of the menu, and choose the tea there.

Do not lock the tag against writing: that way you can rewrite it without removing it if you change the tea.
