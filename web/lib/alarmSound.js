/**
 * The new-order alarm, synthesised once as a WAV and served from a blob URL.
 *
 * A looping <audio> element rather than Web Audio on a timer: browsers throttle
 * timers in background tabs (to once a minute after a while), but a playing
 * audio element keeps going, and the admin's tab is often in the background.
 *
 * One cycle is a rising two-tone chime followed by a short pause, so looped it
 * rings roughly every 1.6 seconds.
 */
const RATE = 22050;
const CYCLE_SECONDS = 1.6;

let cachedUrl = null;

function synthesise() {
    const samples = new Int16Array(Math.round(RATE * CYCLE_SECONDS));

    const tone = (start, duration, freq) => {
        const from = Math.round(start * RATE);
        const count = Math.round(duration * RATE);
        for (let i = 0; i < count && from + i < samples.length; i++) {
            const t = i / RATE;
            const attack = Math.min(1, i / (0.01 * RATE)); // no click at the start
            const decay = Math.exp(-4 * t);
            // A touch of the octave makes it cut through kitchen noise.
            const wave = Math.sin(2 * Math.PI * freq * t) + 0.35 * Math.sin(4 * Math.PI * freq * t);
            samples[from + i] = Math.round((wave / 1.35) * attack * decay * 0.9 * 32767);
        }
    };
    tone(0, 0.32, 988); // B5
    tone(0.36, 0.55, 1319); // E6

    const header = new ArrayBuffer(44);
    const view = new DataView(header);
    const text = (offset, s) => [...s].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
    text(0, 'RIFF');
    view.setUint32(4, 36 + samples.byteLength, true);
    text(8, 'WAVE');
    text(12, 'fmt ');
    view.setUint32(16, 16, true); // PCM chunk size
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 1, true); // mono
    view.setUint32(24, RATE, true);
    view.setUint32(28, RATE * 2, true); // byte rate
    view.setUint16(32, 2, true); // block align
    view.setUint16(34, 16, true); // bits per sample
    text(36, 'data');
    view.setUint32(40, samples.byteLength, true);

    return new Blob([header, samples.buffer], { type: 'audio/wav' });
}

/** Blob URL of one alarm cycle. Browser-only. */
export function alarmSoundUrl() {
    if (!cachedUrl) cachedUrl = URL.createObjectURL(synthesise());
    return cachedUrl;
}
