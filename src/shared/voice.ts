import { z } from 'zod';
import { TAUGHT_LANGUAGES } from './languages';

/** Rate the microphone sends, and what listening takes. */
export const HEARING_RATE = 16_000;
/** Harmony's five feminine voices. All are in the same download; 0 is the one Carlos chose. */
export const SPEAKERS = [0, 1, 2, 3, 4] as const;
/** The pace for learners who want more time. */
export const SLOW_PACE = 0.8;

export interface VoiceFile {
  path: string;
  /** Checked after the download. A file that doesn't match is deleted and never used. */
  sha256: string;
  bytes: number;
  url: string;
}
export const VOICE_MODEL_IDS = ['tts-supertonic-3', 'stt-whisper-small', 'vad-silero'] as const;
export type VoiceModelId = (typeof VOICE_MODEL_IDS)[number];

type Entry = [path: string, sha256: string, bytes: number];
/** Files at one commit of a Hugging Face repository, so they can't change. */
const huggingFace = (repo: string, commit: string, entries: Entry[]): VoiceFile[] =>
  entries.map(([path, sha256, bytes]) => ({
    ...{ path, sha256, bytes },
    url: `https://huggingface.co/${repo}/resolve/${commit}/${path}`,
  }));

/** The models that run on the learner's computer. */
export const VOICE_MODELS: Record<VoiceModelId, VoiceFile[]> = {
  /** Harmony's voice: Supertonic 3 by Supertone, OpenRAIL-M. */
  'tts-supertonic-3': huggingFace(
    'csukuangfj2/sherpa-onnx-supertonic-3-tts-int8-2026-05-11',
    'cca5a0e6c96e1d2c720986bf7e75fcc81dee3ae4',
    [
      [
        'duration_predictor.int8.onnx',
        'c3eb91414d5ff8a7a239b7fe9e34e7e2bf8a8140d8375ffb14718b1c639325db',
        3_700_147,
      ],
      [
        'text_encoder.int8.onnx',
        'c7befd5ea8c3119769e8a6c1486c4edc6a3bc8365c67621c881bbb774b9902ff',
        36_416_150,
      ],
      ['tts.json', '42078d3aef1cd43ab43021f3c54f47d2d75ceb4e75f627f118890128b06a0d09', 8_253],
      [
        'unicode_indexer.bin',
        '8402ca48e5189a8950138580b0fff64db6f072f24ac07cd54ba8b2fbb9883b30',
        262_144,
      ],
      [
        'vector_estimator.int8.onnx',
        '20cd86fa5c6effedfda0e7cffe5b0569ca401c440a0c3a1d72bf39286c0db3fd',
        78_400_833,
      ],
      [
        'vocoder.int8.onnx',
        'e923d60f53f95eb1ce235f1dc33ec56d9c057823c96fa6f8acf98f32b0da6152',
        25_991_073,
      ],
      ['voice.bin', '67d5209b0ee8ce6c74105ffbe12fe6a7628aea3b4ba2fcb308a4a67938a93ce8', 517_168],
    ],
  ),
  /** Hears all 31 languages, and tells which one it heard: Whisper small by OpenAI, MIT. */
  'stt-whisper-small': huggingFace(
    'csukuangfj/sherpa-onnx-whisper-small',
    '8f3c18b358db4d1f2fc1eae49d75cd20989e4309',
    [
      [
        'small-encoder.int8.onnx',
        '4cbe7b22fa9026b843b60a68640c747de05bafb1a11b57edc0e66c232d9f33a9',
        112_442_483,
      ],
      [
        'small-decoder.int8.onnx',
        'acad50b5c782696e91b55914cc5ab4f756f1532f76e22aa6fc615f39fb69a8ee',
        262_226_114,
      ],
      [
        'small-tokens.txt',
        'b34b360dbb493e781e479794586d661700670d65564001f23024971d1f2fa126',
        816_730,
      ],
    ],
  ),
  /** Notices when someone speaks: Silero VAD, MIT. */
  'vad-silero': [
    {
      path: 'silero_vad.onnx',
      sha256: '9e2449e1087496d8d4caba907f23e0bd3f78d91fa552479bb9c23ac09cbb1fd6',
      bytes: 643_854,
      url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/silero_vad.onnx',
    },
  ],
};

/** What a person downloads: her voice, or her hearing. */
export const VOICE_PARTS = ['speaking', 'hearing'] as const;
export type VoicePart = (typeof VOICE_PARTS)[number];
export const PART_MODELS: Record<VoicePart, VoiceModelId[]> = {
  speaking: ['tts-supertonic-3'],
  hearing: ['vad-silero', 'stt-whisper-small'],
};

const partStatusSchema = z.object({
  state: z.enum(['missing', 'downloading', 'ready']),
  bytes: z.number(),
  received: z.number(),
  /** Why the last download ended early. What came is kept, except a damaged file. */
  problem: z.enum(['failed', 'damaged', 'no_space']).nullable(),
});
export type PartStatus = z.infer<typeof partStatusSchema>;
export const voiceStatusSchema = z.object({
  speaking: partStatusSchema,
  hearing: partStatusSchema,
});
export type VoiceStatus = z.infer<typeof voiceStatusSchema>;

const samplesSchema = z.instanceof(Float32Array);
const languageSchema = z.enum(TAUGHT_LANGUAGES);

export const speakInputSchema = z.object({
  text: z.string().min(1).max(1_000),
  lang: languageSchema,
  speaker: z.number().int().min(0).max(4),
  slow: z.boolean(),
});
export type SpeakInput = z.infer<typeof speakInputSchema>;
/** Null when she can't speak now. The text is on the screen anyway. */
export const soundSchema = z
  .object({ samples: samplesSchema, sampleRate: z.number().positive() })
  .nullable();
export type Sound = z.infer<typeof soundSchema>;

/** Where the models are. Main knows, and the worker only reads there. */
const folderSchema = z.string().min(1);
export const workerSpeakSchema = speakInputSchema.extend({ folder: folderSchema });
export const workerListenSchema = z.object({
  folder: folderSchema,
  /** The known one, then the one being learned. */
  languages: z.tuple([languageSchema, languageSchema]),
});

/** At most a second at a time. The microphone sends 100 ms. */
export const framesSchema = samplesSchema.refine(({ length }) => length <= HEARING_RATE);

export const listenResultSchema = z.enum(['ok', 'missing', 'denied', 'failed']);
export type ListenResult = z.infer<typeof listenResultSchema>;

export const voiceEvents = {
  /** Someone started or stopped speaking. */
  'voice:activity': z.object({ speaking: z.boolean() }),
  /** What was said. Empty when it was noise or couldn't be understood. */
  'voice:heard': z.object({ text: z.string().max(2_000) }),
};
