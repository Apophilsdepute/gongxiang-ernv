# CR-VI-4-CREATIVE-REFRESH — T0: photography and fictional dialogue naturalization

**Status:** proposal for owner approval (2026-12-09, Beijing time). Documentation only; nothing in the application, tests, assets or fixtures is changed. STOP for approval of the revised content and asset inventory.

**VI-4A state:** not started. At the time of this T0 the tree was clean, and `src/client/assets/` held only `brand/` and `mascot/`. Nothing needs preserving or replacing.

**Inputs:**
- `qingzhuzhu_photo_bank_v2.zip`, supplied with the request.
- `qingzhuzhu_npc_copy_v2.csv`, **referenced but not received** in this session.
  - The replacements in §3 are therefore this T0's own drafts against the current `src/presentation/dataset.ts`.
  - When the CSV is supplied, each of its rows will be compared with §3, and each original string verified against the source, before anything is applied.

---

## 1. Revised photography inventory (photo bank v2)

### 1.1 Verification (private, outside the repository)

- **Archive:** SHA-256 `919b2a461f1eda41db71193f57a160460f6d238596148484b802eb2cceb97831`, 600 867 bytes, 19 entries: 15 WebP, `README.md`, `asset-index.csv`, `gallery.html` and `manifest.json`.
  - Extracted into a new, empty scratchpad directory and read with isolated tooling.
  - Nothing is copied into the repository.
- **Files:**
  - 15/15 match the manifest in SHA-256, byte size and pixel dimensions.
  - No unlisted or missing files.
  - Every file is a plain `VP8 ` WebP with no EXIF, XMP or ICC chunk.
  - The byte scan found no embedded text, paths or names.
  - `gallery.html` has no script and only relative references.
- **Provenance (manifest):** "AI-generated fictional imagery using ChatGPT image generation, 2026-12-09; extracted photographic panel".
  - Each record names its source sheet, the sheet's SHA-256 and the crop box.
  - Disclosure: AI生成 · 虚构示意图 / AI-generated · fictional illustration.
  - The manifest status is "Private design review only; no repository or publication approval". The manifest itself approves nothing.
- **OD-M9-42** (photographic rights and model consent) stays **open**: the manifest records generation provenance, not a consent determination. Publication needs the owner's authorization.

### 1.2 Activity photographs: v2 supersedes the v1 activity set

All six are `candidate_only` in the manifest. The visual review found natural, candid compositions. None shows a recognisable persona.

| v2 file | px | bytes | SHA-256 | Activity enum | Review note |
|---|---|---|---|---|---|
| `conversation` | 762×333 | 93 072 | `b85faed58e94ac88034ac53a226d28f533d2809098892b8e886159671aba0dd1` | chat | Two people at a table, mid-conversation |
| `mahjong` | 761×333 | 54 268 | `0c721da3beb579b4df928c236d6961e09fa8da6ab88402ab799d0d4f8e1c0ac2` | mahjong | Hands and tiles only |
| `park_walk` | 762×333 | 93 318 | `1798d67da032519c91854a4915f88eb962fc0366e68a0235c4c9019624ac1407` | park_walk | Seen from behind |
| `phone_help` | 761×333 | 60 492 | `b8038b5761ec748dab177bc4a9bca82bfd03316be04320442bc9a730f0067c7a` | smartphone | The elder is not identifiable as 李奶奶 or 王阿姨 |
| `reading` | 762×335 | 55 938 | `98c4eb5b86f9fd4b800a278841a278d1b05aab40767f88b5b655a0340a2b74a0` | reading | Newspaper or book at a table |
| `grocery` | 761×335 | 74 096 | `6294c59cd89f9c635d01ad9e441b7a69107ed31f17c4299a669f870c2c4ff546` | **errand** (accompanied errand) | Market stall; it fills the errand gap that v1 left image-free |

- v1's "errand image-free" (`VI_4_T0.md` §11) is **superseded**: v2 covers all six activity categories.
- The v1 activity files are no longer proposed.

### 1.3 Lifestyle photographs: candidates only, unmapped

Files: `tea_and_book`, `sleeping_cat`, `home_cooking`, `houseplants`, `cycle_path`, `spring_blossom`, `winter_roof`, `tea_set`.

- Each is 140–285 px on its long side, so thumbnail quality.
- **Not proposed for the runtime.** No new post exists to carry them. Adding one would change the post count and bypass the consent-governed media catalogue, and both are excluded by the request.
- They stay private.

### 1.4 Catalogue continuity (unchanged)

- The five identifiable catalogue photographs of 王阿姨 and 李奶奶 are **not replaced**. Their visual continuity remains mandatory. The v2 README says the same.
- v2 `lake` (552×184, 37 838 bytes, SHA-256 `a341d32ee0121d3ebac4be1567f08e8c376e2066737105df77b04a4201758033`) shows no people. It is a semantic match for the lake catalogue item.
  - Swapping it in would require serving a raster through `GET /api/media/:assetId`. Today that route serves only `inline_svg` (`image/svg+xml`), as `m09-media-auth.test.ts:169` and `m09-domain.test.ts:211` assert.
  - That is a backend media-authorization change plus two accepted-test amendments, **neither authorized**. **Recommendation:** the lake stays SVG in VI-4, and `lake` is recorded as a deferred candidate.
- D6 is kept: all ten catalogue SVGs, with no static bypass of media authorization.

### 1.5 Proposed runtime set and placement (unchanged from the §11 principles)

- **Six files, original bytes, not re-encoded:**
  - `src/client/assets/photos/activity-chat.webp`
  - `src/client/assets/photos/activity-mahjong.webp`
  - `src/client/assets/photos/activity-park-walk.webp`
  - `src/client/assets/photos/activity-smartphone.webp`
  - `src/client/assets/photos/activity-reading.webp`
  - `src/client/assets/photos/activity-errand.webp`
- **Natural aspect ratio** (about 2.29:1). No cropping in the files; any framing is done in CSS (`object-fit`), with the source bytes preserved.
- **Disclosure** shown with every rendered photograph: AI生成 · 虚构示意图 / AI-generated · fictional illustration.
- **Placement:** activity and category illustration surfaces only (discovery category context, the order-form category context).
  - Never on a companion card, profile or avatar (D4).
  - Never on the wardrobe screen (`rw.spec.ts:165`).
  - Never inside community post cards: `vi2a-community.spec.ts:275/283` require exactly one `img` on a media post card and none on a text-only post.
- **No persona avatars.** Initials stay (D3); booking-thread calendar avatars stay (D4); circular masking stays presentation-layer only (D5).

### 1.6 Exact accepted-test amendments required (NOT authorized; D7)

- **`tests/support/source-assets.ts`** (the support helper behind both suites):
  - Add six exact entries (normalized path → SHA-256) for the files in §1.5, using the hashes in §1.2.
  - Nothing else in the inventory changes: the 18 mascot images, two mascot sources, two directories and four brand icons stay as they are.
- **`tests/unit/vi3d-fix1-assets.test.ts`:**
  - Items 1 and 2: the expected count **22 → 28**, and the expected path list gains the six paths.
  - Every other assertion is unchanged: the prohibitions on other `.webp`, PSD, archive and studio paths, changed-byte detection, and Windows/Linux normalization.
- **`tests/unit/vi1-assets.test.ts`:** no line changes. It reads the inventory, so the six exact paths become exempt only while their SHA-256 values match.
- **Unchanged:**
  - every prohibition on unlisted WebP or other raster files under `src/`;
  - `m09-media-auth.test.ts` and `m09-domain.test.ts`;
  - `rw.spec.ts`;
  - `vi2a-community.spec.ts`.

---

## 2. Fictional copy inventory and classification

| Class | Where | Count | Changeable as content only? |
|---|---|---|---|
| **A. Presentation dataset** | `src/presentation/dataset.ts`: COMMUNITY posts and comments, `W3_POST`, REVIEWS client texts | 10 posts, 15 comments, 4 reviews = **29** | **Yes.** They are built only through the public HTTP API in presentation mode. No fixture, checksum or migration is involved. |
| **B. Account persona bios** | `src/domain/personas.ts` (fixture-v1) | 5 accounts (王阿姨, 李女士, 小陈, 小周, 小林) | **Option P-B (§4):** the existing `PATCH /api/me/bio` can set them during the presentation build, leaving the fixture frozen. Otherwise only through a new fixture version. |
| **C. Frozen fixture copy** | `src/domain/fixture.ts` and `personas.ts` | 李奶奶's bio; the two moderator role bios; 8 order descriptions; 2 companion headlines; 3 social messages; 9 M09 posts; 5 M09 comments | **No.** Checksum-verified on upgrade (`src/store/upgrade.ts`) and on open (coherence checks). The v1 checksum is pinned by the accepted `fixture-v2.test.ts`. Changing them means a fixture-v12 migration and accepted-test amendments, which is outside "content-only". |
| **D. Deliberate moderation test cases** | fixture M09 | the private phone and address post; the held benign 书法 post; the off-platform 微信 comment; the withdrawn and deleted posts; the prohibited 喂药 order | **Never.** They exist to trigger specific rules (R-PRIVATE-PHONE, R-PRIVATE-ADDRESS, R-CONTACT-OFFPLATFORM, R-MED, R-LIFT). |
| **E. System, safety and legal copy** | `i18n.ts`, disclosures, venue labels | — | **Never casualized.** Technical, safety, emergency, consent, payment, restriction, moderation, legal and fictional-data texts stay as they are. |

- **Booking messages, request descriptions and proposal notes in the presentation dataset:** none exist. The builder sends no booking-thread message and no proposal note (VISITS carry only requester and category). Nothing to replace.
- **Social messages:** all three are fixture-seeded (class C).

### 2.1 D4 finding in the current dataset

Three accepted presentation strings name the companion alias inside community content:
- 王阿姨's day-0 post "今天和晨光同学…";
- 李女士's day-1 post "感谢晨光同学…";
- 李女士's day-9 comment on 小陈's post, "辛苦了，晨光同学。". This one ties 小陈's community identity to the public alias 晨光同学.

D4 (approved) forbids any public mapping between community identities and companion aliases. **The §3 replacements remove all alias mentions.** The fixture's own M09 copy names 小陈 and 王阿姨 (class C), never the alias, so it is unaffected.

---

## 3. Class A: the 29 replacements (drafts; to be reconciled with the CSV)

### 3.1 Persona voices

- **王阿姨** (73; mahjong; learning the phone):
  - short spoken sentences with a light Beijing colour (得嘞, 可不是, 唠唠);
  - a little proud of her progress;
  - at most one emoji, usually 😄 or 👍;
  - not cute, not helpless.
- **李女士** (45; works in Shanghai; arranges care for her mother):
  - longer, measured sentences; practical;
  - writes about distance and time pressure, not gratitude formulas;
  - no emoji.
- **小陈** (21; student companion):
  - observant, notes-like, informal (～, 哈哈, 📝) without slang overload;
  - talks about specific moments, not mission slogans.
- **小周** (22; student, quieter):
  - plain, reflective, practical tips;
  - admits small difficulties; no emoji.
- **小林** (30; community regular):
  - brief, neighbourly; weather and local details;
  - occasionally one seasonal emoji.
- **Shared rules:**
  - Not every post mentions the mission.
  - No "大家一起加油" formulas, no corporate tone, no stereotypes of elderly people as frail or confused.
  - No alias mentions (D4).
  - No medical, payment, contact or address content.
- **English glosses** below are idiomatic reviewer aids. User-authored content is not translated in the app; these lines are not shipped.

### 3.2 Before and after

**Day 0** (W1 Monday; visit: 王阿姨, smartphone)
- **P0, 王阿姨.**
  - Before: 今天和晨光同学在公园里练习用手机视频通话，学会了，很开心。
  - After: 学会视频通话了！在公园石凳上练了好几遍，刚给孙子打过去，小家伙一接通就喊奶奶 😄
  - Gloss: Finally got video calls working! Practised over and over on a park bench, then rang my grandson. The little one shouted "Grandma!" the second it connected 😄
- **C0, 小陈 on P0.**
  - Before: 王阿姨学得很快，下次我们练习发语音消息吧！
  - After: 阿姨按键比上周稳多了～下回咱们练发语音，按住说话就行
  - Gloss: Your tapping's way steadier than last week~ Next time let's do voice messages: just hold and talk.
- Like: 小林 → P0 (unchanged).

**Day 1** (visit: 李女士 for 李奶奶, chat)
- **P1, 李女士.**
  - Before: 感谢晨光同学陪我母亲聊天，老人家今天心情特别好。
  - After: 这周在上海连着加班。下午妈妈来电话，说有个大学生陪她聊了一下午，胡同里的老事儿讲得停不下来——听声音就知道她心情不错。
  - Gloss: Overtime all week in Shanghai. Mum called this afternoon: a university student had spent the whole afternoon with her, and she couldn't stop telling hutong stories. I could hear she was in a good mood.
- **C1, 王阿姨 on P1.**
  - Before: 真好，晨光同学很有耐心。
  - After: 老姐姐有人陪着唠唠，比啥都强。
  - Gloss: Having someone to chat with does her more good than anything.
- **C2, 小陈 on P1.**
  - Before: 李奶奶讲的老故事特别有意思。
  - After: 奶奶讲的什刹海滑冰那段，我记了满满一页，下次还想接着听 📝
  - Gloss: I filled a whole page with her story about skating on Shichahai. Can't wait for the next part 📝

**Day 2** (visit: 王阿姨, chat)
- **P2, 小陈.**
  - Before: 这周的陪伴心得：耐心倾听，比说很多话更重要。
  - After: 陪伴第三天的小总结：少说，多听。长辈讲到一半停下来想词的时候，别急着替她接话，等一等就好。
  - Gloss: Day-three note to self: talk less, listen more. When someone pauses mid-story to find a word, don't jump in. Just wait.
- **C3, 小周 on P2.**
  - Before: 说得对，我也有同样的体会。
  - After: "等一等"这个太对了，我以前总忍不住替人把话说完。
  - Gloss: "Just wait" is so true. I used to finish people's sentences for them all the time.
- **C4, 小林 on P2.**
  - Before: 欢迎更多同学分享陪伴心得。
  - After: 收藏了，回家跟老人聊天也试试。
  - Gloss: Saved. Going to try that with my own folks.

**Day 3** (visit: 李女士 for 李奶奶, reading)
- **P3, 小周.**
  - Before: 周末在公园陪长辈散步打太极，欢迎同学们一起交流经验。
  - After: 周六早上去公园，跟着一群叔叔阿姨打了半套太极，动作全靠模仿，腿到现在还是酸的。下周有一起去的同学吗？
  - Gloss: Joined some of the older folks for tai chi in the park on Saturday morning. Managed half a routine by copying everyone; my legs still ache. Anyone want to come next week?
- **C5, 小陈 on P3.**
  - Before: 周末有空我也想去学一学太极。
  - After: 带我一个！不过我可能连半套都撑不下来哈哈
  - Gloss: Count me in! Though I probably won't last half a routine, haha.
- Like: 王阿姨 → P3 (unchanged).

**Day 4** (visit: 王阿姨, reading)
- **P4, 小林.**
  - Before: 社区小提示：天气转凉，出门散步请注意保暖。
  - After: 降温了，明早只有3度 🧣 出门遛弯的街坊记得戴好帽子围巾。
  - Gloss: Cold snap: only 3°C tomorrow morning 🧣 Hats and scarves on if you're heading out for a stroll.
- **C6, 王阿姨 on P4.**
  - Before: 谢谢提醒，出门会多穿一件。
  - After: 得嘞，我那条红围巾该拿出来了。
  - Gloss: Right, time to dig out my red scarf.
- **C7, 李女士 on P4.**
  - Before: 已经转告家里老人了，谢谢。
  - After: 刚打电话跟我妈说了，她说棉坎肩早就翻出来了。
  - Gloss: Just phoned Mum about it. She says she got her padded vest out ages ago.

**Day 7** (W2 Monday; visit: 李女士 for 李奶奶, chat)
- **P5, 王阿姨.**
  - Before: 第二周了，现在我自己会用手机看新闻和天气了。
  - After: 现在早上起来，自己点开手机看天气、刷新闻，不用再去问楼下邻居了。字也调大了，看着一点不费劲 👍
  - Gloss: These days I check the weather and news on my phone first thing, with no need to ask the neighbour downstairs. Bumped the text size up too, so it's easy on the eyes 👍
- **C8, 小陈 on P5.**
  - Before: 太棒了，王阿姨进步真大！
  - After: 连字号都会调了！这个我还没教呢，阿姨自己摸索出来的吧
  - Gloss: You changed the font size? I haven't even taught that yet. You figured it out yourself!
- **C9, 李女士 on P5.**
  - Before: 王阿姨真厉害，向您学习。
  - After: 王阿姨真行，我妈看了也说要学。
  - Gloss: Impressive! Mum saw this and says she wants to learn too.

**Day 8** (visit: 王阿姨, smartphone)
- **P6, 李女士.**
  - Before: 家人在外地工作，有同学陪伴老人，我们放心很多。
  - After: 人在外地，最怕的就是妈妈一个人在家闷着。现在每周有人上门陪她说说话，周末视频的时候，她的话都比以前多了。
  - Gloss: Living away, what I worry about most is Mum being cooped up alone. Now someone drops by every week to talk with her, and on our weekend video calls she has more to say than before.
- **C10, 小周 on P6.**
  - Before: 能帮上忙我们也很高兴。
  - After: 能听到这样的反馈，挺受鼓励的。
  - Gloss: Hearing that is really encouraging.
- Like: 小陈 → P6 (unchanged).

**Day 9** (visit: 李女士 for 李奶奶, reading; the 8th visit)
- **P7, 小陈.**
  - Before: 第十次陪伴快到了，谢谢各位长辈和家人的信任。
  - After: 数了一下，再过两次就满十次陪伴了。从第一次紧张到忘词，到现在被长辈们拉着"再坐会儿"，挺感慨的。
  - Gloss: Did the count: two more and I'll have done ten visits. From blanking out from nerves the first time to being told "stay a bit longer". Quite something.
- **C11, 王阿姨 on P7.**
  - Before: 也谢谢你，下周见。
  - After: 下周还来啊，麻将桌给你留个位置 😄
  - Gloss: Come back next week. I'm saving you a seat at the mahjong table 😄
- **C12, 李女士 on P7.**
  - Before: 辛苦了，晨光同学。
  - After: 这几周辛苦了，我妈常念叨你。
  - Gloss: Thanks for these past weeks. Mum talks about you a lot.
  - This is the D4 fix: the alias is removed.

**Day 10** (visit: 王阿姨, chat)
- **P8, 小周.**
  - Before: 分享一个小经验：陪长辈散步时，走慢一点，多停下来聊聊天。
  - After: 陪长辈散步的一点体会：走慢点，看到长椅就坐一会儿。很多话题都是坐下来以后才聊开的。
  - Gloss: Something I've noticed on walks: go slow, and sit whenever there's a bench. The best conversations start once you sit down.
- **C13, 小林 on P8.**
  - Before: 很实用的经验，谢谢分享。
  - After: 长椅这个细节好，我们小区门口那几张正合适。
  - Gloss: Good point about the benches. The ones by our compound gate are perfect for that.
- **C14, 王阿姨 on P8.**
  - Before: 这个建议好，我们老人走不快。
  - After: 可不是，我这腿走两站地就得歇歇。
  - Gloss: Too right. Two bus stops' worth of walking and my legs want a rest.

**W3 Monday post** (小陈)
- Before: 新的一周开始了，这周也会按时陪伴长辈们，大家一起加油！
- After: 第三周开始啦。这周课排得满，时间有点挤，不过约好的陪伴一个都不会挪。
- Gloss: Week three. Classes are packed and time's tight, but every visit I've promised stays put.

**Reviews** (client side; stars and tags unchanged)

| Visit | Author | Before | After | Gloss |
|---|---|---|---|---|
| 5 (chat) | 李女士 | 聊天很愉快，老人家很喜欢。 | 聊得特别投机，老人家这两天还一直念叨。 | They really hit it off; she's still talking about it days later. |
| 6 (smartphone) | 王阿姨 | 教得很耐心，一步一步讲清楚。 | 讲得慢，一步一步教，忘了再问也不嫌烦 👍 | Explains slowly, step by step, never minds me asking again 👍 |
| 7 (reading) | 李女士 | 准时到达，陪伴很用心。 | 提前到了，陪老人读了半份报纸，走前还把下次的安排说得清清楚楚。 | Arrived early, read half the paper with her, and was clear about next time before leaving. |
| 8 (chat) | 王阿姨 | 下次还想一起练习用手机。 | 聊得真痛快，下回还约！ | Great chat. Booking again! |

- The original visit-8 review mentioned phone practice on a chat visit. The new text matches the category.
- Two first drafts were held by the review privacy screen (RV-PRIV-RELATION for 妈妈, RV-PRIV-CONTACT for 打电话). They were rewritten with 老人家 and 老人, and now pass.

### 3.3 Mechanical verification already performed (private dry run)

- **Every draft against the application's own rules** (`node --experimental-strip-types` on the repository domain modules):
  - `normalizeCommunityText` valid;
  - `screenCommunityText` = `pass` for all 25 posts and comments;
  - `screenReviewText` = `pass` and `validateReviewInput` ok for all 4 reviews;
  - posts at least 10 non-whitespace characters (27–59), comments at least 6 (14–28);
  - every post's normalized text is unique among the drafts and distinct from all fixture post revisions.
- **A disposable detached worktree** with exactly these 29 substitutions (each original matched exactly once in `dataset.ts`; 14 lines changed; typecheck clean):
  - `tests/integration/rw-b3-presentation.test.ts` passed **20/20**, unchanged.
  - That test asserts, for every persona, the exact balance, growth, level, journal counts, coupons, owned and equipped items, goal and badge visibility, plus visits 10, posts 10, comments 15, likes 3, public reviews `[4, 5, 5, 5]` and the two favourites.
  - The worktree was removed. The repository is unchanged.
- **Accepted tests quoting the dataset copy:** none. `rg` finds no accepted test asserting any of the 29 strings. The 晨光同学 assertions in `m04`, `companions`, `proposals-api` and `store-v4` refer to the fixture profile alias, which is unchanged.

---

## 4. Classes B and C: proposals and decision points

### Option P-B: account bios through the existing API (content-only, presentation mode only)

- The presentation builder would call `PATCH /api/me/bio` (M02; own persona only; at most 200 characters) for the five account personas after its ordinary reset.
- The fixture, checksums, migrations and the ordinary reset stay unchanged. An ordinary reset still restores the fixture bios.
- Every bio keeps the （虚构人物） disclosure.
- The bios must not mention the alias (D4).

| Persona | Fixture bio (kept in the fixture) | Proposed presentation bio |
|---|---|---|
| 王阿姨 | 喜欢打麻将，想找年轻人聊聊天。（虚构人物） | 退休前在副食店干了三十年。爱打麻将，最近在跟手机较劲。（虚构人物） |
| 李女士 | 在上海工作，为母亲李奶奶安排陪伴。（虚构人物） | 在上海上班，妈妈在北京。周末一定视频。（虚构人物） |
| 小陈 | 虚构的北京在校大学生，擅长教长辈用智能手机。（虚构人物） | 大三，学计算机。爱听老北京的故事，手机问题尽管问。（虚构人物） |
| 小周 | 虚构的在校学生，申请过订单但未被选中。（虚构人物） | 研一，周末常去公园。太极还在入门阶段。（虚构人物） |
| 小林 | 喜欢浏览社区动态。（虚构人物） | 住这片儿好几年了，天冷天热都会提醒一声。（虚构人物） |

- **Caveat:** 小周's fixture bio is a functional test descriptor ("not selected"). The proposed bio drops that; nothing reads it programmatically (`rg`).
- **Before implementation:** each bio is checked against the bio route's validation, and the presentation summary must stay equal.
- **Decision P-B (owner):** approve or decline. If declined, bios stay as they are.

### Class C (frozen fixture copy): deferral recommended

- Order descriptions, companion headlines, social messages, M09 posts and comments, and 李奶奶's bio can change only through a new fixture version.
- That means a v11→v12 copy migration with checksum and coherence updates, and amendments to accepted migration, checksum and reset tests. It is a schema-level change, not content-only.
- **Recommendation: defer.** Natural-voice candidates can be drafted later under a separate authorization (for example with the M11 freeze), excluding class D, which never changes.
- **Decision C (owner):** confirm the deferral.

---

## 5. Engineering constraints and allowlist (for the later implementation)

### 5.1 Changed-file allowlist (once authorized)

- **Copy:**
  - `src/presentation/dataset.ts`: the 29 string literals in COMMUNITY, `W3_POST` and REVIEWS;
  - with P-B, also a bios table and one build step that calls `PATCH /api/me/bio` per account persona.
  - No other line changes.
- **Photographs:**
  - the six files in §1.5;
  - the client components that render activity illustrations (identified in AUTH-VI-4; within the VI-4 T0 placement rules);
  - `NOTICE.md` (photo provenance and disclosure).
- **Tests:**
  - the §1.6 amendments, only if authorized;
  - new, separately scoped tests (no accepted test edited):
    - a dataset-copy test: no alias in community or review copy, disclosures present, every text passes screening;
    - a photo placement and disclosure spec.
- **Documentation:** this T0, the VI-4 report, and the status files.
- **Excluded:**
  - fixtures and schemas, migrations, reward rules, screening rules, authorization, the media route, the store, the server;
  - dependencies and CI;
  - every accepted test except the §1.6 lines.

### 5.2 Preserved, and checked

- Record identities and counts: 10 visits, 10 posts, 15 comments, 3 likes, 4 + 4 reviews.
- Authors, comment-to-post links, like targets.
- Day offsets and order within each day.
- Booking and negotiation facts, review stars and tags.
- Moderation outcomes: every post, comment and review `pass` / visible / sealed → released.
- Media associations (dataset posts carry none) and recipient consent.
- Reward eligibility, normalized-text uniqueness and daily caps.
- Points, growth, level, journal, notifications, coupons, owned and equipped items, goal, badge.

---

## 6. Verification proposal (implementation stage)

1. **Copy equivalence:**
   - a script compares the dataset before and after: identical structure, with only the approved 29 literals (plus P-B bios) different;
   - the dataset summary JSON is byte-equal to the accepted one.
2. **Focused tests:**
   - `rw-b3-presentation.test.ts` 20/20 unchanged;
   - the presentation, community, review and `vi2a` e2e specs;
   - the new copy and photo tests.
3. **Full regression:** typecheck, build, audit; Vitest and Playwright totals equal to the accepted counts plus the new tests.
4. **Asset integrity:**
   - the six SHA-256 values equal §1.2;
   - no other raster file under `src/`;
   - no metadata chunks;
   - no lifestyle file, source sheet, gallery, manifest or archive in the repository.
5. **Privacy:**
   - `rg` for 晨光同学 and 星河同学 in community and review copy: 0 hits;
   - no photograph on any companion or profile surface;
   - the disclosure rendered next to every photograph.
6. **Screenshots** of the real app (presentation dataset), zh/en × 375/1280:
   - the community feed and post detail with the new copy;
   - discovery with activity photographs;
   - messaging (unchanged fixture threads, shown for context);
   - the companion profile with released reviews.

---

## 7. Questions for the owner (STOP)

1. Approve §1 (v2 supersedes the v1 activity set; six runtime files including grocery for errand; lifestyle candidates only; `lake` deferred; the five identifiable catalogue items unchanged).
2. Authorize, or not, the §1.6 accepted-test amendments (`source-assets.ts` +6 entries; `vi3d-fix1-assets` items 1–2, 22 → 28).
3. Approve §3 (the 29 replacements), or supply `qingzhuzhu_npc_copy_v2.csv` for reconciliation.
4. Decision P-B (presentation bios through the existing API).
5. Decision C (defer fixture copy to a separate fixture-version authorization).

No push, backend change, database-policy change, accepted-test amendment, merge or deployment has occurred.
