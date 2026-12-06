#!/bin/bash
# Exporta las tres piezas a stl/, ya colocadas en posición de impresión (sin soportes),
# y las imágenes del README a ../media/
cd "$(dirname "$0")" || exit 1
OPENSCAD=${OPENSCAD:-openscad}
mkdir -p stl

$OPENSCAD -o stl/tea_tag_base.stl -D 'export="B"' tea_tag.scad
$OPENSCAD -o stl/tea_tag_ring.stl -D 'export="R"' tea_tag.scad
$OPENSCAD -o stl/tea_tag_cutting_template.stl -D 'export="T"' tea_tag.scad

VIEW="--imgsize=800,800 --colorscheme=Tomorrow"
$OPENSCAD -o ../media/model_exploded.png $VIEW --camera=0,0,17,62,0,20,290 -D 'export="E"' tea_tag.scad
$OPENSCAD -o ../media/model_assembly.png $VIEW --camera=0,0,0,50,0,20,170 -D 'export="A"' tea_tag.scad
$OPENSCAD -o ../media/model_bottom.png $VIEW --camera=0,0,0,50,0,20,170 -D 'export="U"' tea_tag.scad
