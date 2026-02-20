# Mathematics of the Supernova Simulation

This document explains **only the math** used throughout the simulation. No code, just the underlying equations, physics models, and the reasoning behind each formula.

---

## 1. Spherical Coordinate Particle Distribution

Particles are initialized on a sphere using **spherical coordinates** to ensure uniform surface distribution.

### Variables
| Symbol | Meaning | Range |
|--------|---------|-------|
| `r` | Radial distance from center | `[0, rStable]` |
| `θ` (theta) | Azimuthal angle (around Y-axis) | `[0, 2π]` |
| `φ` (phi) | Polar angle (from Z-axis) | `[0, π]` |

### Conversion to Cartesian
```
x = r · sin(φ) · cos(θ)
y = r · sin(φ) · sin(θ)
z = r · cos(φ)
```

### Why `φ = arccos(2u - 1)` instead of `φ = π · u`?

If you set `φ = π · u` (where `u` is uniform random [0,1]), particles cluster at the poles. The `arccos(2u - 1)` formula produces a **uniform distribution on the sphere surface** because it accounts for the shrinking surface area near the poles.

### Dense Core: `r = R · u^0.4`

The exponent `0.4` biases the distribution toward the center. Without it (`u^1.0`), particles would fill a uniform sphere. Lower exponents push more particles inward:

```
u^1.0 → uniform fill
u^0.5 → moderately dense core
u^0.4 → noticeably dense core (what we use)
u^0.1 → extremely dense core
```

---

## 2. Spring Force Model (Stellar Structure)

Stars are held together by a balance of **gravity** (pulling in) and **radiation pressure** (pushing out). We model this as a spring:

### Hooke's Law (Modified)
```
F_spring = -(d - R_target) · k
```

| Symbol | Meaning |
|--------|---------|
| `d` | Current distance of particle from center |
| `R_target` | Desired equilibrium radius |
| `k` | Spring constant (0.08) |

When `d > R_target`: Force is **inward** (pulls back)
When `d < R_target`: Force is **outward** (pushes out)

The force is applied **radially** (along the center→particle vector):

```
F_x = (x/d) · F_spring
F_y = (y/d) · F_spring
F_z = (z/d) · F_spring
```

where `(x/d, y/d, z/d)` is the **unit direction vector** from the center to the particle.

---

## 3. Gravitational Force

### Inverse-Square Law (Softened)
```
F_gravity = (G · 1000) / (d² + ε)
```

| Symbol | Meaning |
|--------|---------|
| `G` | Gravity constant = `solarMass × 1.5` |
| `d²` | Squared distance from center |
| `ε` | Softening factor = `100` (prevents singularity at d=0) |

The softening parameter `ε` is critical: without it, particles near the center (where `d → 0`) would experience **infinite force** and explode numerically.

### Direction
Gravity always points **inward** (toward center), so we **subtract** it from the particle's direction:

```
F_x -= (x/d) · F_gravity
F_y -= (y/d) · F_gravity
F_z -= (z/d) · F_gravity
```

---

## 4. Velocity Integration (Euler Method)

We use explicit **Euler integration** for simplicity:

### Step 1: Update Velocity
```
v_new = v_old + F · Δt
```

### Step 2: Apply Drag
```
v_new = v_new × (1 - drag · Δt)
```

Drag simulates energy dissipation. Different states have different drag values:
- Stable: `0.05` (slight damping)
- Collapse: `0.01` (minimal drag → speed buildup)
- Explode: `0.6` (high drag → particles slow down)
- Nebula: `0.9` (very high → gentle floating)

### Step 3: Update Position
```
p_new = p_old + v_new · Δt
```

### Why Euler and not Verlet or RK4?
For visual simulations with 60,000 particles, Euler is fast enough and the numerical errors contribute to organic-looking randomness rather than visible artifacts.

---

## 5. Mass-Dependent Physics

The solar mass parameter `M` dynamically scales three key forces:

| Force | Formula | Effect |
|-------|---------|--------|
| Gravity | `G = M × 1.5` | Higher mass = stronger pull |
| Collapse Speed | `v_collapse = M × 0.3` | Higher mass = faster core collapse |
| Explosion Force | `F_explode = M × 3.5` | Higher mass = more violent supernova |
| Nebula Drift | `F_drift = F_explode × 0.1` | Low-mass stars drift gently |

### Mass Thresholds
```
M < 8.0 M☉  → Planetary Nebula (gentle expansion)
8.0 ≤ M < 20 → Supernova → Pulsar remnant
M ≥ 20.0 M☉  → Supernova → Black Hole remnant
```

---

## 6. Explosion Vector Mathematics

When the supernova detonates, each particle receives an **outward velocity**:

```
speed = F_explode × (0.5 + random())
direction = normalize(position)
velocity = direction × speed
```

The `0.5 + random()` factor means particles get between 50% and 150% of the base speed, creating a non-uniform shockwave (more realistic than a perfect sphere).

---

## 7. Black Hole Rim Lighting (Fresnel Approximation)

The black hole uses a **Fresnel-like** calculation for the glowing event horizon edge:

```
rimLight = (1 - |N⃗ · V⃗|)^4
```

| Symbol | Meaning |
|--------|---------|
| `N⃗` | Surface normal of the sphere |
| `V⃗` | View direction `(0, 0, 1)` |

- When the normal faces the camera → `N⃗ · V⃗ ≈ 1` → rimLight ≈ 0 (center is dark)
- When the normal is perpendicular → `N⃗ · V⃗ ≈ 0` → rimLight ≈ 1 (edge glows)

The exponent `4` makes the transition sharp — only the very edge glows, simulating the extreme light-bending near the event horizon.

---

## 8. Accretion Disk Spiral Pattern

The accretion disk color oscillates based on the **angular position** of each vertex:

```
angle = atan2(z, x)
swirl = sin(angle × 6 - time × 4) × 0.5 + 0.5
heat  = sin(angle × 3 + time × 2) × 0.5 + 0.5
```

- `angle × 6` creates 6 spiral arms
- `- time × 4` rotates them over time
- The `sin()` output is remapped from [-1,1] to [0,1] via `× 0.5 + 0.5`

The two waves (`swirl` and `heat`) at different frequencies create a **moiré-like** interference pattern that looks like turbulent hot gas.

---

## 9. Film Grain Noise Function

```
noise = fract(sin(dot(uv, vec2(12.9898, 78.233))) × 43758.5453)
```

This is the classic **pseudo-random hash** used in shaders. It maps 2D UV coordinates to a seemingly random value. The large constant `43758.5453` ensures high-frequency oscillation in `sin()`, and `fract()` keeps the output in [0, 1].

---

## 10. Vignette Function

```
uv_product = uv × (1 - uv)    // parabolas in x and y
vig = (uv_product.x × uv_product.y) × 15
vig = vig^intensity
```

At the center of the screen (`uv = 0.5`), `uv × (1 - uv) = 0.25`, so `vig = 0.25² × 15 ≈ 0.94` (bright).
At the edges (`uv → 0 or 1`), the product approaches 0 (dark).

The `intensity` exponent controls how sharp the falloff is. Higher intensity = darker corners.

---

## 11. Camera Shake (Exponential Decay)

```
shake = random(-1, 1) × intensity
intensity_next = intensity × 0.95
```

Each frame, the shake offset is a random displacement scaled by `intensity`. The intensity decays by 5% per frame (multiplied by 0.95), creating an exponentially decaying oscillation — exactly like how physical vibrations dampen.

Half-life: After `n` frames, intensity = `initial × 0.95^n`
- After 14 frames: ~50% intensity
- After 46 frames: ~10% intensity
- After 90 frames: ~1% intensity

---

## 12. Particle Point Size (Perspective Scaling)

```
gl_PointSize = (size × 2 + 1) × (800 / -mvPosition.z)
```

| Term | Purpose |
|------|---------|
| `size × 2 + 1` | Base size from 1 to 3 pixels |
| `800 / -mvPosition.z` | Perspective: closer particles are larger |

The `-mvPosition.z` is negative in OpenGL's coordinate system (camera looks down -Z), so we negate it to get a positive divisor.

---

## 13. Temperature Estimation

```
T = 5778 × (1 + v_avg × 0.5)
```

- `5778 K` is the Sun's surface temperature (anchor point)
- Higher average velocity → higher kinetic energy → higher estimated temperature
- This is a **visual approximation**, not a real thermodynamic calculation, but it gives a satisfying sense of scale during collapse and explosion
