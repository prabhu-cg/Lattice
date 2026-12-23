/** Makes a token and the hash that goes in the configuration. The token is shown once. */
import { createHash, randomBytes } from 'node:crypto';

const token = `lat_${randomBytes(32).toString('base64url')}`;
console.log(`Token (give to the client, it is not stored): ${token}`);
console.log(`Hash (put in the configuration):           sha256:${createHash('sha256').update(token).digest('hex')}`);
