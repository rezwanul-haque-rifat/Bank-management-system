import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Load the web app's `.env` file explicitly.
 *
 * `dotenv.config()` alone resolves `.env` relative to the process working
 * directory. The server is normally started from `web/`, but it can also be
 * launched from the repository root or from a service manager, in which case
 * `SMTP_USER` / `SMTP_APP_PASSWORD` would appear to be missing. Resolving the
 * file relative to this module keeps OTP delivery configured everywhere.
 *
 * Existing environment variables (for example from the hosting provider) win:
 * dotenv never overwrites values that are already set.
 */
const envPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../.env');

dotenv.config({ path: envPath });
