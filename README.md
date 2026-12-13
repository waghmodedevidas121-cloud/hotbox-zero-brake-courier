# HOTBOX: Zero-Brake Courier

A browser-native 3D physics courier game built with **Three.js (r170+)**, **cannon-es** (60Hz fixed-timestep `RaycastVehicle` + live rigid-body cargo physics), and **Tone.js** procedural audio.

## Live Architecture
- `index.html` — Lightweight entry point with ES module import map
- `css/style.css` — Tactile diegetic HUD, radar minimap, cargo thermometer & mobile touch controls
- `src/core/Engine.js` — WebGLRenderer (AgX tone mapping), procedural PMREM studio sky, 3-mode camera rig
- `src/core/AssetLoader.js` — Streams normalized `.glb` assets asynchronously
- `src/vehicle/ToyoyoVehicle.js` — `Toyoyo Highlight` 4×4 `RaycastVehicle` with compound pickup bed colliders
- `src/cargo/CargoManager.js` — Tier 1 (6× `PizzaBoxClosed`) & Tier 2 (Mixed Catering) rigid bodies + rising steam sprites
- `src/world/CityWorld.js` — `ColorfulCityBasic` district, knockable cones/oil drums, tire rack, animated windsock & delivery beacons
- `src/audio/SoundEngine.js` — Tone.js RPM engine synth, material-aware impact SFX & delivery chimes
- `src/ui/HudController.js` — Live telemetry, radar, dispatch progress & touch controls

## Controls
- **W / S** or **Up / Down** — Throttle / Reverse
- **A / D** or **Left / Right** — Steer
- **Space** — Handbrake
- **C** — Switch Camera (Chase / Cargo Bed / Hood)
- **T** — Toggle Cargo Tier (6× Pizza Stack / Mixed Catering)
- **R** — Reload Cargo & Reset Truck
- **M** — Mute / Unmute Audio
