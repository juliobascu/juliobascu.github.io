/* =========================================================
   Simulación 3D: robot de almacén que planifica su ruta
   - Mapa = grilla de ocupación (estanterías, cajas, terreno difícil)
   - Planificación con el algoritmo elegido (algorithms.js)
   - Animación de la exploración sobre el piso (textura por celda)
   - El robot sigue la ruta; si aparece un obstáculo, re-planifica
   ========================================================= */
import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';

const { INFO, ALGOS } = window.Search;
const W = 32, H = 20;
const MUD_COST = 4;
const ROBOT_SPEED = 2.2; // celdas por segundo en piso normal (velocidad 5)

const key = (x, y) => `${x},${y}`;
const parse = id => id.split(',').map(Number);
const toWorld = (x, y) => new THREE.Vector3(x - W / 2 + 0.5, 0, y - H / 2 + 0.5);
const $ = id => document.getElementById(id);

/* ---------------------------------------------------------
   Mapa
   --------------------------------------------------------- */
const map = { walls: new Map(), mud: new Set(), goal: key(W - 2, H - 3) };

function warehouse() {
    for (let attempt = 0; attempt < 30; attempt++) {
        map.walls.clear();
        map.mud.clear();
        // Filas de estanterías dobles con pasillos y algunos cortes
        for (const y0 of [3, 8, 13]) {
            const gaps = new Set();
            const nGaps = 1 + Math.floor(Math.random() * 2);
            for (let i = 0; i < nGaps; i++) {
                const gx = 7 + Math.floor(Math.random() * (W - 14));
                gaps.add(gx); gaps.add(gx + 1);
            }
            for (let x = 5; x < W - 4; x++) {
                if (gaps.has(x)) continue;
                map.walls.set(key(x, y0), 'shelf');
                map.walls.set(key(x, y0 + 1), 'shelf');
            }
        }
        // Columnas
        for (const [x, y] of [[3, 6], [3, 11], [3, 16], [W - 3, 6], [W - 3, 11]]) map.walls.set(key(x, y), 'pillar');
        // Cajas sueltas en los pasillos
        for (let i = 0; i < 9; i++) {
            const x = 4 + Math.floor(Math.random() * (W - 8)), y = Math.floor(Math.random() * H);
            if (!map.walls.has(key(x, y))) map.walls.set(key(x, y), 'box');
        }
        // Zonas de terreno difícil (piso en reparación, derrames)
        for (let b = 0; b < 4; b++) {
            const cx = 5 + Math.random() * (W - 10), cy = Math.random() * H, r = 1.5 + Math.random() * 2;
            for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
                if (Math.hypot(x - cx, y - cy) < r && !map.walls.has(key(x, y))) map.mud.add(key(x, y));
            }
        }
        const start = key(1, Math.floor(H / 2));
        map.goal = key(W - 2, H - 3);
        for (const id of [start, map.goal]) { map.walls.delete(id); map.mud.delete(id); }
        const r = Search.run('bfs', context(start, false));
        if (r.result.found) return start;
    }
    map.walls.clear();
    return key(1, Math.floor(H / 2));
}

function context(start, record = false) {
    const [gx, gy] = parse(map.goal);
    return {
        start, goal: map.goal, fine: false, record, label: id => `(${id})`,
        neighbors: id => {
            const [x, y] = parse(id);
            const out = [];
            for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
                const nx = x + dx, ny = y + dy, nid = key(nx, ny);
                if (nx >= 0 && ny >= 0 && nx < W && ny < H && !map.walls.has(nid)) out.push({ id: nid, cost: map.mud.has(nid) ? MUD_COST : 1 });
            }
            return out;
        },
        heuristic: id => { const [x, y] = parse(id); return Math.abs(x - gx) + Math.abs(y - gy); }
    };
}

/* ---------------------------------------------------------
   Escena
   --------------------------------------------------------- */
const canvas = $('sim');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b1017);
scene.fog = new THREE.Fog(0x0b1017, 30, 70);

const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
camera.position.set(-10, 22, 24);
const controls = new OrbitControls(camera, canvas);
controls.target.set(-4, 0, 1);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.47;
controls.minDistance = 6;
controls.maxDistance = 60;

scene.add(new THREE.HemisphereLight(0xbfd8ff, 0x1a1208, 0.9));
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(-12, 25, 10);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 16, bottom: -16, near: 1, far: 60 });
scene.add(sun);

// Piso: una textura con un píxel por celda (así se pinta la exploración barato)
const floorData = new Uint8Array(W * H * 4);
const floorTex = new THREE.DataTexture(floorData, W, H, THREE.RGBAFormat);
floorTex.magFilter = THREE.NearestFilter;
floorTex.colorSpace = THREE.SRGBColorSpace;
const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(W, H),
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.85, metalness: 0.05 })
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const grid = new THREE.GridHelper(Math.max(W, H), Math.max(W, H), 0x2a3a4f, 0x1c2939);
grid.scale.set(W / Math.max(W, H), 1, H / Math.max(W, H));
grid.position.y = 0.01;
scene.add(grid);

// Borde de la bodega
const border = new THREE.Mesh(new THREE.BoxGeometry(W + 0.6, 0.3, H + 0.6), new THREE.MeshStandardMaterial({ color: 0x1b2633 }));
border.position.y = -0.16;
scene.add(border);

// Estanterías y cajas (InstancedMesh)
const wallGeo = new THREE.BoxGeometry(0.96, 1, 0.96);
const wallMat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.3 });
let wallMesh = null;
const WALL_STYLE = {
    shelf: { color: new THREE.Color(0x3d5a80), h: 1.6 },
    pillar: { color: new THREE.Color(0x8a97a8), h: 2.4 },
    box: { color: new THREE.Color(0xc08a4a), h: 0.7 }
};

function rebuildWalls() {
    if (wallMesh) { scene.remove(wallMesh); wallMesh.dispose(); }
    wallMesh = new THREE.InstancedMesh(wallGeo, wallMat, Math.max(1, map.walls.size));
    wallMesh.castShadow = true;
    wallMesh.receiveShadow = true;
    const m = new THREE.Matrix4();
    let i = 0;
    for (const [id, type] of map.walls) {
        const [x, y] = parse(id);
        const st = WALL_STYLE[type];
        const p = toWorld(x, y);
        m.compose(new THREE.Vector3(p.x, st.h / 2, p.z), new THREE.Quaternion(), new THREE.Vector3(1, st.h, 1));
        wallMesh.setMatrixAt(i, m);
        const c = st.color.clone();
        if (type === 'shelf') c.offsetHSL(0, 0, ((x * 7 + y * 3) % 5) * 0.012);
        wallMesh.setColorAt(i, c);
        i++;
    }
    wallMesh.count = map.walls.size;
    wallMesh.instanceMatrix.needsUpdate = true;
    if (wallMesh.instanceColor) wallMesh.instanceColor.needsUpdate = true;
    scene.add(wallMesh);
}

// Colores del piso
const COL = {
    free: [22, 32, 44], mud: [92, 66, 38], frontier: [242, 193, 78], path: [255, 79, 139]
};

function exploredColor(t, mud) {
    // De turquesa (primeras celdas) a azul (últimas)
    const c = new THREE.Color().setHSL((185 - t * 45) / 360, mud ? 0.35 : 0.55, mud ? 0.26 : 0.32 - t * 0.08);
    return [c.r * 255, c.g * 255, c.b * 255];
}

function setCell(x, y, rgb) {
    const i = ((H - 1 - y) * W + x) * 4;
    floorData[i] = rgb[0]; floorData[i + 1] = rgb[1]; floorData[i + 2] = rgb[2]; floorData[i + 3] = 255;
}

function paintFloor(reveal = null) {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) setCell(x, y, map.mud.has(key(x, y)) ? COL.mud : COL.free);
    if (reveal && showExploration) {
        const { closed, n, frontier } = reveal;
        const total = Math.max(1, closed.length);
        for (let i = 0; i < n && i < closed.length; i++) {
            const [x, y] = parse(closed[i]);
            setCell(x, y, exploredColor(i / total, map.mud.has(closed[i])));
        }
        if (frontier) for (const id of frontier) { const [x, y] = parse(id); setCell(x, y, COL.frontier); }
    }
    floorTex.needsUpdate = true;
}

// Robot
function makeRobot() {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xe6edf5, roughness: 0.35, metalness: 0.2 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1d2633, roughness: 0.5 });
    const accentMat = new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x2a9d5a, emissiveIntensity: 0.8 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.28, 0.62), bodyMat);
    body.position.y = 0.26;
    body.castShadow = true;
    g.add(body);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.05, 0.64), accentMat);
    stripe.position.y = 0.2;
    g.add(stripe);
    const wheelGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.08, 16);
    for (const [x, z] of [[0.25, 0.33], [-0.25, 0.33], [0.25, -0.33], [-0.25, -0.33]]) {
        const w = new THREE.Mesh(wheelGeo, darkMat);
        w.rotation.x = Math.PI / 2;
        w.position.set(x, 0.13, z);
        g.add(w);
    }
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.2, 8), darkMat);
    mast.position.set(-0.1, 0.5, 0);
    g.add(mast);
    const lidar = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.1, 20), darkMat);
    lidar.position.set(-0.1, 0.64, 0);
    g.add(lidar);
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.12), accentMat);
    eye.position.set(0.0, 0.64, 0);
    lidar.add(eye);
    eye.position.set(0.13, 0, 0);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, 0.4), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x8fc7f2, emissiveIntensity: 1.5 }));
    lamp.position.set(0.41, 0.28, 0);
    g.add(lamp);
    // Pulso del sensor (anillo que se expande)
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48), new THREE.MeshBasicMaterial({ color: 0x5aa9e6, transparent: true, opacity: 0.5, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    g.add(ring);
    g.userData = { lidar, ring };
    return g;
}

const robot = makeRobot();
scene.add(robot);

// Destino: baliza con haz de luz
const beacon = new THREE.Group();
const beaconBase = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.45, 0.08, 32), new THREE.MeshStandardMaterial({ color: 0xf87171, emissive: 0xb91c1c, emissiveIntensity: 0.9 }));
beaconBase.position.y = 0.05;
beacon.add(beaconBase);
const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.3, 3, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xf87171, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
beam.position.y = 1.55;
beacon.add(beam);
const pin = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.45, 20), new THREE.MeshStandardMaterial({ color: 0xf87171, emissive: 0xf87171, emissiveIntensity: 0.6 }));
pin.rotation.x = Math.PI;
pin.position.y = 1.1;
beacon.add(pin);
scene.add(beacon);

// Ruta (tubo)
let pathMesh = null;
const pathMat = new THREE.MeshStandardMaterial({ color: 0xff4f8b, emissive: 0xff4f8b, emissiveIntensity: 0.7 });

function drawPath(points) {
    if (pathMesh) { scene.remove(pathMesh); pathMesh.geometry.dispose(); pathMesh = null; }
    if (!points || points.length < 2) return;
    const pts = points.map(p => new THREE.Vector3(p.x, 0.08, p.z));
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.2);
    pathMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, pts.length * 6, 0.06, 6, false), pathMat);
    scene.add(pathMesh);
}

/* ---------------------------------------------------------
   Estado de la simulación
   --------------------------------------------------------- */
let algo = 'astar';
let tool = 'goal';
let camMode = 'orbit';
let speedFactor = 1;
let showExploration = true;
let paused = false;

const sim = {
    state: 'idle',        // idle | exploring | moving | arrived | blocked
    cell: null,           // celda donde está (o desde donde partió) el robot
    path: [],             // ids de celdas
    points: [],           // posiciones en el mundo
    seg: 0, t: 0,         // segmento actual y avance 0..1
    reveal: null,
    traveled: 0, energy: 0, replans: 0
};

function setStatus(text, kind = '') {
    const el = $('r-status');
    el.textContent = text;
    el.className = 'status-line ' + kind;
}

function nearestFreeCell() {
    const p = robot.position;
    const x = Math.max(0, Math.min(W - 1, Math.round(p.x + W / 2 - 0.5)));
    const y = Math.max(0, Math.min(H - 1, Math.round(p.z + H / 2 - 0.5)));
    const id = key(x, y);
    if (!map.walls.has(id)) return id;
    return sim.path[sim.seg] || sim.cell;
}

function plan(isReplan = false) {
    const start = sim.state === 'moving' || isReplan ? nearestFreeCell() : sim.cell;
    sim.cell = start;
    const ctx = context(start, false);
    const t0 = performance.now();
    const { result } = Search.run(algo, ctx);
    const ms = performance.now() - t0;

    $('t-algo').textContent = INFO[algo].short;
    $('t-expanded').textContent = result.expanded;
    $('t-ms').textContent = ms < 0.1 ? '<0,1 ms' : ms.toFixed(2).replace('.', ',') + ' ms';
    renderBench(ctx);

    if (!result.found) {
        sim.state = 'blocked';
        sim.path = [];
        drawPath(null);
        $('t-length').textContent = '—';
        $('t-cost').textContent = '—';
        setStatus('No hay ruta posible hasta el destino. Quita alguna caja o elige otro destino.', 'bad');
        sim.reveal = { closed: result.closed, n: result.closed.length };
        paintFloor(sim.reveal);
        return;
    }

    if (isReplan) sim.replans++;
    $('t-replans').textContent = sim.replans;
    $('t-length').textContent = `${result.length} m`;
    $('t-cost').textContent = result.cost;

    sim.path = result.path;
    const pts = result.path.map(id => { const [x, y] = parse(id); return toWorld(x, y); });
    pts[0] = robot.position.clone().setY(0);
    sim.points = pts;
    sim.seg = 0;
    sim.t = 0;
    drawPath(pts);

    sim.reveal = { closed: result.closed, n: 0, frontier: null, rate: Math.max(60, result.closed.length / 1.4) };
    if (showExploration) {
        sim.state = 'exploring';
        setStatus(isReplan
            ? `¡Obstáculo detectado! Re-planificando con ${INFO[algo].short}…`
            : `Planificando con ${INFO[algo].short}: explorando ${result.expanded} celdas…`, isReplan ? 'warn' : '');
    } else {
        sim.reveal.n = result.closed.length;
        paintFloor(sim.reveal);
        startMoving(isReplan);
    }
}

function startMoving(isReplan) {
    sim.state = 'moving';
    setStatus(`${isReplan ? 'Nueva ruta lista' : 'Ruta lista'}: ${sim.path.length - 1} celdas. En movimiento…`, 'ok');
}

function pathBlocked() {
    for (let i = sim.seg + 1; i < sim.path.length; i++) if (map.walls.has(sim.path[i])) return true;
    return false;
}

function update(dt) {
    const ud = robot.userData;
    ud.lidar.rotation.y += dt * 8;
    const pulse = (performance.now() / 1400) % 1;
    ud.ring.scale.setScalar(0.3 + pulse * 2.6);
    ud.ring.material.opacity = 0.45 * (1 - pulse);
    beam.material.opacity = 0.16 + 0.08 * Math.sin(performance.now() / 300);
    pin.position.y = 1.1 + 0.12 * Math.sin(performance.now() / 400);

    if (paused) return;
    const step = dt * speedFactor;

    if (sim.state === 'exploring') {
        const r = sim.reveal;
        r.n = Math.min(r.closed.length, r.n + r.rate * step);
        paintFloor({ closed: r.closed, n: Math.floor(r.n) });
        if (r.n >= r.closed.length) startMoving(sim.replans > 0);
        return;
    }

    if (sim.state === 'moving') {
        if (pathBlocked()) { plan(true); return; }
        let remaining = step * ROBOT_SPEED;
        while (remaining > 0 && sim.seg < sim.points.length - 1) {
            const next = sim.path[sim.seg + 1];
            const cost = map.mud.has(next) ? MUD_COST : 1;
            const a = sim.points[sim.seg], b = sim.points[sim.seg + 1];
            const len = Math.max(0.001, a.distanceTo(b));
            const dtT = (remaining / cost) / len;
            if (sim.t + dtT >= 1) {
                remaining -= (1 - sim.t) * len * cost;
                sim.traveled += (1 - sim.t) * len;
                sim.energy += (1 - sim.t) * len * cost;
                sim.t = 0;
                sim.seg++;
                sim.cell = sim.path[sim.seg];
            } else {
                sim.t += dtT;
                sim.traveled += dtT * len;
                sim.energy += dtT * len * cost;
                remaining = 0;
            }
        }
        if (sim.seg >= sim.points.length - 1) {
            const end = sim.points[sim.points.length - 1];
            robot.position.set(end.x, 0, end.z);
            sim.state = 'arrived';
            sim.cell = map.goal;
            drawPath(null);
            setStatus('Destino alcanzado ✓. Haz clic en otra celda del piso para darle un nuevo destino.', 'ok');
        } else {
            const a = sim.points[sim.seg], b = sim.points[sim.seg + 1];
            robot.position.lerpVectors(a, b, sim.t).setY(0);
            const heading = Math.atan2(-(b.z - a.z), b.x - a.x);
            let d = heading - robot.rotation.y;
            d = Math.atan2(Math.sin(d), Math.cos(d));
            robot.rotation.y += d * Math.min(1, dt * 10);
        }
        $('t-traveled').textContent = `${sim.traveled.toFixed(1)} m`;
        $('t-energy').textContent = sim.energy.toFixed(1);
    }
}

/* ---------------------------------------------------------
   Banco de pruebas
   --------------------------------------------------------- */
function renderBench(ctx) {
    const rows = Search.benchmark(ctx);
    const best = Math.min(...rows.filter(r => r.found).map(r => r.cost));
    $('r-bench').innerHTML = `
        <table class="data">
            <thead><tr><th>Algoritmo</th><th class="num">Expandidos</th><th class="num">Frontera máx.</th><th class="num">Largo</th><th class="num">Costo</th><th>¿Ruta óptima?</th><th class="num">Tiempo</th></tr></thead>
            <tbody>${rows.map(r => `
                <tr${r.algo === algo ? ' class="sel"' : ''}>
                    <td>${INFO[r.algo].short}${r.algo === algo ? ' ◀' : ''}</td>
                    <td class="num">${r.expanded}</td>
                    <td class="num">${r.maxFrontier}</td>
                    <td class="num">${r.found ? r.length : '—'}</td>
                    <td class="num">${r.found ? r.cost : '—'}</td>
                    <td>${!r.found ? '<span class="status bad">✕ sin ruta</span>' : r.cost <= best ? '<span class="status good">✓ sí</span>' : `<span class="status warn">△ +${r.cost - best}</span>`}</td>
                    <td class="num">${r.ms < 0.1 ? '<0,1' : r.ms.toFixed(1).replace('.', ',')} ms</td>
                </tr>`).join('')}
            </tbody>
        </table>`;
}

/* ---------------------------------------------------------
   Interacción
   --------------------------------------------------------- */
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let painting = null;

function cellFromEvent(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObject(floor)[0];
    if (!hit) return null;
    const x = Math.floor(hit.point.x + W / 2), y = Math.floor(hit.point.z + H / 2);
    if (x < 0 || y < 0 || x >= W || y >= H) return null;
    return key(x, y);
}

function robotCells() {
    const s = new Set([sim.cell, nearestFreeCell()]);
    if (sim.state === 'moving' && sim.path[sim.seg + 1]) s.add(sim.path[sim.seg + 1]);
    return s;
}

function applyTool(id, first) {
    if (!id) return;
    if (tool === 'goal') {
        if (map.walls.has(id) || !first) return;
        map.goal = id;
        placeBeacon();
        plan(false);
        return;
    }
    if (id === map.goal || robotCells().has(id)) return;
    if (tool === 'box') {
        if (first) painting = map.walls.has(id) ? 'erase' : 'add';
        if (painting === 'add' && !map.walls.has(id)) { map.walls.set(id, 'box'); map.mud.delete(id); }
        else if (painting === 'erase' && map.walls.has(id)) map.walls.delete(id);
        else return;
        rebuildWalls();
    } else if (tool === 'mud') {
        if (map.walls.has(id)) return;
        if (first) painting = map.mud.has(id) ? 'erase' : 'add';
        if (painting === 'add') map.mud.add(id); else map.mud.delete(id);
        paintFloor(sim.reveal && { closed: sim.reveal.closed, n: Math.floor(sim.reveal.n) });
    }
    renderBench(context(nearestFreeCell(), false));
}

canvas.addEventListener('pointerdown', e => {
    if (tool === 'camera' || e.button !== 0) return;
    painting = null;
    applyTool(cellFromEvent(e), true);
    canvas.setPointerCapture(e.pointerId);
    canvas.dataset.painting = '1';
});
canvas.addEventListener('pointermove', e => {
    if (canvas.dataset.painting === '1' && tool !== 'goal') applyTool(cellFromEvent(e), false);
});
canvas.addEventListener('pointerup', () => {
    canvas.dataset.painting = '';
    // Si se quitó una caja o cambió el terreno con el robot quieto, la ruta se recalcula al darle ▶
});

function setTool(t) {
    tool = t;
    document.querySelectorAll('#r-tool button').forEach(b => b.classList.toggle('active', b.dataset.tool === t));
    // Con una herramienta activa, el clic izquierdo edita y el derecho gira la cámara
    controls.mouseButtons = t === 'camera'
        ? { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }
        : { LEFT: null, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
    canvas.style.cursor = t === 'camera' ? 'grab' : 'crosshair';
    document.querySelector('.sim .fig-title').lastChild.textContent = t === 'camera'
        ? ' Simulación: arrastra para girar la cámara, rueda para zoom'
        : ' Simulación: clic izquierdo para editar, clic derecho y arrastrar para girar, rueda para zoom';
}

function setCam(m) {
    camMode = m;
    document.querySelectorAll('#r-cam button').forEach(b => b.classList.toggle('active', b.dataset.cam === m));
    if (m === 'top') {
        camera.position.set(-4, 36, 0.01);
        controls.target.set(-4, 0, 0);
    } else if (m === 'orbit') {
        camera.position.set(-10, 22, 24);
        controls.target.set(-4, 0, 1);
    }
}

function placeBeacon() {
    const [x, y] = parse(map.goal);
    beacon.position.copy(toWorld(x, y));
}

function placeRobotAt(id) {
    const [x, y] = parse(id);
    robot.position.copy(toWorld(x, y));
    robot.rotation.y = 0;
    sim.cell = id;
}

function newWarehouse() {
    const start = warehouse();
    rebuildWalls();
    placeRobotAt(start);
    placeBeacon();
    Object.assign(sim, { state: 'idle', path: [], points: [], seg: 0, t: 0, reveal: null, traveled: 0, energy: 0, replans: 0 });
    ['t-traveled', 't-energy'].forEach(id => { $(id).textContent = id === 't-traveled' ? '0 m' : '0'; });
    $('t-replans').textContent = '0';
    drawPath(null);
    paintFloor();
    renderBench(context(start, false));
    setStatus('Listo. Presiona ▶ Planificar y avanzar o haz clic en el piso para elegir un destino.');
}

function surpriseObstacle() {
    if (sim.state !== 'moving' && sim.state !== 'exploring') {
        setStatus('Primero pon al robot en movimiento con ▶; el obstáculo aparecerá en su ruta.', 'warn');
        return;
    }
    const ahead = sim.path.slice(sim.seg + 3, sim.path.length - 1).filter(id => !map.walls.has(id));
    if (!ahead.length) { setStatus('El robot está muy cerca del destino para ponerle un obstáculo.', 'warn'); return; }
    const id = ahead[Math.floor(Math.random() * Math.min(ahead.length, 6))];
    map.walls.set(id, 'box');
    map.mud.delete(id);
    rebuildWalls();
}

function bindUI() {
    $('r-algo').innerHTML = ALGOS.map(a => `<option value="${a}">${INFO[a].name}</option>`).join('');
    $('r-algo').value = algo;
    $('r-algo').addEventListener('change', e => {
        algo = e.target.value;
        if (sim.state === 'moving' || sim.state === 'exploring') plan(true);
        else renderBench(context(nearestFreeCell(), false));
    });
    $('r-tool').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setTool(b.dataset.tool); });
    $('r-cam').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setCam(b.dataset.cam); });
    $('r-go').addEventListener('click', () => { paused = false; $('r-pause').textContent = '⏸'; plan(false); });
    $('r-pause').addEventListener('click', togglePause);
    $('r-new').addEventListener('click', newWarehouse);
    $('r-surprise').addEventListener('click', surpriseObstacle);
    $('r-speed').addEventListener('input', e => { speedFactor = Math.pow(1.35, Number(e.target.value) - 5); });
    $('r-show').addEventListener('change', e => { showExploration = e.target.checked; paintFloor(sim.reveal && { closed: sim.reveal.closed, n: Math.floor(sim.reveal.n) }); });
    document.addEventListener('keydown', e => {
        if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
        const k = e.key.toLowerCase();
        if (k === ' ') { e.preventDefault(); togglePause(); }
        else if (k === 'g') setTool('goal');
        else if (k === 'c') setTool('box');
        else if (k === 'd') setTool('mud');
        else if (k === 'v') setTool('camera');
    });
}

function togglePause() {
    paused = !paused;
    $('r-pause').textContent = paused ? '▶' : '⏸';
    if (paused) setStatus('En pausa. Puedes editar el mapa y continuar.', 'warn');
    else if (sim.state === 'moving') setStatus('En movimiento…', 'ok');
}

/* ---------------------------------------------------------
   Bucle
   --------------------------------------------------------- */
function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) {
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
    }
}

const clock = new THREE.Clock();
const followOffset = new THREE.Vector3();
function loop() {
    const dt = Math.min(0.05, clock.getDelta());
    resize();
    update(dt);
    if (camMode === 'follow') {
        followOffset.set(-Math.cos(robot.rotation.y) * 5, 4.5, Math.sin(robot.rotation.y) * 5);
        camera.position.lerp(robot.position.clone().add(followOffset), Math.min(1, dt * 3));
        controls.target.lerp(robot.position, Math.min(1, dt * 5));
    }
    controls.update();
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
}

bindUI();
setTool('goal');
newWarehouse();
loop();
// Arranca solo para que se vea en acción al abrir la página
setTimeout(() => { if (sim.state === 'idle') plan(false); }, 900);
window.sim = sim;
