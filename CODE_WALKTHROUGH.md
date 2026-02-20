# Code Walkthrough — Sequential Explanation

This file walks through the entire codebase file-by-file, function-by-function, in the exact order the code executes. No math here — just what each block does and why.

---

## File: `index.html`

### 1. Document Setup
Loads Google Fonts (`Orbitron` for headings, `Share Tech Mono` for data) and defines the entire CSS theme inline.

### 2. CSS Architecture
The stylesheet is organized into sections:
- **Reset & Core**: Strips default margins, sets black background, hides scrollbars.
- **HUD Top Bar**: Fixed bar at the top showing the title and a lifecycle progress bar.
- **HUD Left Panel**: The control panel with mass slider, outcome indicator, and keyboard instructions. Uses `backdrop-filter: blur()` for glassmorphism.
- **HUD Right Panel**: Telemetry display showing live readings (temperature, density, velocity, gravity, phase). Hidden on mobile via `@media`.
- **HUD Bottom Panel**: Mission log that prints system messages.
- **Scanlines Overlay**: A full-screen repeating gradient that simulates CRT scan lines — purely cosmetic.
- **Corner Decorations**: Four `<div>` elements positioned at the screen corners with partial borders, creating a sci-fi frame effect.

### 3. Import Map
Maps `"three"` to the unpkg CDN so the browser can use ES module imports without a bundler.

### 4. HTML Body Structure
```
canvas#simulation-canvas
div#scanlines
div.corner × 4
div#hud-top (title + progress bar)
div#hud-left (controls panel)
div#hud-right (telemetry panel)
div#hud-bottom (mission log)
script → main.js
```

---

## File: `main.js`

### 5. Imports (Lines 1–6)
Pulls in Three.js core, post-processing passes (EffectComposer, RenderPass, UnrealBloomPass, ShaderPass), and OrbitControls.

### 6. Configuration Constants (Lines 8–14)
- `PARTICLE_COUNT = 60000`: total particles in the system.
- `CANVAS_ID`: ties to the HTML canvas element.

### 7. Solar Mass + State Machine (Lines 16–38)
- `solarMass`: user-controlled via slider (1.0–25.0).
- `MASS_THRESHOLD = 8.0`: below → nebula, above → supernova.
- `BLACK_HOLE_THRESHOLD = 20.0`: very high mass → black hole instead of pulsar.
- `STATE` object defines 7 states: `STABLE`, `SWELL`, `COLLAPSE`, `STALL`, `EXPLODE`, `NEBULA_DRIFT`, `REMNANT`.

### 8. Physics Functions (Lines 40–55)
Four helper functions that scale forces based on `solarMass`:
- `getGravity()` → pulls particles inward
- `getCollapseSpeed()` → how fast the collapse phase runs
- `getExplodeForce()` → velocity given to particles on detonation
- `getNebulaDriftSpeed()` → gentle expansion for low-mass stars

### 9. Scene Setup (Lines 57–68)
Creates the Three.js scene, perspective camera (positioned at Z=450), and WebGL renderer. Sets pixel ratio cap at 2 for performance. Enables ACES Filmic tone mapping for cinematic contrast.

### 10. Camera Shake Variables (Lines 70–72)
`cameraTarget`, `cameraShake`, and `cameraShakeIntensity` — used later to create screen shake during explosions.

### 11. OrbitControls (Lines 79–88)
Enables mouse-drag rotation, scroll zoom, and auto-rotation. Auto-rotate only activates during the simulation (not in stable state).

### 12. Post-Processing Pipeline (Lines 90–131)
Three passes chained together:
1. **RenderPass**: Renders the 3D scene normally.
2. **UnrealBloomPass**: Adds the glow/bloom effect. Strength is dynamically adjusted per state.
3. **FilmGrainShader** (custom): Adds subtle noise + vignette darkening at screen edges. Uses a pseudo-random hash function in the fragment shader.

### 13. Procedural Starfield (Lines 133–186)
Creates 3,000 background stars distributed on a large sphere (radius 2000–5000). Features:
- Three color temperatures (blue, warm yellow, white) assigned randomly.
- Twinkling animation using `sin(time + position)` in the vertex shader.
- Additive blending so they glow against the black background.

### 14. Distant Nebula Backdrop (Lines 188–212)
6 large, semi-transparent colored planes scattered behind the scene. Very low opacity (0.04) with additive blending creates a subtle colored fog in the deep background.

### 15. Main Particle System Initialization (Lines 214–240)
Creates Float32Arrays for position, velocity, size, and randomness. `initParticles()` distributes all 60K particles in a sphere using the spherical coordinate method (see MATH.md §1).

### 16. Particle Shader Material (Lines 242–286)
A custom `ShaderMaterial` with:
- **Vertex Shader**: Adds organic turbulence (two overlapping sin/cos waves) to particles near the center. Includes a `uPulse` uniform for pulsation during swell.
- **Fragment Shader**: Renders each particle as a soft glowing circle. Discards fragments outside radius 0.5. Mixes between two colors (`uColorA` / `uColorB`) and adds white-hot center glow based on distance.

### 17. Black Hole Mesh (Lines 288–332)
A sphere with a custom shader:
- Center is nearly transparent (the "event horizon" — pure black).
- Edges glow using a Fresnel rim-light effect.
- Accretion color oscillates between orange and cyan over time.
- Only becomes visible when `triggerRemnant()` activates it.

### 18. Accretion Disk (Lines 334–375)
A torus around the black hole with a spiral pattern shader:
- Color shifts between hot yellow and deep red.
- Angular position creates spiral arm patterns.
- Slowly rotates in the animation loop.

### 19. Pulsar Jets (Lines 377–440)
A group containing:
- **Two Cones** (opposing directions): Represent relativistic jets. The shader creates a pulsing blue-purple glow that fades along the jet length.
- **Central Glow Sphere**: A small rapidly-pulsating sphere (20 Hz) representing the neutron star.
- Only visible when `remnantType === 'pulsar'`.

### 20. HUD Telemetry Update (Lines 442–495)
`updateHUD()` runs every frame:
- Samples the first 200 particles to compute average velocity and average distance.
- Converts velocity to a fake temperature (anchored at 5778 K, the Sun's surface temp).
- Computes density as inverse of average distance.
- Updates all DOM elements: phase name, progress bar width, gravity reading.

### 21. Mission Log (`logMessage()`) (Lines 475–482)
Creates a `<div>` element, adds it to the log container, and auto-scrolls to the bottom. Each entry includes a timestamp.

### 22. Cinematic Camera (Lines 497–527)
`updateCinematicCamera()` does two things:
1. **Shake Decay**: Random offset each frame, scaled by `cameraShakeIntensity` which decays at 0.95× per frame.
2. **Auto-Zoom**: Lerps the camera's Z position based on the current state (zooms in during collapse, pulls back during explosion).

### 23. Physics Engine (Lines 529–590)
`updatePhysics(dt)` is the heart of the simulation:
- Sets state-specific constants (target radius, gravity, drag).
- For STALL state: adds random jitter instead of full physics (simulates extreme pressure).
- For each particle: computes spring force + gravity → updates velocity → applies drag → updates position.
- Marks the position buffer as needing a GPU update.

### 24. Trigger Functions (Lines 592–645)

#### `triggerExplosion()`
- Sets state to EXPLODE, cranks bloom to 4.0, sets camera shake to 25.
- Gives every particle an outward velocity proportional to the explosion force.

#### `triggerNebulaDrift()`
- Sets bloom to 1.5 (soft), opacity to 1.0.
- Core particles (first 5%) get zero velocity (white dwarf remnant).
- Outer particles get gentle outward drift.

#### `triggerRemnant()`
- Freezes all particle velocities, fades particles to near-invisible.
- If `M ≥ 20`: Shows black hole + accretion disk.
- If `8 ≤ M < 20`: Shows pulsar jets.

### 25. Animation Loop (Lines 647–715)
`animate()` is the main `requestAnimationFrame` loop:
- Gets delta time and elapsed time.
- Updates shader uniforms (time, color transitions, flash decay).
- Runs the **State Machine**:
  - `STABLE` → gentle pulsation.
  - `SWELL` → color shifts to red, mix increases, checks for mass threshold.
  - `COLLAPSE` → waits until particles compress, then transitions to STALL.
  - `STALL` → ramps up flash (white-out), triggers explosion after 0.4s.
  - `EXPLODE` → fades flash, shifts colors to purple/pink, waits for remnant delay.
  - `NEBULA_DRIFT` → gradual opacity fade, green/turquoise color shift.
  - `REMNANT` → updates black hole or pulsar shader uniforms and rotation.
- Calls `updatePhysics()`, `updateCinematicCamera()`, `updateHUD()`, `controls.update()`.
- Renders via the composer (bloom + film grain pipeline).

### 26. Keyboard Controls (Lines 717–760)
- **SPACE** (when STABLE): Starts evolution, enables auto-rotate, logs message.
- **R** (any state): Full reset — reinitializes particles, resets all colors/uniforms, hides remnants, clears mission log.

### 27. UI Controls (Lines 762–792)
- Mass slider `input` event: Updates `solarMass`, refreshes the outcome indicator text and class.
- `updateOutcomeIndicator()`: Checks mass against both thresholds and updates the label to show "BLACK HOLE", "SUPERNOVA → PULSAR", or "PLANETARY NEBULA".

### 28. Initialization & Resize (Lines 794–805)
- Calls `updateOutcomeIndicator()` once on load.
- Logs the initial "Ready" message.
- Resize handler updates camera aspect ratio, renderer size, and composer size.
- Calls `animate()` to start the loop.

---

## Execution Flow Summary

```
Page Load
  ├── Fonts load (Orbitron + Share Tech Mono)
  ├── Three.js + modules load via import map
  ├── Scene, Camera, Renderer created
  ├── OrbitControls attached
  ├── Post-processing pipeline built (Render → Bloom → Film Grain)
  ├── Starfield + Nebula backdrop created
  ├── 60,000 particles initialized in a sphere
  ├── Black Hole mesh, Accretion Disk, Pulsar Jets created (hidden)
  ├── HUD initialized, outcome indicator set
  ├── animate() starts
  │
  ├── [User presses SPACE]
  │   ├── STATE → SWELL (expansion + red shift)
  │   ├── After 2.5s: mass check
  │   │   ├── High mass: STATE → COLLAPSE → STALL → EXPLODE → REMNANT
  │   │   └── Low mass: STATE → NEBULA_DRIFT
  │   └── Camera auto-zooms per state
  │
  └── [User presses R]
      └── Full reset to STABLE
```
