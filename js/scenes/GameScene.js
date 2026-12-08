/**
 * GameScene.js — Cena principal do jogo.
 * Cria a cidade (Tilemap), o autocarro, os semáforos, os carros, os peões, as paragens,
 * os carregadores e as obras; trata das colisões, da bateria, do GPS, das infrações,
 * da pontuação e das vidas; e passa ao nível seguinte ou ao ecrã de resultados.
 * A interface é desenhada pela cena HUD, que lê o objeto "hud" atualizado aqui.
 */
import Phaser from '../phaser.js';
import CityMap, { T } from '../world/CityMap.js';
import Bus from '../entities/Bus.js';
import TrafficManager from '../systems/TrafficManager.js';
import PassengerManager from '../systems/PassengerManager.js';
import ChargingStation from '../entities/ChargingStation.js';
import RoutePlanner from '../world/RoutePlanner.js';
import BlockageManager from '../systems/BlockageManager.js';
import Sfx from '../utils/Sfx.js';
import Storage from '../utils/Storage.js';
import { GAME_WIDTH, TILE, LEVELS, ROAD_HALF, BUS, SCORE, BATTERY, START_LIVES, LANE_OFFSET, INFRACTIONS_PER_LIFE } from '../config.js';

export default class GameScene extends Phaser.Scene {
    constructor() { super('Game'); }

    init(data) {
        this.levelIndex = data.level ?? 0;
        // semente: com a mesma semente, a cidade gerada é sempre igual (aleatoriedade controlada)
        this.seed = data.seed ?? String(Date.now() % 1000000);
        this.score = data.score ?? 0;          // a pontuação passa de um nível para o seguinte
        this.lives = data.lives ?? START_LIVES;
        // totais acumulados ao longo dos níveis (para o ecrã de resultados)
        this.totals = data.totals ?? { delivered: 0, infractions: 0, onDemand: 0, time: 0 };
        // estado no início do nível, para a tecla R o poder reiniciar
        this.levelStart = { score: this.score, lives: this.lives, totals: { ...this.totals } };
    }

    /**
     * Normal de um retângulo (tile ou barreira) em relação ao autocarro: vetor unitário do ponto do
     * retângulo mais perto do centro do autocarro até esse centro. Numa face dá (±1, 0) ou (0, ±1);
     * na ponta de uma esquina dá uma diagonal, e o autocarro contorna-a como uma esquina redonda.
     */
    rectNormal(x, y, w, h) {
        const bx = this.bus.x, by = this.bus.y;
        const px = Phaser.Math.Clamp(bx, x, x + w), py = Phaser.Math.Clamp(by, y, y + h);
        const dx = bx - px, dy = by - py, len = Math.hypot(dx, dy);
        return len > 0.001 ? { x: dx / len, y: dy / len } : null;   // null: deduzido dos lados bloqueados
    }

    /** Reinicia o nível atual (mesma cidade), com os pontos e as vidas que havia quando começou. */
    restartLevel() {
        if (this.state !== 'playing') return;
        this.scene.restart({
            level: this.levelIndex, seed: this.seed,
            score: this.levelStart.score, lives: this.levelStart.lives, totals: this.levelStart.totals
        });
    }

    create() {
        this.level = LEVELS[this.levelIndex];
        this.rng = new Phaser.Math.RandomDataGenerator([this.seed + '-' + this.level.id]);
        this.sfx = new Sfx(this);              // efeitos sonoros (respeita a opção ON/OFF do menu)
        this.elapsed = 0;                      // tempo de jogo neste nível

        // ---------- cidade: matriz gerada pelo CityMap + tileset PNG = Tilemap
        const city = this.city = new CityMap(this.level, this.rng);
        const map = this.make.tilemap({ data: city.data, tileWidth: TILE, tileHeight: TILE });
        const tileset = map.addTilesetImage('tiles', 'tiles', TILE, TILE, 0, 0);
        this.layer = map.createLayer(0, tileset, 0, 0);
        this.layer.setCollisionBetween(T.SIDEWALK, T.DEPOT);    // passeios e quarteirões são sólidos
        this.physics.world.setBounds(0, 0, city.width, city.height);

        // ---------- paragens, passageiros e Central de Transportes
        this.passengers = new PassengerManager(this, city, this.level, this.rng);

        // ---------- estações de carregamento (Smart Grid)
        this.chargers = city.features.chargers.map((e) => new ChargingStation(this, city, e));
        this.charging = false;
        this.chargeSoundTimer = 0;

        // ---------- autocarro: começa na Central, na faixa da direita (+24 px)
        const depot = city.features.depot;
        this.bus = new Bus(this, depot.mid.x - 30, depot.mid.y + 24, 0);
        this.prevBus = { x: this.bus.x, y: this.bus.y };   // posição no frame anterior (para saber de onde veio)

        // ---------- semáforos inteligentes, carros autónomos e peões
        this.traffic = new TrafficManager(this, city, this.level, this.rng);
        // ---------- obras e acidentes (antes dos carros, para não ficarem em cima de uma barreira)
        this.blockages = new BlockageManager(this, city, this.level, this.rng, this.traffic);
        this.blockages.spawnInitial(this.bus);
        this.traffic.spawnCars(this.bus);
        this.traffic.spawnPedestrians();
        this.state = 'playing';
        this.infractions = 0;
        this.onDemandDone = 0;          // pedidos on-demand cumpridos neste nível (a cada 2: +1 vida)
        this.inIntersection = null;

        // ---------- colisão do autocarro com os tiles sólidos (a normal vem do ponto do tile mais perto do autocarro)
        this.physics.add.collider(this.bus, this.layer, (bus, tile) =>
            this.bus.bounce(this.rectNormal(tile.pixelX, tile.pixelY, tile.width, tile.height)));
        // ---------- esquinas arredondadas: corpos estáticos circulares no centro de cada arco.
        // A normal (do centro do arco para o autocarro) diz para onde o autocarro deve deslizar.
        this.curbs = this.physics.add.staticGroup();
        for (const c of city.curbCorners) {
            const z = this.add.zone(c.x, c.y, c.r * 2, c.r * 2);
            this.curbs.add(z);
            z.body.setCircle(c.r);
        }
        this.physics.add.collider(this.bus, this.curbs, (bus, z) => {
            const dx = bus.x - z.x, dy = bus.y - z.y, len = Math.hypot(dx, dy) || 1;
            this.bus.bounce({ x: dx / len, y: dy / len }, true);
        });
        // ---------- borda do mapa: o mesmo comportamento dos passeios (desliza e endireita)
        this.bus.body.onWorldBounds = true;
        this.physics.world.on('worldbounds', (body, up, down, left, right) => {
            if (body !== this.bus.body) return;
            if (left) this.bus.bounce({ x: 1, y: 0 });
            else if (right) this.bus.bounce({ x: -1, y: 0 });
            else if (up) this.bus.bounce({ x: 0, y: 1 });
            else if (down) this.bus.bounce({ x: 0, y: -1 });
        });
        // ---------- colisão do autocarro com as barreiras das obras
        this.physics.add.collider(this.bus, this.blockages.group, (bus, part) =>
            this.bus.bounce(this.rectNormal(part.body.x, part.body.y, part.body.width, part.body.height)));

        // ---------- colisão do autocarro com os carros
        this.hitCooldown = 0;
        this.v2iCooldown = 0;
        this.physics.add.collider(this.bus, this.traffic.cars, (bus, car) => this.onCarHit(car));

        // ---------- atropelar um peão: só conta se o peão estiver na estrada e o autocarro em andamento
        this.physics.add.overlap(this.bus, this.traffic.peds, (bus, ped) => this.onPedestrianHit(ped),
            (bus, ped) => ped.onRoad && Math.abs(this.bus.speed) > 12 && this.state === 'playing');

        // ---------- partículas verdes enquanto carrega
        this.chargeFx = this.add.particles(0, 0, 'spark', {
            speed: { min: 10, max: 40 }, scale: { start: 0.8, end: 0 }, lifespan: 600, tint: 0x39e58c, frequency: 80, emitting: false
        }).setDepth(10);

        // ---------- câmara: segue o autocarro com suavização (lerp 0.12)
        const cam = this.cameras.main;
        // limites com margens em cima (barra e mensagens do HUD), à direita (minimapa) e em baixo
        // (barra de embarque): assim, mesmo nas ruas da borda, o autocarro nunca fica tapado pela interface
        cam.setBounds(0, -220, city.width + 330, city.height + 370);
        cam.setBackgroundColor('#0e1726');
        cam.startFollow(this.bus, true, 0.12, 0.12);

        // ---------- minimapa: segunda câmara, com zoom para a cidade inteira caber em 250 px de largura
        const mmW = 250, mmH = Math.round(250 * city.height / city.width);
        this.minimapRect = { x: GAME_WIDTH - mmW - 14, y: 74, w: mmW, h: mmH };
        this.minimap = this.cameras.add(this.minimapRect.x, this.minimapRect.y, mmW, mmH)
            .setZoom(mmW / city.width).setName('minimap').setBackgroundColor('#0e1726');
        this.minimap.centerOn(city.width / 2, city.height / 2);

        // ---------- GPS: rota mais curta até ao destino (Dijkstra), desenhada no mundo e no minimapa
        this.planner = new RoutePlanner(city);
        this.routeG = this.add.graphics().setDepth(1.5);   // linha fina na vista principal
        this.miniG = this.add.graphics().setDepth(30);     // marcadores grandes, só para o minimapa
        cam.ignore(this.miniG);
        this.routeTimer = 0;
        this.miniTimer = 0;

        // ---------- teclado: setas ou WASD; espaço = buzina
        const K = Phaser.Input.Keyboard.KeyCodes;
        this.keys = this.input.keyboard.addKeys({
            up: K.UP, down: K.DOWN, left: K.LEFT, right: K.RIGHT,
            w: K.W, s: K.S, a: K.A, d: K.D, horn: K.SPACE, sensors: K.TAB, music: K.M
        });
        this.keys.horn.on('down', () => this.sfx.play('horn', { gap: 500 }));
        // TAB: mostra/esconde os sensores (ligações V2V e zonas V2I); a escolha fica guardada
        this.traffic.showSensors = Storage.getSettings().showSensors;
        this.keys.sensors.on('down', () => {
            this.traffic.showSensors = !this.traffic.showSensors;
            const st = Storage.getSettings(); st.showSensors = this.traffic.showSensors; Storage.saveSettings(st);
            this.toast(this.traffic.showSensors ? 'Sensores visíveis: ligações V2V e zonas V2I' : 'Sensores ocultos', '#1fb6ff');
        });
        // M: liga/desliga a música
        this.keys.music.on('down', () => {
            const st = Storage.getSettings(); st.music = !st.music; Storage.saveSettings(st); Sfx.startMusic(this);
        });

        // o minimapa não desenha a interface nem os efeitos (só a cidade e os marcadores)
        this.minimap.ignore([this.routeG, this.chargeFx, this.traffic.debug]);
        for (const blk of this.blockages.blocks) this.minimap.ignore(blk.parts);
        this.replan(true);
        // ---------- HUD (cena paralela por cima desta) e mensagens iniciais
        this.hud = {};
        this.updateHud();
        this.scene.launch('HUD');
        this.scene.bringToTop('HUD');
        this.time.delayedCall(300, () => this.toast(`Nível ${this.level.id}: ${this.level.name}`, '#39e58c', 3000));
        this.time.delayedCall(1800, () => this.toast(`Segue a linha: ${this.passengers.route.length} paragens e regresso à CENTRAL`, '#ffffff', 3500));

        // F: alterna ecrã inteiro
        this.input.keyboard.on('keydown-F', () => this.scale.toggleFullscreen());
    }

    update(time, delta) {
        if (this.state !== 'playing') return;
        const dt = Math.min(delta / 1000, 0.05);   // em segundos; limitado para evitar saltos se o jogo engasgar
        this.elapsed += dt;
        if (this.hitCooldown > 0) this.hitCooldown -= dt;
        this.bus.drive(dt, this.readInput());

        // bateria (Smart Grid)
        this.updateBattery(dt);
        if (this.state !== 'playing') return;

        // semáforos (com eventual pedido V2I do autocarro)
        const t = this.traffic.update(dt);
        if (this.v2iCooldown > 0) this.v2iCooldown -= dt;
        if (t.priorityGiven && this.v2iCooldown <= 0) {
            // som e mensagem no máximo a cada 8 s (o ícone V2I no cruzamento aparece sempre)
            this.sfx.play('v2i');
            this.toast('V2I: semáforo deu prioridade ao autocarro', '#39e58c');
            this.v2iCooldown = 8;
        }
        this.checkRedLight();
        this.highlightBusLight();

        // paragens: embarque/desembarque e pedidos on-demand
        for (const ev of this.passengers.update(dt, this.bus)) this.handlePassengerEvent(ev);
        if (this.state !== 'playing') return;

        // obras e acidentes: quando uma rua é cortada ou reaberta, a rota é recalculada logo
        const b = this.blockages.update(dt, this.bus);
        if (b.added) {
            // aviso a laranja e sem flash no ecrã: não foi o jogador que fez algo errado
            this.toast(`${b.added.type === 'obras' ? 'Obras' : 'Acidente'} na via — rota recalculada`, '#ff9f1c');
            this.sfx.play('request');
            this.minimap.ignore(b.added.parts);
            this.replan(false);
        } else if (b.removed) {
            this.toast('Via reaberta — rota atualizada', '#1fb6ff');
            this.replan(false);
        }

        // GPS: recalcula a rota várias vezes por segundo (o autocarro está sempre a mudar de sítio)
        this.routeTimer -= dt;
        if (this.routeTimer <= 0) this.replan(false);
        this.miniTimer -= dt;
        if (this.miniTimer <= 0) { this.drawMinimap(); this.miniTimer = 0.1; }

        this.prevBus.x = this.bus.x;
        this.prevBus.y = this.bus.y;
        this.updateHud();
    }

    /** Atualiza o objeto "hud", que a cena HUD lê a cada frame. */
    updateHud() {
        const p = this.passengers;
        const target = p.target;
        Object.assign(this.hud, {
            score: this.score,
            lives: this.lives,
            battery: this.bus.battery,
            charging: this.charging,
            passengers: this.bus.passengers,
            capacity: BUS.capacity,
            levelId: this.level.id,
            levelName: this.level.name,
            targetLabel: target === p.depot ? 'Regressar à CENTRAL' : `Próxima paragem: ${target.label}`,
            stopIndex: Math.min(p.index, p.route.length),
            stopsTotal: p.route.length,
            infractions: this.infractions,
            onDemand: p.activeOnDemand.map((s) => ({ label: s.label, time: s.onDemand })),
            quickLeft: p.parTime - p.legTime,          // segundos que faltam para perder o bónus de rapidez
            hasPassengers: this.bus.passengers > 0,    // o bónus é por passageiro: sem ninguém não há bónus
            serveProgress: p.serveProgress,
            atDepot: target === p.depot,               // no terminal os passageiros só desembarcam
            target: target.edge.mid,
            speed: Math.abs(this.bus.speed)
        });
    }

    /**
     * Gestão energética (CONCEITO 1 — Smart Grid).
     * O consumo cresce com a velocidade e com a lotação; parado numa estação SMART GRID
     * a bateria carrega. A zero, o jogo acaba.
     */
    updateBattery(dt) {
        const bus = this.bus;
        const speedRatio = Math.abs(bus.speed) / BUS.maxSpeed;                       // 0 parado, 1 à velocidade máxima
        const load = 1 + (bus.passengers / BUS.capacity) * BATTERY.loadFactor;      // lotação cheia = +50%
        const drain = (BATTERY.idleDrain + speedRatio * BATTERY.speedDrain) * load * this.level.drainMul;
        const before = bus.battery;
        bus.battery -= drain * dt;

        this.charging = Math.abs(bus.speed) < BUS.serveSpeed && this.chargers.some((c) => c.contains(bus.x, bus.y));
        if (this.charging && bus.battery < 100) {
            bus.battery += BATTERY.chargeRate * dt;
            this.chargeFx.setPosition(bus.x, bus.y);
            this.chargeFx.emitting = true;
            this.chargeSoundTimer -= dt;
            if (this.chargeSoundTimer <= 0) { this.sfx.play('charge', { volume: 0.6 }); this.chargeSoundTimer = 0.5; }
        } else {
            this.chargeFx.emitting = false;
        }
        bus.battery = Phaser.Math.Clamp(bus.battery, 0, 100);

        // aviso uma vez quando passa abaixo dos 20%
        if (before >= 20 && bus.battery < 20) {
            this.sfx.play('request');
            this.toast('Bateria fraca! Procura uma estação SMART GRID', '#ff4d5e');
        }
        if (bus.battery <= 0) this.gameOver('A bateria esgotou-se!');
    }

    /**
     * Recalcula a rota até ao destino atual (CONCEITO 2 — roteamento dinâmico).
     * @param {boolean} newLeg  true quando o destino mudou: define o tempo de referência da entrega
     */
    replan(newLeg) {
        this.routeTimer = 0.35;
        this.route = this.planner.plan(this.bus.x, this.bus.y, this.bus.heading, this.passengers.target.edge);
        if (newLeg) this.passengers.setPar(this.route.length);
        this.drawRoute();
    }

    /** Linha amarela semitransparente na faixa da direita, com um ponto em cada curva. */
    drawRoute() {
        const g = this.routeG;
        g.clear();
        const pts = this.planner.toLane(this.route.points, LANE_OFFSET);
        if (pts.length < 2) return;
        g.lineStyle(8, 0xffc93c, 0.45);
        g.beginPath();
        g.moveTo(pts[0].x, pts[0].y);
        for (let k = 1; k < pts.length; k++) g.lineTo(pts[k].x, pts[k].y);
        g.strokePath();
        g.fillStyle(0xffc93c, 0.7);
        for (let k = 1; k < pts.length - 1; k++) g.fillCircle(pts[k].x, pts[k].y, 7);
    }

    /**
     * Marcadores do minimapa. Estão no mundo, mas são enormes (o minimapa tem zoom ~0,1)
     * e a câmara principal ignora-os, por isso só se veem no minimapa.
     */
    drawMinimap() {
        const g = this.miniG;
        g.clear();
        const pulse = 0.6 + 0.4 * Math.sin(this.time.now / 160);
        // rota
        const pts = this.route.points;
        if (pts.length > 1) {
            g.lineStyle(44, 0xffc93c, 0.9);
            g.beginPath(); g.moveTo(pts[0].x, pts[0].y);
            for (let k = 1; k < pts.length; k++) g.lineTo(pts[k].x, pts[k].y);
            g.strokePath();
        }
        // bloqueios (X vermelho)
        for (const blk of this.blockages.blocks) {
            const { x, y } = blk.edge.mid;
            g.lineStyle(30, 0xff4d5e, 1);
            g.lineBetween(x - 70, y - 70, x + 70, y + 70);
            g.lineBetween(x - 70, y + 70, x + 70, y - 70);
        }
        // carregadores (quadrados verdes)
        for (const c of this.chargers) { g.fillStyle(0x39e58c, 1); g.fillRect(c.edge.mid.x - 60, c.edge.mid.y - 60, 120, 120); }
        // paragens da linha (brancas) e pedidos on-demand (cor-de-rosa a pulsar)
        for (const s of this.passengers.allStops) {
            if (s.onDemand > 0) { g.fillStyle(0xff5ce1, pulse); g.fillCircle(s.edge.mid.x, s.edge.mid.y, 90); }
            else if (this.passengers.route.includes(s)) { g.fillStyle(0xffffff, 0.9); g.fillCircle(s.edge.mid.x, s.edge.mid.y, 45); }
        }
        // central (quadrado laranja) e destino atual (anel amarelo)
        const d = this.city.features.depot.mid;
        g.fillStyle(0xff9f1c, 1); g.fillRect(d.x - 70, d.y - 70, 140, 140);
        const t = this.passengers.target.edge.mid;
        g.lineStyle(26, 0xffc93c, pulse); g.strokeCircle(t.x, t.y, 120);
        // autocarro (círculo azul + traço na direção em que vai)
        const bus = this.bus;
        g.fillStyle(0x1fb6ff, 1); g.fillCircle(bus.x, bus.y, 80);
        g.lineStyle(30, 0xffffff, 1);
        g.lineBetween(bus.x, bus.y, bus.x + Math.cos(bus.heading) * 170, bus.y + Math.sin(bus.heading) * 170);
    }

    /**
     * Mais um pedido on-demand cumprido. A cada 2 no mesmo nível (2.º, 4.º, 6.º...) ganha-se uma vida,
     * até ao máximo de START_LIVES; com as vidas no máximo, o pedido só dá pontos.
     */
    onDemandCompleted() {
        this.totals.onDemand++;
        this.onDemandDone++;
        if (this.onDemandDone % 2 !== 0) {
            this.toast('Mais 1 pedido on-demand e ganhas uma vida', '#ff5ce1');
            return;
        }
        if (this.lives < START_LIVES) {
            this.lives++;
            this.toast('2 pedidos on-demand: +1 vida!', '#39e58c');
            this.sfx.play('levelup');
        } else {
            this.toast('2 pedidos on-demand (vidas já no máximo)', '#9fb3c8');
        }
    }

    /** Trata os eventos devolvidos pelo PassengerManager. */
    handlePassengerEvent(ev) {
        const bus = this.bus;
        switch (ev.type) {
            case 'served': {
                this.addScore(ev.points, bus.x, bus.y);
                const who = ev.isDepot ? 'Central' : ev.stop.label;
                let msg = `${who}: ${ev.alight} saíram`;
                if (!ev.isDepot) msg += `, ${ev.board} entraram`;
                if (ev.quick && ev.alight > 0) msg += ` — entrega rápida! (+${ev.alight * SCORE.quickBonus})`;
                else if (ev.alight > 0) msg += ' — fora do tempo do bónus';
                this.toast(msg, ev.quick && ev.alight > 0 ? '#ffc93c' : '#ffffff');
                this.sfx.play(ev.quick && ev.alight > 0 ? 'bonus' : 'ding');
                if (ev.onDemand) this.onDemandCompleted();
                // novo destino: nova rota e novo tempo de referência
                this.replan(true);
                break;
            }
            case 'ondemand-new':
                this.toast(`Pedido on-demand em ${ev.stop.label}! (${this.level.onDemandTime}s)`, '#ff5ce1');
                this.sfx.play('request');
                break;
            case 'ondemand-done':
                this.addScore(ev.points, bus.x, bus.y);
                this.toast(`Pedido on-demand cumprido: +${ev.points}`, '#ff5ce1');
                this.sfx.play('bonus');
                this.onDemandCompleted();
                break;
            case 'ondemand-expired':
                this.toast(`O pedido em ${ev.stop.label} expirou`, '#9fb3c8');
                break;
            case 'level-complete':
                this.levelComplete();
                break;
        }
    }

    /** Soma pontos (nunca abaixo de 0) e mostra-os a subir e a desaparecer no sítio onde aconteceram. */
    addScore(points, x, y) {
        if (!points) return;
        this.score = Math.max(0, this.score + points);
        const txt = this.add.text(x, y - 30, (points > 0 ? '+' : '') + points, {
            fontFamily: 'Arial', fontSize: '24px', fontStyle: 'bold', color: points > 0 ? '#ffc93c' : '#ff4d5e', stroke: '#000', strokeThickness: 5
        }).setOrigin(0.5).setDepth(15);
        this.minimap.ignore(txt);
        this.tweens.add({ targets: txt, y: y - 90, alpha: 0, duration: 1100, onComplete: () => txt.destroy() });
    }

    /** Nível concluído: bónus de nível + bónus da bateria que sobrou, desbloqueio do nível seguinte e transição. */
    levelComplete() {
        if (this.state !== 'playing') return;
        this.state = 'complete';
        this.bus.body.setVelocity(0, 0);
        const bonus = SCORE.levelBonus + Math.round(this.bus.battery);   // bónus de nível + bateria que sobrou
        this.addScore(bonus, this.bus.x, this.bus.y);
        this.sfx.play('levelup');
        this.addTotals();
        this.updateHud();
        // desbloqueia o nível seguinte na janela de escolha de nível do menu (fica guardado)
        Storage.unlockLevels(this.levelIndex + 2);
        const last = this.levelIndex >= LEVELS.length - 1;
        this.events.emit('level-complete', { level: this.level, bonus, last });
        this.time.delayedCall(3200, () => {
            this.cameras.main.fadeOut(400);
            this.cameras.main.once('camerafadeoutcomplete', () => {
                if (last) this.finish(true, 'Concluíste todas as linhas!');
                else this.scene.restart({ level: this.levelIndex + 1, score: this.score, lives: this.lives, totals: this.totals, seed: this.seed });
            });
        });
    }

    /** Destaca o semáforo que conta para o autocarro (o do cruzamento à frente, do lado de onde vem). */
    highlightBusLight() {
        const f = this.traffic.busFacingLight(this.bus);
        const light = f ? f.light : null;
        if (this.litLight && this.litLight !== light) this.litLight.highlight(null);
        if (light) light.highlight(f.from);
        this.litLight = light;
    }

    /**
     * Deteta a ENTRADA num cruzamento. O eixo de onde o autocarro vem calcula-se pela posição
     * anterior: se estava mais afastado em x do que em y, vinha pelo eixo Este-Oeste.
     */
    checkRedLight() {
        const bus = this.bus;
        const node = this.city.nearestNode(bus.x, bus.y);
        const inside = Math.abs(bus.x - node.x) < ROAD_HALF && Math.abs(bus.y - node.y) < ROAD_HALF;
        if (inside && this.inIntersection !== node.id) {
            this.inIntersection = node.id;          // entrou agora (só conta uma vez por cruzamento)
            const light = this.traffic.lightAt(node);
            const dx = this.prevBus.x - node.x, dy = this.prevBus.y - node.y;
            const axis = Math.abs(dx) > Math.abs(dy) ? 'EW' : 'NS';
            // lado por onde entrou (na faixa com prioridade o sinal está sempre verde)
            const from = axis === 'EW' ? (dx < 0 ? 'W' : 'E') : (dy < 0 ? 'N' : 'S');
            if (light && light.stateFor(axis, from) === 'red' && Math.abs(bus.speed) > 15) {
                this.infractions++;
                this.addScore(SCORE.redLight, bus.x, bus.y);
                this.sfx.play('whistle');
                // a cada 5 infrações no mesmo nível, perde uma vida
                if (this.infractions % INFRACTIONS_PER_LIFE === 0) {
                    this.lives--;
                    this.cameras.main.shake(250, 0.008);
                    this.toast(`${INFRACTIONS_PER_LIFE} infrações: perdeste uma vida!`, '#ff4d5e');
                    if (this.lives <= 0) this.gameOver('Demasiadas infrações ao código da estrada.');
                } else {
                    const left = INFRACTIONS_PER_LIFE - (this.infractions % INFRACTIONS_PER_LIFE);
                    this.toast(`Passaste o sinal vermelho! (mais ${left} e perdes uma vida)`, '#ff4d5e');
                }
            }
        } else if (!inside && this.inIntersection === node.id) {
            this.inIntersection = null;             // saiu do cruzamento
        }
    }

    /**
     * Colisão do autocarro com um carro. Encostar devagar não conta; a partir de 25 px/s é um toque,
     * e acima de BUS.seriousCrashSpeed é uma colisão grave, que custa uma vida.
     */
    onCarHit(car) {
        const bus = this.bus;
        const impact = Math.abs(bus.speed);
        car.speed = 0;
        bus.bounce();
        if (this.hitCooldown > 0 || bus.invulnerable > 0 || impact < 25 || this.state !== 'playing') return;
        this.hitCooldown = 0.8;    // evita contar a mesma colisão em vários frames seguidos
        if (impact >= BUS.seriousCrashSpeed) {
            this.lives--;
            this.addScore(SCORE.seriousCrash, bus.x, bus.y);
            this.sfx.play('crash');
            this.cameras.main.shake(350, 0.012);
            bus.invulnerable = 2;  // 2 s a piscar sem perder outra vida
            this.toast(`Colisão grave! -1 vida (${Math.max(0, this.lives)} restantes)`, '#ff4d5e', 2500);
            if (this.lives <= 0) this.gameOver('Ficaste sem vidas.');
        } else {
            this.addScore(SCORE.carBump, bus.x, bus.y);
            this.sfx.play('bump');
            this.cameras.main.shake(120, 0.004);
            this.toast('Tocaste num carro!', '#ffc93c');
        }
    }

    /** Atropelar um peão termina imediatamente o jogo. */
    onPedestrianHit(ped) {
        this.sfx.play('crash');
        this.cameras.main.shake(400, 0.015);
        ped.setTint(0xff4d5e);
        this.gameOver('Atropelaste um peão!');
    }

    /** Fim de jogo: pára tudo e, passados 2 s, mostra o ecrã de resultados. */
    gameOver(reason) {
        if (this.state !== 'playing') return;
        this.state = 'over';
        this.bus.speed = 0;
        this.bus.body.setVelocity(0, 0);
        this.chargeFx.emitting = false;
        this.physics.pause();
        this.sfx.play('gameover');
        this.addTotals();
        this.events.emit('game-over', reason);
        this.time.delayedCall(2000, () => this.finish(false, reason));
    }

    /** Soma as estatísticas deste nível aos totais do jogo. */
    addTotals() {
        this.totals.delivered += this.passengers.delivered;
        this.totals.infractions += this.infractions;
        this.totals.time += this.elapsed;
    }

    /** Guarda a pontuação nos recordes e passa ao ecrã de resultados. */
    finish(win, reason) {
        const isRecord = Storage.addScore(this.score, this.level.id);
        this.scene.stop('HUD');
        this.scene.start('GameOver', {
            win, reason, isRecord,
            score: this.score, level: this.level.id, levelName: this.level.name,
            delivered: this.totals.delivered, infractions: this.totals.infractions,
            onDemand: this.totals.onDemand, time: this.totals.time
        });
    }

    /** Envia uma mensagem para o HUD (mostrada no topo do ecrã, por baixo da barra). */
    toast(text, color = '#ffffff', duration = 2200) {
        this.events.emit('toast', text, color, duration);
    }

    /** Junta teclado e joystick virtual (que está na cena HUD) num único "input" para o autocarro. */
    readInput() {
        const k = this.keys;
        let throttle = (k.up.isDown || k.w.isDown ? 1 : 0) - (k.down.isDown || k.s.isDown ? 1 : 0);
        let steer = (k.right.isDown || k.d.isDown ? 1 : 0) - (k.left.isDown || k.a.isDown ? 1 : 0);
        let targetAngle = null;
        const joy = this.scene.get('HUD').joystick;
        if (joy && joy.active) {
            targetAngle = joy.angle;
            throttle = joy.force;
            steer = 0;
        }
        return { throttle, steer, targetAngle };
    }
}