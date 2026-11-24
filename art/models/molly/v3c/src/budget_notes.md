
## How the head is made (variant C: procedural, no base mesh, no external meshes)
- **Skin**: one grid (azimuth x latitude), dense on the face (4 degree steps over +-72 degrees), coarse at the back; faces that are always under the hair (crown, nape, back) are dropped. Shape = super-ellipsoid skull + jaw taper + 18 anisotropic gaussian "proportional-edit" brushes (brow ridge, eye sockets, nose bridge / body / tip / alae, apple cheeks, cheekbones, philtrum, lip pads, mentolabial sulcus, chin, nasolabial folds, jaw). The same analytic surface `y_surf(x, z)` is used to place every overlay, so all poses keep identical topology (morph targets).
- **Eyes**: sclera cap, iris dome with cornea bulge (radial iris map, gloss roughness), pupil disc (size = morph), glint disc; upper and lower **lids as geometry** (spherical shells about the up / down axes, margin angle per pose, lash-line gradient, lid thickness strip, 6 lash cards per upper lid); blink = lids close.
- **Mouth**: upper and lower lip lofts (cupid's bow, vermilion bulge), cavity patch + teeth strip + tongue gradient that open with the pose, skin dents under the opening (so the mouth reads as a hole, not a decal).
- **Ears** (rim + concha), **brows** (tapered ribbons on the surface, follow the brow ridge), neck.
- **Face texture**: 512 x 512 skin map inside the 1024 atlas (planar front projection): cheeks, warm lids, under-eye, nostrils, alae, mouth corners, nose tip. Skin colour is `#F3C9B4` (STYLE_LOCK says `#F6D3C2`; the render under our lights reads paler than canon, so the skin was warmed by hand and the face map uses the same base so lids, ears, hands and neck match).
- **Hair**: scalp cap with radial lock grooves, parting groove, rolled front edge; back hair = one cloak surface with lock ripples and a scalloped hem; two plaits (14 rings, alternating radius, diagonal band texture); headband and bow re-fitted to the new skull; goggles re-fitted (separate mesh, kept).

## Hand-made decisions (everything else is script)
- Head scale 1.2 about the head centre so the head is about 1/5 of the height (canon) and the neck is short.
- Body, clothes, rig, 8 retargeted clips are v2's scripts (copied into this folder); legs / shoes use the light settings and the coat-front flaps and emblem dot were removed to pay for the face.
- Emotion morphs: `happy, laugh, surprised, thinking, sad, determined (angry), blink, mouth_open`.

## Honest read against the canon face
See `renders/molly_face_vs_canon.png`. The proportions, almond eyes with irises, lids, lashes, nose and sculpted lips now read as a semi-realistic child, no longer a puppet. Still short of canon: (1) hair is a smooth helmet with few grooves, canon has fine swept strands and chunky three-strand plaits; (2) skin has no subsurface warmth or baked AO, so it reads as clay; (3) cheeks and chin are slightly less full than canon; (4) the bow is a faceted blob, canon's is a soft folded bow; (5) braids look like bumpy tubes; (6) hands are still the v2 mitts with fingers.
