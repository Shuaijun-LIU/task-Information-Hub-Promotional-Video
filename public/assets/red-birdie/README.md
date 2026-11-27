# Red Birdie task objects

Photo-referenced reconstruction from the user's eight photographs and the
supplied `RedBirdie_Asset` prototype. The carton retains its photographed
artwork, photo-traced front opening and printed university marks. The plush has a
rounder body, padded white belly with the photographed print, separate
3D eye rings, three-lobed wings, toe seams, felt crest/tail, short pile
fibers and a back seam. The carton handles use braided strands.

The carton and plush are **two separate free rigid bodies** in Scene 2:
`package_box` and `toy_plush`. The lid and two folding flaps are articulated
parts of the carton. Closed is the initial state, with the toy on the inner
floor. The clear front window belongs to the carton. Collision primitives
keep the container hollow, with a continuous front barrier for the PET sheet.
The plush uses a rigid contact approximation of its soft filling.

The carton and plush use a uniform 0.90 scene scale. The carton dimensions are
0.198 × 0.171 × 0.288 m, reduced from the estimated 0.22 × 0.19 × 0.32 m prototype.
Meshes, colliders, hinge offsets and contact margins share the same scale;
masses and inertias preserve density. These are not measured dimensions.
The assets use metres, Z up, and -Y forward. All object meshes and
textures are locally hosted; no remote asset service is required.

Use **Package → Open box / Close box** and **Inspect object / Overview**.
Ctrl+click and drag applies physical forces to the selected object. Simulation
reset restores the toy inside the closed carton along with the four arms.

Rebuild with `python3 scripts/build-red-birdie.py` (NumPy and Pillow), with the
original `redbird/` and `RedBirdie_Asset/` deliveries at the project root.
Those original deliveries are preserved locally; the optimized meshes,
derived textures and MJCF files in this directory are the published assets.

The lid, tuck tab, rear wall and folding-flap topology are inherited from the
prototype. The top-photo direction is aligned with the rear closure, but the
semicircular thumb notch and rear receiving cut-out have not
been rebuilt as actual openings. The tab is fixed to the lid. The three
servos provide open/close presentation controls, not a paper snap-lock or a
validated robotic unlocking task. Passing dynamics tests establishes loading,
containment and motion, not photographic accuracy of the closure.
