/** The configured cloud, if any. Its code loads only when someone opens a cloud screen. */
import type { CloudClient } from '../modules/cloud/index.ts';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const cloudEnabled = Boolean(url && key);

let client: Promise<CloudClient> | undefined;
export const cloud = () =>
  (client ??= (async () => {
    const [{ cloudClient, cloudConfig }, { createClient }] = await Promise.all([import('../modules/cloud/index.ts'), import('@supabase/supabase-js')]);
    const config = cloudConfig(url, key);
    if (!config) throw new Error('The cloud key is a secret key. Use the publishable (anon) key.');
    return cloudClient(createClient(config.url, config.anonKey));
  })());
