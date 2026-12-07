/**
 * Storage.js — Gravação local (localStorage) de recordes e definições.
 * Todas as leituras são protegidas com try/catch (o localStorage pode estar bloqueado).
 */
import { STORAGE_KEYS } from '../config.js';

const DEFAULT_SETTINGS = { music: true, sfx: true, musicVolume: 0.5, sfxVolume: 0.8, showSensors: false, startLevel: 0, unlocked: 1 };

export default class Storage {
    static read(key, fallback) {
        try {
            const raw = window.localStorage.getItem(key);
            return raw ? JSON.parse(raw) : fallback;
        } catch (e) {
            return fallback;
        }
    }

    static write(key, value) {
        try {
            window.localStorage.setItem(key, JSON.stringify(value));
        } catch (e) { /* sem armazenamento disponível: ignora */ }
    }

    static getSettings() {
        return Object.assign({}, DEFAULT_SETTINGS, Storage.read(STORAGE_KEYS.settings, {}));
    }

    static saveSettings(settings) {
        Storage.write(STORAGE_KEYS.settings, settings);
    }

    /** Desbloqueia os níveis até "count" (1 = só o nível 1). Nunca volta a bloquear níveis já abertos. */
    static unlockLevels(count) {
        const settings = Storage.getSettings();
        if (count > settings.unlocked) {
            settings.unlocked = count;
            Storage.saveSettings(settings);
        }
    }

    /** Devolve a lista de recordes (ordenada, máx. 5). */
    static getHighscores() {
        return Storage.read(STORAGE_KEYS.highscores, []);
    }

    static getBest() {
        const list = Storage.getHighscores();
        return list.length ? list[0].score : 0;
    }

    /** Adiciona um resultado e devolve true se for novo recorde. */
    static addScore(score, level) {
        const list = Storage.getHighscores();
        const isRecord = list.length === 0 || score > list[0].score;
        list.push({ score, level, date: new Date().toISOString().slice(0, 10) });
        list.sort((a, b) => b.score - a.score);
        Storage.write(STORAGE_KEYS.highscores, list.slice(0, 5));
        return isRecord && score > 0;
    }
}
