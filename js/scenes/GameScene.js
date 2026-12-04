import Phaser from '../phaser.js';
import CityMap, { T } from '../world/CityMap.js';
import Bus from '../entities/Bus.js';
import TrafficManager from '../systems/TrafficManager.js';
import { GAME_WIDTH, GAME_HEIGHT, TILE, LEVELS, ROAD_HALF } from '../config.js';

export default class GameScene extends Phaser.Scene {
    constructor() { super('Game'); }

    init(data) {
        this.levelIndex = data.level ?? 0;
        // semente: com a mesma semente, a cidade gerada é sempre igual (aleatoriedade controlada)
        this.seed = data.seed ?? String(Date.now() % 1000000);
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

        // ---------- autocarro: começa numa rua horizontal perto do centro, na faixa da direita (+24 px)
        const start = city.nodeAt(Math.floor(city.cols / 2) - 1, Math.floor(city.rows / 2)).links.E.edge;
        this.bus = new Bus(this, start.mid.x, start.mid.y + 24, 0);
        this.prevBus = { x: this.bus.x, y: this.bus.y };   // posição no frame anterior (para saber de onde veio)

        // ---------- semáforos inteligentes
        this.traffic = new TrafficManager(this, city, this.level, this.rng);
        this.traffic.bus = this.bus;
        this.infractions = 0;
        this.inIntersection = null;

        // ---------- colisão do autocarro com os tiles sólidos
        this.physics.add.collider(this.bus, this.layer, () => this.bus.bounce());

        // ---------- câmara: segue o autocarro com suavização (lerp 0.12)
        const cam = this.cameras.main;
        cam.setBounds(0, 0, city.width, city.height);
        cam.startFollow(this.bus, true, 0.12, 0.12);

        // ---------- teclado: setas ou WASD; espaço = buzina
        const K = Phaser.Input.Keyboard.KeyCodes;
        this.keys = this.input.keyboard.addKeys({
            up: K.UP, down: K.DOWN, left: K.LEFT, right: K.RIGHT,
            w: K.W, s: K.S, a: K.A, d: K.D, horn: K.SPACE
        });
        this.keys.horn.on('down', () => this.sound.play('horn'));

        // ---------- texto provisório (será substituído pelo HUD)
        this.infoText = this.add.text(16, 16, '', {
            fontFamily: 'Arial', fontSize: '18px', fontStyle: 'bold', color: '#ffffff', backgroundColor: '#0e1726cc', padding: { x: 8, y: 6 }
        }).setScrollFactor(0).setDepth(50);
        this.messageText = this.add.text(GAME_WIDTH / 2, GAME_HEIGHT - 80, '', {
            fontFamily: 'Arial', fontSize: '22px', fontStyle: 'bold', color: '#ffffff', backgroundColor: '#0e1726dd', padding: { x: 12, y: 6 }
        }).setOrigin(0.5).setScrollFactor(0).setDepth(50).setVisible(false);

        this.input.keyboard.on('keydown-R', () => this.scene.restart({ level: this.levelIndex }));   // nova cidade
        this.input.keyboard.once('keydown-ESC', () => this.scene.start('Menu'));
        // F: alterna ecrã inteiro
        this.input.keyboard.on('keydown-F', () => this.scale.toggleFullscreen());
    }

    update(time, delta) {
        const dt = Math.min(delta / 1000, 0.05);   // em segundos; limitado para evitar saltos se o jogo engasgar
        this.bus.drive(dt, this.readInput());

        // semáforos (com eventual pedido V2I do autocarro)
        const t = this.traffic.update(dt);
        if (t.priorityGiven) {
            this.sound.play('v2i');
            this.showMessage('V2I: semáforo deu prioridade ao autocarro', '#39e58c');
        }
        this.checkRedLight();

        this.prevBus.x = this.bus.x;
        this.prevBus.y = this.bus.y;
        this.infoText.setText(`Infrações: ${this.infractions}   ·   ${Math.round(Math.abs(this.bus.speed) / 4)} km/h`);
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
                this.sound.play('whistle');
                this.showMessage('Passaste o sinal vermelho!', '#ff4d5e');
            }
        } else if (!inside && this.inIntersection === node.id) {
            this.inIntersection = null;             // saiu do cruzamento
        }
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