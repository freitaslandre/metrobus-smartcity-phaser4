/**
 * RoutePlanner.js — CONCEITO 2 (roteamento dinâmico).
 *
 * Calcula o caminho mais curto do autocarro até ao destino atual, respeitando o código
 * da estrada: o autocarro anda pela direita e não faz inversões de marcha.
 *
 * Usa o algoritmo de Dijkstra, mas em vez de os estados serem só cruzamentos, cada estado
 * é "estou no cruzamento N e cheguei vindo do cruzamento P". Assim é possível proibir
 * voltar para trás (N -> P) e saber em que sentido se percorre cada rua.
 *  - Início: o cruzamento para onde o autocarro está virado (a rota começa sempre para a frente).
 *  - Fim: entrar na rua da paragem pelo lado que deixa o abrigo à DIREITA do autocarro
 *    (faixa junto ao passeio).
 * As ruas bloqueadas (obras/acidentes) são ignoradas, por isso quando surge um bloqueio
 * a rota é recalculada automaticamente e contorna-o.
 */
export default class RoutePlanner {
    constructor(city) {
        this.city = city;
    }

    /**
     * Cruzamento por onde se deve ENTRAR na rua da paragem e cruzamento do outro extremo.
     * O abrigo fica do lado "side" da rua (city.sideOf); com o sentido certo fica à direita:
     *  - rua horizontal com abrigo a sul  -> seguir para Este  (entrar pelo nó a, de Oeste)
     *  - rua horizontal com abrigo a norte -> seguir para Oeste (entrar pelo nó b, de Este)
     *  - rua vertical com abrigo a este    -> seguir para Norte (entrar pelo nó b, de Sul)
     *  - rua vertical com abrigo a oeste   -> seguir para Sul   (entrar pelo nó a, de Norte)
     */
    entryOf(edge) {
        const side = this.city.sideOf(edge).side;
        if (edge.axis === 'EW') return side > 0 ? { entry: edge.a, exit: edge.b } : { entry: edge.b, exit: edge.a };
        return side > 0 ? { entry: edge.b, exit: edge.a } : { entry: edge.a, exit: edge.b };
    }

    /**
     * Rua onde o autocarro está e o sentido em que a percorre.
     * Devolve { edge, ahead, behind }: "ahead" é o cruzamento para onde está virado.
     */
    busState(x, y, heading) {
        const edge = this.city.nearestEdge(x, y);
        const abx = edge.b.x - edge.a.x, aby = edge.b.y - edge.a.y;
        const len = Math.hypot(abx, aby);
        // produto escalar entre a direção do autocarro e o sentido a -> b da rua
        const forward = Math.cos(heading) * abx + Math.sin(heading) * aby >= 0;
        let ahead = forward ? edge.b : edge.a;
        let behind = forward ? edge.a : edge.b;
        // rua cortada mesmo à frente (a barreira está a meio): a única hipótese é voltar para trás
        if (edge.blocked) {
            const t = ((x - edge.a.x) * abx + (y - edge.a.y) * aby) / (len * len);   // 0 em a, 1 em b
            if ((forward && t < 0.5) || (!forward && t > 0.5)) [ahead, behind] = [behind, ahead];
        }
        return { edge, ahead, behind };
    }

    /**
     * Caminho (lista de pontos) desde a posição do autocarro até ao meio da rua "targetEdge".
     * Devolve { points, nodes, length }.
     */
    plan(x, y, heading, targetEdge) {
        const result = this.search(x, y, heading, targetEdge, true);
        // caso raro: obras à volta do cruzamento de entrada impedem chegar pelo lado certo;
        // nesse caso aceita-se chegar à paragem por qualquer um dos lados
        return result || this.search(x, y, heading, targetEdge, false);
    }

    /**
     * @param {boolean} strict  true = só aceita entrar na rua da paragem pelo lado certo
     * @returns {object|null} null se não houver caminho
     */
    search(x, y, heading, targetEdge, strict) {
        const { edge: here, ahead, behind } = this.busState(x, y, heading);
        const { entry, exit } = this.entryOf(targetEdge);
        const mid = targetEdge.mid;
        const d = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);

        // já está na rua da paragem, no sentido certo e antes do meio: segue em frente
        if (here === targetEdge && ahead === exit && d({ x, y }, entry) <= d(mid, entry)) {
            const points = [{ x, y }, { ...mid }];
            return { points, nodes: [], length: d(points[0], points[1]) };
        }

        // ---- Dijkstra sobre estados (cruzamento atual, cruzamento de onde veio)
        const key = (node, prev) => node.id + ':' + (prev ? prev.id : '-');
        const dist = new Map();
        const back = new Map();            // estado -> estado anterior (para reconstruir o caminho)
        const open = [];
        const startKey = key(ahead, behind);
        dist.set(startKey, d({ x, y }, ahead));
        open.push({ node: ahead, prev: behind, k: startKey });
        let goal = null, goalCost = Infinity;

        while (open.length) {
            // escolhe o estado aberto com menor custo (o grafo é pequeno, não precisa de heap)
            let bi = 0;
            for (let i = 1; i < open.length; i++) if (dist.get(open[i].k) < dist.get(open[bi].k)) bi = i;
            const cur = open.splice(bi, 1)[0];
            const cost = dist.get(cur.k);
            if (cost >= goalCost) break;   // já não há caminho melhor do que o encontrado

            // chegou ao cruzamento de entrada sem vir da própria rua da paragem? então pode entrar nela
            const canEnter = strict
                ? cur.node === entry && cur.prev !== exit
                : cur.node === entry || cur.node === exit;
            if (canEnter && !targetEdge.blocked) {
                const total = cost + d(cur.node, mid);
                if (total < goalCost) { goalCost = total; goal = cur; }
            }

            // ruas possíveis a partir daqui: não bloqueadas e sem voltar para trás
            const links = Object.values(cur.node.links).filter((l) => !l.edge.blocked);
            let options = links.filter((l) => l.node !== cur.prev);
            if (!options.length) options = links;          // beco sem saída: só aí se pode inverter
            for (const l of options) {
                const nk = key(l.node, cur.node);
                const nd = cost + d(cur.node, l.node);
                if (nd < (dist.get(nk) ?? Infinity)) {
                    dist.set(nk, nd);
                    back.set(nk, cur);
                    open.push({ node: l.node, prev: cur.node, k: nk });
                }
            }
        }

        if (!goal) return null;

        // reconstrói o caminho do fim para o início (seguindo "back") e inverte-o
        const chain = [];
        for (let st = goal; st; st = back.get(st.k)) chain.push(st.node);
        chain.reverse();
        const points = [{ x, y }, ...chain.map((n) => ({ x: n.x, y: n.y })), { ...mid }];
        let length = 0;
        for (let k = 1; k < points.length; k++) length += d(points[k], points[k - 1]);
        return { points, nodes: chain, length };
    }
}
