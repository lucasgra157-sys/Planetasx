export interface RecordedVideoResult {
  blob: Blob;
  url: string;
  mimeType: string;
  extension: string;
  durationMs: number;
}

function getBestMimeType(): { mimeType: string; extension: string } {
  const candidates = [
    { mimeType: 'video/webm;codecs=vp9,opus', extension: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', extension: 'webm' },
    { mimeType: 'video/webm', extension: 'webm' },
    { mimeType: 'video/mp4', extension: 'mp4' },
  ];
  for (const c of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c.mimeType)) {
      return c;
    }
  }
  return { mimeType: 'video/webm', extension: 'webm' };
}

export class CanvasVideoRecorder {
  private recorder: MediaRecorder | null = null;
  private chunks: BlobPart[] = [];
  private startTime = 0;
  private activeMime = getBestMimeType();
  private combinedStream: MediaStream | null = null;

  public start(canvas: HTMLCanvasElement, audioStream: MediaStream | null, fps = 30) {
    this.chunks = [];
    this.activeMime = getBestMimeType();

    const canvasStream = canvas.captureStream(fps);
    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
    if (audioStream) {
      for (const t of audioStream.getAudioTracks()) {
        tracks.push(t);
      }
    }
    this.combinedStream = new MediaStream(tracks);

    try {
      this.recorder = new MediaRecorder(this.combinedStream, {
        mimeType: this.activeMime.mimeType,
        videoBitsPerSecond: 6_000_000,
      });
    } catch {
      this.recorder = new MediaRecorder(this.combinedStream);
    }

    this.recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        this.chunks.push(e.data);
      }
    };

    this.startTime = performance.now();
    this.recorder.start(1000);
  }

  public stop(): Promise<RecordedVideoResult> {
    return new Promise((resolve, reject) => {
      if (!this.recorder) {
        reject(new Error('Gravação não iniciada'));
        return;
      }
      const rec = this.recorder;
      const elapsed = performance.now() - this.startTime;

      rec.onstop = () => {
        const blob = new Blob(this.chunks, { type: this.activeMime.mimeType });
        const url = URL.createObjectURL(blob);
        this.recorder = null;
        resolve({
          blob,
          url,
          mimeType: this.activeMime.mimeType,
          extension: this.activeMime.extension,
          durationMs: elapsed,
        });
      };

      rec.onerror = () => {
        reject(new Error('Erro ao finalizar gravação de vídeo'));
      };

      if (rec.state !== 'inactive') {
        rec.stop();
      }
    });
  }
}
