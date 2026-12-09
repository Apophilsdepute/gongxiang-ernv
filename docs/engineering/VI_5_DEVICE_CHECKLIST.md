# VI-5 physical-device checklist (for the owner)

**Purpose:** the checks that a headless browser in a container cannot make. **Physical-device verification has NOT been performed by the implementing agent and is not claimed.** Record each item PASS / FAIL / NOT RUN, with the device, operating system and browser version.

**Setup:** the presentation server (`npm run presentation:build`, then `npm run presentation:serve`) on the classroom laptop. The server listens on loopback only; a phone reaches it only through a separately authorized arrangement. Without one, use the laptop alone, plus the browser's device emulation for the phone layout, and mark the phone items NOT RUN.

## A. Phone (iOS Safari and Android Chrome, portrait)

1. **Page layout.** The demo banner stays at the top. The bottom tab bar (社区 · 发现 · 发布 · 消息 · 我的) stays at the bottom. No sideways scrolling on 社区, 发现, 消息, 我的 or 奖励.
2. **Safe areas.** On a notched phone, the tab bar and the operator strip clear the home indicator, and no control sits under it.
3. **Keyboard and the composer.** Open a conversation, tap the message box, and type. The box and the 发送 button stay visible above the keyboard. Close the keyboard: the page returns without a gap. Repeat for 发布动态 and 发布陪伴需求.
4. **Dialogs.** Open the 发布 sheet and a confirmation dialog (for example, cancelling a draft). The page behind does not scroll. Closing returns to the same place.
5. **Text size.** Raise the system text size one or two steps. Chinese and English text wraps without overlapping; buttons stay tappable.
6. **Touch targets.** Each tab, the favourite heart and the like button responds to a single tap with no double activation.
7. **Photographs.** Community photographs and the companion portraits load sharp, uncropped where intended, with the "AI生成" label readable.

## B. Mascot playback (VI5-3-1…6)

1. **Greeting** on opening 奖励 (first time per persona in a session): plays once, then rests on the static original, with no jump on the last frame. On 社区 the hero mascot loops the gentle Idle; on an empty 发现 search or empty 收藏 it shows Think.
2. **Celebrate** after a points-shop purchase: plays once, then rests. A failed or refused purchase does not trigger it.
3. **Walk** shows only while 奖励 is genuinely loading (it may not appear on a fast laptop; that is expected).
4. **Frequency:** Greeting does not replay when you revisit 奖励 in the same session (it shows Idle instead); there is at most one animated mascot per screen.
5. **Small screens:** the mascot is not clipped at 320–375 px width.
6. **Reduced motion:** with "Reduce motion" on (iOS: Accessibility → Motion; Android: Remove animations; Windows: Settings → Accessibility → Visual effects → Animation effects off), every mascot is the still original and nothing moves.
7. **Performance:** scrolling 社区 with the mascot on screen stays smooth on the oldest phone available; leaving the screen stops the animation (battery).

## C. Classroom laptop and projector

1. **Widths:** at 1280–1920 px the sidebar shows the app icon, 青助助 and 两代一带; the content is centred. At about 800 px (a narrow window) the bottom tab bar returns.
2. **Projector:** banner, labels and the 13 px metadata are readable from the back row (M01 AC8, still pending).
3. **Keyboard only:** Tab moves through the sidebar, then the content, with a visible green focus ring. Enter on a category chip selects it. Esc closes the 发布 sheet.
4. **Browsers:** repeat the walkthrough's first five steps in Edge and Chrome on Windows (and Safari on macOS if used).
5. **Rebuild before class:** `npm run presentation:build` prints the summary (小陈 302 points / 502 growth / level 2); `presentation:serve` answers on `http://127.0.0.1:8803`.
