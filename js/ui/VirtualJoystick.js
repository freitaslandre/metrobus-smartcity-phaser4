/**
 * VirtualJoystick.js — Joystick virtual para ecrãs táteis (implementação própria).
 * Toca em qualquer ponto da metade esquerda do ecrã: o joystick aparece aí e
 * devolve a direção (ângulo) e a intensidade (0..1) do movimento.
 */
import Phaser from '../phaser.js';

export default class VirtualJoystick {
    constructor(scene, radius = 70) {
        this.scene = scene;
        this.radius = radius;
        this.pointerId = null;
        this.angle = 0;
        this.force = 0;
        this.base = scene.add.circle(0, 0, radius, 0xffffff, 0.12).setStrokeStyle(3, 0xffffff, 0.4).setDepth(100).setVisible(false);
        this.thumb = scene.add.circle(0, 0, radius * 0.42, 0x1fb6ff, 0.6).setDepth(101).setVisible(false);

        scene.input.addPointer(2);
        scene.input.on('pointerdown', this.onDown, this);
        scene.input.on('pointermove', this.onMove, this);
        scene.input.on('pointerup', this.onUp, this);
        scene.input.on('pointerupoutside', this.onUp, this);
    }

    get active() { return this.pointerId !== null && this.force > 0.15; }

    onDown(p) {
        if (this.pointerId !== null || !p.wasTouch || p.x > this.scene.scale.width * 0.5) return;
        this.pointerId = p.id;
        this.base.setPosition(p.x, p.y).setVisible(true);
        this.thumb.setPosition(p.x, p.y).setVisible(true);
        this.force = 0;
    }

    onMove(p) {
        if (p.id !== this.pointerId) return;
        const dx = p.x - this.base.x, dy = p.y - this.base.y;
        const d = Math.hypot(dx, dy);
        this.angle = Math.atan2(dy, dx);
        this.force = Phaser.Math.Clamp(d / this.radius, 0, 1);
        const k = Math.min(d, this.radius);
        this.thumb.setPosition(this.base.x + Math.cos(this.angle) * k, this.base.y + Math.sin(this.angle) * k);
    }

    onUp(p) {
        if (p.id !== this.pointerId) return;
        this.pointerId = null;
        this.force = 0;
        this.base.setVisible(false);
        this.thumb.setVisible(false);
    }

    destroy() {
        this.scene.input.off('pointerdown', this.onDown, this);
        this.scene.input.off('pointermove', this.onMove, this);
        this.scene.input.off('pointerup', this.onUp, this);
        this.scene.input.off('pointerupoutside', this.onUp, this);
    }
}
