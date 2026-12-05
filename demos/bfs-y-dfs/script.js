'use strict';

/* =========================================================
   Laboratorio 2D de algoritmos de búsqueda
   - Grafo editable (nodos, aristas con costo, inicio y meta)
   - Mapa en grilla con muros y barro (costo 5)
   - Línea de tiempo paso a paso, pseudocódigo y frontera en vivo
   - Comparación de dos algoritmos lado a lado
   - Banco de pruebas con los 5 algoritmos
   Los algoritmos están en algorithms.js (objeto global Search).
   ========================================================= */

const { INFO, CODE, ALGOS } = Search;
const SVGNS = 'http://www.w3.org/2000/svg';
const GRAPH_W = 800;
const GRAPH_H = 500;
const NODE_R = 22;
const GRID_W = 25;
const GRID_H = 15;
const CELL = 32;
const MUD_COST = 5;
const PX_PER_COST = 60; // costo por defecto de una arista nueva = largo / 60 px

const cmpId = (a, b) => String(a).localeCompare(String(b), 'es', { numeric: true });
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const edgeKey = (a, b) => [a, b].sort(cmpId).join('|');
const fmt = x => (x == null ? '—' : Number.isInteger(x) ? String(x) : x.toFixed(1));

function el(tag, attrs = {}, parent = null) {
    const node = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    if (parent) parent.appendChild(node);
    return node;
}

function escapeHtml(s) {
    return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

/* ---------------------------------------------------------
   Grafos de ejemplo (aristas: [a, b, costo])
   --------------------------------------------------------- */
const PRESETS = {
    simple: {
        nodes: [
            { id: 'A', x: 250, y: 90 }, { id: 'B', x: 550, y: 90 },
            { id: 'C', x: 400, y: 200 }, { id: 'D', x: 250, y: 310 },
            { id: 'E', x: 550, y: 310 }, { id: 'F', x: 400, y: 420 }
        ],
        edges: [['A', 'B'], ['A', 'C'], ['B', 'C'], ['B', 'E'], ['C', 'D'], ['C', 'E'], ['D', 'F'], ['E', 'F']],
        start: 'A', goal: 'F'
    },
    weighted: {
        nodes: [
            { id: 'S', x: 80, y: 250 }, { id: 'A', x: 260, y: 90 }, { id: 'B', x: 260, y: 410 },
            { id: 'C', x: 450, y: 90 }, { id: 'D', x: 450, y: 250 }, { id: 'E', x: 450, y: 410 },
            { id: 'F', x: 620, y: 160 }, { id: 'G', x: 730, y: 330 }
        ],
        edges: [['S', 'A', 2], ['S', 'B', 3], ['A', 'C', 2], ['A', 'D', 9], ['B', 'D', 2], ['B', 'E', 2],
            ['C', 'F', 2], ['D', 'G', 10], ['E', 'G', 7], ['F', 'G', 3], ['D', 'F', 3]],
        start: 'S', goal: 'G'
    },
    tree: {
        nodes: [
            { id: '1', x: 400, y: 60 },
            { id: '2', x: 220, y: 160 }, { id: '3', x: 580, y: 160 },
            { id: '4', x: 120, y: 270 }, { id: '5', x: 320, y: 270 },
            { id: '6', x: 500, y: 270 }, { id: '7', x: 680, y: 270 },
            { id: '8', x: 60, y: 390 }, { id: '9', x: 170, y: 390 },
            { id: '10', x: 270, y: 390 }, { id: '11', x: 380, y: 390 }
        ],
        edges: [['1', '2'], ['1', '3'], ['2', '4'], ['2', '5'], ['3', '6'], ['3', '7'], ['4', '8'], ['4', '9'], ['5', '10'], ['5', '11']],
        start: '1', goal: '11'
    },
    complex: {
        nodes: [
            { id: 'A', x: 150, y: 80 }, { id: 'B', x: 320, y: 80 }, { id: 'C', x: 490, y: 80 }, { id: 'D', x: 660, y: 80 },
            { id: 'E', x: 150, y: 200 }, { id: 'F', x: 320, y: 200 }, { id: 'G', x: 490, y: 200 }, { id: 'H', x: 660, y: 200 },
            { id: 'I', x: 235, y: 320 }, { id: 'J', x: 405, y: 320 }, { id: 'K', x: 575, y: 320 },
            { id: 'L', x: 320, y: 430 }
        ],
        edges: [
            ['A', 'B'], ['A', 'E'], ['B', 'C'], ['B', 'F'], ['C', 'D'], ['C', 'G'], ['D', 'H'],
            ['E', 'F'], ['E', 'I'], ['F', 'G'], ['F', 'J'], ['G', 'H'], ['G', 'K'], ['H', 'K'],
            ['I', 'J'], ['I', 'L'], ['J', 'K'], ['J', 'L'], ['K', 'L']
        ],
        start: 'A', goal: 'L'
    },
    empty: { nodes: [], edges: [], start: null, goal: null }
};

function defaultCost(a, b) {
    return Math.max(1, Math.round(Math.hypot(a.x - b.x, a.y - b.y) / PX_PER_COST));
}

function clonePreset(name) {
    if (name === 'random') return randomGraph();
    const p = PRESETS[name];
    const nodes = p.nodes.map(n => ({ ...n }));
    const pos = Object.fromEntries(nodes.map(n => [n.id, n]));
    return {
        nodes,
        edges: p.edges.map(([a, b, w]) => [a, b, w || defaultCost(pos[a], pos[b])]),
        start: p.start,
        goal: p.goal
    };
}

function nextNodeId(nodes) {
    const used = new Set(nodes.map(n => n.id));
    for (let i = 0; i < 26; i++) {
        const id = String.fromCharCode(65 + i);
        if (!used.has(id)) return id;
    }
    let k = 1;
    while (used.has('N' + k)) k++;
    return 'N' + k;
}

function randomGraph() {
    const count = 9 + Math.floor(Math.random() * 4);
    const nodes = [];
    let tries = 0;
    while (nodes.length < count && tries < 3000) {
        tries++;
        const x = 60 + Math.random() * (GRAPH_W - 120);
        const y = 50 + Math.random() * (GRAPH_H - 110);
        if (nodes.every(n => Math.hypot(n.x - x, n.y - y) > 115)) {
            nodes.push({ id: String.fromCharCode(65 + nodes.length), x: Math.round(x), y: Math.round(y) });
        }
    }
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const edges = new Map();
    const add = (a, b) => edges.set(edgeKey(a.id, b.id), [a.id, b.id, defaultCost(a, b)]);
    nodes.forEach(n => nodes.filter(m => m !== n).sort((a, b) => dist(n, a) - dist(n, b)).slice(0, 2).forEach(m => add(n, m)));
    // Unir componentes sueltas
    const comp = {};
    const find = x => (comp[x] === undefined || comp[x] === x ? (comp[x] = x) : (comp[x] = find(comp[x])));
    edges.forEach(([a, b]) => { comp[find(a)] = find(b); });
    for (;;) {
        let best = null;
        for (const a of nodes) for (const b of nodes) {
            if (find(a.id) !== find(b.id) && (!best || dist(a, b) < best.d)) best = { a, b, d: dist(a, b) };
        }
        if (!best) break;
        add(best.a, best.b);
        comp[find(best.a.id)] = find(best.b.id);
    }
    let far = { a: nodes[0], b: nodes[nodes.length - 1], d: -1 };
    for (const a of nodes) for (const b of nodes) if (dist(a, b) > far.d) far = { a, b, d: dist(a, b) };
    return { nodes, edges: [...edges.values()], start: far.a.id, goal: far.b.id };
}

/* ---------------------------------------------------------
   Mapas en grilla
   --------------------------------------------------------- */
const cellId = (x, y) => `${x},${y}`;
const parseCell = id => id.split(',').map(Number);

function emptyGrid() {
    return { w: GRID_W, h: GRID_H, walls: new Set(), mud: new Set(), start: cellId(1, 7), goal: cellId(23, 7) };
}

function mazeGrid() {
    const g = emptyGrid();
    g.start = cellId(0, 0);
    g.goal = cellId(GRID_W - 1, GRID_H - 1);
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) g.walls.add(cellId(x, y));
    const stack = [[0, 0]];
    g.walls.delete(cellId(0, 0));
    while (stack.length) {
        const [x, y] = stack[stack.length - 1];
        const options = [[2, 0], [-2, 0], [0, 2], [0, -2]]
            .map(([dx, dy]) => [x + dx, y + dy, x + dx / 2, y + dy / 2])
            .filter(([nx, ny]) => nx >= 0 && ny >= 0 && nx < g.w && ny < g.h && g.walls.has(cellId(nx, ny)));
        if (!options.length) { stack.pop(); continue; }
        const [nx, ny, wx, wy] = options[Math.floor(Math.random() * options.length)];
        g.walls.delete(cellId(wx, wy));
        g.walls.delete(cellId(nx, ny));
        stack.push([nx, ny]);
    }
    // Abrir algunos muros para que haya varios caminos
    const inner = [...g.walls].filter(id => {
        const [x, y] = parseCell(id);
        const h = x > 0 && x < g.w - 1 && !g.walls.has(cellId(x - 1, y)) && !g.walls.has(cellId(x + 1, y));
        const v = y > 0 && y < g.h - 1 && !g.walls.has(cellId(x, y - 1)) && !g.walls.has(cellId(x, y + 1));
        return h || v;
    });
    for (let i = 0; i < 14 && inner.length; i++) g.walls.delete(inner.splice(Math.floor(Math.random() * inner.length), 1)[0]);
    return g;
}

function terrainGrid() {
    // Manchas de barro y algunos muros: aquí Dijkstra y A* evitan el barro, BFS no.
    const g = emptyGrid();
    const blobs = 6 + Math.floor(Math.random() * 3);
    for (let b = 0; b < blobs; b++) {
        const cx = 4 + Math.random() * (g.w - 8), cy = Math.random() * g.h, r = 2 + Math.random() * 2.5;
        for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
            if (Math.hypot(x - cx, (y - cy) * 1.2) < r + Math.random() * 0.8) g.mud.add(cellId(x, y));
        }
    }
    for (let i = 0; i < 4; i++) {
        const x = 5 + Math.floor(Math.random() * (g.w - 10)), y0 = Math.floor(Math.random() * (g.h - 6));
        for (let y = y0; y < y0 + 4 + Math.floor(Math.random() * 4); y++) g.walls.add(cellId(x, y));
    }
    for (const id of [g.start, g.goal]) { g.walls.delete(id); g.mud.delete(id); }
    return g;
}

function trapGrid() {
    // Un muro en U frente a la meta: la búsqueda voraz se mete en la U y paga caro.
    const g = emptyGrid();
    g.start = cellId(2, 7);
    g.goal = cellId(22, 7);
    for (let y = 2; y <= 12; y++) g.walls.add(cellId(16, y));
    for (let x = 10; x <= 16; x++) { g.walls.add(cellId(x, 2)); g.walls.add(cellId(x, 12)); }
    return g;
}

/* ---------------------------------------------------------
   Vista: dibuja el modelo en un <svg> y pinta un paso
   --------------------------------------------------------- */
class View {
    constructor(root, app, slot) {
        this.root = root;
        this.app = app;
        this.slot = slot;
        this.svg = root.querySelector('svg');
        this.statsEl = root.querySelector('.stats');
        this.msgEl = root.querySelector('.view-msg');
        this.tagEl = root.querySelector('.algo-tag');
        this.algo = 'bfs';
        this.steps = [];
        this.nodeEls = new Map();
        this.edgeEls = new Map();
        this.cellEls = new Map();
        this.bindPointer();
    }

    setAlgo(algo) {
        this.algo = algo;
        this.tagEl.textContent = INFO[algo].short;
    }

    currentStep() {
        if (this.app.index < 0 || !this.steps.length) return null;
        return this.steps[Math.min(this.app.index, this.steps.length - 1)];
    }

    build() {
        this.svg.innerHTML = '';
        this.nodeEls.clear();
        this.edgeEls.clear();
        this.cellEls.clear();
        if (this.app.mode === 'graph') this.buildGraph(); else this.buildGrid();
    }

    buildGraph() {
        const g = this.app.graph;
        this.svg.setAttribute('viewBox', `0 0 ${GRAPH_W} ${GRAPH_H}`);
        this.svg.classList.remove('grid-mode');
        const edgesG = el('g', {}, this.svg);
        const weightsG = el('g', {}, this.svg);
        this.preview = el('line', { class: 'edge-preview', x1: 0, y1: 0, x2: 0, y2: 0, visibility: 'hidden' }, this.svg);
        const nodesG = el('g', {}, this.svg);
        const pos = Object.fromEntries(g.nodes.map(n => [n.id, n]));

        for (const [a, b, w] of g.edges) {
            const line = el('line', { class: 'edge', x1: pos[a].x, y1: pos[a].y, x2: pos[b].x, y2: pos[b].y }, edgesG);
            const mx = (pos[a].x + pos[b].x) / 2, my = (pos[a].y + pos[b].y) / 2;
            const wg = el('g', { class: 'weight', transform: `translate(${mx},${my})` }, weightsG);
            el('rect', { x: -11, y: -9, width: 22, height: 18, rx: 4 }, wg);
            el('text', {}, wg).textContent = w;
            this.edgeEls.set(edgeKey(a, b), line);
        }
        for (const n of g.nodes) {
            const grp = el('g', { class: 'node', transform: `translate(${n.x},${n.y})` }, nodesG);
            el('circle', { r: NODE_R, class: 'body' }, grp);
            el('text', { class: 'name' }, grp).textContent = n.id;
            const tag = el('text', { class: 'tag', y: NODE_R + 15 }, grp);
            const badge = el('g', { class: 'badge', transform: `translate(${NODE_R - 3},${-NODE_R + 3})` }, grp);
            el('circle', { r: 10 }, badge);
            const bt = el('text', {}, badge);
            this.nodeEls.set(n.id, { grp, tag, badge, bt });
        }
        if (!g.nodes.length) {
            el('text', { class: 'empty-msg', x: GRAPH_W / 2, y: GRAPH_H / 2 }, this.svg)
                .textContent = 'Elige la herramienta "+ Nodo" y haz clic aquí para crear nodos';
        }
    }

    buildGrid() {
        const g = this.app.grid;
        this.svg.setAttribute('viewBox', `0 0 ${g.w * CELL} ${g.h * CELL}`);
        this.svg.classList.add('grid-mode');
        const cellsG = el('g', {}, this.svg);
        for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
            this.cellEls.set(cellId(x, y), el('rect', { x: x * CELL, y: y * CELL, width: CELL, height: CELL, class: 'cell' }, cellsG));
        }
        this.pathLine = el('polyline', { class: 'path-line', points: '' }, this.svg);
        this.startMark = el('text', { class: 'cell-mark start' }, this.svg);
        this.startMark.textContent = '▶';
        this.goalMark = el('text', { class: 'cell-mark goal' }, this.svg);
        this.goalMark.textContent = '★';
        this.updateGridStatic();
    }

    updateGridStatic() {
        const g = this.app.grid;
        const [sx, sy] = parseCell(g.start);
        const [gx, gy] = parseCell(g.goal);
        this.startMark.setAttribute('x', sx * CELL + CELL / 2);
        this.startMark.setAttribute('y', sy * CELL + CELL / 2);
        this.goalMark.setAttribute('x', gx * CELL + CELL / 2);
        this.goalMark.setAttribute('y', gy * CELL + CELL / 2);
    }

    paint() {
        const s = this.currentStep();
        if (this.app.mode === 'graph') this.paintGraph(s); else this.paintGrid(s);
        this.paintStats(s);
    }

    paintGraph(s) {
        const g = this.app.graph;
        const closed = new Set(s ? s.closed : []);
        const frontier = new Set(s ? s.frontier : []);
        const added = new Set(s ? s.added : []);
        const path = s && s.path ? s.path : [];
        const onPath = new Set(path);
        const pathEdges = new Set();
        for (let i = 1; i < path.length; i++) pathEdges.add(edgeKey(path[i - 1], path[i]));

        for (const [id, { grp, tag, badge, bt }] of this.nodeEls) {
            const cls = ['node'];
            if (id === g.start) cls.push('is-start');
            if (id === g.goal) cls.push('is-goal');
            if (s) {
                if (closed.has(id)) cls.push('closed');
                if (frontier.has(id) && !closed.has(id)) cls.push('frontier');
                if (onPath.has(id)) cls.push('path');
                if (s.current === id) cls.push('current');
                if (s.checking === id) cls.push('checking');
                if (added.has(id)) cls.push('pop');
            }
            if (this.app.edgeFrom === id) cls.push('selected');
            grp.setAttribute('class', cls.join(' '));
            const parts = [];
            if (id === g.start) parts.push('INICIO');
            if (id === g.goal) parts.push('META');
            if (s && s.g && s.g[id] !== undefined) parts.push(`g=${fmt(s.g[id])}`);
            tag.textContent = parts.join(' · ');
            const ord = s && s.order[id];
            badge.style.display = ord ? '' : 'none';
            if (ord) bt.textContent = ord;
        }

        for (const [key, line] of this.edgeEls) {
            const [a, b] = key.split('|');
            const cls = ['edge'];
            if (s) {
                if (s.parent[b] === a || s.parent[a] === b) cls.push('tree');
                if (pathEdges.has(key)) cls.push('path');
                if (s.checking && s.current && edgeKey(s.current, s.checking) === key) cls.push('checking');
            }
            line.setAttribute('class', cls.join(' '));
        }
    }

    paintGrid(s) {
        const g = this.app.grid;
        const closed = new Set(s ? s.closed : []);
        const frontier = new Set(s ? s.frontier : []);
        const onPath = new Set(s && s.path ? s.path : []);
        const total = s ? Math.max(1, s.closed.length) : 1;

        for (const [id, rect] of this.cellEls) {
            const cls = ['cell'];
            if (g.walls.has(id)) cls.push('wall');
            else {
                if (g.mud.has(id)) cls.push('mud');
                if (s) {
                    if (onPath.has(id)) cls.push('path');
                    else if (s.current === id) cls.push('current');
                    else if (closed.has(id)) cls.push('closed');
                    else if (frontier.has(id)) cls.push('frontier');
                }
            }
            if (id === g.start) cls.push('is-start');
            if (id === g.goal) cls.push('is-goal');
            rect.setAttribute('class', cls.join(' '));
            // Color según el orden de exploración: se ve la "onda" de BFS/Dijkstra o el "túnel" de DFS
            if (s && closed.has(id) && !onPath.has(id) && s.current !== id) {
                const t = (s.order[id] || 0) / total;
                const mud = g.mud.has(id);
                rect.style.fill = `hsl(${185 - t * 45}, ${mud ? 30 : 55}%, ${mud ? 26 - t * 6 : 34 - t * 12}%)`;
            } else {
                rect.style.fill = '';
            }
        }
        const pts = s && s.path ? s.path.map(id => {
            const [x, y] = parseCell(id);
            return `${x * CELL + CELL / 2},${y * CELL + CELL / 2}`;
        }).join(' ') : '';
        this.pathLine.setAttribute('points', pts);
    }

    paintStats(s) {
        const n = this.steps.length;
        if (!s) {
            this.statsEl.textContent = 'listo';
            this.msgEl.textContent = this.app.startHint();
            this.msgEl.className = 'view-msg';
            return;
        }
        let cost = '';
        if (s.path) {
            const r = this.result;
            cost = ` · costo ${fmt(r.cost)} · largo ${r.length}`;
        }
        this.statsEl.textContent = `paso ${Math.min(this.app.index, n - 1) + 1}/${n} · expandidos ${s.closed.length} · frontera máx ${s.maxFrontier}${cost}`;
        this.msgEl.textContent = s.msg;
        this.msgEl.className = 'view-msg' + (s.found ? ' ok' : s.done ? ' fail' : '');
    }

    renderCard(container) {
        const s = this.currentStep();
        const info = INFO[this.algo];
        const lines = s ? [].concat(s.line) : [];
        const isGrid = this.app.mode === 'grid';
        const label = id => (isGrid ? `(${id})` : id);
        const kind = this.algo === 'bfs' ? 'Cola' : this.algo === 'dfs' ? 'Pila' : 'Lista abierta (ordenada por prioridad)';
        const frontier = s ? s.frontier : [];
        const chip = id => {
            const p = s && s.prio ? `<i>${fmt(s.prio[id])}</i>` : '';
            return `<span class="chip${s && s.added.includes(id) ? ' new' : ''}">${escapeHtml(label(id))}${p}</span>`;
        };
        const chips = list => list.length
            ? list.slice(0, 36).map(chip).join('') + (list.length > 36 ? `<span class="more">+${list.length - 36}</span>` : '')
            : '<span class="empty">vacía</span>';
        const frontierHtml = this.algo === 'bfs'
            ? `<div class="ds"><span class="end">sale ←</span>${chips(frontier)}<span class="end">← entra</span></div>`
            : this.algo === 'dfs'
                ? `<div class="ds"><span class="end">tope →</span>${chips(frontier.slice().reverse())}</div>`
                : `<div class="ds"><span class="end">menor f →</span>${chips(frontier)}</div>`;
        const visited = s ? s.closed : [];
        const visitedHtml = visited.length
            ? visited.slice(0, 48).map((id, i) => `<span class="chip visited"><b>${i + 1}</b>${escapeHtml(label(id))}</span>`).join('') + (visited.length > 48 ? `<span class="more">+${visited.length - 48}</span>` : '')
            : '<span class="empty">ninguno todavía</span>';

        container.insertAdjacentHTML('beforeend', `
            <div class="panel info-card slot-${this.slot}">
                <div class="fig-title"><span>${this.slot === 'a' ? 'Algoritmo A' : 'Algoritmo B'}</span>${info.name}</div>
                <p>${info.text}</p>
                <dl class="facts">
                    <dt>Estructura</dt><dd>${info.structure}</dd>
                    <dt>¿Óptimo?</dt><dd>${info.optimal}</dd>
                    <dt>En la vida real</dt><dd>${info.real}</dd>
                </dl>
                <h4>Pseudocódigo</h4>
                <ol class="code">${CODE[this.algo].map((l, i) => `<li class="${lines.includes(i) ? 'hl' : ''}">${escapeHtml(l)}</li>`).join('')}</ol>
                <h4>${kind} · ${frontier.length}</h4>
                ${frontierHtml}
                <h4>Orden de expansión</h4>
                <div class="ds">${visitedHtml}</div>
            </div>`);
    }

    toSvg(e) {
        const pt = this.svg.createSVGPoint();
        pt.x = e.clientX;
        pt.y = e.clientY;
        return pt.matrixTransform(this.svg.getScreenCTM().inverse());
    }

    bindPointer() {
        this.svg.addEventListener('pointerdown', e => {
            if (e.button !== 0) return;
            this.svg.setPointerCapture(e.pointerId);
            this.app.editor.down(this.toSvg(e), e);
        });
        this.svg.addEventListener('pointermove', e => this.app.editor.move(this.toSvg(e)));
        this.svg.addEventListener('pointerup', e => this.app.editor.up(this.toSvg(e)));
        this.svg.addEventListener('pointercancel', e => this.app.editor.up(this.toSvg(e)));
    }
}

/* ---------------------------------------------------------
   Editor
   --------------------------------------------------------- */
class Editor {
    constructor(app) {
        this.app = app;
        this.drag = null;
    }

    nodeAt(p) {
        const nodes = this.app.graph.nodes;
        for (let i = nodes.length - 1; i >= 0; i--) {
            if (Math.hypot(nodes[i].x - p.x, nodes[i].y - p.y) <= NODE_R + 4) return nodes[i];
        }
        return null;
    }

    edgeAt(p) {
        const pos = Object.fromEntries(this.app.graph.nodes.map(n => [n.id, n]));
        let best = null;
        for (const e of this.app.graph.edges) {
            const A = pos[e[0]], B = pos[e[1]];
            const dx = B.x - A.x, dy = B.y - A.y;
            const len2 = dx * dx + dy * dy || 1;
            const t = clamp(((p.x - A.x) * dx + (p.y - A.y) * dy) / len2, 0, 1);
            const d = Math.hypot(A.x + t * dx - p.x, A.y + t * dy - p.y);
            if (d < 12 && (!best || d < best.d)) best = { e, d };
        }
        return best && best.e;
    }

    cellAt(p) {
        const g = this.app.grid;
        const x = Math.floor(p.x / CELL), y = Math.floor(p.y / CELL);
        if (x < 0 || y < 0 || x >= g.w || y >= g.h) return null;
        return cellId(x, y);
    }

    down(p, ev) {
        if (this.app.mode === 'grid') return this.gridDown(p);
        const app = this.app;
        const g = app.graph;
        const node = this.nodeAt(p);
        switch (app.tool) {
            case 'move':
            case 'node':
                if (node) this.drag = { type: 'node', node, dx: node.x - p.x, dy: node.y - p.y };
                else if (app.tool === 'node') {
                    const id = nextNodeId(g.nodes);
                    g.nodes.push({ id, x: Math.round(clamp(p.x, NODE_R, GRAPH_W - NODE_R)), y: Math.round(clamp(p.y, NODE_R, GRAPH_H - NODE_R - 14)) });
                    if (!g.start) g.start = id;
                    app.edited(true);
                }
                break;
            case 'edge':
                if (!node) { app.edgeFrom = null; app.repaint(); break; }
                if (app.edgeFrom && app.edgeFrom !== node.id) this.toggleEdge(app.edgeFrom, node.id);
                else {
                    app.edgeFrom = node.id;
                    this.drag = { type: 'edge', from: node };
                    app.repaint();
                }
                break;
            case 'weight': {
                const e = this.edgeAt(p);
                if (e) {
                    e[2] = clamp(e[2] + (ev.shiftKey ? -1 : 1), 1, 20);
                    app.edited(true);
                }
                break;
            }
            case 'erase':
                if (node) {
                    g.nodes = g.nodes.filter(n => n !== node);
                    g.edges = g.edges.filter(([a, b]) => a !== node.id && b !== node.id);
                    if (g.start === node.id) g.start = g.nodes.length ? g.nodes[0].id : null;
                    if (g.goal === node.id) g.goal = null;
                    app.edited(true);
                } else {
                    const e = this.edgeAt(p);
                    if (e) {
                        g.edges = g.edges.filter(x => x !== e);
                        app.edited(true);
                    }
                }
                break;
            case 'start':
                if (node) {
                    if (g.goal === node.id) g.goal = g.start;
                    g.start = node.id;
                    app.edited(false);
                }
                break;
            case 'goal':
                if (node && node.id !== g.start) {
                    g.goal = g.goal === node.id ? null : node.id;
                    app.edited(false);
                }
                break;
        }
    }

    move(p) {
        if (this.app.mode === 'grid') return this.gridMove(p);
        if (!this.drag) return;
        if (this.drag.type === 'node') {
            const n = this.drag.node;
            n.x = Math.round(clamp(p.x + this.drag.dx, NODE_R, GRAPH_W - NODE_R));
            n.y = Math.round(clamp(p.y + this.drag.dy, NODE_R, GRAPH_H - NODE_R - 14));
            this.drag.moved = true;
            this.app.views.forEach(v => { v.build(); v.paint(); });
        } else if (this.drag.type === 'edge') {
            const from = this.drag.from;
            this.app.views.forEach(v => {
                if (!v.preview) return;
                v.preview.setAttribute('x1', from.x);
                v.preview.setAttribute('y1', from.y);
                v.preview.setAttribute('x2', p.x);
                v.preview.setAttribute('y2', p.y);
                v.preview.setAttribute('visibility', 'visible');
            });
        }
    }

    up(p) {
        if (this.app.mode === 'grid') { this.drag = null; return; }
        if (this.drag && this.drag.type === 'edge') {
            this.app.views.forEach(v => v.preview && v.preview.setAttribute('visibility', 'hidden'));
            const node = this.nodeAt(p);
            if (node && node.id !== this.drag.from.id) this.toggleEdge(this.drag.from.id, node.id);
        }
        // Mover nodos cambia la heurística (distancia en línea recta): se recalcula al soltar
        if (this.drag && this.drag.type === 'node' && this.drag.moved) this.app.edited(false);
        this.drag = null;
    }

    toggleEdge(a, b) {
        const g = this.app.graph;
        const k = edgeKey(a, b);
        const exists = g.edges.some(([x, y]) => edgeKey(x, y) === k);
        if (exists) g.edges = g.edges.filter(([x, y]) => edgeKey(x, y) !== k);
        else {
            const pos = Object.fromEntries(g.nodes.map(n => [n.id, n]));
            g.edges = [...g.edges, [a, b, defaultCost(pos[a], pos[b])]];
        }
        this.app.edgeFrom = null;
        this.app.edited(true);
    }

    gridDown(p) {
        const id = this.cellAt(p);
        if (!id) return;
        const g = this.app.grid;
        if (id === g.start) this.drag = { type: 'start' };
        else if (id === g.goal) this.drag = { type: 'goal' };
        else {
            const brush = this.app.brush;
            const has = brush === 'wall' ? g.walls.has(id) : brush === 'mud' ? g.mud.has(id) : false;
            this.drag = { type: 'paint', mode: brush === 'clear' || has ? 'clear' : brush };
            this.applyGrid(id);
        }
    }

    gridMove(p) {
        if (!this.drag) return;
        const id = this.cellAt(p);
        if (!id) return;
        const last = this.drag.last;
        if (last && last !== id && this.drag.type === 'paint') {
            const [x0, y0] = parseCell(last), [x1, y1] = parseCell(id);
            const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
            for (let i = 1; i < n; i++) this.applyGrid(cellId(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n)));
        }
        this.applyGrid(id);
    }

    applyGrid(id) {
        this.drag.last = id;
        const g = this.app.grid;
        if (this.drag.type === 'paint') {
            if (id === g.start || id === g.goal) return;
            const m = this.drag.mode;
            const before = (g.walls.has(id) ? 'w' : '') + (g.mud.has(id) ? 'm' : '');
            g.walls.delete(id);
            g.mud.delete(id);
            if (m === 'wall') g.walls.add(id);
            if (m === 'mud') g.mud.add(id);
            const after = (g.walls.has(id) ? 'w' : '') + (g.mud.has(id) ? 'm' : '');
            if (before === after) return;
        } else {
            if (g.walls.has(id) || id === g.start || id === g.goal) return;
            g[this.drag.type] = id;
            this.app.views.forEach(v => v.updateGridStatic());
        }
        this.app.edited(false);
    }
}

/* ---------------------------------------------------------
   Aplicación
   --------------------------------------------------------- */
class App {
    constructor() {
        this.mode = 'graph';
        this.tool = 'move';
        this.brush = 'wall';
        this.graph = clonePreset('simple');
        this.grid = terrainGrid();
        this.index = -1;
        this.dirty = true;
        this.playing = false;
        this.timer = null;
        this.edgeFrom = null;
        this.editor = new Editor(this);

        this.viewA = new View(document.getElementById('view-a'), this, 'a');
        this.viewB = new View(document.getElementById('view-b'), this, 'b');
        this.views = [this.viewA];

        this.fillAlgoSelects();
        this.bindControls();
        this.renderReference();
        this.setSpeed(5);
        this.setAlgos('bfs', 'none');
    }

    /* ---------- contexto de búsqueda ---------- */
    searchContext() {
        if (this.mode === 'graph') {
            const g = this.graph;
            const pos = Object.fromEntries(g.nodes.map(n => [n.id, n]));
            const adj = {};
            g.nodes.forEach(n => { adj[n.id] = []; });
            // La heurística se escala por el menor costo por píxel para que sea admisible
            let ratio = Infinity;
            g.edges.forEach(([a, b, w]) => {
                adj[a].push({ id: b, cost: w });
                adj[b].push({ id: a, cost: w });
                const len = Math.hypot(pos[a].x - pos[b].x, pos[a].y - pos[b].y) || 1;
                ratio = Math.min(ratio, w / len);
            });
            if (!isFinite(ratio)) ratio = 0;
            Object.values(adj).forEach(list => list.sort((p, q) => cmpId(p.id, q.id)));
            const goal = g.goal ? pos[g.goal] : null;
            return {
                start: g.start, goal: g.goal, fine: true, label: id => id,
                neighbors: id => adj[id],
                heuristic: id => (goal ? Math.hypot(pos[id].x - goal.x, pos[id].y - goal.y) * ratio : 0)
            };
        }
        const g = this.grid;
        const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
        const [gx, gy] = parseCell(g.goal);
        return {
            start: g.start, goal: g.goal, fine: false, label: id => `(${id})`,
            neighbors: id => {
                const [x, y] = parseCell(id);
                const out = [];
                for (const [dx, dy] of dirs) {
                    const nx = x + dx, ny = y + dy, nid = cellId(nx, ny);
                    if (nx >= 0 && ny >= 0 && nx < g.w && ny < g.h && !g.walls.has(nid)) out.push({ id: nid, cost: g.mud.has(nid) ? MUD_COST : 1 });
                }
                return out;
            },
            heuristic: id => { const [x, y] = parseCell(id); return Math.abs(x - gx) + Math.abs(y - gy); }
        };
    }

    compute() {
        if (!this.dirty) return;
        const ctx = this.searchContext();
        this.views.forEach(v => {
            if (ctx.start == null) { v.steps = []; v.result = null; return; }
            const { steps, result } = Search.run(v.algo, ctx);
            v.steps = steps;
            v.result = result;
        });
        this.dirty = false;
    }

    get lastIndex() {
        return Math.max(-1, ...this.views.map(v => v.steps.length - 1));
    }

    edited(structural) {
        const wasFinished = !this.dirty && this.index >= 0 && this.index >= this.lastIndex;
        this.dirty = true;
        if (structural) this.views.forEach(v => v.build());
        if (wasFinished) {
            this.compute();
            this.index = this.lastIndex;
        } else {
            this.pause();
            this.index = -1;
            this.views.forEach(v => { v.steps = []; });
        }
        this.repaint();
        this.scheduleBenchmark();
    }

    rebuild() {
        this.dirty = true;
        this.pause();
        this.index = -1;
        this.edgeFrom = null;
        this.views.forEach(v => { v.steps = []; v.build(); });
        this.repaint();
        this.scheduleBenchmark();
    }

    /* ---------- dibujo ---------- */
    repaint() {
        this.views.forEach(v => v.paint());
        const side = document.getElementById('side');
        side.innerHTML = '';
        this.views.forEach(v => v.renderCard(side));

        const last = this.lastIndex;
        const tl = document.getElementById('timeline');
        tl.max = Math.max(0, last);
        tl.value = this.index;
        document.getElementById('step-counter').textContent = this.dirty ? 'Paso 0' : `Paso ${this.index + 1} / ${last + 1}`;
        const btn = document.getElementById('btn-play');
        btn.textContent = this.playing ? '⏸ Pausar' : (this.index >= 0 && this.index >= last ? '↻ Repetir' : '▶ Reproducir');
        btn.classList.toggle('playing', this.playing);
        this.renderHint();
    }

    startHint() {
        if (this.mode === 'graph' && !this.graph.start) return 'Crea al menos un nodo para empezar.';
        return 'Presiona ▶ Reproducir o avanza con ▶❙ (flecha →) para ir paso a paso.';
    }

    renderHint() {
        const hints = {
            move: 'Arrastra los nodos para acomodarlos.',
            node: 'Haz clic en un espacio vacío para crear un nodo.',
            edge: this.edgeFrom ? `Ahora haz clic en otro nodo para unirlo con ${this.edgeFrom} (si ya están unidos, se separan).` : 'Haz clic en un nodo y luego en otro (o arrastra de uno a otro) para crear o quitar una arista.',
            weight: 'Haz clic en una arista para subir su costo; Shift + clic para bajarlo. BFS y DFS ignoran los costos; Dijkstra y A* no.',
            erase: 'Haz clic en un nodo o en una arista para borrarlo.',
            start: 'Haz clic en el nodo donde empieza la búsqueda.',
            goal: 'Haz clic en el nodo meta. Si haces clic en la meta actual se quita y se recorre todo el grafo.'
        };
        document.getElementById('hint').textContent = this.mode === 'graph'
            ? hints[this.tool] + ' Los vecinos se revisan en orden alfabético; el número en cada arista es su costo.'
            : 'Pinta muros o barro arrastrando sobre el mapa. Arrastra ▶ (inicio) y ★ (meta). Si la búsqueda terminó, el resultado se actualiza en vivo. Vecinos: arriba, derecha, abajo, izquierda.';
    }

    /* ---------- banco de pruebas ---------- */
    scheduleBenchmark() {
        cancelAnimationFrame(this.benchRaf);
        this.benchRaf = requestAnimationFrame(() => this.renderBenchmark());
    }

    renderBenchmark() {
        const ctx = this.searchContext();
        const tableEl = document.getElementById('bench-table');
        if (ctx.start == null) {
            tableEl.innerHTML = '<p class="caption">Crea un grafo para comparar.</p>';
            drawBars(document.getElementById('chart-expanded'), []);
            drawBars(document.getElementById('chart-cost'), []);
            return;
        }
        const rows = Search.benchmark(ctx);
        const best = Math.min(...rows.filter(r => r.found).map(r => r.cost));
        const hasGoal = ctx.goal != null;
        tableEl.innerHTML = `
            <table class="data">
                <thead><tr><th>Algoritmo</th><th class="num">Expandidos</th><th class="num">Frontera máx.</th><th class="num">Largo</th><th class="num">Costo</th><th>¿Óptimo?</th><th class="num">Tiempo</th></tr></thead>
                <tbody>${rows.map(r => `
                    <tr>
                        <td>${INFO[r.algo].short}</td>
                        <td class="num">${r.expanded}</td>
                        <td class="num">${r.maxFrontier}</td>
                        <td class="num">${r.found ? r.length : '—'}</td>
                        <td class="num">${r.found ? fmt(r.cost) : '—'}</td>
                        <td>${!hasGoal ? '—' : !r.found ? '<span class="status bad">✕ sin camino</span>' : r.cost <= best + 1e-9 ? '<span class="status good">✓ sí</span>' : `<span class="status warn">△ +${fmt(Search.round(r.cost - best))}</span>`}</td>
                        <td class="num">${r.ms < 0.1 ? '<0,1' : r.ms.toFixed(1).replace('.', ',')} ms</td>
                    </tr>`).join('')}
                </tbody>
            </table>`;
        drawBars(document.getElementById('chart-expanded'), rows.map(r => ({ label: INFO[r.algo].short, value: r.expanded, text: `${r.expanded} nodos` })));
        drawBars(document.getElementById('chart-cost'), rows.map(r => ({ label: INFO[r.algo].short, value: r.found ? r.cost : 0, text: r.found ? `costo ${fmt(r.cost)}` : 'sin camino' })));
    }

    renderReference() {
        document.getElementById('reference-table').innerHTML = `
            <table class="data">
                <thead><tr><th>Algoritmo</th><th>Estructura de datos</th><th>¿Completo?</th><th>¿Óptimo?</th><th>Tiempo</th><th>Memoria</th><th>Aplicaciones reales</th></tr></thead>
                <tbody>${ALGOS.map(a => {
                    const i = INFO[a];
                    return `<tr><td><b>${i.short}</b></td><td>${i.structure}</td><td>${i.complete}</td><td>${i.optimal}</td><td class="mono">${i.time}</td><td class="mono">${i.space}</td><td>${i.real}</td></tr>`;
                }).join('')}</tbody>
            </table>`;
    }

    /* ---------- reproducción ---------- */
    goTo(i) {
        this.compute();
        this.index = clamp(i, -1, this.lastIndex);
        this.repaint();
    }

    step(delta) {
        this.pause();
        this.goTo(this.index + delta);
    }

    play() {
        this.compute();
        if (this.lastIndex < 0) return;
        if (this.index >= this.lastIndex) this.index = -1;
        this.playing = true;
        this.tick();
    }

    tick() {
        if (!this.playing) return;
        if (this.index >= this.lastIndex) { this.pause(); this.repaint(); return; }
        this.index++;
        this.repaint();
        this.timer = setTimeout(() => this.tick(), this.delay);
    }

    pause() {
        this.playing = false;
        clearTimeout(this.timer);
    }

    togglePlay() {
        if (this.playing) { this.pause(); this.repaint(); } else this.play();
    }

    setSpeed(v) {
        this.delay = Math.round(1500 / Math.pow(1.55, v - 1));
        document.getElementById('speed-value').textContent = `${(1000 / this.delay).toFixed(1)} pasos/s`;
    }

    /* ---------- controles ---------- */
    fillAlgoSelects() {
        const a = document.getElementById('algo-a');
        const b = document.getElementById('algo-b');
        a.innerHTML = ALGOS.map(x => `<option value="${x}">${INFO[x].name}</option>`).join('');
        b.innerHTML = '<option value="none">— Ninguno —</option>' + ALGOS.map(x => `<option value="${x}">${INFO[x].name}</option>`).join('');
    }

    setAlgos(a, b) {
        document.getElementById('algo-a').value = a;
        document.getElementById('algo-b').value = b;
        this.viewA.setAlgo(a);
        const both = b !== 'none';
        if (both) this.viewB.setAlgo(b);
        this.views = both ? [this.viewA, this.viewB] : [this.viewA];
        document.getElementById('view-b').hidden = !both;
        document.getElementById('views').classList.toggle('compare', both);
        this.rebuild();
    }

    setMode(mode) {
        this.mode = mode;
        document.querySelectorAll('#mode-seg button').forEach(b => b.classList.toggle('active', b.dataset.mode === mode));
        document.getElementById('graph-tools').hidden = mode !== 'graph';
        document.getElementById('graph-presets').hidden = mode !== 'graph';
        document.getElementById('grid-tools').hidden = mode !== 'grid';
        document.getElementById('grid-paint').hidden = mode !== 'grid';
        document.body.classList.toggle('grid-on', mode === 'grid');
        const speed = mode === 'grid' ? 8 : 5;
        document.getElementById('speed').value = speed;
        this.setSpeed(speed);
        this.rebuild();
    }

    setTool(tool) {
        this.tool = tool;
        this.edgeFrom = null;
        document.querySelectorAll('#tool-seg button').forEach(b => b.classList.toggle('active', b.dataset.tool === tool));
        document.getElementById('views').dataset.tool = tool;
        this.repaint();
    }

    setBrush(brush) {
        this.brush = brush;
        document.querySelectorAll('#brush-seg button').forEach(b => b.classList.toggle('active', b.dataset.brush === brush));
    }

    bindControls() {
        const $ = id => document.getElementById(id);
        const seg = (id, fn) => $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (b) fn(b); });
        seg('mode-seg', b => this.setMode(b.dataset.mode));
        seg('tool-seg', b => this.setTool(b.dataset.tool));
        seg('brush-seg', b => this.setBrush(b.dataset.brush));
        $('algo-a').addEventListener('change', () => this.setAlgos($('algo-a').value, $('algo-b').value));
        $('algo-b').addEventListener('change', () => this.setAlgos($('algo-a').value, $('algo-b').value));

        const loadPreset = () => { this.graph = clonePreset($('preset').value); this.rebuild(); };
        $('preset').addEventListener('change', loadPreset);
        $('preset-reload').addEventListener('click', loadPreset);

        $('grid-maze').addEventListener('click', () => { this.grid = mazeGrid(); this.rebuild(); });
        $('grid-terrain').addEventListener('click', () => { this.grid = terrainGrid(); this.rebuild(); });
        $('grid-trap').addEventListener('click', () => { this.grid = trapGrid(); this.rebuild(); });
        $('grid-clear').addEventListener('click', () => { this.grid.walls.clear(); this.grid.mud.clear(); this.rebuild(); });

        $('btn-play').addEventListener('click', () => this.togglePlay());
        $('btn-next').addEventListener('click', () => this.step(1));
        $('btn-back').addEventListener('click', () => this.step(-1));
        $('btn-first').addEventListener('click', () => { this.pause(); this.goTo(-1); });
        $('btn-last').addEventListener('click', () => { this.pause(); this.goTo(Infinity); });
        $('timeline').addEventListener('input', e => { this.pause(); this.goTo(parseInt(e.target.value, 10)); });
        $('speed').addEventListener('input', e => this.setSpeed(parseInt(e.target.value, 10)));

        document.addEventListener('keydown', e => {
            const tag = e.target.tagName;
            if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || e.ctrlKey || e.metaKey || e.altKey) return;
            const toolKeys = { m: 'move', n: 'node', a: 'edge', p: 'weight', b: 'erase', i: 'start', t: 'goal' };
            if (e.key === ' ') { e.preventDefault(); this.togglePlay(); }
            else if (e.key === 'ArrowRight') { e.preventDefault(); this.step(1); }
            else if (e.key === 'ArrowLeft') { e.preventDefault(); this.step(-1); }
            else if (e.key === 'Home') { e.preventDefault(); this.pause(); this.goTo(-1); }
            else if (e.key === 'End') { e.preventDefault(); this.pause(); this.goTo(Infinity); }
            else if (e.key === 'Escape') { this.edgeFrom = null; this.repaint(); }
            else if (this.mode === 'graph' && toolKeys[e.key.toLowerCase()]) this.setTool(toolKeys[e.key.toLowerCase()]);
        });
    }
}

/* Gráfico de barras horizontal (una sola serie, un solo color; el nombre va en el eje) */
function drawBars(svg, data) {
    const W = 560, rowH = 26, padL = 74, padR = 96, top = 4;
    const H = top * 2 + Math.max(1, data.length) * rowH;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = '';
    const max = Math.max(1, ...data.map(d => d.value));
    const span = W - padL - padR;
    data.forEach((d, i) => {
        const y = top + i * rowH;
        const g = el('g', { class: 'bar-row' }, svg);
        el('title', {}, g).textContent = `${d.label}: ${d.text}`;
        el('rect', { class: 'hit', x: 0, y, width: W, height: rowH }, g);
        el('text', { class: 'bar-label', x: padL - 10, y: y + rowH / 2 }, g).textContent = d.label;
        const w = d.value > 0 ? Math.max(3, (d.value / max) * span) : 0;
        el('rect', { class: 'bar', x: padL, y: y + 6, width: w, height: rowH - 12, rx: 3 }, g);
        el('text', { class: 'bar-value', x: padL + w + 8, y: y + rowH / 2 }, g).textContent = d.text;
    });
    el('line', { class: 'axis', x1: padL, x2: padL, y1: top, y2: H - top }, svg);
}

document.addEventListener('DOMContentLoaded', () => {
    window.app = new App();
});
