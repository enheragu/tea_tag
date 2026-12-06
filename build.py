#!/usr/bin/env python3
"""Genera la web estática en _site/ a partir de teas.yaml."""
import re
import shutil
import sys
from pathlib import Path

import yaml
from jinja2 import Environment, FileSystemLoader, StrictUndefined

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "_site"
REQUIRED = {"id", "nombre", "categoria", "temperatura"}
DEFAULTS = {"activo": True, "ecologico": False, "bolsita": False, "marca": "", "descripcion": "", "ingredientes": ""}
OPTIONAL = DEFAULTS.keys() | {"color", "minutos", "infusiones"}


def is_number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and value > 0


def check_color(color):
    if not re.fullmatch(r"#[0-9a-fA-F]{6}", str(color)):
        raise ValueError('el color debe ser como "#d9a334" (entre comillas)')


def steep(value):
    """3 -> un solo límite; [3, 5] -> mínimo y máximo. Devuelve segundos y texto."""
    if is_number(value):
        low = high = value
    elif isinstance(value, list) and len(value) == 2 and all(map(is_number, value)) and value[0] < value[1]:
        low, high = value
    else:
        raise ValueError("cada tiempo debe ser un número de minutos o un rango [mínimo, máximo]")
    text = "–".join(f"{m:g}".replace(".", ",") for m in ([low] if low == high else [low, high]))
    return {"min": round(low * 60), "max": round(high * 60), "text": text}


def steeps(tea):
    if ("minutos" in tea) == ("infusiones" in tea):
        raise ValueError('pon "minutos" o "infusiones" (solo uno de los dos)')
    if "minutos" in tea:
        return [steep(tea["minutos"])]
    if not (isinstance(tea["infusiones"], list) and tea["infusiones"]):
        raise ValueError('"infusiones" debe ser una lista con un tiempo por infusión, p. ej. [3, 4]')
    return [steep(value) for value in tea["infusiones"]]


def check_tea(tea, categories, seen):
    if missing := REQUIRED - tea.keys():
        raise ValueError(f"falta {', '.join(sorted(missing))}")
    if unknown := tea.keys() - REQUIRED - OPTIONAL:
        raise ValueError(f"campo desconocido: {', '.join(sorted(unknown))}")
    if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", str(tea["id"])):
        raise ValueError("el id solo admite minúsculas sin tilde, números y guiones")
    if tea["id"] in seen:
        raise ValueError("id repetido")
    seen.add(tea["id"])
    if tea["categoria"] not in categories:
        raise ValueError(f"categoría desconocida: {tea['categoria']} (hay: {', '.join(categories)})")
    if not is_number(tea["temperatura"]):
        raise ValueError("la temperatura debe ser un número")
    for flag in ("activo", "ecologico", "bolsita"):
        if not isinstance(tea.get(flag, True), bool):
            raise ValueError(f'"{flag}" debe ser true o false')

    category = categories[tea["categoria"]]
    tea = {**DEFAULTS, "color": category["color"], **tea, "tiempos": steeps(tea)}
    check_color(tea["color"])
    tea["tipo"] = " · ".join(filter(None, [category["nombre"], tea["marca"], tea["ecologico"] and "Ecológico"]))
    cold = tea["temperatura"] < 30
    tea["agua"] = f"Agua fría, {tea['temperatura']} °C" if cold else f"Agua a {tea['temperatura']} °C"
    times = " y ".join(t["text"] for t in tea["tiempos"])
    tea["resumen"] = f"{tea['agua']}, {times} min. {tea['ingredientes'] or tea['descripcion']}".strip()
    tea["agua_corta"] = "Fría" if cold else f"{tea['temperatura']} °C"
    return tea


def load():
    config = yaml.safe_load((ROOT / "teas.yaml").read_text(encoding="utf-8"))
    categories = config["categorias"]
    errors, seen, teas = [], set(), []
    for key, category in categories.items():
        try:
            check_color(category["color"])
        except ValueError as error:
            errors.append(f"  categoría {key}: {error}")
    for position, tea in enumerate(config["tes"], 1):
        try:
            teas.append(check_tea(tea, categories, seen))
        except ValueError as error:
            errors.append(f"  {tea.get('id') or f'té nº {position}'}: {error}")
    if errors:
        sys.exit("Errores en teas.yaml:\n" + "\n".join(errors))
    return (config.get("url") or "").rstrip("/"), categories, teas


def main():
    url, categories, all_teas = load()
    teas = [tea for tea in all_teas if tea["activo"]]
    sections = [
        {**category, "tes": [tea for tea in teas if tea["categoria"] == key]}
        for key, category in categories.items()
    ]
    env = Environment(
        loader=FileSystemLoader(ROOT / "templates"),
        autoescape=True, undefined=StrictUndefined, trim_blocks=True, lstrip_blocks=True,
    )

    shutil.rmtree(OUT, ignore_errors=True)
    shutil.copytree(ROOT / "static", OUT)  # iconos e imagen para compartir
    index = env.get_template("index.html").render(sections=[s for s in sections if s["tes"]], url=url)
    (OUT / "index.html").write_text(index, encoding="utf-8")

    page = env.get_template("tea.html")
    for tea in teas:
        folder = OUT / tea["id"]
        folder.mkdir()
        (folder / "index.html").write_text(page.render(tea=tea, url=url), encoding="utf-8")

    print(f"{len(teas)} tés generados en {OUT.relative_to(ROOT)}/. Dirección para cada NFC:")
    for tea in teas:
        print(f"  {tea['nombre']:<32} {url or '<url>'}/{tea['id']}/")
    print(f"  {'Carta completa':<32} {url or '<url>'}/")
    if inactive := [tea["nombre"] for tea in all_teas if not tea["activo"]]:
        print(f"Desactivados: {', '.join(inactive)}")


if __name__ == "__main__":
    main()
