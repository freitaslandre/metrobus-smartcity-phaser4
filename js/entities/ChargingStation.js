/**
 * ChargingStation.js — Estação de carregamento da Smart Grid. CONCEITO 1 (gestão energética).
 * Quando o autocarro está parado na zona marcada, a bateria carrega.
 */
import Phaser from '../phaser.js';

export default class ChargingStation {
    constructor(scene, city, edge) {
        this.edge = edge;
        const horizontal = edge.axis === 'EW';
        const side = city.sideOf(edge);
        this.zone = horizontal
            ? new Phaser.Geom.Rectangle(edge.mid.x - 75, edge.mid.y - 48, 150, 96)
            : new Phaser.Geom.Rectangle(edge.mid.x - 48, edge.mid.y - 75, 96, 150);

        const g = scene.add.graphics().setDepth(1);
        g.fillStyle(0x39e58c, 0.18);
        g.fillRect(this.zone.x + 6, this.zone.y + 6, this.zone.width - 12, this.zone.height - 12);
        g.lineStyle(3, 0x39e58c, 0.9);
        g.strokeRect(this.zone.x + 6, this.zone.y + 6, this.zone.width - 12, this.zone.height - 12);

        this.sprite = scene.add.sprite(side.x, side.y, 'charger').setDepth(3).play('charger-glow');
        this.icon = scene.add.image(edge.mid.x, edge.mid.y, 'icon-bolt').setDepth(1).setAlpha(0.8).setScale(1.4);
        this.label = scene.add.text(side.x, side.y - 26, 'SMART GRID', {
            fontFamily: 'Arial', fontSize: '11px', fontStyle: 'bold', color: '#0e1726', backgroundColor: '#39e58c', padding: { x: 4, y: 2 }
        }).setOrigin(0.5).setDepth(9);
    }

    contains(x, y) {
        return Phaser.Geom.Rectangle.Contains(this.zone, x, y);
    }
}