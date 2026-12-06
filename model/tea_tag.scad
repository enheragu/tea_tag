/**
 * Round label holder with NFC tag for tea jar lids.
 *
 *   ring  ->  snaps over the base and holds the paper label by its edge
 *   base  ->  glued to the lid, NFC pocket open from below
 *
 * z = 0 is the lid surface.
 */

/** [Lid] **/
lid_diameter = 54.9; // in mm
lid_margin = 0.45; // gap between the ring and the lid edge, per side

/** [NFC Tag dimensions] (same tag as 030_nfc_keyring) **/
nfc_diameter = 25; // in mm
nfc_thickness = 0.8; // in mm
nfc_tolerance = 0.4;

/** [Label] **/
label_thickness = 0.2; // room for the paper
label_overlap = 1.5; // how much of the label is hidden under the ring, per side

/** [Body] **/
floor_thickness = 0.8; // plastic between NFC and label
lip_thickness = 0.8; // ring front face
wall_width = 1.6; // ring side wall (4 perimeters with a 0.4 nozzle)
ring_lift = 0.2; // ring does not touch the lid, so that it really presses the label

/** [Snap fit] **/
clearance = 0.25; // radial gap between base and ring. Also lets the ring flex
snap_interference = 0.25; // Too loose: increase. Too hard: decrease. (steps of 0.05)
snap_count = 3; // with 3 the ring flexes, with more (or a full ridge) it gets too stiff
snap_angle = 16; // degrees covered by each bump
snap_z = 1.2; // height of the bump center
groove_slack = 0.05;

/** [Opening notch] **/
notch_depth = 0.9; // only the outer part of the wall, the inner part keeps holding the bumps
notch_height = 0.8;

/** [Other] **/
template_thickness = 1.2;
fn = 180;

export = "A"; //[A:Assembly, E:Exploded view, U:Assembly upside down, X:Assembly section, B:Base (print position), R:Ring (print position), T:Label cutting template]

// Small quantity to ensure cutting through
epsilon = 0.01;

/** Derived dimensions **/
ring_outer_d = lid_diameter - lid_margin*2;
ring_inner_d = ring_outer_d - wall_width*2;
base_d = ring_inner_d - clearance*2;
label_d = floor(base_d); // cut the label to this diameter
window_d = label_d - label_overlap*2; // visible part
pocket_d = nfc_diameter + nfc_tolerance*2;
pocket_h = nfc_thickness + nfc_tolerance;
base_h = pocket_h + floor_thickness;
total_h = base_h + label_thickness + lip_thickness;
snap_protrusion = clearance + snap_interference;

echo(str("Ring outer diameter: ", ring_outer_d, " mm"));
echo(str("Total height: ", total_h, " mm"));
echo(str("Cut the label to: ", label_d, " mm, visible: ", window_d, " mm"));

assert(snap_z - snap_protrusion >= 0.4 && snap_z + snap_protrusion <= base_h - 0.2, "Snap bump does not fit in the base height");
assert(wall_width - snap_interference - groove_slack >= 1.2, "Ring wall too thin behind the groove");

// Ridge with 45 degree flanks, so that it prints without supports
module ridge_profile(r, protrusion)
{
    root = 0.3; // overlap with the body. Keep it small or the groove reaches the ring lip
    polygon([
        [r - root, snap_z - protrusion - root],
        [r + protrusion, snap_z],
        [r - root, snap_z + protrusion + root]
    ]);
}

module base()
{
    chamfer = 0.3;
    r = base_d/2;

    difference()
    {
        union()
        {
            rotate_extrude($fn = fn)
            polygon([[0, 0], [r - chamfer, 0], [r, chamfer], [r, base_h - chamfer], [r - chamfer, base_h], [0, base_h]]);

            for (i = [0:snap_count - 1])
            rotate([0, 0, i*360/snap_count - snap_angle/2])
            rotate_extrude(angle = snap_angle, $fn = fn)
            ridge_profile(r, snap_protrusion);
        }
        translate([0, 0, -epsilon])
        cylinder(h = pocket_h + epsilon, d = pocket_d, $fn = fn);
    }
}

module ring()
{
    chamfer_top = 0.5;
    chamfer_in = 0.3;
    ri = ring_inner_d/2;
    ro = ring_outer_d/2;
    rw = window_d/2;

    difference()
    {
        rotate_extrude($fn = fn)
        difference()
        {
            polygon([
                [ri + chamfer_in, ring_lift],
                [ro, ring_lift],
                [ro, total_h - chamfer_top],
                [ro - chamfer_top, total_h],
                [rw + chamfer_top, total_h],
                [rw, total_h - chamfer_top],
                [rw, total_h - lip_thickness],
                [ri, total_h - lip_thickness],
                [ri, ring_lift + chamfer_in]
            ]);
            // Full groove: the ring can be placed in any orientation
            ridge_profile(ri, snap_interference + groove_slack);
        }

        // Notch to lift the ring with a nail
        rotate([0, 0, 180/snap_count])
        translate([ro - notch_depth, -ro, 0])
        cube([ro, ro*2, ring_lift + notch_height]);
    }
}

// Put it over the label to choose what will be visible, and draw around it
module cutting_template()
{
    difference()
    {
        cylinder(h = template_thickness, d = label_d, $fn = fn);
        translate([0, 0, -epsilon])
        cylinder(h = template_thickness + epsilon*2, d = window_d, $fn = fn);
    }
}

module label()
{
    color("wheat") cylinder(h = label_thickness/2, d = label_d, $fn = fn);
    color("dimgray") translate([0, 0, label_thickness/2]) linear_extrude(0.05)
    {
        translate([0, 5]) text("Milky Oolong", size = 4.5, halign = "center", valign = "center");
        translate([0, -6]) text("80°    3'", size = 4.5, halign = "center", valign = "center");
    }
}

// gap: vertical distance between parts, for the exploded view
module assembly(gap = 0)
{
    color("steelblue") translate([0, 0, nfc_tolerance - gap*0.8]) cylinder(h = nfc_thickness, d = nfc_diameter, $fn = fn);
    color("orange") base();
    translate([0, 0, base_h + gap]) label();
    color("seagreen") translate([0, 0, gap*2]) ring();
}

if (export == "A") {
    assembly();
} else if (export == "E") {
    assembly(gap = 26);
} else if (export == "U") {
    rotate([180, 0, 0]) assembly();
} else if (export == "X") {
    // Cut through the center of a bump
    difference()
    {
        assembly();
        translate([-100, -200, -1]) cube([200, 200, 50]);
    }
} else if (export == "B") {
    translate([0, 0, base_h]) rotate([180, 0, 0]) base();
} else if (export == "R") {
    translate([0, 0, total_h]) rotate([180, 0, 0]) ring();
} else if (export == "T") {
    cutting_template();
} else if (export == "CHECK") {
    // Must be empty: the parts do not collide once assembled
    intersection() { base(); ring(); }
}
