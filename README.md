# Word Weaver

Read the definition and choose letter tiles to spell each of eight words. Select a slot to replace a letter or fill a gap. **Hint Letter** reveals the first open letter and locks it in place. A hint reduces the points available for this word.

**Check Spelling** points to the first gap without counting an attempt. A wrong spelling returns the movable tiles and identifies the first mismatch. Keep going with the same clue and any hint letters.

![Gameplay in a desktop WebOS window](docs/desktop.png)

[Phone view](docs/phone.png) · [Game rules](docs/CORE-RULES.md)

An earlier release candidate opened from Games → Learning & Strategy. The browser check played a turn and closed the window on phone, 1080p and 4K layouts. These screenshots show synthetic gameplay.

Run the native suite in the WebOS npm workspace with `node --test tests/*.test.mjs` from this directory.

Use **Game files → Save** to keep a round as `.word-weaver.json`. Open that file from WebOS Files to continue playing. Anon files last for this browser tab. Register before leaving to keep them in your account.

**New Words** asks before discarding unsaved progress. After a restart the game has no filename. Save it under a new name to keep the original file. WebOS needs the learning-game-core workspace adapter with `newDocument` for this behavior.

The Node tests cover tile placement, incomplete and incorrect words, duplicate letters, help, feedback, saves, workspace transfers and cancelled restarts with an in-memory host. See the browser results below.

## WebOS compatibility review · 15 December 2026

In the sampled production build (`c3fc00c1`), checking an empty word counted an attempt without showing feedback. The preview (`62d69195`) points to the first gap without changing the saved round. Hint letters stay locked through retries. **New Words** starts an untitled puzzle and protects the previous file.

All 14 Node tests passed with learning-game-core `d7a77e4a`. They covered partial words, repeated letters, hints, completion and file recovery in memory.

The guest preview passed six automated Chromium runs on NVIDIA hardware and SwiftShader software rendering at 390, 820 and 1366 pixels wide. The tests checked incomplete entries and finished all eight words. The first task appeared in 0.79–1.13 seconds after launch on the test host. The two smaller layouts used touch emulation. A separate signed-in run saved progress on NVIDIA hardware. A fresh SwiftShader session recovered the same visible progress and downloaded identical file bytes through Files. Physical mobile devices, agent commands and this build on the public site still need separate checks.

The tested tasks worked with software rendering. The browser tests checked the graphics adapter independently with WebGL pixel readbacks. They do not establish a hardware GPU requirement.

**Agent and transfer behavior.** Use the visible controls in a shared session. The offline checks found that calling the model directly can change the save without updating the screen. No standalone agent command interface is certified.

Save a new round under a free filename before transferring it. In an in-memory Files test, saving and the workspace transfer callback produced identical bytes for the same progress. The test also confirmed that a stale revision or changed account blocks an update. A live transfer between devices remains unverified.
