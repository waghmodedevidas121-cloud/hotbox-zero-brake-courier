# HOTBOX: Zero-Brake Courier — v3.0 AAA Master Blueprint

> **Vision:** A stylized, next-gen browser-native 3D urban courier sandbox combining **Forza Horizon's** automotive clearcoat lookdev, **Crazy Taxi's** zero-brake arcade dispatch flow, and **Overcooked's** physical cargo chaos — engineered using a 5-skill AI-assisted 3D asset & open-source engine pipeline.

---

## 1. Core Gameplay Loop (v3.0 Open-District Evolution)

1. **Dispatch & Oven-Fresh Pickup (PizzaCafe HQ):**
   - Start shifts at **HOTBOX PizzaCafe HQ** with a stacked, physics-simulated cargo load (Tier 1: 6× Pepperoni Hotbox Stack; Tier 2: Mixed Catering — Pizza + Sushi Board + Cast-Iron Pot).
   - Every 2 deliveries, return to the green HQ Drive-Through pad for an **Oven-Fresh 98°C Batch (+$45 Bonus)** or instant reheat.
2. **Zero-Brake Street Driving & Risk-Reward Scoring:**
   - **Cargo Thermometer (98°C → 30°C):** Faster deliveries pay bigger hot-bonus tips; spilling boxes resets combo and drops intactness.
   - **Near-Miss Drift Bonus (+$25):** Threading the needle past live AI traffic at >55 km/h within 4.6m triggers a `NEAR MISS!` cash & adrenaline popup without damaging cargo.
   - **Combo Multiplier (×1 → ×N):** Consecutive intact hot deliveries multiply payouts to fund fleet & cosmetic progression.
3. **Garage, Fleet & Animated Flipbook Skins (`G`):**
   - **5 Unlockable Car Pack Vehicles:** Toyoyo Highlight 4×4, Beatall Urban Hatch, Landyroamer SUV, DocLorean Wedge, Tristar Racer.
   - **4×3 Performance Upgrades:** Insulated Hotbox, Twin-Scroll Turbo, Grip-Tac Cargo Straps, Rally Coilovers.
   - **4 Animated Flipbook Skins:** Factory Clearcoat, Molten Lava Pulse, Cyber Electric Arc, Toxic Neon Flow (16-frame emissive flipbooks with HDR bloom).

---

## 2. Five-Skill AAA Production Pipeline

| Skill / Pillar | Role in HOTBOX v3.0 | Live Implementation |
| --- | --- | --- |
| **UV-Guided PBR Texturing** | Eliminates flat 2010s low-poly plastic by generating matched Color, Sobel Tangent-Space Normal, Roughness, and Night-Emissive Window maps + 16-frame animated vehicle skins. | `src/world/PbrArchitecture.js` (building PBR facades) & `src/vfx/AaaVfxEngine.js` (4×4 animated emissive flipbook skins). |
| **Low-Poly Tree Generation** | Replaces primitive sphere/cone trees with real 3D tapered branching trunks, tileable bark textures, and oriented alpha-cutout leaf cards with radial canopy normals. | `src/world/PbrArchitecture.js` (`createLowPolyStreetTree`) + Blender `.glb` drop-in support. |
| **Blender Image-to-3D** | Piece-by-piece modular 3D landmark & prop construction from multi-view turnarounds (zero blobby single-image projections). | `PizzaCafe HQ` + Car Pack `.glb` fleet + Phase 4 District Landmarks (Clocktower, Neon Diner, Harbor Pier). |
| **AAA Game Engine Stack** | Integrates proven open-source patterns instead of fragile from-scratch hacks: RVO obstacle-avoiding traffic, multi-stage VFX, and clean adapter boundaries for WASM physics/navmesh. | `src/world/TrafficManager.js` (RVO local avoidance + brake lights + Near-Miss detection) + `jolt-physics` WASM migration adapter spec. |
| **Pose-to-Rig Mocap Coach** | Keyframe-coached 3D character animations and facial-expression flipbooks for living street life. | Phase 4 Roadmap: Animated PizzaCafe Chef handoff & waving customer NPCs at delivery pads. |

---

## 3. Rendering, Lighting & Lookdev Architecture

- **Tone Mapping & Color Pipeline:** `THREE.AgXToneMapping` + `SRGBColorSpace` + Poly Haven 1K HDRI PMREM IBL (`Sunset`, `Night`, `Day` cycled with `N`).
- **Post-Processing Stack:** `HalfFloatType` 4× MSAA `EffectComposer` → `RenderPass` → Selective `UnrealBloomPass` (HDR > 1.0 headlights, brake lights, neon beacons, animated lava/electric vehicle skins) → `OutputPass` → `CinematicGradeShader` (filmic split-tone, speed-driven radial chromatic aberration, vignette, micro grain).
- **Dynamic Weather (`P` Key):** Toggle between **Clear** and **Neon Rain** — activates 420 pooled 3D rain streaks around the player camera and drops asphalt roughness to mirror-slick wet reflections.
- **Grounded Depth Cues:** Texel-snapped directional shadows + soft radial contact shadow quads under player & AI vehicles + rising hot-pizza steam puffs.

---

## 4. Technical Architecture & File Map

```text
index.html                  # HUD, Forza-style SVG speedometer, Garage modal (Vehicles/Upgrades/Skins)
css/style.css               # Deep-navy glassmorphism, Turbo speed-lines, responsive touch pad
src/
├── main.js                 # Fixed 60Hz physics loop, mission state machine, Near-Miss & Weather wiring
├── core/
│   ├── Engine.js           # AgX renderer, HDRI/Sky dome, Bloom + CinematicGradeShader, Clearcoat PBR
│   ├── AssetLoader.js      # Normalized GLB streamer with optional asset fallbacks
│   └── SaveManager.js      # Persistent localStorage (cash, fleet, upgrades, animated skins, career stats)
├── vehicle/
│   ├── ToyoyoVehicle.js    # RaycastVehicle, Turbo boost, Drift smoke/skidmarks, HDR impact sparks
│   └── VehicleCatalog.js   # 5-vehicle specs + 4 upgrade tiers
├── cargo/
│   └── CargoManager.js     # Stacked rigid-body pizza boxes, sushi board, cast-iron pot physics
├── world/
│   ├── CityWorld.js        # Wet-patch PBR roads, concrete plazas, PizzaCafe HQ, 3D GPS arrow, trees
│   ├── PbrArchitecture.js  # Sobel Normal/Roughness/Emissive-Window PBR facades + 3D branching trees
│   └── TrafficManager.js   # RVO obstacle-avoiding AI traffic, dynamic brake lights, Near-Miss detector
├── vfx/
│   └── AaaVfxEngine.js     # 16-frame animated flipbook vehicle skins, 3D Neon Rain, hot-pizza steam
├── audio/
│   └── SoundEngine.js      # Tone.js procedural engine pitch, drift screech, metallic impact, chimes
└── ui/
    ├── HudController.js    # Forza radial SVG speedo, live GPS distance, radar, floating popups
    └── GarageModal.js      # 3-tab shop: Car Pack Fleet, Performance Upgrades, Animated Flipbook Skins
```

---

## 5. Next-Phase Roadmap (Phase 4)

1. **Jolt Physics WASM Drop-In (`aaa-game-engine-stack`):** Swap `cannon-es` behind a `PhysicsAdapter` for zero-jitter multi-box cargo stacks and realistic coilover suspension compression.
2. **Recast Navigation Pedestrians (`aaa-game-engine-stack`):** Generate a sidewalk navmesh from city blocks and spawn crowd-avoiding pedestrians near PizzaCafe HQ and Grand Theater.
3. **Animated Chef & Customer NPCs (`pose-to-rig-mocap-coach`):** Add keyframe-coached waving customers at delivery rings with 2D face-blinking flipbooks.
4. **Expanded 5×5 Coastal & Downtown Districts (`blender-image-to-3d`):** Add elevated highway ramps, a glowing neon arcade strip, and a harbor pier shortcut.
