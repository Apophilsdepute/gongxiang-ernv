// AUTH-VI-3D-FIX-1: the source-tree asset policy of the VI-1 test (`tests/unit/vi1-assets.test.ts`), with the one
// exception that AUTH-VI-3A authorized: exactly the 18 approved mascot runtime images (each only while its bytes
// match the verified SHA-256), the two mascot runtime source files and their two parent directories. Every other
// prohibition is the original VI-1 predicate, unchanged.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Relative paths are compared with forward slashes on every platform (readdirSync gives `\` on Windows). */
export const normalize = (path: string) => path.replace(/\\/g, '/');

/** The original VI-1 predicate, verbatim (accepted at VI-1; it predates VI-3A). */
export function originallyForbidden(f: string): boolean {
  return (
    /\.(psd|webp|zip|gif|mp4|webm|lottie)$/i.test(f) ||
    /mascot|lockup|wordmark|brand[-_ ]?lab|studio|app-icon-approved/i.test(f) ||
    (/\.html$/i.test(f) && f.replace(/\\/g, '/') !== 'client/index.html')
  );
}

/** The 18 approved artist originals (VI-3A), by exact path under src/, with their verified SHA-256. */
export const APPROVED_MASCOT_IMAGES: Readonly<Record<string, string>> = {
  'client/assets/mascot/tortue_bandeau.webp': '41f06fc46098b183864cd192f394c8cb494b7cca97ce17c0afcd0bb273ddbccb',
  'client/assets/mascot/tortue_bd.webp': '12eb1579da7dcf96a478ee47035c2bc7777002ad0cd76f2b6c8fd9097b4a82eb',
  'client/assets/mascot/tortue_bg.webp': 'e18a6698f2897f9d392d7b99a90858c8a153fafaf3c0303513e93b84a8c55a3f',
  'client/assets/mascot/tortue_full_body.webp': 'df57dca60039573bcef8fca3189a841458b863477d2ea7868fc5120ec972be1d',
  'client/assets/mascot/tortue_fullbod2.webp': '3e50d679bd209b4a6a00ffbef3516c40b5e32af107c917a02b6be521e384fcd9',
  'client/assets/mascot/tortue_pd.webp': '5ac5517ffc809115b64e332d8305e0274153515623dc8bfba5b60b28ff842872',
  'client/assets/mascot/tortue_pg.webp': '0673387c2a5657e4bc7a63d7f20c3f9c4197e3daf934f7950638674b8e37c85f',
  'client/assets/mascot/tortue_qcasquette.webp': 'cbeb94b13b4ed7fda8be6b48d1308a23bf0414d3e2624d38cc7fc36e80436e15',
  'client/assets/mascot/tortue_queue.webp': '9e4de13e20deb830c53d424e504cb8e609204936f1b8cb83750905d8bbbf8879',
  'client/assets/mascot/tortue_sac.webp': '01ee1ba89a03471061c994a8e60f724d0639c0a9bb3c9275c55d7f5513cc4d55',
  'client/assets/mascot/tortue_shell.webp': '9065e115634affb00ede7880c2749a5071b35192974a381c4706a6c4c6b0b62b',
  'client/assets/mascot/tortue_tete.webp': '40dca72d4e90b88bf6d33cf1ff42a62372b4f621fc79d7fbe141f1f97adc1315',
  'client/assets/mascot/tortue_v1.webp': 'b3faaf153bdb65d7a79ba81bcc1d5f7e365e111f5af99c291a2542cc923ec8ce',
  'client/assets/mascot/tortue_v2.webp': '8fa559cc37f7c5e71c770f369336f410bcae81150e9b84c3c6715ad287670016',
  'client/assets/mascot/tortue_v3.webp': 'dc94c169ea037e35f148648a61ad0118783872ee4de5b8fb0fb38864f69ffe8c',
  'client/assets/mascot/tortue_v4.webp': '009a9f2cc149c48fee32810a9d138b24e57ea33a1c202c875c54cfffa98b1e13',
  'client/assets/mascot/tortue_ventre.webp': '43e80ddfebaf352340e3bd3ee3807844d0eeb0d9bf04b9ef5e345bccd9446fa5',
  'client/assets/mascot/tortue_ventre2.webp': '40386d03fbd7d5f17eb3970999690837b21fb8ddb89192272d5e97023afce28a',
};
/** The two approved mascot runtime source files and their two parent directories (exact paths, nothing beneath). */
export const APPROVED_MASCOT_SOURCES: readonly string[] = ['client/mascot/Mascot.tsx', 'client/mascot/rig.ts'];
export const APPROVED_MASCOT_DIRS: readonly string[] = ['client/assets/mascot', 'client/mascot'];

/** The exact authorized runtime inventory (22 paths). */
export const APPROVED_MASCOT_INVENTORY: readonly string[] = [...APPROVED_MASCOT_DIRS, ...APPROVED_MASCOT_SOURCES, ...Object.keys(APPROVED_MASCOT_IMAGES)].sort();

/** SHA-256 of a file under `srcDir`, by normalized relative path. */
export const digestUnder = (srcDir: string) => (rel: string) => createHash('sha256').update(readFileSync(join(srcDir, ...rel.split('/')))).digest('hex');

/**
 * The paths (as given) that are forbidden: the original VI-1 predicate, except an exact approved directory or source
 * file, or an exact approved image whose bytes still match its verified SHA-256.
 */
export function forbiddenSourcePaths(files: readonly string[], digest: (rel: string) => string): string[] {
  return files.filter((raw) => {
    const f = normalize(raw);
    if (!originallyForbidden(f)) return false;
    if (APPROVED_MASCOT_DIRS.includes(f) || APPROVED_MASCOT_SOURCES.includes(f)) return false;
    const sha = APPROVED_MASCOT_IMAGES[f];
    if (sha !== undefined) return digest(f) !== sha;
    return true;
  });
}
