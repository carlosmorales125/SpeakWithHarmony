// macOS asks for the microphone itself, with a text the app brings along in each language.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const LOCALES = 'src/renderer/src/locales';

/** The `InfoPlist.strings` file of each language, by the name of its folder. */
export function microphoneTexts() {
  const codes = readdirSync(LOCALES).filter((name) => /^[a-z]{2}\.json$/.test(name));
  return codes.map((name) => {
    const { system } = JSON.parse(readFileSync(join(LOCALES, name), 'utf8'));
    const text = system.microphone.replace(/["\\]/g, '\\$&');
    return [`${name.slice(0, 2)}.lproj`, `NSMicrophoneUsageDescription = "${text}";\n`];
  });
}

export function translateMicrophoneQuestion({ appOutDir, electronPlatformName, packager }) {
  if (electronPlatformName !== 'darwin') return;
  const name = `${packager.appInfo.productFilename}.app`;
  const resources = join(appOutDir, name, 'Contents', 'Resources');
  for (const [folder, text] of microphoneTexts()) {
    // Electron has folders of its own for some variants, such as pt_BR.lproj.
    const variants = readdirSync(resources).filter((one) =>
      new RegExp(`^${folder.slice(0, 2)}[_-].*\\.lproj$`).test(one),
    );
    for (const one of [folder, ...variants]) {
      mkdirSync(join(resources, one), { recursive: true });
      writeFileSync(join(resources, one, 'InfoPlist.strings'), text);
    }
  }
}
