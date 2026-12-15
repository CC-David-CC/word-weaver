# Word Weaver

Read the definition and choose letter tiles to spell each of eight words. Select a slot to replace a letter or fill a gap. **Hint Letter** reveals the first open letter and locks it in place. A hint reduces the points available for this word.

**Check Spelling** points to the first gap without counting an attempt. A wrong spelling returns the movable tiles and identifies the first mismatch. Keep going with the same clue and any hint letters.

![Gameplay in a desktop WebOS window](docs/desktop.png)

[Phone view](docs/phone.png) · [Game rules](docs/CORE-RULES.md)

An earlier release candidate opened from Games → Learning & Strategy. The browser check played a turn and closed the window on phone, 1080p and 4K layouts. These screenshots show synthetic gameplay.

Run the native suite in the WebOS npm workspace with `node --test tests/*.test.mjs` from this directory.

Use **Game files → Save** to keep a round as `.word-weaver.json`. Open that file from WebOS Files to continue playing. Anon files last for this browser tab. Register before leaving to keep them in your account.

**New Words** asks before discarding unsaved progress. After a restart the game has no filename. Save it under a new name to keep the original file. WebOS needs the learning-game-core workspace adapter with `newDocument` for this behavior.

The Node tests cover tile placement, incomplete and incorrect words, duplicate letters, help, feedback, saves, workspace transfers and cancelled restarts with an in-memory host. Updated browser and device coverage remains to be verified.
