/**
 * Generates a lightweight, valid PCM WAV audio blob with subtle speech-cadence tones
 * so demo transcripts and mock testing have a real playable audio track that syncs
 * cleanly with timestamps, scrubbing, playback speed, and -5s/+5s seek controls.
 */
export function createDemoWavBlob(durationSec: number, seed = 1): Blob {
  const sampleRate = 8000; // Small file size (~16 KB/sec) while 100% browser-playable
  const numSamples = Math.max(sampleRate, Math.floor(durationSec * sampleRate));
  const dataSize = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true);  // PCM format
  view.setUint16(22, 1, true);  // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true);  // block align
  view.setUint16(34, 16, true); // bits per sample
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  // Subtle ambient acoustic pulse so user hears feedback when scrubbing/playing demo
  const baseFreq = seed % 2 === 0 ? 196 : 220;
  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const phrasePos = t % 4.0;
    const env =
      phrasePos < 0.08
        ? phrasePos / 0.08
        : phrasePos < 0.35
          ? Math.exp(-(phrasePos - 0.08) * 6)
          : 0.015;
    const harmonic =
      Math.sin(2 * Math.PI * baseFreq * t) * 0.55 +
      Math.sin(2 * Math.PI * (baseFreq * 1.5) * t) * 0.25;
    const sample = Math.max(-1, Math.min(1, harmonic * env * 0.14));
    view.setInt16(offset, Math.round(sample * 32767), true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

function writeAscii(view: DataView, offset: number, str: string) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

export function encodeFloat32ToWavBlob(samples: Float32Array, sampleRate = 16000): Blob {
  const dataSize = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff), true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}
