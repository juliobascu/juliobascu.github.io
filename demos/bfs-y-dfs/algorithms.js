'use strict';

/* =========================================================
   Algoritmos de búsqueda (compartidos por el laboratorio 2D y la simulación 3D)

   Cada algoritmo recibe un "contexto":
     start, goal          ids de inicio y meta (goal puede ser null → recorre todo)
     neighbors(id)        → [{ id, cost }]
     heuristic(id)        → estimación admisible del costo hasta la meta
     fine                 true = un paso por cada vecino revisado (didáctico)
     label(id)            texto para mostrar un nodo
     record               false = no guarda pasos (para medir tiempo o para el robot)

   y devuelve { steps, result } donde result tiene las métricas finales.
   ========================================================= */
(function (global) {

    const ALGOS = ['bfs', 'dfs', 'dijkstra', 'astar', 'greedy'];

    const INFO = {
        bfs: {
            short: 'BFS',
            name: 'Búsqueda en anchura (BFS)',
            text: 'Explora por capas: primero todo lo que está a 1 arista, luego a 2, etc. Ignora los costos.',
            structure: 'Cola (FIFO)',
            optimal: 'Sí, si todas las aristas cuestan lo mismo',
            complete: 'Sí',
            time: 'O(V + E)',
            space: 'O(V)',
            real: 'Grados de separación en redes sociales, broadcast en redes, rutas en grillas sin pesos.'
        },
        dfs: {
            short: 'DFS',
            name: 'Búsqueda en profundidad (DFS)',
            text: 'Avanza lo más profundo posible por una rama y retrocede cuando no puede seguir. Ignora los costos.',
            structure: 'Pila (LIFO)',
            optimal: 'No',
            complete: 'Sí, en grafos finitos',
            time: 'O(V + E)',
            space: 'O(V)',
            real: 'Resolver laberintos y puzzles, detectar ciclos, orden topológico, componentes conexas.'
        },
        dijkstra: {
            short: 'Dijkstra',
            name: 'Dijkstra (costo uniforme)',
            text: 'Expande siempre el nodo con menor costo acumulado g(n). Es BFS generalizado a costos distintos.',
            structure: 'Cola de prioridad por g(n)',
            optimal: 'Sí (costos ≥ 0)',
            complete: 'Sí',
            time: 'O((V + E) log V)',
            space: 'O(V)',
            real: 'GPS y mapas, enrutamiento de Internet (OSPF), logística.'
        },
        astar: {
            short: 'A*',
            name: 'A* (A estrella)',
            text: 'Como Dijkstra, pero suma una estimación h(n) de lo que falta: f(n) = g(n) + h(n). Va directo hacia la meta sin perder la optimalidad.',
            structure: 'Cola de prioridad por g(n) + h(n)',
            optimal: 'Sí, si h(n) es admisible',
            complete: 'Sí',
            time: 'O(b^d) peor caso; mucho menos con buena h',
            space: 'O(b^d)',
            real: 'Robots móviles (navegación en ROS), videojuegos, planificación de rutas de drones.'
        },
        greedy: {
            short: 'Greedy',
            name: 'Búsqueda voraz (Greedy Best-First)',
            text: 'Solo mira la estimación h(n): elige el nodo que "parece" más cerca de la meta. Muy rápida, pero puede caer en trampas.',
            structure: 'Cola de prioridad por h(n)',
            optimal: 'No',
            complete: 'Sí, en grafos finitos (con lista de visitados)',
            time: 'O(b^m) peor caso',
            space: 'O(b^m)',
            real: 'Respuestas rápidas cuando importa más la velocidad que la ruta perfecta.'
        }
    };

    const CODE = {
        bfs: [
            'cola ← [inicio];  marcar(inicio)',
            'mientras la cola no esté vacía:',
            '    actual ← cola.sacarPrimero()',
            '    si actual = meta: devolver camino',
            '    para cada vecino de actual:',
            '        si vecino está marcado: ignorar',
            '        marcar(vecino);  padre[vecino] ← actual',
            '        cola.agregarAlFinal(vecino)',
            'no hay camino a la meta'
        ],
        dfs: [
            'pila ← [inicio]',
            'mientras la pila no esté vacía:',
            '    actual ← pila.sacarTope()',
            '    si actual ya fue visitado: continuar',
            '    marcar actual como visitado',
            '    si actual = meta: devolver camino',
            '    para cada vecino (en orden inverso):',
            '        si vecino no visitado: pila.agregar(vecino)',
            'no hay camino a la meta'
        ]
    };
    const pq = (f, cond) => [
        'abierta ← {inicio};  g[inicio] ← 0',
        'mientras abierta no esté vacía:',
        '    actual ← el de menor f en abierta',
        '    si actual ya está cerrado: continuar',
        '    cerrar(actual)',
        '    si actual = meta: devolver camino',
        '    para cada vecino v (costo c) de actual:',
        '        ' + cond,
        '            g[v] ← g[actual] + c;  padre[v] ← actual',
        '            abierta.agregar(v, ' + f + ')',
        'no hay camino a la meta'
    ];
    CODE.dijkstra = pq('f = g[v]', 'si g[actual] + c < g[v]:');
    CODE.astar = pq('f = g[v] + h(v)', 'si g[actual] + c < g[v]:');
    CODE.greedy = pq('f = h(v)', 'si v no ha sido visto:');

    const round = x => Math.round(x * 100) / 100;

    function buildPath(parent, start, goal) {
        const path = [goal];
        let cur = goal;
        while (cur !== start) {
            cur = parent[cur];
            if (cur === undefined) return null;
            path.push(cur);
        }
        return path.reverse();
    }

    function pathCost(path, ctx) {
        let c = 0;
        for (let i = 1; i < path.length; i++) {
            const e = ctx.neighbors(path[i - 1]).find(n => n.id === path[i]);
            c += e ? e.cost : 0;
        }
        return c;
    }

    function describePath(path, label) {
        const t = path.map(label);
        return t.length > 12 ? `${t.slice(0, 5).join(' → ')} → … → ${t.slice(-3).join(' → ')}` : t.join(' → ');
    }

    /* Grabadora de pasos: guarda una "foto" del estado en cada paso */
    function recorder(ctx, st, getFrontier) {
        const steps = [];
        const snap = (line, msg, extra = {}) => {
            if (ctx.record === false) return;
            const fr = getFrontier();
            steps.push({
                line, msg,
                frontier: fr.ids,
                prio: fr.prio || null,
                closed: st.closed.slice(),
                parent: { ...st.parent },
                order: { ...st.order },
                g: st.g ? { ...st.g } : null,
                current: null, checking: null, added: [], path: null, done: false, found: false,
                maxFrontier: st.maxFrontier,
                ...extra
            });
        };
        return { steps, snap };
    }

    function finish(ctx, st, snap, steps, found, kindName) {
        const L = ctx.label;
        let path = null, cost = null;
        if (found) {
            path = buildPath(st.parent, ctx.start, ctx.goal);
            cost = round(pathCost(path, ctx));
            snap(st.foundLine, `¡${L(ctx.goal)} es la meta! Camino de ${path.length - 1} pasos y costo ${cost}: ${describePath(path, L)}.`,
                { current: ctx.goal, path, done: true, found: true });
        } else {
            snap(st.failLine, ctx.goal == null
                ? `La ${kindName} quedó vacía: se recorrieron los ${st.closed.length} nodos alcanzables.`
                : `La ${kindName} quedó vacía: no hay camino hasta ${L(ctx.goal)}.`, { done: true });
        }
        return {
            steps,
            result: { found, path, cost, length: path ? path.length - 1 : null, expanded: st.closed.length, maxFrontier: st.maxFrontier, closed: st.closed, order: st.order }
        };
    }

    function runBFS(ctx) {
        const { start, goal, fine, label: L } = ctx;
        const st = { closed: [], parent: {}, order: {}, maxFrontier: 1, foundLine: 3, failLine: 8 };
        const seen = new Set([start]);
        const queue = [start];
        const { steps, snap } = recorder(ctx, st, () => ({ ids: queue.slice() }));

        snap(0, `Se pone ${L(start)} en la cola y se marca.`, { added: [start] });
        while (queue.length) {
            const cur = queue.shift();
            st.order[cur] = st.closed.length + 1;
            st.closed.push(cur);
            snap(2, `Se saca ${L(cur)} del frente de la cola (el que lleva más tiempo esperando).`, { current: cur });
            if (cur === goal) return finish(ctx, st, snap, steps, true, 'cola');

            const added = [];
            for (const { id: n } of ctx.neighbors(cur)) {
                if (seen.has(n)) {
                    if (fine) snap(5, `${L(n)} ya está marcado: se ignora.`, { current: cur, checking: n });
                    continue;
                }
                seen.add(n);
                st.parent[n] = cur;
                queue.push(n);
                added.push(n);
                st.maxFrontier = Math.max(st.maxFrontier, queue.length);
                if (fine) snap([6, 7], `${L(n)} es nuevo: se marca y entra al final de la cola.`, { current: cur, checking: n, added: [n] });
            }
            if (!fine && added.length) snap([6, 7], `Vecinos nuevos de ${L(cur)} al final de la cola: ${added.map(L).join(', ')}.`, { current: cur, added });
        }
        return finish(ctx, st, snap, steps, false, 'cola');
    }

    function runDFS(ctx) {
        const { start, goal, fine, label: L } = ctx;
        const st = { closed: [], parent: {}, order: {}, maxFrontier: 1, foundLine: 5, failLine: 8 };
        const visited = new Set();
        const stack = [[start, null]];
        const { steps, snap } = recorder(ctx, st, () => ({ ids: stack.map(s => s[0]) }));

        snap(0, `Se pone ${L(start)} en la pila.`, { added: [start] });
        while (stack.length) {
            const [cur, from] = stack.pop();
            if (visited.has(cur)) {
                if (fine) snap(3, `Sale ${L(cur)} del tope, pero ya fue visitado: se descarta.`, { current: cur });
                continue;
            }
            visited.add(cur);
            if (from !== null) st.parent[cur] = from;
            st.order[cur] = st.closed.length + 1;
            st.closed.push(cur);
            snap([2, 4], `Se saca ${L(cur)} del tope de la pila (el último que entró) y se marca como visitado.`, { current: cur });
            if (cur === goal) return finish(ctx, st, snap, steps, true, 'pila');

            const added = [];
            for (const { id: n } of ctx.neighbors(cur).slice().reverse()) {
                if (visited.has(n)) {
                    if (fine) snap(7, `${L(n)} ya fue visitado: se ignora.`, { current: cur, checking: n });
                    continue;
                }
                stack.push([n, cur]);
                added.push(n);
                st.maxFrontier = Math.max(st.maxFrontier, stack.length);
                if (fine) snap(7, `${L(n)} no ha sido visitado: entra a la pila.`, { current: cur, checking: n, added: [n] });
            }
            if (!fine && added.length) snap(7, `Vecinos de ${L(cur)} a la pila: ${added.map(L).join(', ')}.`, { current: cur, added });
        }
        return finish(ctx, st, snap, steps, false, 'pila');
    }

    /* Dijkstra, A* y Greedy comparten la misma estructura: solo cambia la prioridad f */
    function runPriority(kind, ctx) {
        const { start, goal, fine, label: L } = ctx;
        const h = id => (goal == null ? 0 : ctx.heuristic(id));
        const prio = (id, g) => (kind === 'dijkstra' ? g : kind === 'astar' ? g + h(id) : h(id));
        const st = { closed: [], parent: {}, order: {}, g: { [start]: 0 }, maxFrontier: 1, foundLine: 5, failLine: 10 };
        const closedSet = new Set();
        let seq = 0;
        // Cola de prioridad simple (montículo binario) con borrado perezoso
        const heap = [];
        const less = (a, b) => a.f !== b.f ? a.f < b.f : a.h !== b.h ? a.h < b.h : a.seq < b.seq;
        const push = e => {
            heap.push(e);
            let i = heap.length - 1;
            while (i > 0) {
                const p = (i - 1) >> 1;
                if (!less(heap[i], heap[p])) break;
                [heap[i], heap[p]] = [heap[p], heap[i]];
                i = p;
            }
        };
        const pop = () => {
            const top = heap[0];
            const last = heap.pop();
            if (heap.length) {
                heap[0] = last;
                let i = 0;
                for (;;) {
                    const l = 2 * i + 1, r = l + 1;
                    let m = i;
                    if (l < heap.length && less(heap[l], heap[m])) m = l;
                    if (r < heap.length && less(heap[r], heap[m])) m = r;
                    if (m === i) break;
                    [heap[i], heap[m]] = [heap[m], heap[i]];
                    i = m;
                }
            }
            return top;
        };
        const live = () => heap.filter(e => !closedSet.has(e.id) && (kind === 'greedy' || st.g[e.id] === e.g));
        const frontier = () => {
            if (ctx.record === false) return { ids: [] };
            const items = live().sort((a, b) => (less(a, b) ? -1 : 1));
            const ids = [], pr = {};
            for (const e of items) if (!(e.id in pr)) { ids.push(e.id); pr[e.id] = round(e.f); }
            return { ids, prio: pr };
        };
        const { steps, snap } = recorder(ctx, st, frontier);
        const fTxt = kind === 'dijkstra' ? 'g' : kind === 'astar' ? 'f = g + h' : 'h';

        push({ id: start, g: 0, f: prio(start, 0), h: h(start), seq: seq++ });
        snap(0, `Se pone ${L(start)} en la lista abierta con g = 0.`, { added: [start] });

        while (heap.length) {
            const e = pop();
            const cur = e.id;
            if (closedSet.has(cur) || (kind !== 'greedy' && st.g[cur] !== e.g)) {
                if (fine) snap(3, `Sale una copia vieja de ${L(cur)} (ya se cerró con un costo menor): se descarta.`, { current: cur });
                continue;
            }
            closedSet.add(cur);
            st.order[cur] = st.closed.length + 1;
            st.closed.push(cur);
            snap([2, 4], `Se cierra ${L(cur)}: es el de menor ${fTxt} en la lista abierta (${fTxt} = ${round(e.f)}).`, { current: cur });
            if (cur === goal) return finish(ctx, st, snap, steps, true, 'lista abierta');

            const added = [];
            for (const { id: n, cost } of ctx.neighbors(cur)) {
                if (closedSet.has(n)) {
                    if (fine) snap(6, `${L(n)} ya está cerrado: se ignora.`, { current: cur, checking: n });
                    continue;
                }
                const ng = st.g[cur] + cost;
                const better = kind === 'greedy' ? !(n in st.g) : ng < (n in st.g ? st.g[n] : Infinity);
                if (!better) {
                    if (fine) snap(7, kind === 'greedy'
                        ? `${L(n)} ya fue visto: se ignora.`
                        : `Llegar a ${L(n)} por ${L(cur)} cuesta ${round(ng)}, no mejora su g = ${round(st.g[n])}.`, { current: cur, checking: n });
                    continue;
                }
                const improved = n in st.g;
                st.g[n] = ng;
                st.parent[n] = cur;
                push({ id: n, g: ng, f: prio(n, ng), h: h(n), seq: seq++ });
                added.push(n);
                st.maxFrontier = Math.max(st.maxFrontier, new Set(live().map(x => x.id)).size);
                if (fine) {
                    const parts = kind === 'dijkstra' ? `g = ${round(ng)}`
                        : kind === 'astar' ? `g = ${round(ng)}, h = ${round(h(n))}, f = ${round(ng + h(n))}`
                            : `h = ${round(h(n))}`;
                    snap([7, 8, 9], `${improved ? 'Mejor camino a' : 'Se descubre'} ${L(n)}: ${parts}.`, { current: cur, checking: n, added: [n] });
                }
            }
            if (!fine && added.length) snap([8, 9], `Se agregan o mejoran: ${added.map(L).join(', ')}.`, { current: cur, added });
        }
        return finish(ctx, st, snap, steps, false, 'lista abierta');
    }

    function run(algo, ctx) {
        if (algo === 'bfs') return runBFS(ctx);
        if (algo === 'dfs') return runDFS(ctx);
        return runPriority(algo, ctx);
    }

    /* Ejecuta todos los algoritmos sin grabar pasos y mide el tiempo */
    function benchmark(ctx, algos = ALGOS) {
        const fast = { ...ctx, fine: false, record: false };
        return algos.map(algo => {
            const reps = 5;
            const t0 = performance.now();
            let r;
            for (let i = 0; i < reps; i++) r = run(algo, fast).result;
            const ms = (performance.now() - t0) / reps;
            return { algo, ms, ...r };
        });
    }

    global.Search = { ALGOS, INFO, CODE, run, benchmark, describePath, round };
})(typeof window !== 'undefined' ? window : globalThis);
