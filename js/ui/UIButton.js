/**
 * UIButton.js — Botão reutilizável (retângulo arredondado + texto) para os menus.
 */
import Phaser from '../phaser.js';

export default class UIButton extends Phaser.GameObjects.Container {
    constructor(scene, x, y, label, onClick, opts = {}) {
        super(scene, x, y);
        const w = opts.width ?? 280, h = opts.height ?? 58;
        const color = opts.color ?? 0x1fb6ff;
        this.bg = scene.add.graphics();
        this.draw = (hover) => {
            this.bg.clear();
            this.bg.fillStyle(0x000000, 0.35).fillRoundedRect(-w / 2 + 4, -h / 2 + 6, w, h, 14);
            this.bg.fillStyle(hover ? Phaser.Display.Color.IntegerToColor(color).lighten(15).color : color, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 14);
            this.bg.lineStyle(3, 0xffffff, hover ? 0.9 : 0.35).strokeRoundedRect(-w / 2, -h / 2, w, h, 14);
        };
        this.draw(false);
        this.text = scene.add.text(0, 0, label, {
            fontFamily: 'Arial Black, Arial', fontSize: opts.fontSize ?? '24px', color: '#0e1726'
        }).setOrigin(0.5);
        this.add([this.bg, this.text]);
        this.setSize(w, h);
        this.setInteractive({ useHandCursor: true });
        this.on('pointerover', () => { this.draw(true); this.setScale(1.04); });
        this.on('pointerout', () => { this.draw(false); this.setScale(1); });
        this.on('pointerup', () => {
            if (scene.sfx) scene.sfx.play('click');
            onClick();
        });
        scene.add.existing(this);
    }

    setLabel(t) { this.text.setText(t); return this; }
}
