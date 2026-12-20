# RallyRush 6.0 – third-party graphics

Poly Haven assets are CC0 (https://polyhaven.com/license). Downloaded from the Poly Haven API. The actual photo texture JPEGs (4K color maps for gravel road, rocky trail, forest ground; 2K grass and normal maps) are bundled and sampled in the terrain shader. Mobile texture quality downsamples uploads to 1024 pixels; High 2048 and Ultra up to 4096. 
- https://polyhaven.com/a/gravel_road
- https://polyhaven.com/a/rocky_trail
- https://polyhaven.com/a/forest_ground_04
- https://polyhaven.com/a/grass_ground
- https://polyhaven.com/a/rock_moss_set_01 (three meshes decimated in Blender)
- https://polyhaven.com/a/tree_stump_01 (decimated)
- https://polyhaven.com/a/concrete_road_barrier (decimated)
- https://polyhaven.com/a/pine_sapling_small (trunk mesh and rendered foliage billboard derived from model)

Rally hatchback: tevy, CC0 1.0, LOD1 model https://tevy.dev/models/rally-car (download https://tevy.dev/models/rally-car/v1/lod1.glb). Converted compressed glTF geometry into static mobile vertex buffers, including original material colors and separately articulated wheels. Original KTX2 maps not shipped/sampled; the existing vehicle shader provides lighting. Meshoptimizer decoder (MIT) was used only during conversion, not distributed in game.
The original three RallyRush vehicle designs and game rules are retained. The imported vehicle is the default fourth option.

Version 6.0 additional licensed assets:
- Poly Haven, asphalt_02 2K diffuse and GL normal maps, CC0: https://polyhaven.com/a/asphalt_02
- ReadeOnly, "engine_idle_loop.wav", CC0 1.0: https://freesound.org/people/ReadeOnly/sounds/186935/ — preview downloaded, converted to mono 24 kHz, trimmed, level-normalized and crossfaded for seamless looping.
- JustInvoke, "Engine Loop 1", CC BY 4.0: https://freesound.org/people/JustInvoke/sounds/446117/ — preview downloaded, converted to mono 24 kHz, trimmed, level-normalized and crossfaded for seamless looping. License: https://creativecommons.org/licenses/by/4.0/. Playback speed and level modulated during play.
- All new route geometry, projected shadows, gameplay, synthetic supplementary audio, and road furniture are original to RallyRush. 
