/**
 * RoutePlanner.js — CONCEITO 2 (roteamento dinâmico).
 *
 * Calcula o caminho mais curto do autocarro até ao destino atual sobre o grafo
 * de ruas, usando o algoritmo de Dijkstra (pesquisa de caminho mais curto).
 * As ruas bloqueadas (obras/acidentes) são ignoradas, por isso quando surge um
 * bloqueio novo a rota é recalculada automaticamente e redesenhada no minimapa.
 */
export default class RoutePlanner {
    constructor(city) {
        this.city = city;
        this.lastSignature = '';
    }

    /**
     * Dijkstra "ao contrário": parte dos dois extremos da rua de destino e calcula
     * a distância de TODOS os cruzamentos até ao destino. Devolve {dist, next}.
     */
    distancesTo(targetEdge) {
        const n = this.city.nodes.length;
        const dist = new Array(n).fill(Infinity);
        const next = new Array(n).fill(null);   // próximo nó no caminho em direção ao destino
        const open = [];
        for (const end of [targetEdge.a, targetEdge.b]) {
            dist[end.id] = Math.hypot(end.x - targetEdge.mid.x, end.y - targetEdge.mid.y);
            open.push(end);
        }
        const visited = new Set();
        while (open.length) {
            // escolhe o nó aberto com menor distância (o grafo é pequeno, não precisa de heap)
            let bi = 0;
            for (let k = 1; k < open.length; k++) if (dist[open[k].id] < dist[open[bi].id]) bi = k;
            const cur = open.splice(bi, 1)[0];
            if (visited.has(cur.id)) continue;
            visited.add(cur.id);
            for (const d in cur.links) {
                const { node, edge } = cur.links[d];
                if (edge.blocked) continue;               // rua cortada: não passa
                const nd = dist[cur.id] + Math.hypot(node.x - cur.x, node.y - cur.y);
                if (nd < dist[node.id]) {
                    dist[node.id] = nd;
                    next[node.id] = cur;
                    open.push(node);
                }
            }
        }
        return { dist, next };
    }

    /**
     * Caminho (lista de pontos) desde a posição (x,y) até ao meio da rua "targetEdge".
     * Também devolve "changed" = true se o percurso for diferente do anterior.
     */
    plan(x, y, targetEdge) {
        const city = this.city;
        const here = city.nearestEdge(x, y);
        const points = [{ x, y }];
        let nodesPath = [];

        if (here === targetEdge) {
            points.push({ ...targetEdge.mid });
        } else {
            const { dist, next } = this.distancesTo(targetEdge);
            // de que lado da barreira está o autocarro, se a rua atual estiver bloqueada?
            let candidates = [here.a, here.b];
            if (here.blocked) {
                const ta = Math.hypot(x - here.a.x, y - here.a.y);
                const tb = Math.hypot(x - here.b.x, y - here.b.y);
                candidates = [ta < tb ? here.a : here.b];
            }
            let start = null, best = Infinity;
            for (const c of candidates) {
                const total = Math.hypot(x - c.x, y - c.y) + dist[c.id];
                if (total < best) { best = total; start = c; }
            }
            if (start && best < Infinity) {
                let cur = start;
                let guard = 0;
                while (cur && guard++ < 200) {
                    nodesPath.push(cur);
                    points.push({ x: cur.x, y: cur.y });
                    cur = next[cur.id];
                }
                points.push({ ...targetEdge.mid });
            }
        }
        const signature = nodesPath.map((n) => n.id).join('>') + '|' + targetEdge.id;
        const changed = signature !== this.lastSignature;
        this.lastSignature = signature;
        return { points, nodes: nodesPath, changed, length: this.lengthOf(points) };
    }

    lengthOf(points) {
        let L = 0;
        for (let k = 1; k < points.length; k++) L += Math.hypot(points[k].x - points[k - 1].x, points[k].y - points[k - 1].y);
        return L;
    }
}
