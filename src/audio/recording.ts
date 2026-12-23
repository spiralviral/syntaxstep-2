import type { MasterAudioGraph } from './graph';

export class AudioRecordingController {
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private onComplete?: (url: string, mimeType: string) => void;

  public setOnComplete(callback?: (url: string, mimeType: string) => void): void {
    this.onComplete = callback;
  }

  public toggle(ctx: AudioContext, graph: MasterAudioGraph | null): boolean {
    if (this.mediaRecorder?.state === 'recording') {
      this.mediaRecorder.stop();
      return false;
    }
    if (!graph?.recordDest || typeof MediaRecorder === 'undefined') return false;
    void ctx.resume();
    this.recordedChunks = [];
    const preferredTypes = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/ogg;codecs=opus',
      'audio/mp4',
    ];
    const mimeType = preferredTypes.find((type) => MediaRecorder.isTypeSupported(type)) || '';
    try {
      const recorder = mimeType
        ? new MediaRecorder(graph.recordDest.stream, { mimeType })
        : new MediaRecorder(graph.recordDest.stream);
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) this.recordedChunks.push(event.data);
      };
      recorder.onstop = () => {
        const finalType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(this.recordedChunks, { type: finalType });
        this.onComplete?.(URL.createObjectURL(blob), finalType);
      };
      recorder.start();
      this.mediaRecorder = recorder;
      return true;
    } catch {
      return false;
    }
  }
}
