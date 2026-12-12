# Space Racer – CS405 Project 2

Duru İlhan | Fall 2026

GitHub: https://github.com/duruilhan/CS405-Project2

## About the game

Space Racer is my second project for CS405 (Introduction to Computer Graphics). It is a 3D space game where the goal is to reach Earth while avoiding or shooting asteroids along the way. The ship keeps moving forward but the player can steer and adjust its speed. The game starts with three lives and 75 asteroids. Destroying an asteroid with a laser gives one point and reaching Earth with at least one life left completes the mission.

The game uses Three.js r187 (0.187.0), WebGPURenderer and TSL. I used the bundled Three.js files from Week 9 so the project can run without installing any npm packages.

## How to run

Open a terminal in the project folder and run the following command on Windows:

```powershell
py -m http.server 8405
```

If Python 3 is available as `python3`, use:

```bash
python3 -m http.server 8405
```

Then open http://localhost:8405/ in a recent version of Edge or Chrome. A local HTTP server is needed because the project uses JavaScript modules. I tested the game in Edge on Windows.

## Controls

| Key | Action |
|---|---|
| Enter | Start the game |
| Arrow keys | Move left, right, up or down |
| W / S | Increase / decrease speed |
| Space | Shoot (can be held down) |
| C | Switch between chase and cockpit views |
| P | Pause / resume |
| G | Enter / exit God mode |
| R | Restart the game |

The game stops updating but the scene is still rendered in God mode. Drag the mouse to look around, use W/A/S/D to move and Q/E to move down/up and Shift to move faster. Press G again to return to the game camera. Gameplay resumes after the return animation.

## Graphics techniques

The table below shows where each technique is implemented and how to see it in the game.

| Technique | Where in the code | Where to see it |
|---|---|---|
| T1 – UV mapping | `textures.js`: `makeTexture`; `main.js`: spaceship materials and `createAsteroids` | The metal panels on the ship and the rocky asteroid surfaces. Colour textures use sRGB while the bump texture is treated as data. |
| T2 – Spherical mapping | `main.js`: `sphUV`, `wrapped`, `planetMaterial.colorNode` | The Earth texture is mapped using object-space positions in TSL instead of the sphere's built-in UVs. The gradients account for the wrapping seam. |
| T3 – Sky sphere | `textures.js`: `skyTexture`; `main.js`: sky sphere setup and animation loop | The stars and nebula in the background. The sphere stays centred on the camera. |
| T4 – Bump mapping | `textures.js`: `asteroidBump`; `main.js`: `createAsteroids` | Craters on the asteroids affect surface shading without changing the geometry. |
| T5 – Mipmaps | `textures.js`: `makeTexture`; `main.js`: planet texture setup | Texture filtering on distant asteroids and Earth. Trilinear minification filtering is enabled. |
| T6 – Non-colour texture use | `textures.js`: `engineTexture`, `asteroidBump`; `main.js`: `engineMaterial`, `createAsteroids` | The glowing engine nozzles use an emissive map and asteroid craters use a bump map. |
| S1 – Scene graph | `main.js`: spaceship setup, `updateEngines` | The ship, hull, wings, engines and flames form a hierarchy. The exhaust flames change length during flight. |
| S2 – Bezier cameras | `camera.js`: `cubicBezier`, `makeCurve`, `startIntro`, `updateFollow`, `beginTransition`, `updateTransition` | The opening camera animation, chase camera and transitions between chase and cockpit views. Velocity-based control points are used to make transitions smoother. |
| S3 – Lighting | `main.js`: lighting and material setup | Directional light acts as sunlight with ambient fill and PBR materials. Earth has a visible day/night boundary. |
| S4 – God mode | `camera.js`: `enterGodMode`, `updateGodMode`, `exitGodMode`; `main.js`: animation loop | Press G to explore the frozen scene, then press G again to return along a Bezier curve. |
| Particle effects | `main.js`: `createExplosion`, `updateParticles` | Asteroids break into moving particles that shrink and fade after being destroyed. |
| Procedural textures | `textures.js`: `makeTexture` and the exported textures | Ship panels, asteroid craters, engine glow and the space background are generated using Canvas 2D. |
| Multi-pass post-processing | `main.js`: `scenePass`, `glow`, `pipeline` | Bloom around the bright lasers and engine nozzles. |

All JavaScript files mentioned in the table are in the `src/` folder.

## Gameplay and implementation notes

I kept the gameplay relatively simple so the main focus would be the graphics techniques. The ship travels along the negative Z axis towards Earth. Its speed is limited to between 3.2 and 8.5 units per second so it cannot stop during the mission. The journey takes about 107 seconds excluding the intro at the default speed.

Movement is based on delta time rather than a fixed distance per frame. The animation loop divides longer frame intervals into smaller simulation steps with a maximum elapsed interval of 0.25 seconds. Gameplay time stops while rendering continues when the game is paused or in God mode.

`updateCollisions` compares the distance between bounding sphere centres with the sum of their radii for ship collisions. A collision costs one life and gives the player two seconds of invulnerability. `segmentSphereCollision` checks the segment travelled during an update instead of just checking the laser's current position for lasers. This reduces the chance of a fast laser passing through an asteroid without hitting it. `updateLasers` selects the earliest hit along the segment.

The camera system is in a separate file. Cubic Bezier curves are evaluated using the Bernstein form. The intro has two segments with matching derivatives at their joint. The chase camera and view transitions use velocity-based control points and some velocities are estimated from consecutive frames so continuity during moving-frame transitions is approximate.

## Project structure

- `index.html` – entry page and import map
- `src/main.js` – scene, game mechanics, HUD and rendering
- `src/camera.js` – Bezier curves and camera controls
- `src/textures.js` – procedural texture generation
- `assets/` – Earth texture
- `vendor/` – bundled Three.js files and add-ons
- `screenshots/` – gameplay screenshots
- `report.pdf` – development report

## Assets and reused code

| Asset / dependency | Source | Licence / attribution |
|---|---|---|
| `assets/worldmap.jpg` | NASA Blue Marble provided in Week 9 under `race/textures/` | Public domain according to the Week 9 `race/README.txt` |
| Three.js r187 and bundled add-ons | Week 9 `race/vendor/` | MIT, see `vendor/LICENSE-three.txt` |
| Ship, asteroids, lasers and explosion particles | Geometry generated in `src/main.js` | Project-generated geometry |
| Ship panels, asteroid colour and bump maps, engine and sky textures | Generated in `src/textures.js` | No external texture downloads |

I used the Week 9 race game as a reference, particularly Step 5 for spherical UV mapping and seam-aware gradients and Step 9 for the bloom pipeline. The project also uses the same local-server approach and bundled Three.js files. No external game engine, physics engine or camera-control add-on is used.

## AI use

I used AI assistance mainly for planning the game, troubleshooting and understanding graphics concepts.