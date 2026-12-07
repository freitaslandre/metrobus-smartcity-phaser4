/**
 * Bus.js — O autocarro elétrico controlado pelo jogador.
 * Condução de "carro visto de cima": acelerar/travar e virar. A capacidade de virar
 * depende da velocidade. Usa Arcade Physics (corpo circular) para colidir com a cidade.
 */
import Phaser from '../phaser.js';
import { BUS } from '../config.js';

export default class Bus extends Phaser.Physics.Arcade.Sprite {
    constructor(scene, x, y, angleRad) {
        super(scene, x, y, 'bus', 0);
        scene.add.existing(this);            // acrescenta o sprite à cena (para ser desenhado)
        scene.physics.add.existing(this);    // acrescenta-lhe um corpo de física Arcade

        this.setDepth(6);
        // corpo circular centrado: o retângulo do Arcade não roda com o sprite, o círculo não precisa
        const r = 15;
        this.body.setCircle(r, this.width / 2 - r, this.height / 2 - r);
        this.setCollideWorldBounds(true);

        this.heading = angleRad;     // direção em radianos (0 = Este, a imagem está virada para a direita)
        this.speed = 0;              // velocidade escalar (negativa = marcha-atrás)
        this.passengers = 0;         // passageiros a bordo
        this.battery = 100;          // bateria em % (gerida pela GameScene)
        this.invulnerable = 0;       // segundos sem sofrer colisões graves (depois de perder uma vida)
        this.isBraking = false;
        this.setRotation(angleRad);
        this.play('bus-drive');
    }

    /**
     * Atualiza a condução a cada frame.
     * @param {number} dt  tempo do frame em segundos
     * @param {{throttle:number, steer:number, targetAngle:(number|null)}} input
     *        throttle: 1 acelera, -1 trava/recua; steer: -1 esquerda, 1 direita;
     *        targetAngle: direção pedida pelo joystick (ou null com teclado)
     */
    drive(dt, input) {
        let { throttle, steer } = input;

        // joystick: a direção pedida é convertida em viragem (o volante vira para esse lado)
        if (input.targetAngle !== null && input.targetAngle !== undefined) {
            const diff = Phaser.Math.Angle.Wrap(input.targetAngle - this.heading);
            steer = Phaser.Math.Clamp(diff * 2, -1, 1);
            if (Math.abs(diff) > 2.6 && this.speed < 40) throttle = -Math.abs(throttle);   // puxar para trás = marcha-atrás
        }
        // bateria fraca: velocidade máxima reduzida; sem bateria não anda
        let maxSpeed = BUS.maxSpeed;
        if (this.battery <= 0) maxSpeed = 0;
        else if (this.battery < 12) maxSpeed *= 0.55;

        this.isBraking = false;
        if (throttle > 0) {
            if (this.speed < 0) { this.speed += BUS.brake * dt; this.isBraking = true; }   // a recuar: trava primeiro
            else this.speed += BUS.accel * throttle * dt;
        } else if (throttle < 0) {
            if (this.speed > 0) { this.speed -= BUS.brake * dt; this.isBraking = true; }   // a andar: trava primeiro
            else this.speed -= BUS.accel * 0.6 * dt;                                       // depois faz marcha-atrás
        } else {
            // sem teclas: o atrito vai reduzindo a velocidade até 0
            const d = BUS.drag * dt;
            this.speed = Math.abs(this.speed) <= d ? 0 : this.speed - Math.sign(this.speed) * d;
        }
        this.speed = Phaser.Math.Clamp(this.speed, -BUS.reverseSpeed, maxSpeed);

        // viragem proporcional à velocidade (parado não vira); em marcha-atrás o sentido inverte
        const turnFactor = Phaser.Math.Clamp(Math.abs(this.speed) / 110, 0, 1);
        this.heading += steer * BUS.turnRate * turnFactor * Math.sign(this.speed || 1) * dt;
        this.setRotation(this.heading);

        // a velocidade escalar é decomposta em x e y segundo o ângulo (cos, sin)
        this.body.setVelocity(Math.cos(this.heading) * this.speed, Math.sin(this.heading) * this.speed);

        // animação: luzes de travão quando trava
        const anim = this.isBraking ? 'bus-brake' : 'bus-drive';
        if (this.anims.currentAnim?.key !== anim) this.play(anim);

        // a piscar enquanto está invulnerável
        if (this.invulnerable > 0) {
            this.invulnerable -= dt;
            this.setAlpha(Math.floor(this.invulnerable * 10) % 2 ? 0.4 : 1);
        } else this.setAlpha(1);
    }

    /**
     * Chamado quando bate num passeio/edifício (incluindo as esquinas dos quarteirões).
     * Funciona como a borda do mapa: o autocarro não pára, desliza ao longo do lancil.
     *  - embate quase de frente (menos de ~18º da perpendicular): ressalta ou pára;
     *  - embate de raspão ou numa esquina: perde pouca velocidade e roda para o lado livre,
     *    ficando alinhado com o lancil — assim as curvas apertadas fazem-se sem parar.
     */
    bounce() {
        const b = this.body;
        const hitX = b.blocked.left || b.blocked.right || b.touching.left || b.touching.right;
        const hitY = b.blocked.up || b.blocked.down || b.touching.up || b.touching.down;
        const sign = this.speed < 0 ? -1 : 1;                       // em marcha-atrás o movimento é ao contrário
        const mx = Math.cos(this.heading) * sign, my = Math.sin(this.heading) * sign;

        // parede vertical (bateu à esquerda/direita) ou horizontal (bateu em cima/em baixo)
        let into, tangent;
        if (hitX && !hitY) { into = Math.abs(mx); tangent = my >= 0 ? Math.PI / 2 : -Math.PI / 2; }
        else if (hitY && !hitX) { into = Math.abs(my); tangent = mx >= 0 ? 0 : Math.PI; }
        else { into = 1; tangent = null; }                           // encaixado num canto: é de frente

        if (into > 0.95) {
            this.speed *= Math.abs(this.speed) > 60 ? -0.3 : 0;
            return;
        }
        // desliza: roda um pouco para a direção do lancil (tangente) e mantém quase toda a velocidade
        const target = sign > 0 ? tangent : tangent + Math.PI;
        this.heading = Phaser.Math.Angle.RotateTo(this.heading, target, 0.09);
        this.setRotation(this.heading);
        this.speed *= 0.985;
    }

    /** Vetor unitário da direção atual. */
    get dir() {
        return { x: Math.cos(this.heading), y: Math.sin(this.heading) };
    }
}