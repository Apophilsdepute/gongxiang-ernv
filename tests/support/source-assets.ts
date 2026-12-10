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

/** The exact VI-3A mascot runtime inventory (22 paths). */
export const APPROVED_MASCOT_INVENTORY: readonly string[] = [...APPROVED_MASCOT_DIRS, ...APPROVED_MASCOT_SOURCES, ...Object.keys(APPROVED_MASCOT_IMAGES)].sort();

/**
 * VI-4 (owner-authorized photography integration): the 15 approved fictional photographs, byte-identical copies from
 * the private asset banks, by exact path with their verified SHA-256: six activity photographs and three portraits in
 * the client bundle, and six catalogue photographs that only the authorized media route serves.
 */
export const APPROVED_VI4_IMAGES: Readonly<Record<string, string>> = {
  'client/assets/photos/activity-chat.webp': 'b85faed58e94ac88034ac53a226d28f533d2809098892b8e886159671aba0dd1',
  'client/assets/photos/activity-errand.webp': '6294c59cd89f9c635d01ad9e441b7a69107ed31f17c4299a669f870c2c4ff546',
  'client/assets/photos/activity-mahjong.webp': '0c721da3beb579b4df928c236d6961e09fa8da6ab88402ab799d0d4f8e1c0ac2',
  'client/assets/photos/activity-park-walk.webp': '1798d67da032519c91854a4915f88eb962fc0366e68a0235c4c9019624ac1407',
  'client/assets/photos/activity-reading.webp': '98c4eb5b86f9fd4b800a278841a278d1b05aab40767f88b5b655a0340a2b74a0',
  'client/assets/photos/activity-smartphone.webp': 'b8038b5761ec748dab177bc4a9bca82bfd03316be04320442bc9a730f0067c7a',
  'client/assets/portraits/xiao-chen.webp': 'b330c6b64a3207153cb31db07e6a0b760bd14ecfa5d026cfa7c8e4a4519500de',
  'client/assets/portraits/xiao-lin.webp': '1bd8efcb6981394597f4918a0efdb7da627006ce407f9bb937fc5c4bed1c715c',
  'client/assets/portraits/xiao-zhou.webp': 'ef0b3246b15972d47609e20809b9915b64caab926b0dc84a4912e262ff4724cc',
  'server/media-assets/lake.webp': 'a341d32ee0121d3ebac4be1567f08e8c376e2066737105df77b04a4201758033',
  'server/media-assets/li-garden.webp': '86d89a9c893b171cb9d825ccd159407273ed130ba5bece5858689f6f98948296',
  'server/media-assets/li-tea.webp': 'e3bbc7dc31634fe4dced61ecbc98871f65c9d2150f3b00d8b290dcfe18cdc176',
  'server/media-assets/wang-mahjong.webp': 'c731d694e1652fbcf76e8cea71ef2cd61de9ef3730c6b202c923b3469ab6d7a5',
  'server/media-assets/wang-park.webp': '94a08646ff5ec9c19d0637a4168b2a079cbec56be804d84958df0312f4e3ba61',
  'server/media-assets/wang-taichi-poster.webp': '9135264d9c35d1d866eb37a83dbcfd39feb09e99691adb3eb3ff9735b501059c',
};

/**
 * AUTH-DEMO-FINAL-POLISH (owner-supplied, owner-authorized AI-generated pack, ai-pack-v1): three fictional portraits,
 * the cooking-class catalogue photograph (server-only) and the six cosmetic illustrations, by exact path and SHA-256.
 */
export const APPROVED_FINAL_POLISH_IMAGES: Readonly<Record<string, string>> = {
  'client/assets/portraits/wang-ayi.webp': 'a9b8b840bbb10baa8cec5f4ff60ef501bd84393457c3cd29d13bf7f18dafdcf1',
  'client/assets/portraits/li-nvshi.webp': '1591bdcebffa147aa340796c11604ae0009a8a7972c7c4eda1462facc5274b2c',
  'client/assets/portraits/li-nainai.webp': '6ee6f22b6a1219a421ec4bd13497fb740c8fc625b1327195c577908ed4670308',
  'server/media-assets/cooking-class.webp': '6f6495431837631d201dfb5f3296c1ad29b752e0b63e49de8bc7399a1355f1b9',
  'client/assets/cosmetics/flower.webp': 'b7fc94f8835d6a7b6ce733b23abf331ff690fad9cb8c89f76aec2f8f7dc65dbe',
  'client/assets/cosmetics/scarf.webp': '5f6f39ed343ee690c1694b0e59bd75b5ddccc907836921a4d67d08761ea5cb4f',
  'client/assets/cosmetics/cap.webp': '6f23f2671e6ea0daab0235172f5422ac49af8d2441dbb474895acc65c835ceb9',
  'client/assets/cosmetics/shell.webp': 'bcffae0ce6a5724aa029e0aee769d09271510002a945a179bb203c1bc16447d3',
  'client/assets/cosmetics/lv5-medal.webp': '04b0b131d3893dcdf5cbd3cee5c9808047b478329d7f346608307d7dd14ab3a6',
  'client/assets/cosmetics/lv7-hat.webp': '05161a773e1ee88f3837c564166567a7dbaa8768ae063c677d5429f9b524d08c',
};

/** The whole authorized runtime inventory: the VI-3A mascot inventory, the VI-4 photographs and the final-polish pack (47 paths). */
export const APPROVED_RUNTIME_INVENTORY: readonly string[] = [...APPROVED_MASCOT_INVENTORY, ...Object.keys(APPROVED_VI4_IMAGES), ...Object.keys(APPROVED_FINAL_POLISH_IMAGES)].sort();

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
    const sha = APPROVED_MASCOT_IMAGES[f] ?? APPROVED_VI4_IMAGES[f] ?? APPROVED_FINAL_POLISH_IMAGES[f];
    if (sha !== undefined) return digest(f) !== sha;
    return true;
  });
}
