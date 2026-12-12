import { ALL_FORMATS, AudioBufferSink, BlobSource, Input } from "mediabunny";
import { PEAKS_PER_SECOND } from "@/constants/limits";

/**
 * The waveform of a video's sound (the loudest point of each 1/20 s, 0 to 255), the same shape as the one made for
 * audio files. Video files are stored without one, so it is made when a tool needs it (Cut silences, captions).
 * The sound is read in pieces, so a long video does not have to fit in memory. Returns an empty array when the
 * file has no sound this browser can read.
 */
export async function fileLevels(blob: Blob): Promise<Uint8Array> {
  const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track || !(await track.canDecode())) return new Uint8Array(0);
    const bins: number[] = [];
    const sink = new AudioBufferSink(track);
    for await (const { buffer, timestamp } of sink.buffers()) {
      const rate = buffer.sampleRate;
      const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) =>
        buffer.getChannelData(c),
      );
      const per = rate / PEAKS_PER_SECOND;
      for (let i = 0; i < buffer.length; i++) {
        const bin = Math.floor(timestamp * PEAKS_PER_SECOND + i / per);
        let m = 0;
        for (const data of channels) {
          const v = data[i] < 0 ? -data[i] : data[i];
          if (v > m) m = v;
        }
        const level = Math.min(255, Math.round(m * 255));
        if ((bins[bin] ?? 0) < level) bins[bin] = level;
      }
    }
    return Uint8Array.from(bins, (v) => v ?? 0);
  } finally {
    input.dispose?.();
  }
}
