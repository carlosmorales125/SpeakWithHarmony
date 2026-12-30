export type System = 'darwin' | 'win32' | 'linux';
export function packageProblems(paths: string[], platform: System): string[];
export function checkPackage(context: {
  appOutDir: string;
  electronPlatformName: string;
  packager: { appInfo: { productFilename: string } };
}): void;
