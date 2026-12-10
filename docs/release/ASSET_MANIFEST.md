# Asset manifest — AUTH-DEMO-FINAL-POLISH (2026-12-10, Beijing time)

## 1. Provenance and status

- **Source:** `Qingzhuzhu_AI_Generated_Visual_Assets_Pack.zip`, supplied by the owner on 2026-12-10 with explicit authorization to use it. Its README says: "All assets in this package are AI-generated."
- **Nature:** fictional AI-generated pictures. They show no real person, and no real place or event.
- **Separate from the mascot.** These pictures are not the artist's 青助助 mascot.
  - The 18 artist mascot WebPs (`src/client/assets/mascot/`, attribution in `NOTICE.md`) are unchanged, byte for byte.
  - Cosmetics are drawn as separate pictures **over** the rig at runtime. No artist layer is redrawn, deformed, recoloured or replaced.
- **Sources kept separately.** The original files, renamed to ASCII only, are byte-identical in `assets-source/ai-pack-v1/`. They are not served and not shipped in the runtime packages.
- **Pinned in tests.** The runtime derivatives are pinned by SHA-256 in `tests/support/source-assets.ts` (`APPROVED_FINAL_POLISH_IMAGES`). The cooking photograph is also pinned in `src/domain/media-catalog.ts`, where a changed byte fails closed.

## 2. Files

| Original name in the pack | Source copy (`assets-source/ai-pack-v1/`) | Source size | Source SHA-256 |
|---|---|---|---|
| `portrait_d_une_dame_âgée_au_parc.png` | `portrait-wang.png` | 1122×1402 RGB, 2 683 614 B | `5fe33561370371b9abea592cbcb4309a1371838e155c53aae254887041c1ec7b` |
| `portrait_chaleureux_d_une_femme_souriante.png` | `portrait-li-nvshi.png` | 1122×1402 RGB, 2 446 686 B | `c9048fe79a2c19ac14f6ca48135cfa8851eb6fe7c5d6bebbd8c2e15484989ee9` |
| `portrait_chaleureux_d_une_grand_mère_au_thé.png` | `portrait-li-nainai.png` | 1122×1402 RGB, 2 697 366 B | `8ac63988e9f4952a811ded3524e08a2f895efe45ae43148440f9df27b551940f` |
| `atelier_cuisine_convivial_à_deux_faces.png` | `photo-cooking-class.png` | 1448×1086 RGB, 2 865 148 B | `2c8b50246c213828638d0ac0dd5aa74df64a9b21197e0e4184cbbd01120e7723` |
| `fleur…png` | `cosmetic-flower.png` | 1254×1254 RGBA, 487 603 B | `77d6a894df92c63e71a837f9a1da1702b76a4745005f933928c292271cc5d1dc` |
| `foulard…png` | `cosmetic-scarf.png` | 1254×1254 RGBA, 635 564 B | `7fa53e8a2c20c916bcf845d9db55069af6375d327bb5090977f08354549fe6f9` |
| `casquette…png` | `cosmetic-cap.png` | 1254×1254 RGBA, 710 137 B | `f72b2b20655f566ab868201a24095bd7099a98db053ec96507b5173236c53f3d` |
| `icône_de_carapace…png` | `cosmetic-shell.png` | 1254×1254 RGBA, 819 925 B | `31189b46f31c5a9fe14543b7b1f93edd0537de1bbba62adae9c3ffb93582cd0b` |
| `médaille_dorée…png` | `cosmetic-lv5-medal.png` | 1254×1254 RGBA, 885 544 B | `ff011b98d57bfe860599c795fff042ddbfd0b82c93ea24524b1f902de5d222c2` |
| `chapeau_couronne…niveau_7.png` | `cosmetic-lv7-hat.png` | 1254×1254 RGBA, 756 874 B | `4d5aecd7fe941e5074e57ff3a39a3f70c6076b6fcbdfdefc3df3c0aa3ab6fe9c` |

| Runtime file | Format | Bytes | SHA-256 | Use |
|---|---|---|---|---|
| `src/client/assets/portraits/wang-ayi.webp` | 256×256 WebP q82, cropped for a circle | 10 772 | `a9b8b840bbb10baa8cec5f4ff60ef501bd84393457c3cd29d13bf7f18dafdcf1` | 王阿姨: community, post detail, member page, 我的, messages |
| `src/client/assets/portraits/li-nvshi.webp` | 256×256 WebP q82 | 8 122 | `1591bdcebffa147aa340796c11604ae0009a8a7972c7c4eda1462facc5274b2c` | 李女士: the same surfaces |
| `src/client/assets/portraits/li-nainai.webp` | 256×256 WebP q82 | 12 490 | `6ee6f22b6a1219a421ec4bd13497fb740c8fc625b1327195c577908ed4670308` | 李奶奶: registered, rendered nowhere (see §3) |
| `src/server/media-assets/cooking-class.webp` | 800×600 WebP q78 | 89 344 | `6f6495431837631d201dfb5f3296c1ad29b752e0b63e49de8bc7399a1355f1b9` | its own new catalogue asset `ma-b4c5d6e7f8091a2b` (社区烹饪课, AI-generated, all people fictional), through the authorized media route; the old id `ma-6f708192a3b4c5d6` keeps its SVG |
| `src/client/assets/cosmetics/flower.webp` | 384×384 WebP q88, alpha kept | 16 076 | `b7fc94f8835d6a7b6ce733b23abf331ff690fad9cb8c89f76aec2f8f7dc65dbe` | `flower` (hand) |
| `src/client/assets/cosmetics/scarf.webp` | same | 18 450 | `5f6f39ed343ee690c1694b0e59bd75b5ddccc907836921a4d67d08761ea5cb4f` | `scarf` (neck) |
| `src/client/assets/cosmetics/cap.webp` | same | 22 922 | `6f23f2671e6ea0daab0235172f5422ac49af8d2441dbb474895acc65c835ceb9` | `cap` (head) |
| `src/client/assets/cosmetics/shell.webp` | same | 23 416 | `bcffae0ce6a5724aa029e0aee769d09271510002a945a179bb203c1bc16447d3` | `shell` (shell) |
| `src/client/assets/cosmetics/lv5-medal.webp` | same | 28 854 | `04b0b131d3893dcdf5cbd3cee5c9808047b478329d7f346608307d7dd14ab3a6` | `lv5_medal` (neck, growth 7500) |
| `src/client/assets/cosmetics/lv7-hat.webp` | same | 25 320 | `05161a773e1ee88f3837c564166567a7dbaa8768ae063c677d5429f9b524d08c` | `lv7_hat` (head, growth 30000) |

**Processing.**
- Portraits: cropped (141, 60)–(981, 900), resized to 256 px. The circular mask is applied in CSS; the circular preview was checked, and the chin and hair are not cut.
- Cosmetics: cropped to their alpha bounding box, centred on a transparent square, resized to 384 px.
- Cooking photograph: resized to 800×600.
- No metadata is kept in the WebP files.

## 3. Uses and limits

- **One face per character.**
  - 王阿姨, 李女士 and 李奶奶 each have their own portrait.
  - 小陈, 小周 and 小林 keep their earlier portraits; the faces are distinct.
  - Every other name keeps the tinted initial avatar: NPCs, visitors, staff and the moderator. Reserved names stop visitors from taking a portrait name.
- **李奶奶 has no account, so no surface renders her portrait.** Her portrait is registered by name only. No new surface was added, and the privacy rules for recipients are unchanged.
- **Cooking photograph: caption and image agree.** The caption says two home-style dishes were made in a community class. The photograph shows two dishes, held by two fictional cooks.
  - **Final release authorization (2026-12-10):** the photograph is registered as its own new asset `ma-b4c5d6e7f8091a2b`, not as a swap. Its depiction note is accurate: two AI-generated fictional people hold the dishes, other AI-generated fictional people are in the background, and no real person or dataset recipient is shown. Identifiability 0, no subjects.
  - The old id `ma-6f708192a3b4c5d6` keeps its SVG drawing and its unchanged note "cooking-class dishes; no person", which is accurate for the drawing.
  - The seeded post 小林 「参加了社区烹饪课…」 now references the new asset (one `post_media` row in the fixture seed).
  - The swap rule (`replacementProblems`) is unchanged: a unit test shows it refuses the photograph under the old id.
- **Cosmetics on the mascot.**
  - Only the flower (held in the relaxed fist, moving with the `bg` arm layer) and the level 5 medal (on the strap below the bandana) are drawn on the character.
  - The artist's mascot already wears a cap, a bandana and its own shell. Drawing the cap, scarf, shell or level 7 hat over them would cover the original design. These four items appear in their wardrobe slot, the shop, owned items and the exclusives, and the stage note says so.
  - Nothing is drawn unless the server reports it as equipped. A preview is never drawn as worn.
- **Labels.** The wardrobe note says the item illustrations are fictional and AI-generated. Photographs keep their existing "AI-generated" labels, and every fictional-data disclosure is unchanged.
