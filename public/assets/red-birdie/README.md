# Red Birdie task objects

Photo-referenced reconstruction from the user's eight photographs and the
supplied `RedBirdie_Asset` prototype. The front retains its original artwork
and photo-traced window. The lid, rear and side panels are rebuilt with actual
cut geometry. Coated outer board, inner stock, cut edges and score lines have
separate surfaces. The rear albedo no longer contains a photographed fake flap;
its university mark uses the identical, sharper photographed front mark.

The plush uses a padded belly with its photographed print and shallow eye
patches following the curved face. Its embroidered eyes and fine cloth grain
come from the real photographs. Dense short-pile geometry, feather lobes,
toe seams, felt crest/tail and a back seam provide detail at other angles.

The carton and plush are **two separate free rigid bodies** in Scene 2:
`package_box` and `toy_plush`. The lid, scored tongue and two folding flaps are
articulated parts of the carton. Closed is the initial state, with the tongue
seated inside the rear wall and the toy on the inner floor. The turned-out rear
paper lip remains part of the rear wall when the lid opens. The transparent
front sheet also belongs to the carton. The container is hollow, with a
continuous front barrier for that sheet.

Both handles have real panel perforations, red paper reinforcement rings,
inside knots, through-wall stems, three-strand plaits and fine yarn ridges.
Each loop uses ten ball-jointed links: one end is attached to the box and the
other is constrained to its second anchor. Ctrl+drag on the native cord meshes
therefore bends the handle and transmits forces to the carton.

The carton and plush use a uniform 0.90 scene scale. The carton dimensions are
0.198 × 0.171 × 0.288 m, reduced from the estimated 0.22 × 0.19 × 0.32 m prototype.
Meshes, colliders, hinge offsets and contact margins share the same scale;
masses and inertias preserve density. These are not measured dimensions.
The assets use metres, Z up, and -Y forward. All object meshes and
textures are locally hosted; no remote asset service is required.

Use **Package → Open box / Close box**. Opening first folds the tongue inward
to clear the receiving rim, then raises the lid, opens the side flaps and
unfolds the tongue. Closing reverses these operations and seats the tongue
after the lid is down. Transitions use actual hinge positions, not wall-clock
animation. **Inspect object / Inspect closure / Inspect handles / Overview**
provide close views.
Ctrl+click and drag applies physical forces to the selected object. Simulation
reset restores the toy inside the closed carton along with the four arms.

Rebuild with `python3 scripts/build-red-birdie.py` (NumPy and Pillow), with the
original `redbird/` and `RedBirdie_Asset/` deliveries at the project root.
Those original deliveries are preserved locally; the optimized meshes,
derived textures and MJCF files in this directory are the published assets.

Paper uses hinged rigid pieces, cord uses linked rigid segments, and the plush
uses rigid collision proxies. Real paper/yarn strain, snap forces and material
parameters have not been experimentally calibrated. The geometry/contact and
open/close tests are distinct from autonomous robot unboxing evaluation.
