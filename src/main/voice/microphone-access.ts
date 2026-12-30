import type { Session } from 'electron';
import { isAppUrl } from '../security';

interface Request {
  url: string;
  isMainFrame: boolean;
  permission: string;
  mediaTypes: readonly (string | undefined)[] | undefined;
}

/** The only permission Harmony ever gives: the microphone, to her own page. Never the camera. */
export const mayUse = (request: Request, devServerUrl?: string) =>
  request.permission === 'media' &&
  request.isMainFrame &&
  request.mediaTypes?.length === 1 &&
  request.mediaTypes[0] === 'audio' &&
  isAppUrl(request.url, devServerUrl);

export function allowOnlyMicrophone(
  session: Pick<Session, 'setPermissionRequestHandler' | 'setPermissionCheckHandler'>,
  devServerUrl?: string,
): void {
  session.setPermissionRequestHandler((_contents, permission, answer, details) =>
    answer(
      mayUse(
        {
          url: details.requestingUrl,
          isMainFrame: details.isMainFrame,
          permission,
          mediaTypes: 'mediaTypes' in details ? details.mediaTypes : undefined,
        },
        devServerUrl,
      ),
    ),
  );
  session.setPermissionCheckHandler((_contents, permission, origin, details) =>
    mayUse(
      {
        url: details.requestingUrl ?? origin,
        isMainFrame: details.isMainFrame,
        permission,
        mediaTypes: [details.mediaType],
      },
      devServerUrl,
    ),
  );
}

interface SystemMedia {
  getMediaAccessStatus(type: 'microphone'): string;
  askForMediaAccess(type: 'microphone'): Promise<boolean>;
}

/**
 * Whether the system lets Harmony use the microphone. macOS asks the person the first time. After
 * a no, only the system's own settings can change it. Linux has no such setting.
 */
export async function microphoneAllowed(
  system: SystemMedia,
  platform: NodeJS.Platform,
): Promise<boolean> {
  if (platform !== 'darwin' && platform !== 'win32') return true;
  const status = system.getMediaAccessStatus('microphone');
  if (status === 'not-determined' && platform === 'darwin') {
    return system.askForMediaAccess('microphone');
  }
  return status !== 'denied' && status !== 'restricted';
}
