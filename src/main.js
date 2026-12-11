import * as THREE from 'three/webgpu';
import {
    hullTexture,
    asteroidTexture,
    asteroidBump,
    engineTexture,
    skyTexture
} from './textures.js';
import {
    positionGeometry,
    vec2,
    vec4,
    atan,
    asin,
    texture,
    fract,
    select,
    abs,
    dFdx,
    dFdy,
    pass
} from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { CameraSystem } from './camera.js';

// Scene
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x020510);

// Camera
const camera = new THREE.PerspectiveCamera(
    60,
    window.innerWidth / window.innerHeight,
    0.1,
    10000
);

camera.position.set(0, 5, 14);
camera.lookAt(0, 0, -20);

// Renderer
const renderer = new THREE.WebGPURenderer({
    antialias: true
});

renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

document.body.appendChild(renderer.domElement);

await renderer.init();

// Lighting
const ambientLight = new THREE.AmbientLight(0xffffff, 0.25);
scene.add(ambientLight);

const starLight = new THREE.DirectionalLight(0xffffff, 3);
starLight.position.set(100, 60, 30);
scene.add(starLight);

// Target planet

// Spherical mapping adapted from Week 9, Step 5
function sphUV(direction) {
    return vec2(
        atan(direction.z, direction.x)
            .div(2 * Math.PI)
            .add(0.5),

        asin(direction.y.clamp(-1, 1))
            .div(Math.PI)
            .add(0.5)
    );
}

// Seam correction adapted from Week 9
function wrapped(tex, st) {
    const st2 = vec2(
        fract(st.x.add(0.5)),
        st.y
    );

    const pick = d => select(
        abs(d(st).x).lessThan(abs(d(st2).x)),
        d(st),
        d(st2)
    );

    return texture(tex, st).grad(
        pick(dFdx),
        pick(dFdy)
    );
}

const textureLoader = new THREE.TextureLoader();

const planetTexture = await textureLoader.loadAsync(
    './assets/worldmap.jpg'
);

planetTexture.colorSpace = THREE.SRGBColorSpace;

planetTexture.wrapS = THREE.RepeatWrapping;
planetTexture.wrapT = THREE.ClampToEdgeWrapping;

planetTexture.generateMipmaps = true;
planetTexture.minFilter = THREE.LinearMipmapLinearFilter;
planetTexture.magFilter = THREE.LinearFilter;

const planetMaterial = new THREE.MeshStandardNodeMaterial({
    roughness: 0.9
});

planetMaterial.colorNode = wrapped(
    planetTexture,
    sphUV(positionGeometry.normalize())
);

const planet = new THREE.Mesh(
    new THREE.SphereGeometry(45, 64, 32),
    planetMaterial
);

planet.position.set(0, 0, -600);

scene.add(planet);

// Spaceship
const ship = new THREE.Group();
const engineFlames = [];

const hullMaterial = new THREE.MeshStandardMaterial({
    map: hullTexture,
    color: 0xffffff,
    metalness: 0.4,
    roughness: 0.35
});

const darkMaterial = new THREE.MeshStandardMaterial({
    color: 0x263b50,
    metalness: 0.4,
    roughness: 0.4
});

const cockpitMaterial = new THREE.MeshStandardMaterial({
    color: 0x168fc4,
    metalness: 0.5,
    roughness: 0.15,
    emissive: 0x003344,
    emissiveIntensity: 0.7
});

const engineMaterial = new THREE.MeshStandardMaterial({
    color: 0x224466,
    emissive: 0xffffff,
    emissiveMap: engineTexture,
    emissiveIntensity: 3
});

const flameMaterial = new THREE.MeshBasicMaterial({
    color: 0x22aaff,
    transparent: true,
    opacity: 0.8,
    depthWrite: false
});

// Central hull
const hull = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.65, 3),
    hullMaterial
);

ship.add(hull);

// Pointed nose
const nose = new THREE.Mesh(
    new THREE.ConeGeometry(0.8, 2.2, 4),
    hullMaterial
);

nose.rotation.x = -Math.PI / 2;
nose.rotation.y = Math.PI / 4;
nose.position.z = -2.5;

ship.add(nose);

// Cockpit
const cockpit = new THREE.Mesh(
    new THREE.SphereGeometry(0.65, 24, 16),
    cockpitMaterial
);

cockpit.scale.set(0.8, 0.6, 1.7);
cockpit.position.set(0, 0.45, -0.5);

hull.add(cockpit);

// Wings, engines and animated flames
for (const side of [-1, 1]) {
    const wing = new THREE.Group();

    wing.position.set(side * 1.05, 0, 0.2);

    hull.add(wing);

    const shape = new THREE.Shape();

    shape.moveTo(0, -1.2);
    shape.lineTo(side * 2.2, 0.7);
    shape.lineTo(side * 1.8, 1.4);
    shape.lineTo(0, 1);
    shape.closePath();

    const wingGeometry = new THREE.ExtrudeGeometry(
        shape,
        {
            depth: 0.15,
            bevelEnabled: false
        }
    );

    wingGeometry.rotateX(Math.PI / 2);

    const wingMesh = new THREE.Mesh(
        wingGeometry,
        hullMaterial
    );

    wing.add(wingMesh);

    // Engine group
    const engine = new THREE.Group();

    engine.position.set(side * 0.65, -0.1, 0.6);

    wing.add(engine);

    const engineBody = new THREE.Mesh(
        new THREE.CylinderGeometry(
            0.35, 0.45, 1.7, 16
        ),
        darkMaterial
    );

    engineBody.rotation.x = Math.PI / 2;

    engine.add(engineBody);

    // Glowing nozzle
    const nozzle = new THREE.Mesh(
        new THREE.CircleGeometry(0.32, 24),
        engineMaterial
    );

    nozzle.position.z = 0.87;

    engine.add(nozzle);

    // Animated exhaust flame
    const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.29, 1.4, 16),
        flameMaterial
    );

    flame.rotation.x = Math.PI / 2;
    flame.position.z = 1.55;

    engine.add(flame);
    engineFlames.push(flame);

    // Wing navigation lights
    const navigationLight = new THREE.Mesh(
        new THREE.SphereGeometry(0.1, 12, 8),
        new THREE.MeshBasicMaterial({
            color: side === -1 ? 0xff3333 : 0x33ff88
        })
    );

    navigationLight.position.set(
        side * 1.9, 0.08, -0.8
    );

    wing.add(navigationLight);
}

scene.add(ship);

// Animate the engine exhaust
let engineTime = 0;

function updateEngines(dt) {
    engineTime += dt;

    for (let i = 0; i < engineFlames.length; i++) {
        const pulse = Math.sin(
            engineTime * 24 + i
        ) * 0.15;

        engineFlames[i].scale.y =
            0.6 + speed * 0.1 + pulse;
    }
}

// Sky sphere
const skyMaterial = new THREE.MeshBasicNodeMaterial({
    side: THREE.BackSide,
    depthWrite: false
});

skyMaterial.colorNode = wrapped(
    skyTexture,
    sphUV(positionGeometry.normalize())
);

const skySphere = new THREE.Mesh(
    new THREE.SphereGeometry(3000, 64, 32),
    skyMaterial
);

skySphere.renderOrder = -100;
skySphere.frustumCulled = false;

scene.add(skySphere);

// Game settings
const settings = {
    minSpeed: 3.2,
    maxSpeed: 8.5,
    steeringSpeed: 12,
    acceleration: 3,
    asteroidCount: 75
};

let speed = 5;
let lives = 3;
let score = 0;
let gameState = 'start';

// Keyboard input
const keys = {};

window.addEventListener('keydown', (event) => {
    keys[event.code] = true;

    if (event.code.startsWith('Arrow') ||
        event.code === 'Space') {
        event.preventDefault();
    }
});

window.addEventListener('keyup', (event) => {
    keys[event.code] = false;
});

window.addEventListener('blur', () => {
    for (const key in keys) {
        keys[key] = false;
    }
});

// HUD
const hud = document.createElement('div');

Object.assign(hud.style, {
    position: 'fixed',
    top: '20px',
    left: '20px',
    padding: '16px 24px',
    background: 'rgba(5, 15, 35, 0.8)',
    border: '1px solid #426b91',
    borderRadius: '10px',
    color: '#ffffff',
    fontFamily: 'monospace',
    fontSize: '16px',
    lineHeight: '1.8',
    zIndex: '21',
    pointerEvents: 'none'
});

document.body.appendChild(hud);

function updateHUD() {
    const distance = ship.position.distanceTo(planet.position);

    hud.innerHTML = `
        <strong style="color:#80d8ff">SPACE RACER</strong><br>
        Lives: ${'♥ '.repeat(lives)}<br>
        Score: ${score}<br>
        Distance: ${distance.toFixed(1)} units<br>
        Speed: ${speed.toFixed(1)} units/s<br>
        State: ${gameState.toUpperCase()}<br>
        Camera: ${cameraSystem.view.toUpperCase()}
        ${gameState === 'god' ? `
            <br><br>
            Mouse Drag — Look<br>
            WASD — Move<br>
            Q / E — Down / Up<br>
            Shift — Fast Move<br>
            G — Return to Game
        ` : ''}
    `;
}

// Create asteroids
const asteroids = [];

function createAsteroids() {
    for (let i = 0; i < settings.asteroidCount; i++) {
        const radius = 0.8 + Math.random() * 2.2;

        const geometry = new THREE.IcosahedronGeometry(
            radius, 1
        );

        const material = new THREE.MeshStandardMaterial({
            map: asteroidTexture,
            bumpMap: asteroidBump,
            bumpScale: 0.2,
            color: new THREE.Color().setHSL(
                0.06 + Math.random() * 0.08,
                0.15,
                0.25 + Math.random() * 0.3
            ),
            roughness: 1,
            metalness: 0,
            flatShading: true
        });

        const asteroid = new THREE.Mesh(
            geometry,
            material
        );

        asteroid.position.set(
            (Math.random() - 0.5) * 45,
            (Math.random() - 0.5) * 30,
            -30 - Math.random() * 480
        );

        asteroid.scale.set(
            0.8 + Math.random() * 0.4,
            0.8 + Math.random() * 0.4,
            0.8 + Math.random() * 0.4
        );

        asteroid.rotation.set(
            Math.random() * Math.PI,
            Math.random() * Math.PI,
            Math.random() * Math.PI
        );

        scene.add(asteroid);

        asteroids.push({
            mesh: asteroid,
            radius: radius * Math.max(
                asteroid.scale.x,
                asteroid.scale.y,
                asteroid.scale.z
            ),
            rotationSpeed: new THREE.Vector3(
                Math.random() * 0.8,
                Math.random() * 0.8,
                Math.random() * 0.8
            ),
            drift: new THREE.Vector3(
                i % 3 === 0
                    ? (Math.random() - 0.5) * 0.8
                    : 0,
                i % 3 === 0
                    ? (Math.random() - 0.5) * 0.4
                    : 0,
                0
            )
        });
    }
}

createAsteroids();

// Ship movement
function updateShip(dt) {
    let horizontal = 0;
    let vertical = 0;

    if (keys['ArrowLeft']) horizontal -= 1;
    if (keys['ArrowRight']) horizontal += 1;
    if (keys['ArrowUp']) vertical += 1;
    if (keys['ArrowDown']) vertical -= 1;

    if (keys['KeyW']) {
        speed += settings.acceleration * dt;
    }

    if (keys['KeyS']) {
        speed -= settings.acceleration * dt;
    }

    speed = THREE.MathUtils.clamp(
        speed,
        settings.minSpeed,
        settings.maxSpeed
    );

    const movement = new THREE.Vector2(
        horizontal,
        vertical
    );

    if (movement.lengthSq() > 1) {
        movement.normalize();
    }

    ship.position.x +=
        movement.x * settings.steeringSpeed * dt;

    ship.position.y +=
        movement.y * settings.steeringSpeed * dt;

    // Continuous forward movement
    ship.position.z -= speed * dt;

    // Keep the ship inside the flight corridor
    ship.position.x = THREE.MathUtils.clamp(
        ship.position.x, -25, 25
    );

    ship.position.y = THREE.MathUtils.clamp(
        ship.position.y, -15, 15
    );

    // Visual banking
    const smoothing = 1 - Math.exp(-6 * dt);

    ship.rotation.z = THREE.MathUtils.lerp(
        ship.rotation.z,
        -horizontal * 0.45,
        smoothing
    );

    ship.rotation.x = THREE.MathUtils.lerp(
        ship.rotation.x,
        vertical * 0.2,
        smoothing
    );
}

// Asteroid movement
function updateAsteroids(dt) {
    for (const asteroid of asteroids) {
        asteroid.mesh.rotation.x +=
            asteroid.rotationSpeed.x * dt;

        asteroid.mesh.rotation.y +=
            asteroid.rotationSpeed.y * dt;

        asteroid.mesh.rotation.z +=
            asteroid.rotationSpeed.z * dt;

        asteroid.mesh.position.addScaledVector(
            asteroid.drift,
            dt
        );
    }
}

// Bezier camera system
const cameraSystem = new CameraSystem(
    camera,
    ship,
    keys,
    renderer.domElement
);

// Win condition
function checkWin() {
    const distance = ship.position.distanceTo(
        planet.position
    );

    if (distance <= 45 * 1.5) {
        gameState = 'win';
    }
}

updateHUD();

// Combat settings
const combat = {
    laserSpeed: 100,
    fireInterval: 0.25,
    laserLifetime: 4,
    shipRadius: 3.5,
    invulnerabilityDuration: 2
};

const lasers = [];
const particles = [];

let fireCooldown = 0;
let invulnerabilityTimer = 0;

const laserGeometry = new THREE.CylinderGeometry(
    0.08, 0.08, 1.8, 8
);

laserGeometry.rotateX(Math.PI / 2);

const laserMaterial = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.05, 2, 4)
});

// Fire a laser
function fireLaser() {
    const mesh = new THREE.Mesh(
        laserGeometry,
        laserMaterial
    );

    mesh.position.copy(ship.position);
    mesh.position.z -= 3.2;

    scene.add(mesh);

    lasers.push({
        mesh: mesh,
        velocity: new THREE.Vector3(
            0, 0, -combat.laserSpeed
        ),
        lifetime: combat.laserLifetime
    });

    fireCooldown = combat.fireInterval;
}

// Segment-sphere collision
// Return the first intersection parameter, or Infinity for a miss.
function segmentSphereCollision(start, end, center, radius) {
    const d = end.clone().sub(start);
    const m = start.clone().sub(center);
    const a = d.lengthSq();
    const b = m.dot(d);
    const c = m.lengthSq() - radius * radius;
    if (c <= 0) return 0;
    if (a === 0 || b >= 0) return Infinity;
    const discriminant = b * b - a * c;
    if (discriminant < 0) return Infinity;
    const t = (-b - Math.sqrt(discriminant)) / a;
    return t >= 0 && t <= 1 ? t : Infinity;
}

// Explosion particles
const particleGeometry = new THREE.IcosahedronGeometry(
    0.12, 0
);

function createExplosion(position, radius) {
    for (let i = 0; i < 24; i++) {
        const material = new THREE.MeshBasicMaterial({
            color: Math.random() > 0.5
                ? 0xffaa22
                : 0xff5522,
            transparent: true,
            opacity: 1
        });

        const particle = new THREE.Mesh(
            particleGeometry,
            material
        );

        particle.position.copy(position);

        particle.scale.setScalar(
            radius * (0.5 + Math.random())
        );

        const velocity = new THREE.Vector3(
            Math.random() - 0.5,
            Math.random() - 0.5,
            Math.random() - 0.5
        );

        velocity.normalize();
        velocity.multiplyScalar(
            3 + Math.random() * 10
        );

        const lifetime = 0.5 + Math.random() * 0.8;

        scene.add(particle);

        particles.push({
            mesh: particle,
            velocity: velocity,
            lifetime: lifetime,
            maxLifetime: lifetime
        });
    }
}

// Remove an asteroid
function destroyAsteroid(index, hitByLaser) {
    const asteroid = asteroids[index];

    createExplosion(
        asteroid.mesh.position,
        asteroid.radius
    );

    scene.remove(asteroid.mesh);

    asteroid.mesh.geometry.dispose();
    asteroid.mesh.material.dispose();

    asteroids.splice(index, 1);

    if (hitByLaser) {
        score += 1;
    }
}

// Update lasers and check asteroid hits
function updateLasers(dt) {
    fireCooldown = Math.max(0, fireCooldown - dt);

    if (keys['Space'] && fireCooldown <= 0) {
        fireLaser();
    }

    for (let i = lasers.length - 1; i >= 0; i--) {
        const laser = lasers[i];

        const previousPosition =
            laser.mesh.position.clone();

        laser.mesh.position.addScaledVector(
            laser.velocity,
            dt
        );

        laser.lifetime -= dt;

        let nearestIndex = -1;
        let nearestT = Infinity;
        for (let j = 0; j < asteroids.length; j++) {
            const asteroid = asteroids[j];
            const t = segmentSphereCollision(previousPosition,
                laser.mesh.position, asteroid.mesh.position, asteroid.radius);
            if (t < nearestT) {
                nearestT = t;
                nearestIndex = j;
            }
        }
        const hit = nearestIndex >= 0;
        if (hit) destroyAsteroid(nearestIndex, true);

        if (hit || laser.lifetime <= 0) {
            scene.remove(laser.mesh);
            lasers.splice(i, 1);
        }
    }
}

// Ship-asteroid collision
function updateCollisions(dt) {
    invulnerabilityTimer = Math.max(
        0,
        invulnerabilityTimer - dt
    );

    if (invulnerabilityTimer > 0) {
        ship.visible =
            Math.floor(invulnerabilityTimer * 10) % 2 === 0;

        return;
    }

    ship.visible = true;

    for (let i = asteroids.length - 1; i >= 0; i--) {
        const asteroid = asteroids[i];

        const combinedRadius =
            combat.shipRadius + asteroid.radius;

        const distanceSquared =
            ship.position.distanceToSquared(
                asteroid.mesh.position
            );

        if (distanceSquared <
            combinedRadius * combinedRadius) {

            destroyAsteroid(i, false);

            lives -= 1;

            invulnerabilityTimer =
                combat.invulnerabilityDuration;

            if (lives <= 0) {
                lives = 0;
                gameState = 'gameover';
                ship.visible = false;
            }

            break;
        }
    }
}

// Update explosion particles
function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
        const particle = particles[i];

        particle.lifetime -= dt;

        particle.mesh.position.addScaledVector(
            particle.velocity,
            dt
        );

        particle.mesh.material.opacity = Math.max(
            0,
            particle.lifetime / particle.maxLifetime
        );

        particle.mesh.scale.multiplyScalar(
            Math.exp(-dt)
        );

        if (particle.lifetime <= 0) {
            scene.remove(particle.mesh);
            particle.mesh.material.dispose();

            particles.splice(i, 1);
        }
    }
}

// Game state screens
const overlay = document.createElement('div');

Object.assign(overlay.style, {
    position: 'fixed',
    inset: '0',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    background: 'rgba(2, 5, 16, 0.72)',
    color: 'white',
    textAlign: 'center',
    fontFamily: 'Arial, sans-serif',
    zIndex: '20'
});

document.body.appendChild(overlay);

let displayedState = null;

function updateGameScreen() {
    if (displayedState === gameState) return;

    displayedState = gameState;

    let title = '';
    let subtitle = '';
    let instructions = '';

    switch (gameState) {
        case 'start':
            title = 'SPACE RACER';

            subtitle = 'Mission: Reach Earth';

            instructions = `
                Destroy asteroids and survive the journey.<br>
                You have three lives.<br><br>

                Arrow Keys — Steer<br>
                W / S — Increase / Decrease Speed<br>
                Space — Fire Laser<br>
                P — Pause / Resume<br>
                R — Restart<br><br>
                C — Switch Camera<br>
                G — God Mode<br>

                <strong>PRESS ENTER TO START</strong>
            `;
            break;

        case 'paused':
            title = 'PAUSED';
            subtitle = 'Mission temporarily suspended';
            instructions = 'Press P to resume<br>Press R to restart';
            break;

        case 'win':
            title = 'MISSION COMPLETE';
            subtitle = 'You successfully reached Earth!';
            instructions = `
                Final Score: ${score}<br>
                Remaining Lives: ${lives}<br><br>
                Press R to play again
            `;
            break;

        case 'gameover':
            title = 'GAME OVER';
            subtitle = 'Your spaceship was destroyed.';
            instructions = `
                Final Score: ${score}<br><br>
                Press R to try again
            `;
            break;

        default:
            overlay.style.display = 'none';
            return;
    }

    overlay.style.display = 'flex';

    overlay.innerHTML = `
        <div style="
            padding: 40px 60px;
            border: 1px solid #426b91;
            border-radius: 16px;
            background: rgba(5, 15, 35, 0.88);
        ">
            <h1 style="
                color: ${gameState === 'gameover'
                    ? '#ff6655'
                    : '#80d8ff'};
                font-size: 48px;
                letter-spacing: 5px;
                margin: 0 0 16px;
            ">
                ${title}
            </h1>

            <h2 style="
                font-size: 20px;
                font-weight: normal;
                color: #b8cce0;
            ">
                ${subtitle}
            </h2>

            <div style="
                font-size: 17px;
                line-height: 1.9;
                margin-top: 25px;
            ">
                ${instructions}
            </div>
        </div>
    `;
}

// Reset the game without reloading
function restartGame() {
    // Remove old asteroids
    for (const asteroid of asteroids) {
        scene.remove(asteroid.mesh);

        asteroid.mesh.geometry.dispose();
        asteroid.mesh.material.dispose();
    }

    asteroids.length = 0;

    // Remove old lasers
    for (const laser of lasers) {
        scene.remove(laser.mesh);
    }

    lasers.length = 0;

    // Remove old particles
    for (const particle of particles) {
        scene.remove(particle.mesh);
        particle.mesh.material.dispose();
    }

    particles.length = 0;

    // Reset player
    ship.position.set(0, 0, 0);
    ship.rotation.set(0, 0, 0);
    ship.visible = true;

    speed = 5;
    lives = 3;
    score = 0;

    fireCooldown = 0;
    invulnerabilityTimer = 0;

    // Reset planet and camera
    planet.rotation.set(0, 0, 0);

    engineTime = 0;
    updateEngines(0);

    cameraSystem.reset();

    // Clear keyboard input
    for (const key in keys) {
        keys[key] = false;
    }

    createAsteroids();

    cameraSystem.startIntro();
    gameState = 'intro';

    updateHUD();
    updateGameScreen();
}

// Game state controls
window.addEventListener('keydown', (event) => {
    if (event.repeat) return;

    if (event.code === 'Enter' &&
        gameState === 'start') {

        cameraSystem.startIntro();
        gameState = 'intro';
    }

    if (event.code === 'KeyP') {
        if (gameState === 'playing') {
            gameState = 'paused';

        } else if (gameState === 'paused') {
            gameState = 'playing';
        }
    }

    // Switch between chase and cockpit cameras
    if (event.code === 'KeyC' &&
        gameState === 'playing') {

        cameraSystem.switchView();
    }

    // God mode
    if (event.code === 'KeyG') {
        if (gameState === 'playing' &&
            cameraSystem.mode === 'follow') {

            gameState = 'god';
            cameraSystem.enterGodMode();

        } else if (gameState === 'god') {
            gameState = 'returning';
            cameraSystem.exitGodMode();
        }
    }

    if (event.code === 'KeyR') {
        restartGame();
    }

    updateGameScreen();
});

updateGameScreen();

// Multi-pass post-processing
// Adapted from Week 9, Step 9
const pipeline = new THREE.RenderPipeline(renderer);

const scenePass = pass(scene, camera);

const sceneColor = scenePass.getTextureNode('output');

const glow = bloom(
    sceneColor,
    0.8,  // Strength
    0.4,  // Radius
    0.9   // Threshold
);

pipeline.outputNode = vec4(
    sceneColor.rgb.add(glow.rgb),
    1
);

// Laser aiming reticle
const crosshair = document.createElement('div');

Object.assign(crosshair.style, {
    position: 'fixed',
    width: '24px',
    height: '24px',
    border: '1px solid rgba(100, 220, 255, 0.85)',
    borderRadius: '50%',
    transform: 'translate(-50%, -50%)',
    pointerEvents: 'none',
    boxShadow: '0 0 8px rgba(0, 180, 255, 0.4)',
    zIndex: '11'
});

crosshair.innerHTML = `
    <div style="
        position:absolute;
        top:50%;
        left:50%;
        width:4px;
        height:4px;
        background:#80d8ff;
        border-radius:50%;
        transform:translate(-50%,-50%);
    "></div>
`;

document.body.appendChild(crosshair);

function updateCrosshair() {
    if (gameState !== 'playing') {
        crosshair.style.display = 'none';
        return;
    }

    camera.updateMatrixWorld(true);

    const aimPoint = ship.position.clone();

    aimPoint.z -= 50;
    aimPoint.project(camera);

    crosshair.style.display = 'block';

    crosshair.style.left =
        `${(aimPoint.x + 1) * 0.5 * window.innerWidth}px`;

    crosshair.style.top =
        `${(1 - aimPoint.y) * 0.5 * window.innerHeight}px`;
}

// In-game controls
const controlsHint = document.createElement('div');

Object.assign(controlsHint.style, {
    position: 'fixed',
    bottom: '20px',
    left: '50%',
    transform: 'translateX(-50%)',
    background: 'rgba(5, 15, 35, 0.8)',
    border: '1px solid rgba(100, 180, 255, 0.3)',
    borderRadius: '8px',
    padding: '12px 20px',
    color: '#b8cce0',
    fontFamily: 'monospace',
    fontSize: '12px',
    textAlign: 'center',
    pointerEvents: 'none',
    zIndex: '10'
});

controlsHint.innerHTML = `
    ARROWS · Steer &nbsp; | &nbsp;
    W/S · Speed &nbsp; | &nbsp;
    SPACE · Fire &nbsp; | &nbsp;
    C · Camera &nbsp; | &nbsp;
    G · God Mode &nbsp; | &nbsp;
    P · Pause &nbsp; | &nbsp;
    R · Restart
`;

document.body.appendChild(controlsHint);

// Resize
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();

    renderer.setSize(
        window.innerWidth,
        window.innerHeight
    );
});

// Animation loop
let previousTime = performance.now();

renderer.setAnimationLoop(() => {
    const currentTime = performance.now();

    const elapsed = Math.min((currentTime - previousTime) / 1000, 0.25);
    const steps = Math.max(1, Math.ceil(elapsed / (1 / 60)));
    const dt = elapsed / steps;

    previousTime = currentTime;

    // Integrate slow frames in small steps, then render once.
    for (let step = 0; step < steps; step++) {
        // Gameplay time stops outside the playing state
        const gameDt = gameState === 'playing' ? dt : 0;

        if (gameDt > 0) {
            updateShip(gameDt);
            updateEngines(gameDt);
            updateAsteroids(gameDt);
            updateLasers(gameDt);
            updateCollisions(gameDt);
            updateParticles(gameDt);

            cameraSystem.update(gameDt);

            if (gameState === 'playing') {
                checkWin();
            }

            planet.rotation.y += 0.08 * gameDt;
        }

        // Camera animation uses real time while gameplay is frozen
        if (gameState === 'intro' ||
            gameState === 'returning') {

            const finished = cameraSystem.update(dt);

            if (finished) {
                gameState = 'playing';
            }
        }

        if (gameState === 'god') {
            cameraSystem.update(dt);
        }

    }

    updateHUD();
    updateGameScreen();
    updateCrosshair();

    skySphere.position.copy(camera.position);

    pipeline.render();
});