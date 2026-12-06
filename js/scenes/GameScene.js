import Phaser from '../phaser.js';
import CityMap, { T } from '../world/CityMap.js';
import Bus from '../entities/Bus.js';
import TrafficManager from '../systems/TrafficManager.js';
import PassengerManager from '../systems/PassengerManager.js';
import ChargingStation from '../entities/ChargingStation.js';
import RoutePlanner from '../world/RoutePlanner.js';
import BlockageManager from '../systems/BlockageManager.js';
import { GAME_WIDTH, GAME_HEIGHT, TILE, LEVELS, ROAD_HALF, BUS, SCORE, BATTERY } from '../config.js';

export default class GameScene extends Phaser.Scene {
    constructor() { super('Game'); }

    init(data) {
        this.levelIndex = data.level ?? 0;
        // semente: com a mesma semente, a cidade gerada é sempre igual (aleatoriedade controlada)
        this.seed = data.seed ?? String(Date.now() % 1000000);
        this.score = data.score ?? 0;          // a pontuação passa de um nível para o seguinte
    }

    create() {
        this.level = LEVELS[this.levelIndex];
        this.rng = new Phaser.Math.RandomDataGenerator([this.seed + '-' + this.level.id]);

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
        this.inIntersection = null;

        // ---------- colisão do autocarro com os tiles sólidos
        this.physics.add.collider(this.bus, this.layer, () => this.bus.bounce());
        // ---------- colisão do autocarro com as barreiras das obras
        this.physics.add.collider(this.bus, this.blockages.group, () => this.bus.bounce());

        // ---------- colisão do autocarro com os carros
        this.hitCooldown = 0;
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
        cam.setBounds(0, 0, city.width, city.height);
        cam.startFollow(this.bus, true, 0.12, 0.12);

        // ---------- minimapa: segunda câmara, com zoom para a cidade inteira caber em 250 px de largura
        const mmW = 250, mmH = Math.round(250 * city.height / city.width);
        this.minimapRect = { x: GAME_WIDTH - mmW - 14, y: 74, w: mmW, h: mmH };
        this.minimap = this.cameras.add(this.minimapRect.x, this.minimapRect.y, mmW, mmH)
            .setZoom(mmW / city.width).setName('minimap').setBackgroundColor('#0e1726');
        this.minimap.centerOn(city.width / 2, city.height / 2);
        this.miniFrame = this.add.rectangle(this.minimapRect.x - 3, this.minimapRect.y - 3, mmW + 6, mmH + 6)
            .setOrigin(0).setStrokeStyle(3, 0x1fb6ff).setScrollFactor(0).setDepth(60);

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
            w: K.W, s: K.S, a: K.A, d: K.D, horn: K.SPACE, sensors: K.TAB
        });
        this.keys.horn.on('down', () => this.sound.play('horn'));
        // TAB: mostra/esconde os sensores (ligações V2V e zonas V2I)
        this.keys.sensors.on('down', () => { this.traffic.showSensors = !this.traffic.showSensors; });

        // ---------- texto provisório (será substituído pelo HUD)
        this.infoText = this.add.text(16, 16, '', {
            fontFamily: 'Arial', fontSize: '18px', fontStyle: 'bold', color: '#ffffff', backgroundColor: '#0e1726cc', padding: { x: 8, y: 6 }
        }).setScrollFactor(0).setDepth(50);
        this.messageText = this.add.text(GAME_WIDTH / 2, GAME_HEIGHT - 80, '', {
            fontFamily: 'Arial', fontSize: '22px', fontStyle: 'bold', color: '#ffffff', backgroundColor: '#0e1726dd', padding: { x: 12, y: 6 }
        }).setOrigin(0.5).setScrollFactor(0).setDepth(50).setVisible(false);

        // ---------- seta à volta do autocarro a apontar para o destino atual
        this.arrow = this.add.image(0, 0, 'arrow').setDepth(8).setScale(0.8).setAlpha(0.9);

        // o minimapa não desenha a interface nem os efeitos (só a cidade e os marcadores)
        this.minimap.ignore([this.infoText, this.messageText, this.miniFrame, this.arrow, this.routeG, this.chargeFx, this.traffic.debug]);
        for (const blk of this.blockages.blocks) this.minimap.ignore(blk.parts);
        this.replan(true);
        this.showMessage(`Nível ${this.level.id}: ${this.level.name} — segue a linha P1, P2... e volta à CENTRAL`, '#39e58c');

        this.input.keyboard.on('keydown-R', () => this.scene.restart({ level: this.levelIndex }));   // nova cidade
        this.input.keyboard.once('keydown-ESC', () => this.scene.start('Menu'));
        // F: alterna ecrã inteiro
        this.input.keyboard.on('keydown-F', () => this.scale.toggleFullscreen());
    }

    update(time, delta) {
        if (this.state !== 'playing') return;
        const dt = Math.min(delta / 1000, 0.05);   // em segundos; limitado para evitar saltos se o jogo engasgar
        if (this.hitCooldown > 0) this.hitCooldown -= dt;
        this.bus.drive(dt, this.readInput());

        // bateria (Smart Grid)
        this.updateBattery(dt);
        if (this.state !== 'playing') return;

        // semáforos (com eventual pedido V2I do autocarro)
        const t = this.traffic.update(dt);
        if (t.priorityGiven) {
            this.sound.play('v2i');
            this.showMessage('V2I: semáforo deu prioridade ao autocarro', '#39e58c');
        }
        this.checkRedLight();

        // paragens: embarque/desembarque e pedidos on-demand
        for (const ev of this.passengers.update(dt, this.bus)) this.handlePassengerEvent(ev);
        if (this.state !== 'playing') return;

        // obras e acidentes: quando uma rua é cortada ou reaberta, a rota é recalculada logo
        const b = this.blockages.update(dt, this.bus);
        if (b.added) {
            this.showMessage(`${b.added.type === 'obras' ? 'Obras' : 'Acidente'} na via! Rota recalculada`, '#ff4d5e');
            this.sound.play('request');
            this.cameras.main.flash(150, 255, 80, 80);
            this.minimap.ignore(b.added.parts);
            this.replan(false);
        } else if (b.removed) {
            this.showMessage('Via reaberta — rota atualizada', '#1fb6ff');
            this.replan(false);
        }

        // GPS: recalcula a rota várias vezes por segundo (o autocarro está sempre a mudar de sítio)
        this.routeTimer -= dt;
        if (this.routeTimer <= 0) this.replan(false);
        this.miniTimer -= dt;
        if (this.miniTimer <= 0) { this.drawMinimap(); this.miniTimer = 0.1; }

        this.updateArrow();
        this.prevBus.x = this.bus.x;
        this.prevBus.y = this.bus.y;

        const p = this.passengers;
        const target = p.target === p.depot ? 'CENTRAL' : p.target.label;
        const pedidos = p.activeOnDemand.map((s) => `  ·  ★ ${s.label}: ${Math.ceil(s.onDemand)}s`).join('');
        const serving = p.serveProgress > 0 ? `  ·  a embarcar ${Math.round(p.serveProgress * 100)}%` : '';
        const battery = `Bateria: ${Math.ceil(this.bus.battery)}%${this.charging ? ' ⚡' : ''}`;
        this.infoText.setText(`Pontos: ${this.score}   ·   ${battery}   ·   Passageiros: ${this.bus.passengers}/${BUS.capacity}   ·   Destino: ${target}` +
            `   ·   Infrações: ${this.infractions}${pedidos}${serving}`);
        this.infoText.setColor(this.bus.battery < 20 && !this.charging ? '#ff4d5e' : '#ffffff');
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
            if (this.chargeSoundTimer <= 0) { this.sound.play('charge', { volume: 0.6 }); this.chargeSoundTimer = 0.5; }
        } else {
            this.chargeFx.emitting = false;
        }
        bus.battery = Phaser.Math.Clamp(bus.battery, 0, 100);

        // aviso uma vez quando passa abaixo dos 20%
        if (before >= 20 && bus.battery < 20) {
            this.sound.play('request');
            this.showMessage('Bateria fraca! Procura uma estação SMART GRID', '#ff4d5e');
        }
        if (bus.battery <= 0) this.gameOver('A bateria esgotou-se!');
    }

    /** Distância em linha reta do autocarro ao destino atual. */
    distanceToTarget() {
        const t = this.passengers.target.edge.mid;
        return Math.hypot(t.x - this.bus.x, t.y - this.bus.y);
    }

    /**
     * Recalcula a rota até ao destino atual (CONCEITO 2 — roteamento dinâmico).
     * @param {boolean} newLeg  true quando o destino mudou: define o tempo de referência da entrega
     */
    replan(newLeg) {
        this.routeTimer = 0.35;
        this.route = this.planner.plan(this.bus.x, this.bus.y, this.passengers.target.edge);
        if (newLeg) this.passengers.setPar(this.route.length);
        this.drawRoute();
    }

    /** Linha amarela semitransparente na estrada, com um ponto em cada cruzamento por onde passa. */
    drawRoute() {
        const g = this.routeG;
        g.clear();
        const pts = this.route.points;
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

    /** A seta fica a 60 px do autocarro, rodada na direção do destino (some quando está perto). */
    updateArrow() {
        const t = this.passengers.target.edge.mid;
        const ang = Math.atan2(t.y - this.bus.y, t.x - this.bus.x);
        this.arrow.setPosition(this.bus.x + Math.cos(ang) * 60, this.bus.y + Math.sin(ang) * 60).setRotation(ang);
        this.arrow.setVisible(this.distanceToTarget() > 120);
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
                if (ev.quick && ev.alight > 0) msg += ' — entrega rápida!';
                this.showMessage(msg, ev.quick && ev.alight > 0 ? '#ffc93c' : '#ffffff');
                this.sound.play(ev.quick && ev.alight > 0 ? 'bonus' : 'ding');
                // novo destino: nova rota e novo tempo de referência
                this.replan(true);
                break;
            }
            case 'ondemand-new':
                this.showMessage(`Pedido on-demand em ${ev.stop.label}! (${this.level.onDemandTime}s)`, '#ff5ce1');
                this.sound.play('request');
                break;
            case 'ondemand-done':
                this.addScore(ev.points, bus.x, bus.y);
                this.showMessage(`Pedido on-demand cumprido: +${ev.points}`, '#ff5ce1');
                this.sound.play('bonus');
                break;
            case 'ondemand-expired':
                this.showMessage(`O pedido em ${ev.stop.label} expirou`, '#9fb3c8');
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

    /** Nível concluído (provisório): bónus de nível + bónus da bateria que sobrou, e nível seguinte. */
    levelComplete() {
        if (this.state !== 'playing') return;
        this.state = 'complete';
        this.bus.body.setVelocity(0, 0);
        const bonus = SCORE.levelBonus + Math.round(this.bus.battery);   // bónus de nível + bateria que sobrou
        this.addScore(bonus, this.bus.x, this.bus.y);
        this.sound.play('levelup');
        this.showMessage(`NÍVEL ${this.level.id} CONCLUÍDO! +${bonus} (nível + bateria)`, '#39e58c');
        const next = (this.levelIndex + 1) % LEVELS.length;
        this.time.delayedCall(3000, () => this.scene.restart({ level: next, score: this.score, seed: this.seed }));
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
            if (light && light.stateFor(axis) === 'red' && Math.abs(bus.speed) > 15) {
                this.infractions++;
                this.addScore(SCORE.redLight, bus.x, bus.y);
                this.sound.play('whistle');
                this.showMessage('Passaste o sinal vermelho!', '#ff4d5e');
            }
        } else if (!inside && this.inIntersection === node.id) {
            this.inIntersection = null;             // saiu do cruzamento
        }
    }

    /**
     * Colisão do autocarro com um carro. Encostar devagar não conta; a partir de 25 px/s é um toque,
     * e acima de BUS.seriousCrashSpeed é uma colisão grave (mais tarde vai custar uma vida).
     */
    onCarHit(car) {
        const bus = this.bus;
        const impact = Math.abs(bus.speed);
        car.speed = 0;
        bus.bounce();
        if (this.hitCooldown > 0 || impact < 25) return;
        this.hitCooldown = 0.8;    // evita contar a mesma colisão em vários frames seguidos
        if (impact >= BUS.seriousCrashSpeed) {
            this.addScore(SCORE.seriousCrash, bus.x, bus.y);
            this.sound.play('crash');
            this.cameras.main.shake(350, 0.012);
            this.showMessage('Colisão grave!', '#ff4d5e');
        } else {
            this.addScore(SCORE.carBump, bus.x, bus.y);
            this.sound.play('bump');
            this.cameras.main.shake(120, 0.004);
            this.showMessage('Tocaste num carro!', '#ffc93c');
        }
    }

    /** Atropelar um peão termina imediatamente o jogo. */
    onPedestrianHit(ped) {
        this.sound.play('crash');
        this.cameras.main.shake(400, 0.015);
        ped.setTint(0xff4d5e);
        this.gameOver('Atropelaste um peão!');
    }

    /** Fim de jogo provisório: pára tudo e recomeça (o ecrã de Game Over vem mais tarde). */
    gameOver(reason) {
        if (this.state !== 'playing') return;
        this.state = 'over';
        this.bus.speed = 0;
        this.bus.body.setVelocity(0, 0);
        this.chargeFx.emitting = false;
        this.physics.pause();
        this.sound.play('gameover');
        this.showMessage('FIM DE JOGO — ' + reason, '#ff4d5e');
        this.time.delayedCall(2500, () => this.scene.restart({ level: this.levelIndex }));
    }

    /** Mostra uma mensagem no fundo do ecrã durante 2 segundos. */
    showMessage(text, color) {
        this.messageText.setText(text).setColor(color).setVisible(true);
        if (this.messageTimer) this.messageTimer.remove();
        this.messageTimer = this.time.delayedCall(2000, () => this.messageText.setVisible(false));
    }

    /** Converte as teclas num "input" para o autocarro (throttle e steer entre -1 e 1). */
    readInput() {
        const k = this.keys;
        const throttle = (k.up.isDown || k.w.isDown ? 1 : 0) - (k.down.isDown || k.s.isDown ? 1 : 0);
        const steer = (k.right.isDown || k.d.isDown ? 1 : 0) - (k.left.isDown || k.a.isDown ? 1 : 0);
        return { throttle, steer };
    }
}