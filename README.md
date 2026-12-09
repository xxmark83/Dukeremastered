# Duke Nukem 3D · Ultra Remastered

A playable browser vertical slice with a native WebGPU presentation path, an EDuke32 WebAssembly campaign, and an original standalone Hollywood boulevard encounter.

## Play

Select **New Game → Play Boulevard Encounter** to enter the standalone scene immediately. Clear five defenders, open the theater door and activate the box-office switch. The service cabinets conceal a supply cache.

Select **New Game → Import DUKE3D.GRP** for the original campaign. Choose a level and launch it. The importer validates the archive directory and discovers episode-one maps locally. The import stays on the device. EDuke32 owns movement, collision, scripts, AI, doors, elevators, secrets, sound, inventory, saves and level transitions.

| Action | Boulevard | Original campaign |
| --- | --- | --- |
| Move and aim | WASD, mouse or arrow keys | EDuke32 bindings |
| Fire | Left click or gamepad RT | EDuke32 bindings |
| Weapon, reload | 1 pistol, 2 rocket launcher, R reload | Original weapon inventory |
| Jump, sprint, use | Space, Shift, E | EDuke32 bindings |
| Save or load | Escape → Save Game, Main Menu → Load Game | EDuke32 Escape menu |
| Compare graphics | Modern or classic-style HUD in Settings | F8 toggles native enhancement |
| Return | Pause → Main Menu | F10 |
| Touch | Floating movement stick, drag to look or fire, sprint, precision aim, jump, crouch, reload, swap and use | Shared touch HUD wired into EDuke32 input. Original weapons reload automatically. |

The original campaign writes its save files to the virtual filesystem. The browser mirrors save and configuration changes to IndexedDB. The standalone encounter uses a versioned local save slot.

## Install and use the mobile controls

Open the production URL on the device. Use the install button in the main menu or **Settings → App installation**. In Safari on iPhone or iPad, use **Share → Add to Home Screen** and enable **Open as Web App** when offered. The game requests landscape in standalone mode and also supports portrait.

The installation panel reports when both game modes have been cached. Open the game online once and wait for **Ready for offline play on this device** before disconnecting. The original campaign also needs the player's local GRP. Import it from inside the installed app if the platform gives the app separate storage. Imported archives and saves stay on the device. The service worker installs whole versioned builds and applies updates after open game windows close.

Touch anywhere on the movement half to place the stick. Push farther forward to sprint. Swipe the opposite half to look, or hold and drag Fire to shoot while tracking a target. Tap the reticle for tighter aim and lower look sensitivity. **Controls → Touch controls** offers handedness, size, opacity, sensitivity and a draggable button editor. Layouts are saved separately for portrait, landscape and each hand.

## Run and deploy

The menu footer shows the release version from `package.json` and the seven-character Git revision of the build. Vercel uses its commit environment variable. Source archives built without Git show `local`.


Use Node 24, then run `npm ci` and `npm run dev`. The development server listens on port 3000. Use HTTPS or localhost for WebGPU, motion sensors and pointer capture.

`npm run build` type-checks the application and produces `dist/`. `npm run preview` serves the production output. Vercel can import the project directory using the checked-in Vite configuration with output directory `dist`. All runtime resources are served from the same origin. Shader compilation, texture transcoding and original game-data access happen on the client.

## Original engine integration

The April 2003 source release targets Watcom and DOS. The inspected EDuke32-WASM fork already ports the blocking engine loop, input, audio and classic renderer through Emscripten and SDL. Its public repository was unarchived, with a December 3, 2026 push at inspection. GitHub supplied no repository-wide license classification. The source notices and Build license apply at the component level.

The project pins revision `6fef34c698c40706e88e025f3abcbecf8f00bfc5`. It compiles with the upstream NETDUKE32 build flag because that revision references network symbols in gameplay code. The browser shell runs single-player and includes no multiplayer transport bundle. The binary contains no preloaded game archive.

The local engine patch streams camera and weapon state, clipped opaque surface tags, visible sector boundaries, wall endpoints, sampled slope heights, enemy transforms and effect emitters. JavaScript copies retained state before WASM memory can grow. Reused GPU vertex buffers hold the triangulated sectors and portal bands. The original sprite and HUD coverage mask preserves overlays when replacing selected world materials.

The native renderer uses a depth prepass, bounded six-step parallax occlusion on selected near surfaces, packed roughness and ambient occlusion, dynamic relighting, a city panorama, screen-space wet reflections, water distortion, near-depth occlusion, GLB pistol presentation and compute-driven sparks. Live explosion and flame emitters drive lights and volume integration. F8 returns to the underlying software renderer. The classic renderer also handles fallback when the native pipeline cannot initialize.

Source and component terms are in [ASSETS.md](ASSETS.md). To rebuild the engine, activate Emscripten 6.0.5 and run `engine/build.sh`.

## Standalone rendering and gameplay

The boulevard is a newly authored combat encounter. It has a walk-in theater, sliding door, shattering windows, destructible barrels, pistol and rocket combat, a hidden cache, enemy projectiles, death and victory conditions. It uses its own simulation.

The first defender is an original articulated security droid. A rising charge tone, raised weapon and amber emitter signal its next shot. Damage bends the upper body away from the contact side. Warm marquee light and a cooler street light outline its armor. The pistol uses independent slide and support-hand assemblies, a reduced recoil profile while aiming and audible ejected casings in the Boulevard. The native campaign renderer animates the same pistol model using EDuke32 weapon state.

The standalone encounter uses new textured Meshy Pursuer and Warden robots alongside the first-person pistol, patrol sedan, supply cache and vertical cinema sign. The delivery GLBs use 1K PBR maps. The pistol uses animated hand and slide assemblies. Both robots use six-bone rigs. The larger source exports are retained separately.

The cinema canopy can collapse during an encounter. Hit the red **Canopy Relay** three times with the pistol or cause a nearby in-game explosion. The fallen canopy blocks the front entrance and opens both side gates. Follow either alley to the box office. Dust drifts across the street, damaged lighting flickers, and the saved encounter retains the route change. A patrol drone sweeps the skyline and street with a moving searchlight.

The first droid patrols the street and telegraphs its attack once it spots you. After the canopy falls, surviving outside defenders without a line of sight reposition toward the side alleys. Clear the first five enemies, activate the box-office switch, defeat two reinforcements, then return to the green extraction ring in the street and use it. The switch creates an automatic checkpoint. Resume it from **Load Game** or retry it after defeat.

Loose cans, boxes and bottles can be kicked or moved by blasts. A strong impact spills nearby bins. The north sidewalk features breakable glass, steel railings and wood barriers. Damage swaps to material-specific shapes and collision bounds. Important fragments, loose prop positions and moving bodies are restored by saves. Wind moves selected paper scraps. Fixed litter and curb puddles are drawn in batches, with at most 28 active loose bodies.

**Boulevard weather** in Settings selects dry streets, rain or a storm for the next encounter. Rain streaks and puddle ripples run in batched draw calls. The arcade and cinema canopy shelter their interiors and soften the outdoor ambience. The arcade adds five walkable bays with arched openings and solid pillars. Layered rooflines and the cinema lobby's ceiling ribs give the boulevard a more varied silhouette and interior.

Three.js WebGPURenderer runs the scene through TSL materials and post-processing. Features include ACES tone mapping, PBR, image-based lighting, a live street reflection pass, transmissive glass, dynamic shadows, GPU spark integration, ray-marched fire and smoke, shell casings, localized impact marks, explosions, camera shake, synthesized audio and indoor reverberation. Settings expose temporal AA, indirect light, ambient occlusion, motion blur, depth of field, bloom and diagnostics. Expensive post effects are opt-in.

Four presets vary render scale, shadow resolution and particle pool size. Render scale responds to measured frame time. Fixed geometry is merged by material. Texture workers transcode the KTX2 façade on supported GPUs. Diagnostics report application frame time and GPU duration when timestamp queries are available. The glTF model generation command is `npm run assets:models`.

## Verification

Run `npm test` for archive validation, portal and slope geometry, asset formats and content packaging. Run a server, set `BASE_URL` to it, and invoke the following browser checks with Chromium available. Set `CHROMIUM` to override the Chromium executable path in the test scripts.

- `npm run test:browser` exercises settings, responsive menus, shooting, movement and the save slot.
- `DUKE_GRP=/path/to/DUKE3D.GRP node tests/mobile-pwa.mjs` uses a temporary Chromium profile to check installability, offline launch, multitouch gestures, HUD editing and live original campaign input against the production preview.
- `node tests/street.mjs` checks material damage, persistent fragments and loose body motion in Chromium.
- `node tests/finale.mjs` checks the box-office checkpoint, reinforcement fight and extraction in Chromium.
- `node tests/collapse.mjs` checks the canopy relay, rubble collision, both service entrances and save compatibility in Chromium.
- `node tests/encounter-features.mjs` exercises cinematic effects, rocket ammunition, touch firing and pause.
- `node tests/graphics.mjs` captures the individual graphics options.
- `DUKE_GRP=/path/to/DUKE3D.GRP ALL_MAPS=1 npm run test:campaign` imports the local archive, checks the engine's active level, verifies streamed geometry and tests classic comparison.
- `python tests/visual.py` compares menu captures against small reference images and checks encounter contrast. This optional image check requires Pillow.

## Scope and limits

The menu uses animated key art. The original campaign combines native replacement passes with original sector rasterization, sprites and HUD compositing. The imported campaign uses its source sprites for enemies. The standalone mission uses the new robots and preset damage stages for interactive props. Full-body ragdolls, per-vertex dynamic material deformation, full texture streaming and multi-bounce volumetric light transport remain outside this build.

The cloud browser uses a software graphics adapter. Real iPhone, iPad, Apple Silicon and Windows gaming GPU frame rates, thermal behavior, gamepad hardware and long campaign playthroughs require hardware validation. No target-device frame rate or sustained performance result is claimed.

## Release checks in this workspace

Chromium initialized the production WebGPU pipeline on a software Vulkan adapter. The episode test checked E1L1 Hollywood Holocaust, E1L2 Red Light District, E1L3 Death Row, E1L4 Toxic Dump, E1L5 The Abyss and E1L6 Launch Facility against the live simulation's level ID. It also checked that each supplied actual visible-sector triangles. These checks cover level loading and rendering. They do not measure campaign completion or device performance.

Screenshot inspection led to fixes for parallax-sky coverage, low-frame-rate aim recentering, first-person model presentation and temporal post-processing composition. Desktop and mobile menu regression references are included with the tests.
