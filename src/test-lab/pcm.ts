/** Sends the microphone as 16-bit samples, about ten pieces a second at 16 kHz. */
export const PCM_WORKLET = `
registerProcessor('pcm', class extends AudioWorkletProcessor {
  constructor() { super(); this.buffer = []; }
  process(inputs) {
    const channel = inputs[0][0];
    if (channel) for (const v of channel) this.buffer.push(Math.max(-1, Math.min(1, v)) * 0x7fff);
    if (this.buffer.length >= 1600) this.port.postMessage(Int16Array.from(this.buffer.splice(0)));
    return true;
  }
});`;
