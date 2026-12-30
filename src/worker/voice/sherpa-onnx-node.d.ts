// The parts of sherpa-onnx-node 1.13.8 Harmony uses; the package ships JavaScript only.
// Under Electron, every call that returns samples needs `enableExternalBuffer: false`.
declare module 'sherpa-onnx-node' {
  export class Vad {
    constructor(
      config: {
        sileroVad: {
          model: string;
          threshold: number;
          minSilenceDuration: number;
          minSpeechDuration: number;
          windowSize: number;
          maxSpeechDuration: number;
        };
        sampleRate: number;
        numThreads: number;
        provider: string;
        debug: number;
      },
      bufferSizeInSeconds: number,
    );
    acceptWaveform(samples: Float32Array): void;
    isEmpty(): boolean;
    isDetected(): boolean;
    pop(): void;
    clear(): void;
    front(enableExternalBuffer: boolean): { start: number; samples: Float32Array };
    reset(): void;
  }

  export interface OfflineRecognizerConfig {
    featConfig: { sampleRate: number; featureDim: number };
    modelConfig: {
      whisper: { encoder: string; decoder: string; language: string; task: 'transcribe' };
      tokens: string;
      numThreads: number;
      provider: string;
      debug: number;
    };
  }
  export class OfflineStream {
    acceptWaveform(wave: { samples: Float32Array; sampleRate: number }): void;
  }
  export class OfflineRecognizer {
    static createAsync(config: OfflineRecognizerConfig): Promise<OfflineRecognizer>;
    setConfig(config: OfflineRecognizerConfig): void;
    createStream(): OfflineStream;
    /** `lang` is what Whisper took it for. */
    decodeAsync(stream: OfflineStream): Promise<{ text: string; lang: string }>;
  }

  export class GenerationConfig {
    constructor(config: {
      sid: number;
      speed: number;
      numSteps: number;
      extra: Record<string, string>;
    });
  }
  export class OfflineTts {
    static createAsync(config: {
      model: {
        supertonic: Record<
          | 'durationPredictor'
          | 'textEncoder'
          | 'vectorEstimator'
          | 'vocoder'
          | 'ttsJson'
          | 'unicodeIndexer'
          | 'voiceStyle',
          string
        >;
        numThreads: number;
        provider: string;
        debug: number;
      };
      maxNumSentences: number;
    }): Promise<OfflineTts>;
    generateAsync(request: {
      text: string;
      enableExternalBuffer: boolean;
      generationConfig: GenerationConfig;
    }): Promise<{ samples: Float32Array<ArrayBuffer>; sampleRate: number }>;
  }
}
