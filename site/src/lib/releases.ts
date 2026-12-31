/**
 * Harmony's releases, for the download page: read from GitHub when the site is built. The release
 * workflow doesn't build the site; publishing a release does (.github/workflows/site.yml).
 */
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { RELEASES_REPO } from '@shared/updates';

const REPO = `${RELEASES_REPO.owner}/${RELEASES_REPO.repo}`;

export type Platform = 'windows' | 'macArm' | 'macIntel' | 'deb' | 'appImage';

export interface Download {
  platform: Platform;
  name: string;
  url: string;
  size: number;
}

export interface Release {
  version: string;
  date: string;
  url: string;
  /** Markdown, written on GitHub when the version is published. */
  notes: string;
  downloads: Download[];
}

/** The installers, in the order the page lists them, by the names electron-builder gives them. */
const PLATFORMS: [Platform, RegExp][] = [
  ['windows', /-win-x64\.exe$/],
  ['macArm', /-mac-arm64\.dmg$/],
  ['macIntel', /-mac-x64\.dmg$/],
  ['deb', /-linux-amd64\.deb$/],
  ['appImage', /-linux-x86_64\.AppImage$/],
];

const releaseSchema = (value: unknown) => {
  const release = value as {
    tag_name?: unknown;
    draft?: unknown;
    prerelease?: unknown;
    published_at?: unknown;
    html_url?: unknown;
    body?: unknown;
    assets?: { name?: unknown; size?: unknown; browser_download_url?: unknown }[];
  };
  if (typeof release.tag_name !== 'string' || typeof release.html_url !== 'string') return null;
  if (release.draft === true || release.prerelease === true) return null;
  if (typeof release.published_at !== 'string') return null;
  return {
    tag: release.tag_name,
    date: release.published_at,
    url: release.html_url,
    notes: typeof release.body === 'string' ? release.body : '',
    assets: (Array.isArray(release.assets) ? release.assets : []).flatMap((asset) =>
      typeof asset.name === 'string' &&
      typeof asset.size === 'number' &&
      typeof asset.browser_download_url === 'string'
        ? [{ name: asset.name, size: asset.size, url: asset.browser_download_url }]
        : [],
    ),
  };
};

interface Source {
  /** A file with what the GitHub API returns, for tests and offline builds. */
  file?: string | undefined;
  fetch?: (url: string, init?: RequestInit) => Promise<Response>;
}

export async function readReleases(source: Source = {}): Promise<Release[]> {
  const read = async (url: string): Promise<string | null> => {
    if (source.file) return readFile(resolve(dirname(source.file), url), 'utf8').catch(() => null);
    const headers: Record<string, string> = { accept: 'application/vnd.github+json' };
    if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    const reply = await (source.fetch ?? fetch)(url, { headers }).catch(() => null);
    if (reply?.ok) return reply.text();
    // With a token it is the build that gets deployed: better no deploy than a Download page
    // without downloads.
    if (process.env.GITHUB_TOKEN)
      throw new Error(`GitHub gave no answer for ${url} (${reply?.status ?? 'no connection'})`);
    return null;
  };
  const text = source.file
    ? await readFile(source.file, 'utf8')
    : await read(`https://api.github.com/repos/${REPO}/releases?per_page=50`);
  if (text === null) {
    console.warn('[site] No releases from GitHub: the Download page will say none are out yet.');
    return [];
  }
  const releases = (JSON.parse(text) as unknown[]).flatMap((value) => releaseSchema(value) ?? []);
  releases.sort((a, b) => b.date.localeCompare(a.date));
  return releases.map((release): Release => {
      const downloads = PLATFORMS.flatMap(([platform, pattern]) => {
        const asset = release.assets.find((candidate) => pattern.test(candidate.name));
        return asset ? [{ platform, ...asset }] : [];
      });
      return {
        version: release.tag.replace(/^v/, ''),
        date: release.date,
        url: release.url,
        notes: release.notes,
        downloads,
      };
    });
}

/** The site goes online with the first download, never before (Carlos, 2026-12-30). */
export function requireDownload(found: Release[]): Release[] {
  if (!found[0]?.downloads.length) {
    throw new Error('The newest release has no downloads yet, so the site stays offline');
  }
  return found;
}

/**
 * Read once per build. `SITE_RELEASES_FILE` stands in for GitHub in tests, and the Site workflow
 * sets `SITE_REQUIRE_DOWNLOAD` for the build it deploys.
 */
let cached: Promise<Release[]> | undefined;
export const releases = () =>
  (cached ??= readReleases({ file: process.env.SITE_RELEASES_FILE || undefined }).then((found) =>
    process.env.SITE_REQUIRE_DOWNLOAD ? requireDownload(found) : found,
  ));
