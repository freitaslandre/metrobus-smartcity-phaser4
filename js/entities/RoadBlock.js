/**
 * RoadBlock.js — Bloqueio de via (obras ou acidente) que corta uma rua.
 * Tem uma zona de colisão estática (Arcade Physics) e marca a aresta do grafo
 * como bloqueada, o que obriga o RoutePlanner a recalcular a rota.
 */
export default class RoadBlock {
    constructor(scene, edge, type, staticGroup, lifetime) {
        this.scene = scene;
        this.edge = edge;
        this.type = type;             // 'obras' | 'acidente'
        this.life = lifetime;         // segundos até desaparecer (null = permanente)
        this.parts = [];
        edge.blocked = true;

        const { x, y } = edge.mid;
        const horizontal = edge.axis === 'EW';   // rua horizontal -> barreira vertical
        const add = (o) => { this.parts.push(o); return o; };

        // barreiras a toda a largura da estrada
        for (const off of [-24, 24]) {
            add(scene.add.sprite(horizontal ? x : x + off, horizontal ? y + off : y, 'barrier')
                .setAngle(horizontal ? 90 : 0).setDepth(5).play('barrier-blink'));
        }
        // cones antes da barreira (dos dois lados)
        for (const s of [-1, 1]) for (const off of [-30, 0, 30]) {
            add(scene.add.image(horizontal ? x + s * 34 : x + off, horizontal ? y + off : y + s * 34, 'cone').setDepth(5));
        }
        if (type === 'acidente') {
            add(scene.add.image(horizontal ? x + 70 : x - 24, horizontal ? y + 24 : y + 70, 'wreck').setDepth(5).setAngle(horizontal ? 15 : 100));
            const smoke = scene.add.particles(horizontal ? x + 70 : x - 24, horizontal ? y + 24 : y + 70, 'smoke', {
                speed: { min: 8, max: 25 }, angle: { min: 240, max: 300 }, scale: { start: 0.6, end: 1.8 },
                alpha: { start: 0.6, end: 0 }, lifespan: 1600, frequency: 220
            }).setDepth(8);
            add(smoke);
        }
        const label = scene.add.text(x, y - (horizontal ? 64 : 22), type === 'obras' ? 'OBRAS' : 'ACIDENTE', {
            fontFamily: 'Arial', fontSize: '12px', fontStyle: 'bold', color: '#ffffff', backgroundColor: '#e63946', padding: { x: 4, y: 2 }
        }).setOrigin(0.5).setDepth(9);
        add(label);

        // zona de colisão
        this.zone = scene.add.zone(x, y, horizontal ? 26 : 96, horizontal ? 96 : 26);
        scene.physics.add.existing(this.zone, true);
        staticGroup.add(this.zone);

        // aparecer com um pequeno efeito
        for (const p of this.parts) {
            if (p.setScale && p.type !== 'ParticleEmitter') {
                const sx = p.scaleX;
                p.setScale(0);
                scene.tweens.add({ targets: p, scale: sx, duration: 300, ease: 'Back.easeOut' });
            }
        }
    }

    destroy() {
        this.edge.blocked = false;
        for (const p of this.parts) p.destroy();
        this.zone.destroy();
    }
}