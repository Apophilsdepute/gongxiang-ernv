# Copyright and usage notice

青助助 (formerly 共享儿女)

Copyright © 2026 the 青助助 project owner. All rights reserved.

## Project-owned material

This applies to the project-owned source code, tests, documentation, designs and data in this repository. It is published for viewing and reference only.

- No licence is granted to use, copy, modify, merge, publish, distribute, sublicense or sell it, in whole or in part, beyond what the GitHub Terms of Service require for public repositories (viewing and forking on GitHub).
- Making this repository public is not an open-source licence.

## Third-party material

Third-party components keep their own licences and copyright notices. Nothing in this notice restricts or replaces any right those licences grant.

- **Files included in this repository:** see [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).
- **npm dependencies:** these are not included in the repository. They are installed from the npm registry under their own licences, as listed in `package-lock.json` and in each package.

## Artist-owned artwork and branding

Artwork, mascot designs and branding created by the project's artist are **not** covered by this notice. The artist retains her copyright in them.

- **Permission:** the artist has agreed to their inclusion in this public repository. Approved runtime artwork and mascot assets may be added during the visual integration phase. Each will carry the artist's attribution.
- **No reuse by third parties:** public visibility of the repository grants no one else permission to reuse, copy, modify or redistribute the artwork.
- **No modification:** the artist's original designs may not be modified without authorization.
- **Source files:** source PSD files and other production assets are not distributed here unless separately authorized.
- **Obsolete designs:** only the newly approved artistic branding may be used. Earlier AI-generated logos and mascot designs are obsolete and must not be used.

This permission does not cover photographs or any other photographic assets, which remain unresolved.

### App icon (VI-1)

- **Files:** `src/client/assets/brand/favicon.ico`, `icon-32.png`, `icon-192.png` and `icon-512.png`.
- **What they are:** byte-identical runtime derivatives of the owner-approved app icon. They are proportional resizes, never redrawn or altered.
- **Status:** the icon is the approved generated adaptation. It is the owner's documented exception to the original-artwork-only rule.
- **Permission (OD-VI-ASSETS, 2026-12-08):** the owner confirms that the artist has repeatedly and explicitly granted permission to use the approved artwork. The publication and attribution gate for the approved runtime assets and their authorized derivatives is closed. The existing attribution notices above are kept; no further attribution wording is added. The owner will report any change in permissions.
- **Not included:** the lockups and wordmarks, the master icon, the PSD and the design studio files. None of them is in this repository.

### Mascot (VI-3A)

- **Files:** `src/client/assets/mascot/`: `tortue_bandeau.webp`, `tortue_bd.webp`, `tortue_bg.webp`, `tortue_full_body.webp`, `tortue_fullbod2.webp`, `tortue_pd.webp`, `tortue_pg.webp`, `tortue_qcasquette.webp`, `tortue_queue.webp`, `tortue_sac.webp`, `tortue_shell.webp`, `tortue_tete.webp`, `tortue_v1.webp`, `tortue_v2.webp`, `tortue_v3.webp`, `tortue_v4.webp`, `tortue_ventre.webp` and `tortue_ventre2.webp`.
- **What they are:** the artist's original mascot layers and the two original full illustrations, byte-identical to the approved files. They are not redrawn or altered; the animations move these layers without changing them.
- **Permission:** as for the app icon above (OD-VI-ASSETS, 2026-12-08). The existing attribution notices above are kept; no further attribution wording is added.
- **Not included:** the PSD, the design studio files, the motion sheet and the handoff archive. None of them is in this repository.

### Fictional photographs (VI-4)

- **Files:**
  - `src/client/assets/photos/`: six activity photographs (`activity-chat.webp`, `activity-mahjong.webp`, `activity-park-walk.webp`, `activity-smartphone.webp`, `activity-reading.webp`, `activity-errand.webp`);
  - `src/client/assets/portraits/`: three small generic portraits (`xiao-chen.webp`, `xiao-zhou.webp`, `xiao-lin.webp`);
  - `src/server/media-assets/`: six media-catalogue photographs, served only by the authorized media route (never part of the client bundle).
- **What they are:** AI-generated fictional imagery (ChatGPT image generation), cropped from composite generations into the owner's private photo banks v1 and v2. The copies here are byte-identical to the banks, which record their hashes, sizes and crop provenance. No person depicted is real; nothing is a real user, visit, identity or testimonial.
- **Disclosure:** every rendered photograph is labelled AI生成 · 虚构示意图 / AI-generated · fictional illustration.
- **Use:** the owner authorized the photography integration (VI-4, 2026-12-09). The face references of the fictional recipients are not included: their recorded constraint is identity continuity only, never a public avatar or a consent bypass.
- **Not included:** the rest of both banks, the source composites, galleries, manifests and archives.
- **Open item:** OD-M9-42 (photographic rights and model consent for any real photography) is unchanged; these images depict no real person.

### Owner AI asset pack v1 (final polish, 2026-12-10)

- **Files:**
  - `src/client/assets/portraits/`: three more small portraits (`wang-ayi.webp`, `li-nvshi.webp`, `li-nainai.webp`);
  - `src/server/media-assets/cooking-class.webp`: the cooking-class photograph, its own media-catalogue asset `ma-b4c5d6e7f8091a2b`, served only by the authorized media route;
  - `src/client/assets/cosmetics/`: six wardrobe item pictures (`flower.webp`, `scarf.webp`, `cap.webp`, `shell.webp`, `lv5-medal.webp`, `lv7-hat.webp`);
  - `assets-source/ai-pack-v1/`: the ten unmodified originals, kept for provenance in the repository only; they are not served or packaged.
- **What they are:** AI-generated fictional imagery from the owner's `Qingzhuzhu_AI_Generated_Visual_Assets_Pack.zip`, whose README says that all assets are AI-generated. No person depicted is real, and nothing is a real user, visit, place, event, identity or testimonial.
- **Separate from the mascot:** the cosmetics are drawn over the artist's 青助助 mascot at runtime. No layer of the artist's original design is redrawn, deformed, recoloured or replaced.
- **Disclosure:** the photograph is labelled AI生成 · 虚构示意图 / AI-generated · fictional illustration, and its title says that all depicted people are fictional and AI-generated.
- **Use:** authorized by the owner (AUTH-DEMO-FINAL-POLISH and the final release authorization, 2026-12-10).
- **Hashes, processing and uses:** `docs/release/ASSET_MANIFEST.md`.

## Status

This repository contains a fictional, local-only classroom prototype that uses synthetic data.

- Making the source visible does not authorize public deployment, real users, real payments, real personal data or any real-world operation.
- An independent human security and privacy review has not been performed. It is required before any real public operation.
