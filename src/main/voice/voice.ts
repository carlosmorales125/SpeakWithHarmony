import type { TaughtLanguage } from '@shared/languages';
import type { Settings } from '@shared/settings';
import type { ListenResult, Sound, SpeakInput, VoicePart } from '@shared/voice';
import { greeting } from '../services/greetings';
import type { VoiceDownloads } from './downloads';

type Languages = [TaughtLanguage, TaughtLanguage];

interface Options {
  folder: string;
  downloads: Pick<VoiceDownloads, 'isReady' | 'remove'>;
  settings: () => Settings;
  /** Whether the system lets Harmony use the microphone. macOS asks the person here. */
  microphoneAllowed: () => Promise<boolean>;
  worker: {
    speak: (input: SpeakInput & { folder: string }) => Promise<Sound>;
    listen: (input: { folder: string; languages: Languages }) => Promise<void>;
    stopListening: () => Promise<void>;
    /** Closes the model files, which Windows can't delete while they are open. */
    unload: (part: VoicePart) => Promise<void>;
  };
}

/** Harmony's voice and hearing, with the person's settings. The worker does the work. */
export class Voice {
  constructor(private readonly options: Options) {}

  /** The sound of a line. Null when she is muted or can't speak: the text still shows. */
  async speak(line: Pick<SpeakInput, 'text' | 'lang'>): Promise<Sound> {
    if (!this.options.settings().voice_on) return null;
    return this.sound({ ...line, speaker: this.options.settings().speaker });
  }

  /** One of her voices saying hello in the language being learned. */
  async hello(speaker: number): Promise<Sound> {
    const { known, learning } = this.languages() ?? {};
    if (!known || !learning) return null;
    const { text, lang } = greeting({ known, learning })[0]!;
    return this.sound({ text, lang, speaker });
  }

  async listen(): Promise<ListenResult> {
    const { downloads, folder, worker, microphoneAllowed } = this.options;
    const pair = this.languages();
    if (!pair) return 'failed';
    if (!downloads.isReady('hearing')) return 'missing';
    if (!(await microphoneAllowed())) return 'denied';
    try {
      await worker.listen({ folder, languages: [pair.known, pair.learning] });
      return 'ok';
    } catch {
      return 'failed';
    }
  }

  async stopListening(): Promise<void> {
    // A worker that is gone isn't listening either.
    await this.options.worker.stopListening().catch(() => {});
  }

  async remove(part: VoicePart): Promise<void> {
    await this.options.worker.unload(part).catch(() => {});
    await this.options.downloads.remove(part);
  }

  private async sound(line: Omit<SpeakInput, 'slow'>): Promise<Sound> {
    const { downloads, folder, settings, worker } = this.options;
    if (!downloads.isReady('speaking')) return null;
    try {
      return await worker.speak({ ...line, slow: settings().speak_slowly, folder });
    } catch {
      return null;
    }
  }

  private languages() {
    const { known_language: known, learning_language: learning } = this.options.settings();
    return known && learning ? { known, learning } : null;
  }
}
