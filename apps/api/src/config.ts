import { config as loadEnv } from 'dotenv';

// Load apps/api/.env (works from src/ regardless of cwd).
loadEnv({ path: new URL('../.env', import.meta.url) });

export const SUNSETHUE_API_KEY: string | undefined =
  process.env.SUNSETHUE_API_KEY || undefined;
