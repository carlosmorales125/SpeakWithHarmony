export function microphoneTexts(): [folder: string, text: string][];
export function translateMicrophoneQuestion(context: {
  appOutDir: string;
  electronPlatformName: string;
  packager: { appInfo: { productFilename: string } };
}): void;
