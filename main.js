import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const CANVAS_ID = 'simulation-canvas';
const PARTICLE_COUNT = 60000;

// Solar Mass
let solarMass = 10.0;
const MASS_THRESHOLD = 8.0;
const WHITE_DWARF_CORE_PERCENT = 0.05;
const BLACK_HOLE_THRESHOLD = 20.0;

// state engine go brrr
const STATE = {
    STABLE: 0,
    SWELL: 1,
    COLLAPSE: 2,
    STALL: 3,
    EXPLODE: 4,
    NEBULA_DRIFT: 5,
    REMNANT: 6
};

let currentState = STATE.STABLE;
let timer = 0;
let explodeTime = 0;
let outcomeType = 'supernova';
let remnantType = 'pulsar'; // 'pulsar' or 'blackhole'
let remnantTimer = 0;

// Physics
const SETTINGS = {
    drag: 0.05,
    spring: 0.08,
    maxVel: 200.0,
    rStable: 60.0,
    rSwell: 350.0,
    swellDuration: 2.5,
    remnantDelay: 3.0 // seconds after explosion before remnant forms
};

function getGravity() { return solarMass * 1.5; }
function getCollapseSpeed() { return solarMass * 0.3; }
function getExplodeForce() { return solarMass * 3.5; }
function getNebulaDriftSpeed() { return getExplodeForce() * 0.1; }

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 8000);
camera.position.set(0, 0, 450);

let cinematicOrbitAngle = 0;
let cinematicOrbitRadius = 0;  // grows during events
let cinematicOrbitTargetRadius = 0;
let cinematicZoomTarget = 450;

const renderer = new THREE.WebGLRenderer({
    canvas: document.getElementById(CANVAS_ID),
    antialias: false,
    powerPreference: "high-performance"
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.6;


const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.minDistance = 100;
controls.maxDistance = 2000;
controls.enablePan = false;
controls.autoRotate = false;
controls.autoRotateSpeed = 0.3;


//  POST PROCESSING

const renderScene = new RenderPass(scene, camera);
const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.8,  // strength 
    0.3,  // radius
    0.5   // threshold 
);

const FilmGrainShader = {
    uniforms: {
        tDiffuse: { value: null },
        uTime: { value: 0 },
        uGrainIntensity: { value: 0.06 },
        uVignetteIntensity: { value: 0.4 }
    },
    vertexShader: `
        varying vec2 vUv;
        void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
    `,
    fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float uTime;
        uniform float uGrainIntensity;
        uniform float uVignetteIntensity;
        varying vec2 vUv;

        float random(vec2 co) {
            return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
        }

        void main() {
            vec4 color = texture2D(tDiffuse, vUv);

            // Film grain
            float grain = random(vUv * uTime) * uGrainIntensity;
            color.rgb += grain * 0.5;

            // Vignette
            vec2 uv = vUv * (1.0 - vUv);
            float vig = uv.x * uv.y * 15.0;
            vig = pow(vig, uVignetteIntensity);
            color.rgb *= vig;

            gl_FragColor = color;
        }
    `
};
const filmPass = new ShaderPass(FilmGrainShader);

const composer = new EffectComposer(renderer);
composer.addPass(renderScene);
composer.addPass(bloomPass);
composer.addPass(filmPass);

// PROCEDURAL STARFIELD BACKGROUND

function createStarfield() {
    const starCount = 3000;
    const starGeo = new THREE.BufferGeometry();
    const starPos = new Float32Array(starCount * 3);
    const starSizes = new Float32Array(starCount);
    const starColors = new Float32Array(starCount * 3);

    for (let i = 0; i < starCount; i++) {
        const i3 = i * 3;
        // Distribute on a large sphere
        const r = 2000 + Math.random() * 3000;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);

        starPos[i3] = r * Math.sin(phi) * Math.cos(theta);
        starPos[i3 + 1] = r * Math.sin(phi) * Math.sin(theta);
        starPos[i3 + 2] = r * Math.cos(phi);

        starSizes[i] = Math.random() * 3.0 + 0.5;

        // Star color variety: white, blue-white, warm yellow
        const temp = Math.random();
        if (temp > 0.8) {
            starColors[i3] = 0.7; starColors[i3 + 1] = 0.8; starColors[i3 + 2] = 1.0; // blue
        } else if (temp > 0.5) {
            starColors[i3] = 1.0; starColors[i3 + 1] = 0.95; starColors[i3 + 2] = 0.8; // warm
        } else {
            starColors[i3] = 1.0; starColors[i3 + 1] = 1.0; starColors[i3 + 2] = 1.0; // white
        }
    }

    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('size', new THREE.BufferAttribute(starSizes, 1));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));

    const starMat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 } },
        vertexShader: `
            attribute float size;
            attribute vec3 color;
            varying vec3 vColor;
            uniform float uTime;
            void main() {
                vColor = color;
                vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
                // Twinkling
                float twinkle = sin(uTime * 2.0 + position.x * 0.01) * 0.3 + 0.7;
                gl_PointSize = size * twinkle * (600.0 / -mvPos.z);
                gl_Position = projectionMatrix * mvPos;
            }
        `,
        fragmentShader: `
            varying vec3 vColor;
            void main() {
                vec2 xy = gl_PointCoord - 0.5;
                float r = length(xy);
                if (r > 0.5) discard;
                float alpha = 1.0 - smoothstep(0.0, 0.5, r);
                gl_FragColor = vec4(vColor, alpha * 0.8);
            }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
    });

    const stars = new THREE.Points(starGeo, starMat);
    stars.userData.material = starMat;
    scene.add(stars);
    return stars;
}
const starfield = createStarfield();

//  DISTANT NEBULA BACKDROP (Subtle colored fog planes)

function createNebulaBackdrop() {
    const nebulaGroup = new THREE.Group();
    const nebulaColors = [0x220044, 0x002244, 0x441100, 0x004422];
    for (let i = 0; i < 6; i++) {
        const geo = new THREE.PlaneGeometry(4000, 4000);
        const mat = new THREE.MeshBasicMaterial({
            color: nebulaColors[i % nebulaColors.length],
            transparent: true,
            opacity: 0.04,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            depthWrite: false
        });
        const plane = new THREE.Mesh(geo, mat);
        plane.position.set(
            (Math.random() - 0.5) * 2000,
            (Math.random() - 0.5) * 2000,
            -2000 - Math.random() * 2000
        );
        plane.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
        nebulaGroup.add(plane);
    }
    scene.add(nebulaGroup);
    return nebulaGroup;
}
createNebulaBackdrop();


//  MAIN PARTICLE SYSTEM

const geometry = new THREE.BufferGeometry();
const pos = new Float32Array(PARTICLE_COUNT * 3);
const vel = new Float32Array(PARTICLE_COUNT * 3);
const size = new Float32Array(PARTICLE_COUNT);
const randoms = new Float32Array(PARTICLE_COUNT);

function initParticles() {
    for (let i = 0; i < PARTICLE_COUNT; i++) {
        const i3 = i * 3;
        const r = SETTINGS.rStable * Math.pow(Math.random(), 0.4);
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);

        pos[i3] = r * Math.sin(phi) * Math.cos(theta);
        pos[i3 + 1] = r * Math.sin(phi) * Math.sin(theta);
        pos[i3 + 2] = r * Math.cos(phi);

        vel[i3] = 0; vel[i3 + 1] = 0; vel[i3 + 2] = 0;
        size[i] = Math.random();
        randoms[i] = Math.random();
    }
}
initParticles();

geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
geometry.setAttribute('size', new THREE.BufferAttribute(size, 1));
geometry.setAttribute('random', new THREE.BufferAttribute(randoms, 1));


//PARTICAL SHADER
const material = new THREE.ShaderMaterial({
    uniforms: {
        uTime: { value: 0 },
        uColorA: { value: new THREE.Color(1.0, 0.6, 0.1) },
        uColorB: { value: new THREE.Color(1.0, 0.1, 0.1) },
        uMix: { value: 0.0 },
        uFlash: { value: 0.0 },
        uOpacity: { value: 1.0 },
        uPulse: { value: 0.0 } // For pulsating effect
    },
    vertexShader: `
        uniform float uTime;
        uniform float uPulse;
        attribute float size;
        attribute float random;
        varying vec3 vColor;
        varying float vDist;

        void main() {
            vec3 p = position;
            vDist = length(p);

            // Stable idle animation with organic turbulence
            if(vDist < 100.0) {
                float turbulence = sin(uTime * 3.0 + random * 20.0) * cos(uTime * 2.0 + random * 15.0);
                p += normalize(p + 0.001) * turbulence * (1.0 + uPulse * 2.0);
            }

            vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
            gl_PointSize = (size * 2.0 + 1.0) * (800.0 / -mvPosition.z);
            gl_Position = projectionMatrix * mvPosition;
        }
    `,
    fragmentShader: `
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform float uMix;
        uniform float uFlash;
        uniform float uOpacity;
        varying float vDist;

        void main() {
            vec2 xy = gl_PointCoord.xy - vec2(0.5);
            float r = length(xy);
            if (r > 0.5) discard;

            float alpha = 1.0 - smoothstep(0.0, 0.5, r);
            alpha = pow(alpha, 2.0);
            alpha *= uOpacity;

            vec3 color = mix(uColorA, uColorB, uMix);
            color = mix(color, vec3(1.0), clamp(10.0 / vDist, 0.0, 1.0));
            color += vec3(uFlash);

            gl_FragColor = vec4(color, alpha);
        }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
});

const points = new THREE.Points(geometry, material);
scene.add(points);



// --- Black Hole (Gravitational Lensing Sphere) ---
let blackHoleMesh = null;
function createBlackHole() {
    const bhGeo = new THREE.SphereGeometry(15, 64, 64);
    const bhMat = new THREE.ShaderMaterial({
        uniforms: {
            uTime: { value: 0 },
            uRadius: { value: 15.0 }
        },
        vertexShader: `
            varying vec3 vNormal;
            varying vec3 vPosition;
            void main() {
                vNormal = normalize(normalMatrix * normal);
                vPosition = position;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: `
            uniform float uTime;
            uniform float uRadius;
            varying vec3 vNormal;
            varying vec3 vPosition;

            void main() {
                // Event horizon: pure black center with subtle accretion reflection at edges
                float rimLight = pow(1.0 - abs(dot(vNormal, vec3(0.0, 0.0, 1.0))), 6.0); // Sharper rim

                // Rim reflects the blue/orange of the environment
                vec3 rimColor = mix(vec3(0.0, 0.5, 1.0), vec3(1.0, 0.5, 0.0), vPosition.y * 0.1 + 0.5);

                gl_FragColor = vec4(rimColor, rimLight * 0.8);
            }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide
    });
    blackHoleMesh = new THREE.Mesh(bhGeo, bhMat);
    blackHoleMesh.visible = false;
    scene.add(blackHoleMesh);
}
createBlackHole();

// --- Accretion Disk (Volumetric Swirl) ---
let accretionDisk = null;
function createAccretionDisk() {
    // Flatter, wider torus for a disk look
    const diskGeo = new THREE.TorusGeometry(40, 10, 32, 100);
    const diskMat = new THREE.ShaderMaterial({
        uniforms: {
            uTime: { value: 0 }
        },
        vertexShader: `
            varying vec2 vUv;
            varying vec3 vPos;
            void main() {
                vUv = uv;
                vPos = position;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: `
            uniform float uTime;
            varying vec2 vUv;
            varying vec3 vPos;

            // Pseudo-random noise
            float random(vec2 st) {
                return fract(sin(dot(st.xy, vec2(12.9898,78.233))) * 43758.5453123);
            }

            float noise(vec2 st) {
                vec2 i = floor(st);
                vec2 f = fract(st);
                float a = random(i);
                float b = random(i + vec2(1.0, 0.0));
                float c = random(i + vec2(0.0, 1.0));
                float d = random(i + vec2(1.0, 1.0));
                vec2 u = f * f * (3.0 - 2.0 * f);
                return mix(a, b, u.x) + (c - a)* u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
            }

            void main() {
                // Polar coordinates
                float angle = atan(vPos.z, vPos.x);
                float radius = length(vPos.xz);

                // Rotating gaseous texture
                float swirl = noise(vec2(angle * 4.0 - uTime * 2.0, radius * 0.1));
                float streaks = noise(vec2(angle * 10.0 + uTime * 4.0, radius * 0.5));
                
                float gas = swirl * 0.6 + streaks * 0.4;

                // Color gradient (Hot inner -> Cool outer)
                vec3 hotColor = vec3(1.0, 0.9, 0.5); // White-yellow
                vec3 coolColor = vec3(1.0, 0.2, 0.0); // Deep red
                vec3 color = mix(coolColor, hotColor, gas + 0.2);

                // Soft alpha falloff
                // Center of torus tube is at radius ~40. Thickness 10 means 30 to 50.
                float alpha = smoothstep(30.0, 38.0, radius) * (1.0 - smoothstep(42.0, 50.0, radius));
                
                // Pulsate opacity
                alpha *= 0.6 + 0.2 * sin(uTime * 3.0);
                
                gl_FragColor = vec4(color, alpha * gas);
            }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide
    });
    accretionDisk = new THREE.Mesh(diskGeo, diskMat);
    accretionDisk.rotation.x = Math.PI * 0.5; // Flat on XZ plane
    accretionDisk.scale.z = 0.1; // Flatten it drastically
    accretionDisk.visible = false;
    scene.add(accretionDisk);
}
createAccretionDisk();

// --- Pulsar (Sci-Fi Ultra-Beam) ---
let pulsarJets = null;
function createPulsarJets() {
    const jetGroup = new THREE.Group();

    // 1. Core Beam (Thicker, Electric Blue)
    // Cylinder: Thicker (radius 2.0 to 4.0), very long (600)
    const coreGeo = new THREE.CylinderGeometry(2.0, 4.0, 600, 32, 1, true);

    // Shader: Deep Electric Blue with pulsating energy
    const coreMat = new THREE.ShaderMaterial({
        uniforms: {
            uTime: { value: 0 },
            uColor: { value: new THREE.Color(1.0, 1.0, 1.0) } // Pure White Core
        },
        vertexShader: `
            varying vec3 vNormal;
            varying vec3 vViewPosition;
            varying float vY;
            void main() {
                vNormal = normalize(normalMatrix * normal);
                vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
                vViewPosition = -mvPosition.xyz;
                vY = position.y;
                gl_Position = projectionMatrix * mvPosition;
            }
        `,
        fragmentShader: `
            uniform float uTime;
            uniform vec3 uColor;
            varying vec3 vNormal;
            varying vec3 vViewPosition;
            varying float vY;

            void main() {
                vec3 viewDir = normalize(vViewPosition);
                // "Solid" laser core
                float intensity = abs(dot(vNormal, viewDir));
                intensity = pow(intensity, 2.0); // Sharp core

                // Super fast scifi pulse
                float pulse = sin(uTime * 40.0 - vY * 0.1) * 0.1 + 0.9;
                
                float fade = 1.0 - smoothstep(0.0, 1.0, abs(vY) / 300.0);

                gl_FragColor = vec4(uColor, intensity * fade * pulse); 
            }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide
    });

    const coreBeam = new THREE.Mesh(coreGeo, coreMat);
    coreBeam.rotation.z = Math.PI / 4;
    jetGroup.add(coreBeam);

    // 2. Wide Glow Shell (Deep Blue Aura)
    const glowGeo = new THREE.CylinderGeometry(6.0, 18.0, 550, 32, 1, true);
    const glowMat = new THREE.ShaderMaterial({
        uniforms: {
            uTime: { value: 0 },
            uColor: { value: new THREE.Color(0.0, 0.2, 1.0) } // Electric Blue Glow
        },
        vertexShader: `
            varying vec3 vNormal;
            varying float vY;
            void main() {
                vNormal = normalize(normalMatrix * normal);
                vY = position.y;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: `
            uniform float uTime;
            uniform vec3 uColor;
            varying vec3 vNormal;
            varying float vY;
            void main() {
                float intensity = pow(0.7 - dot(vNormal, vec3(0,0,1)), 2.0);
                float fade = 1.0 - smoothstep(0.0, 1.0, abs(vY) / 275.0);
                gl_FragColor = vec4(uColor, intensity * fade * 0.5);
            }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide
    });

    const glowBeam = new THREE.Mesh(glowGeo, glowMat);
    glowBeam.rotation.z = Math.PI / 4;
    jetGroup.add(glowBeam);

    // 3. Central Neutron Star (Deep Blue)
    const starGeo = new THREE.SphereGeometry(10, 64, 64);
    const starMat = new THREE.MeshBasicMaterial({ color: 0x0044FF }); // Deep Blue
    const star = new THREE.Mesh(starGeo, starMat);
    jetGroup.add(star);

    // 4. Star Glow Halo (Intense)
    const haloGeo = new THREE.SphereGeometry(18, 32, 32);
    const haloMat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 } },
        vertexShader: `
            varying vec3 vNormal;
            void main() {
                vNormal = normalize(normalMatrix * normal);
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: `
            uniform float uTime;
            varying vec3 vNormal;
            void main() {
                float intensity = pow(0.8 - dot(vNormal, vec3(0,0,1)), 2.0);
                float pulse = sin(uTime * 10.0) * 0.1 + 0.9;
                gl_FragColor = vec4(0.2, 0.6, 1.0, 1.0) * intensity * pulse;
            }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide
    });
    const halo = new THREE.Mesh(haloGeo, haloMat);
    jetGroup.add(halo);

    pulsarJets = jetGroup;
    pulsarJets.visible = false;
    scene.add(pulsarJets);
}
createPulsarJets();


const hudTemp = document.getElementById('hud-temp');
const hudDensity = document.getElementById('hud-density');
const hudVelocity = document.getElementById('hud-velocity');
const hudPhase = document.getElementById('hud-phase');
const hudGravity = document.getElementById('hud-gravity');
const missionLog = document.getElementById('mission-log');
const progressFill = document.getElementById('progress-fill');

const PHASE_NAMES = {
    [STATE.STABLE]: 'MAIN SEQUENCE',
    [STATE.SWELL]: 'RED GIANT EXPANSION',
    [STATE.COLLAPSE]: 'CORE COLLAPSE',
    [STATE.STALL]: 'DEGENERATE PRESSURE',
    [STATE.EXPLODE]: 'SUPERNOVA',
    [STATE.NEBULA_DRIFT]: 'PLANETARY NEBULA',
    [STATE.REMNANT]: 'COMPACT REMNANT'
};

const PROGRESS_MAP = {
    [STATE.STABLE]: 0,
    [STATE.SWELL]: 20,
    [STATE.COLLAPSE]: 45,
    [STATE.STALL]: 65,
    [STATE.EXPLODE]: 85,
    [STATE.NEBULA_DRIFT]: 85,
    [STATE.REMNANT]: 100
};

function logMessage(msg) {
    if (!missionLog) return;
    const entry = document.createElement('div');
    entry.className = 'log-entry';
    entry.textContent = `[${new Date().toLocaleTimeString()}] ${msg}`;
    missionLog.appendChild(entry);
    missionLog.scrollTop = missionLog.scrollHeight;
}

function updateHUD(dt) {
    if (!hudTemp) return;
    const positions = geometry.attributes.position.array;

    // Average velocity
    let avgVel = 0;
    let avgDist = 0;
    const sampleCount = 200;
    for (let i = 0; i < sampleCount; i++) {
        const i3 = i * 3;
        avgVel += Math.sqrt(vel[i3] ** 2 + vel[i3 + 1] ** 2 + vel[i3 + 2] ** 2);
        avgDist += Math.sqrt(positions[i3] ** 2 + positions[i3 + 1] ** 2 + positions[i3 + 2] ** 2);
    }
    avgVel /= sampleCount;
    avgDist /= sampleCount;

    // Temperature estimate (velocity → kinetic energy proxy)
    const temp = Math.floor(5778 * (1 + avgVel * 0.5)); // Kelvin scale anchored at Sun
    const density = Math.max(0, (1000 / (avgDist + 1))).toFixed(1);

    hudTemp.textContent = `${temp.toLocaleString()} K`;
    hudDensity.textContent = `${density} g/cm³`;
    hudVelocity.textContent = `${avgVel.toFixed(1)} km/s`;
    hudPhase.textContent = PHASE_NAMES[currentState] || 'UNKNOWN';
    hudGravity.textContent = `${getGravity().toFixed(1)} G`;

    if (progressFill) {
        progressFill.style.width = `${PROGRESS_MAP[currentState] || 0}%`;
    }
}


function updateCinematicCamera(dt) {
    // Set orbit radius and zoom targets per state
    if (currentState === STATE.STABLE) {
        cinematicOrbitTargetRadius = 0;  // No orbit when idle
        cinematicZoomTarget = 450;
    } else if (currentState === STATE.SWELL) {
        cinematicOrbitTargetRadius = 30;
        cinematicZoomTarget = 500;
    } else if (currentState === STATE.COLLAPSE) {
        cinematicOrbitTargetRadius = 50;
        cinematicZoomTarget = 300;
    } else if (currentState === STATE.STALL) {
        cinematicOrbitTargetRadius = 20;
        cinematicZoomTarget = 250;
    } else if (currentState === STATE.EXPLODE) {
        cinematicOrbitTargetRadius = 80;
        cinematicZoomTarget = 700;
    } else if (currentState === STATE.REMNANT) {
        cinematicOrbitTargetRadius = 60;
        cinematicZoomTarget = 350;
    } else if (currentState === STATE.NEBULA_DRIFT) {
        cinematicOrbitTargetRadius = 40;
        cinematicZoomTarget = 600;
    }

    // Smoothly interpolate orbit radius
    cinematicOrbitRadius = THREE.MathUtils.lerp(cinematicOrbitRadius, cinematicOrbitTargetRadius, 0.02);

    // Advance the orbit angle (smooth circular motion)
    const orbitSpeed = currentState === STATE.EXPLODE ? 0.3 : 0.15;
    cinematicOrbitAngle += dt * orbitSpeed;

    // Compute circular offset
    const ox = Math.cos(cinematicOrbitAngle) * cinematicOrbitRadius;
    const oy = Math.sin(cinematicOrbitAngle) * cinematicOrbitRadius;

    // Smoothly zoom the camera distance
    const currentZ = camera.position.z;
    const newZ = THREE.MathUtils.lerp(currentZ, cinematicZoomTarget, 0.01);

    // Apply position (circular orbit around the center)
    camera.position.set(ox, oy, newZ);
    camera.lookAt(0, 0, 0);
}


const clock = new THREE.Clock();

function updatePhysics(dt) {
    const positions = geometry.attributes.position.array;
    const timeStep = Math.min(dt, 0.1);

    let targetR = SETTINGS.rStable;
    let gravity = getGravity();
    let dragging = SETTINGS.drag;

    if (currentState === STATE.SWELL) {
        targetR = SETTINGS.rSwell;
        gravity = -2.0;
    } else if (currentState === STATE.COLLAPSE) {
        targetR = 0.1;
        gravity = 50.0 * getCollapseSpeed();
        dragging = 0.01;
    } else if (currentState === STATE.STALL) {
        // Slight drift during stall – particles jitter under extreme pressure
        for (let i = 0; i < PARTICLE_COUNT; i++) {
            const i3 = i * 3;
            positions[i3] += (Math.random() - 0.5) * 0.3;
            positions[i3 + 1] += (Math.random() - 0.5) * 0.3;
            positions[i3 + 2] += (Math.random() - 0.5) * 0.3;
        }
        geometry.attributes.position.needsUpdate = true;
        return;
    } else if (currentState === STATE.EXPLODE) {
        gravity = 0.0;    // Zero gravity — let them fly free
        dragging = 0.02;  // Very low drag so particles actually scatter far
    } else if (currentState === STATE.NEBULA_DRIFT) {
        gravity = 0.0;
        dragging = 0.3;   // Moderate drag for gentle float
    } else if (currentState === STATE.REMNANT) {
        // Remnant: no particle physics — remnant objects handle visuals
        return;
    }

    for (let i = 0; i < PARTICLE_COUNT; i++) {
        const i3 = i * 3;
        const px = positions[i3];
        const py = positions[i3 + 1];
        const pz = positions[i3 + 2];
        const dSq = px * px + py * py + pz * pz;
        const dist = Math.sqrt(dSq) + 0.1;

        let fx = 0, fy = 0, fz = 0;

        if (currentState === STATE.NEBULA_DRIFT) {
            const coreParticleCount = Math.floor(PARTICLE_COUNT * WHITE_DWARF_CORE_PERCENT);
            if (i < coreParticleCount) {
                vel[i3] = 0; vel[i3 + 1] = 0; vel[i3 + 2] = 0;
                continue;
            }
        }

        if (currentState !== STATE.EXPLODE && currentState !== STATE.NEBULA_DRIFT) {
            const force = (dist - targetR) * -SETTINGS.spring;
            fx += (px / dist) * force;
            fy += (py / dist) * force;
            fz += (pz / dist) * force;

            const gForce = (gravity * 1000.0) / (dSq + 100.0);
            fx -= (px / dist) * gForce;
            fy -= (py / dist) * gForce;
            fz -= (pz / dist) * gForce;
        }

        vel[i3] += fx * timeStep;
        vel[i3 + 1] += fy * timeStep;
        vel[i3 + 2] += fz * timeStep;

        vel[i3] *= (1.0 - dragging * timeStep);
        vel[i3 + 1] *= (1.0 - dragging * timeStep);
        vel[i3 + 2] *= (1.0 - dragging * timeStep);

        positions[i3] += vel[i3] * timeStep;
        positions[i3 + 1] += vel[i3 + 1] * timeStep;
        positions[i3 + 2] += vel[i3 + 2] * timeStep;
    }

    geometry.attributes.position.needsUpdate = true;
}


function triggerExplosion() {
    currentState = STATE.EXPLODE;
    explodeTime = performance.now();
    remnantTimer = 0;
    bloomPass.strength = 2.5;
    cinematicOrbitTargetRadius = 80; // Widen the orbit during explosion
    logMessage('SUPERNOVA DETONATION — Shockwave expanding');

    // Read from the CURRENT positions array (not initial pos)
    const positions = geometry.attributes.position.array;

    for (let i = 0; i < PARTICLE_COUNT; i++) {
        const i3 = i * 3;
        const speed = getExplodeForce() * (0.5 + Math.random() * 1.5);
        const px = positions[i3], py = positions[i3 + 1], pz = positions[i3 + 2];
        const len = Math.sqrt(px * px + py * py + pz * pz) + 0.001;

        // Radial outward direction
        const dx = px / len;
        const dy = py / len;
        const dz = pz / len;

        // Add tangential component for spiral scatter
        const tangentX = -dy;
        const tangentY = dx;
        const tangentZ = (Math.random() - 0.5) * 0.3;
        const tangentMix = 0.25; // 25% tangential, 75% radial

        vel[i3] = (dx * (1.0 - tangentMix) + tangentX * tangentMix) * speed;
        vel[i3 + 1] = (dy * (1.0 - tangentMix) + tangentY * tangentMix) * speed;
        vel[i3 + 2] = (dz * (1.0 - tangentMix) + tangentZ * tangentMix) * speed;
    }
}

function triggerNebulaDrift() {
    bloomPass.strength = 1.0; // Lowered from 1.5
    material.uniforms.uOpacity.value = 1.0;
    logMessage('Outer layers ejecting — Planetary Nebula forming');

    const driftSpeed = getNebulaDriftSpeed();
    for (let i = 0; i < PARTICLE_COUNT; i++) {
        const i3 = i * 3;
        const coreParticleCount = Math.floor(PARTICLE_COUNT * WHITE_DWARF_CORE_PERCENT);
        if (i < coreParticleCount) {
            vel[i3] = 0; vel[i3 + 1] = 0; vel[i3 + 2] = 0;
            continue;
        }
        const px = pos[i3], py = pos[i3 + 1], pz = pos[i3 + 2];
        const len = Math.sqrt(px * px + py * py + pz * pz) + 0.001;
        vel[i3] = (px / len) * driftSpeed * (0.8 + Math.random() * 0.4);
        vel[i3 + 1] = (py / len) * driftSpeed * (0.8 + Math.random() * 0.4);
        vel[i3 + 2] = (pz / len) * driftSpeed * (0.8 + Math.random() * 0.4);
    }
}

function triggerRemnant() {
    currentState = STATE.REMNANT;
    logMessage('Compact remnant detected');

    // Hide all particles (scatter them far away and freeze)
    const positions = geometry.attributes.position.array;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
        const i3 = i * 3;
        vel[i3] = 0; vel[i3 + 1] = 0; vel[i3 + 2] = 0;
    }
    material.uniforms.uOpacity.value = 0.05; // Nearly invisible

    if (solarMass >= BLACK_HOLE_THRESHOLD) {
        remnantType = 'blackhole';
        blackHoleMesh.visible = true;
        accretionDisk.visible = true;
        pulsarJets.visible = false;
        logMessage('CLASS: Stellar Black Hole (M > 20 M☉)');
        bloomPass.strength = 1.5;
    } else {
        remnantType = 'pulsar';
        pulsarJets.visible = true;
        blackHoleMesh.visible = false;
        accretionDisk.visible = false;
        logMessage('CLASS: Rapidly Rotating Pulsar');
        bloomPass.strength = 2.5;
    }
}


function animate() {
    requestAnimationFrame(animate);

    const dt = clock.getDelta();
    const elapsed = clock.getElapsedTime();
    material.uniforms.uTime.value = elapsed;
    filmPass.uniforms.uTime.value = elapsed;
    starfield.userData.material.uniforms.uTime.value = elapsed;

    // --- STATE MACHINE ---
    if (currentState === STATE.SWELL) {
        timer += dt;
        material.uniforms.uColorB.value.setHex(0xFF0000);
        material.uniforms.uMix.value = Math.min(timer / 2.0, 1.0);
        material.uniforms.uPulse.value = Math.sin(timer * 3.0) * 0.5;

        if (timer > SETTINGS.swellDuration) {
            if (solarMass >= MASS_THRESHOLD) {
                currentState = STATE.COLLAPSE;
                outcomeType = 'supernova';
                timer = 0;
                material.uniforms.uColorB.value.setHex(0x00FFFF);
                logMessage('Core fuel exhausted — Gravitational collapse initiated');
            } else {
                currentState = STATE.NEBULA_DRIFT;
                outcomeType = 'nebula';
                timer = 0;
                triggerNebulaDrift();
            }
        }
    } else if (currentState === STATE.COLLAPSE) {
        material.uniforms.uMix.value = 1.0;
        const positions = geometry.attributes.position.array;
        if (Math.abs(positions[0]) < 10.0) {
            currentState = STATE.STALL;
            timer = 0;
            logMessage('Electron degeneracy pressure — Core stalling');
        }
    } else if (currentState === STATE.STALL) {
        timer += dt;
        material.uniforms.uFlash.value = timer * 5.0;
        if (timer > 0.4) {
            triggerExplosion();
        }
    } else if (currentState === STATE.EXPLODE) {
        material.uniforms.uFlash.value *= 0.9;
        remnantTimer += dt;

        material.uniforms.uColorA.value.lerp(new THREE.Color(0x8800FF), 0.05);
        material.uniforms.uColorB.value.lerp(new THREE.Color(0xFF0088), 0.05);

        bloomPass.strength = Math.max(bloomPass.strength * 0.995, 0.8);

        // After delay, transition to remnant
        if (remnantTimer > SETTINGS.remnantDelay) {
            triggerRemnant();
        }
    } else if (currentState === STATE.NEBULA_DRIFT) {
        material.uniforms.uOpacity.value *= 0.998;
        material.uniforms.uColorA.value.lerp(new THREE.Color(0x00FF88), 0.02);
        material.uniforms.uColorB.value.lerp(new THREE.Color(0x00FFAA), 0.02);
        bloomPass.strength = 1.0;
    } else if (currentState === STATE.REMNANT) {
        // Update remnant objects
        if (remnantType === 'blackhole') {
            blackHoleMesh.material.uniforms.uTime.value = elapsed;
            accretionDisk.material.uniforms.uTime.value = elapsed;
            accretionDisk.rotation.z += dt * 0.5; // Spin

            // Transition: Grow scale
            blackHoleMesh.scale.lerp(new THREE.Vector3(1, 1, 1), dt * 2.0);
            accretionDisk.scale.lerp(new THREE.Vector3(1, 1, 0.1), dt * 2.0); // Z is flattened!

        } else {
            // Pulsar rotation
            pulsarJets.rotation.y += dt * 3.0; // Slowed down from 8.0 for majestic sweep
            pulsarJets.children.forEach(child => {
                if (child.material && child.material.uniforms) {
                    child.material.uniforms.uTime.value = elapsed;
                }
            });

            // Transition: Grow scale
            pulsarJets.scale.lerp(new THREE.Vector3(1, 1, 1), dt * 2.0);
        }
    } else if (currentState === STATE.STABLE) {
        // Gentle pulsation in stable state
        material.uniforms.uPulse.value = Math.sin(elapsed * 1.5) * 0.2;
    }

    updatePhysics(dt);
    updateCinematicCamera(dt);
    updateHUD(dt);
    controls.update();
    composer.render();
}


window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && currentState === STATE.STABLE) {
        currentState = STATE.SWELL;
        timer = 0;
        controls.autoRotate = true;
        logMessage('Stellar evolution initiated — Hydrogen fusion accelerating');
    }
    if (e.key.toLowerCase() === 'r') {
        currentState = STATE.STABLE;
        outcomeType = solarMass >= MASS_THRESHOLD ? 'supernova' : 'nebula';
        timer = 0;
        remnantTimer = 0;

        // Reset colors
        material.uniforms.uColorA.value.setHex(0xFF9900);
        material.uniforms.uColorB.value.setHex(0xFF0000);
        material.uniforms.uMix.value = 0.0;
        material.uniforms.uFlash.value = 0.0;
        material.uniforms.uOpacity.value = 1.0;
        material.uniforms.uPulse.value = 0.0;

        bloomPass.strength = 0.8;
        cinematicOrbitAngle = 0;
        cinematicOrbitRadius = 0;
        cinematicOrbitTargetRadius = 0;
        cinematicZoomTarget = 450;
        controls.autoRotate = false;

        initParticles();
        geometry.attributes.position.needsUpdate = true;

        // Hide remnants
        blackHoleMesh.visible = false;
        accretionDisk.visible = false;
        pulsarJets.visible = false;

        updateOutcomeIndicator();

        // Clear mission log
        if (missionLog) missionLog.innerHTML = '';
        logMessage('System reset — Protostar stabilized');
    }
});


const massSlider = document.getElementById('mass-slider');
const massValue = document.getElementById('mass-value');
const outcomeIndicator = document.getElementById('outcome-indicator');

function updateOutcomeIndicator() {
    if (solarMass >= BLACK_HOLE_THRESHOLD) {
        outcomeIndicator.textContent = '🕳️ BLACK HOLE';
        outcomeIndicator.className = 'outcome-indicator outcome-blackhole';
        outcomeType = 'supernova';
    } else if (solarMass >= MASS_THRESHOLD) {
        outcomeIndicator.textContent = '⚡ SUPERNOVA → PULSAR';
        outcomeIndicator.className = 'outcome-indicator outcome-supernova';
        outcomeType = 'supernova';
    } else {
        outcomeIndicator.textContent = '🌫️ PLANETARY NEBULA';
        outcomeIndicator.className = 'outcome-indicator outcome-nebula';
        outcomeType = 'nebula';
    }
}

massSlider.addEventListener('input', (e) => {
    solarMass = parseFloat(e.target.value);
    massValue.textContent = `${solarMass.toFixed(1)} M☉`;
    updateOutcomeIndicator();

    if (currentState === STATE.STABLE) {
        bloomPass.strength = 0.8 + (solarMass / 25.0) * 0.4; // Lowered baseline from 2.0
    }
});

// Initialize
updateOutcomeIndicator();
logMessage('Supernova Simulation v2.0 — Ready');

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
});

animate();