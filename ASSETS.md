# Asset and license manifest

This is an independent, noncommercial browser project. Duke Nukem, the original characters, levels, sounds and game data belong to their respective rights holders. Commercial distribution of this engine build requires resolving the Build license with its owner.

| Distributed item | Origin | Rights and distribution |
| --- | --- | --- |
| EDuke32 JS and WASM | DigitalCyberSoft EDuke32-WASM revision 6fef34c698c40706e88e025f3abcbecf8f00bfc5 with the local world-frame patch, built using Emscripten 6.0.5 | Mixed source notices. EDuke32 game code carries GPL v2. Ken Silverman's Build code carries separate noncommercial, free Internet distribution terms. Component notices accompany the corresponding source archive. |
| Engine sources | Source tree used for the build, Makefiles and linked Emscripten seam library | Available at `/engine/source.tar.gz`. Unused platform bitmap and icon assets are excluded. The build script pins the full upstream tree and explicitly clears GAME_DATA. |
| Original game archive | Imported by a player in the New Game dialog | Browser-local IndexedDB and in-memory engine filesystem. No GRP, CON, VOC, ART, MAP or original music is shipped. The upstream shareware distribution terms require the complete unchanged original distribution. |
| Hollywood cover and skyline | ImageGen artwork generated for this implementation | Project-specific imagery. The main menu uses generated key art with runtime heat/reflection animation and particles. |
| Façade and four-material atlas | ImageGen textures generated for this implementation | WebP textures with a mipmapped ETC1S KTX2 façade. The WebP façade is the decompression fallback. `scripts/surfaces.py` derives the packed roughness, ambient occlusion and height channels from the atlas. |
| Service pistol and hands | Programmatically authored geometry in world.ts and scripts/models.mjs | Generated project-specific GLB. |
| Street, theater, vegetation, vehicles, launcher, casing, posters, grime and signs | Procedural geometry, text, textures and meshes in the project | Project-specific assets. |
| Pursuer and Warden enemies | Meshy Text to 3D and 2K PBR refinement from original project prompts, decimated in Blender and resized for web delivery | Original project designs. The game rigs the exported meshes with six bones for patrol, charge and hit animations. |
| Textured Boulevard assets | Meshy Text to 3D and 4K PBR refinement from original project prompts. Sidearm, sedan, energy crate and vertical cinema sign. | Meshy-generated project assets. Game GLBs use decimated geometry and 1K maps. The 4K reference exports are kept outside the repository. |
| Destructible street props and litter | Authored geometry, materials and bounded physics in src/street-physics.ts | Project-specific glass stages, bent steel rails, splintered wood and street debris. |
| Encounter audio | Web Audio noise buffers, filters, oscillators and generated stereo impulse response | Generated on-device. Original campaign audio comes from the user's archive via EDuke32. |
| Three.js | npm three 0.187.0 | MIT. See public/licenses/three.txt. |
| Basis transcoder | Distributed with Three.js from Binomial Basis Universal | Apache 2.0. See public/licenses/basis-apache-2.txt and public/basis/README.md. |
| Barlow, Barlow Condensed, IBM Plex Mono | Self-hosted WOFF and WOFF2 from Fontsource | SIL Open Font License 1.1. Full notices are in public/licenses. |
| Menu mark, touch glyphs, PWA launcher icons and grit | Authored SVG paths and seeded procedural image | Project-specific interface elements. |

“Build Engine & Tools” Copyright (c) 1993–1997 Ken Silverman. Ken Silverman's official web site is http://www.advsys.net/ken. See the included buildlic.txt for license information.

The game presents source and license links in Controls → Source and credits and at `/licenses.html`.

## Source references

- [Original Duke Nukem 3D v1.5 source release and data notice](https://github.com/videogamepreservation/dukenukem3d/blob/master/README.TXT)
- [Pinned EDuke32-WASM source](https://github.com/DigitalCyberSoft/eduke32-wasm/tree/6fef34c698c40706e88e025f3abcbecf8f00bfc5)
- [Shareware distribution license](https://github.com/DigitalCyberSoft/eduke32-wasm/blob/6fef34c698c40706e88e025f3abcbecf8f00bfc5/assets/shareware/LICENSE.TXT)
