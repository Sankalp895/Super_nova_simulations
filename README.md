# ⟐ Supernova Simulation: Stellar Evolution Engine

Interactive 3D simulation of stellar evolution, supernova explosions, and compact remnant formation.

![Supernova Simulation Preview](https://github.com/Sankalp895/Super_nova_simulations/raw/main/preview.png) *(Note: Placeholder for preview image)*

## Overview
This project provides a cinematic and physically-inspired visualization of a star's life cycle. Users can adjust the solar mass of a star and trigger its evolution through multiple phases, including swelling into a Red Giant, core collapse, a violent supernova explosion, and the eventual formation of a Pulsar or Black Hole.

## Features
- **Interactive Web Interface**: Built with Three.js for real-time 3D rendering.
- **Dynamic Physics**: Particle-based simulation with custom shaders for fluid, organic motion.
- **Stellar HUD**: Real-time telemetry tracking core temperature, density, velocity, and gravity.
- **Outcome Branching**: Solar mass dictates the star's fate (Planetary Nebula, Pulsar, or Black Hole).
- **Cinematic Experience**: CRT-style scanlines, film grain, and bloom effects for a high-fidelity look.
- **Standalone Prototype**: Includes a Python/NumPy implementation for physics verification.

## Getting Started

### Web Interface (Recommended)
Simply open `index.html` in a modern web browser, or serve it using a local server:
```bash
# Example using Python to serve
python -m http.server 8000
```
Then navigate to `http://localhost:8000`.

### Python Simulation
To run the standalone physics prototype:
1. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
2. Run the simulation:
   ```bash
   python main.py
   ```

## Technologies Used
- **Frontend**: Three.js, Vanilla Javascript, HTML5/CSS3
- **Backend/Physics**: Python, NumPy
- **Design**: Orbitron & Share Tech Mono typography, Custom GLSL Shaders

## Controls
- **Space**: Begin Evolution
- **R**: Reset Simulation
- **Drag**: Orbit Camera
- **Scroll**: Zoom

---
*Created as part of the Stellar Evolution Engine project.*
