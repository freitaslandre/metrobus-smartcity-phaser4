/**
 * Sfx.js — Pequeno gestor de áudio: respeita as definições de música/efeitos
 * guardadas e evita repetir o mesmo som muitas vezes no mesmo instante.
 */
import Storage from './Storage.js';

export default class Sfx {
    constructor(scene) {
        this.scene = scene;
        this.settings = Storage.getSettings();
        this.lastPlayed = {};
    }

    /** Toca um efeito sonoro (com intervalo mínimo entre repetições). */
    play(key, opts = {}) {
        if (!this.settings.sfx) return;
        const now = this.scene.time.now;
        const gap = opts.gap ?? 60;
        if (this.lastPlayed[key] && now - this.lastPlayed[key] < gap) return;
        this.lastPlayed[key] = now;
        this.scene.sound.play(key, { volume: (opts.volume ?? 1) * this.settings.sfxVolume, rate: opts.rate ?? 1 });
    }

    /** Inicia a música de fundo (uma única instância partilhada por todas as cenas). */
    static startMusic(scene) {
        const s = Storage.getSettings();
        let music = scene.sound.get('music');
        if (!music) music = scene.sound.add('music', { loop: true });
        music.setVolume(s.musicVolume * 0.6);
        if (s.music && !music.isPlaying) music.play();
        if (!s.music && music.isPlaying) music.stop();
        return music;
    }
}
