/** Only what the tests look at. */
interface Config {
  extraMetadata: Record<string, unknown>;
  publish: Record<string, unknown>[];
  mac: { identity: string | undefined; notarize: boolean } & Record<string, unknown>;
  win: Record<string, unknown>;
}
export function builderConfig(env?: Record<string, string | undefined>): Config;
declare const config: Config;
export default config;
