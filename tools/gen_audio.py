"""
Gerador de efeitos sonoros e música (sintetizados) para o MetroBus: Smart City.
Todos os sons são originais, gerados por este script (síntese simples com numpy).
Uso:  python3 tools/gen_audio.py   -> escreve os .wav em assets/audio/
"""
import os
import wave
import numpy as np

SR = 22050
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'audio')
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(42)


def t(dur):
    return np.linspace(0, dur, int(SR * dur), endpoint=False)


def env(n, a=0.01, r=0.1):
    """Envelope simples attack/release (em segundos)."""
    e = np.ones(n)
    na, nr = int(SR * a), int(SR * r)
    if na > 0:
        e[:na] = np.linspace(0, 1, na)
    if nr > 0:
        e[-nr:] *= np.linspace(1, 0, nr)
    return e


def square(f, x, duty=0.5):
    return np.where((x * f) % 1.0 < duty, 1.0, -1.0)


def tri(f, x):
    return 2 * np.abs(2 * ((x * f) % 1.0) - 1) - 1


def save(name, sig, vol=0.6):
    sig = np.clip(sig / (np.max(np.abs(sig)) + 1e-9) * vol, -1, 1)
    data = (sig * 32767).astype(np.int16)
    with wave.open(os.path.join(OUT, name + '.wav'), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(data.tobytes())


def tone_seq(notes, dur, wave_fn=square, rel=0.05):
    parts = []
    for f in notes:
        x = t(dur)
        s = wave_fn(f, x) if f > 0 else np.zeros_like(x)
        parts.append(s * env(len(x), 0.005, rel))
    return np.concatenate(parts)


# --- clique de botão
x = t(0.06)
save('click', square(880, x) * env(len(x), 0.002, 0.04), 0.4)

# --- buzina (duas frequências desafinadas)
x = t(0.45)
save('horn', (square(311, x, 0.4) + square(392, x, 0.4)) * env(len(x), 0.01, 0.08), 0.45)

# --- passageiro entra/sai (ding)
x = t(0.35)
save('ding', (np.sin(2 * np.pi * 1318 * x) + 0.5 * np.sin(2 * np.pi * 1760 * x)) * np.exp(-x * 9), 0.5)

# --- bónus / moeda
save('bonus', tone_seq([988, 1319, 1568, 2093], 0.07), 0.4)

# --- colisão (ruído + grave)
x = t(0.5)
noise = rng.uniform(-1, 1, len(x))
save('crash', (noise * np.exp(-x * 7) + 0.8 * np.sin(2 * np.pi * 70 * x) * np.exp(-x * 5)), 0.7)

# --- toque leve (pancada pequena)
x = t(0.18)
save('bump', (rng.uniform(-1, 1, len(x)) * 0.5 + np.sin(2 * np.pi * 110 * x)) * np.exp(-x * 20), 0.5)

# --- infração (apito)
x = t(0.6)
f = 2400 + 200 * np.sin(2 * np.pi * 18 * x)
save('whistle', np.sin(2 * np.pi * np.cumsum(f) / SR) * env(len(x), 0.01, 0.1), 0.35)

# --- carregamento (zumbido elétrico curto, usado em loop)
x = t(0.5)
save('charge', (tri(220, x) * 0.5 + square(440, x, 0.2) * 0.15) * (0.7 + 0.3 * np.sin(2 * np.pi * 8 * x)), 0.25)

# --- pedido on-demand (notificação)
save('request', tone_seq([1047, 0, 1568], 0.08, tri), 0.45)

# --- nível concluído (jingle)
save('levelup', tone_seq([523, 659, 784, 1047, 784, 1047], 0.11), 0.4)

# --- game over (descendente)
save('gameover', tone_seq([523, 466, 415, 349, 262], 0.18, tri, 0.08), 0.5)

# --- V2I (prioridade concedida)
save('v2i', tone_seq([1568, 2093], 0.06, tri), 0.3)

# --- música de fundo em loop (chiptune 8 compassos, 120 bpm)
bpm = 120
beat = 60 / bpm
mel = [659, 0, 784, 659, 587, 523, 587, 0, 523, 0, 659, 523, 440, 392, 440, 0,
       659, 0, 784, 880, 784, 659, 587, 0, 523, 587, 659, 587, 523, 494, 523, 0]
bass_roots = [131, 131, 110, 110, 147, 147, 98, 98]
n8 = beat / 2
melody = tone_seq(mel, n8, lambda f, x: square(f, x, 0.25), 0.03) * 0.35
bass = []
for root in bass_roots:
    bass.append(tone_seq([root, root * 2, root, root * 2], n8, tri, 0.02))
bass = np.concatenate(bass) * 0.5
L = min(len(melody), len(bass))
hats = np.zeros(L)
step = int(SR * n8)
for i in range(0, L, step):
    k = min(int(SR * 0.03), L - i)
    hats[i:i + k] += rng.uniform(-1, 1, k) * np.linspace(1, 0, k) * 0.12
save('music', melody[:L] + bass[:L] + hats, 0.5)
print('ok ->', os.path.abspath(OUT))
