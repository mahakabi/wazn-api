import { randomUUID } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join, normalize, sep } from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import {
  MEDIA_DIR,
  MEDIA_URL_PREFIX,
  UPLOADS_SUBDIR,
} from '../../../common/infrastructure/media/media-paths';
import { MEDIA_EXTENSIONS, type MediaType } from '../domain/media-file';
import { type MediaStorage } from '../domain/ports/media-storage';

/** Development storage: files on the API's disk, served at /media/uploads/<gymId>/… */
@Injectable()
export class LocalMediaStorage implements MediaStorage {
  private readonly logger = new Logger(LocalMediaStorage.name);
  private readonly uploadsDir = join(MEDIA_DIR, UPLOADS_SUBDIR);

  async save(gymId: string, bytes: Uint8Array, type: MediaType): Promise<string> {
    // Gym ids are cuids/seed ids; keep only safe characters for the folder name.
    const folder = gymId.replace(/[^a-zA-Z0-9_-]/g, '');
    const name = `${randomUUID()}.${MEDIA_EXTENSIONS[type]}`;
    await mkdir(join(this.uploadsDir, folder), { recursive: true });
    await writeFile(join(this.uploadsDir, folder, name), bytes);
    return `${MEDIA_URL_PREFIX}${UPLOADS_SUBDIR}/${folder}/${name}`;
  }

  async remove(url: string): Promise<void> {
    const prefix = `${MEDIA_URL_PREFIX}${UPLOADS_SUBDIR}/`;
    if (!url.startsWith(prefix)) return;
    const path = normalize(join(this.uploadsDir, url.slice(prefix.length)));
    // Never follow a crafted URL outside the uploads folder.
    if (!path.startsWith(this.uploadsDir + sep)) return;
    try {
      await rm(path, { force: true });
    } catch (error) {
      this.logger.warn(`Could not remove ${url}: ${String(error)}`);
    }
  }
}
