import { join } from 'node:path';

/** Media (seed and uploads) is served by the API from here, at [MEDIA_URL_PREFIX]. */
export const MEDIA_DIR = join(process.cwd(), 'public', 'media');
export const MEDIA_URL_PREFIX = '/media/';
/** Gym uploads go under this subfolder, so seed media is never deleted. */
export const UPLOADS_SUBDIR = 'uploads';
