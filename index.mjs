import {connectGameFiles} from '@webos/learning-game-core/workspace';
import {WordWeaverSession} from './model.mjs';
import {computeLayout} from './layout.mjs';

function createElement(host, tag, className, text) {
  if (host?.ui?.make) {
    return host.ui.make(tag, className, text);
  }
  if (typeof document !== 'undefined') {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  }
  return {
    tagName: tag.toUpperCase(),
    className: className || '',
    dataset: {},
    children: [],
    style: {},
    append(...kids) { this.children.push(...kids); },
    replaceChildren(...kids) { this.children = kids ? [...kids] : []; },
    setAttribute() {},
    removeAttribute() {},
    classList: { add() {}, remove() {}, contains() { return false; } },
    addEventListener() {},
    removeEventListener() {}
  };
}

export function mount(host, options = {}) {
  const root = createElement(host, 'div', 'window-content word-weaver-app');

  let session = new WordWeaverSession(`weaver-${Date.now()}`);
  let selectedSlot = null;
  let disposed = false;
  let resizeObserver = null;

  // Header
  const header = createElement(host, 'header', 'weaver-header');
  const titleGroup = createElement(host, 'div', 'weaver-title-group');
  const title = createElement(host, 'h1', 'weaver-title', 'Word Weaver');
  titleGroup.append(title);

  const stats = createElement(host, 'div', 'weaver-stats');
  const progressBadge = createElement(host, 'span', 'weaver-badge badge-progress');
  const starsBadge = createElement(host, 'span', 'weaver-badge badge-stars');
  const scoreBadge = createElement(host, 'span', 'weaver-badge badge-score');

  stats.append(progressBadge, starsBadge, scoreBadge);
  header.append(titleGroup, stats);

  // Main Container
  const main = createElement(host, 'main', 'weaver-main');

  // Definition Clue Card
  const clueCard = createElement(host, 'section', 'weaver-card clue-card');
  const clueTitle = createElement(host, 'h3', 'clue-title', 'Definition Clue');
  const clueText = createElement(host, 'p', 'clue-text');
  clueCard.append(clueTitle, clueText);

  // Word Slots Section
  const slotsSection = createElement(host, 'section', 'weaver-slots-section');
  slotsSection.setAttribute?.('aria-label', 'Word Target Slots');
  const slotsRow = createElement(host, 'div', 'weaver-slots-row');
  slotsSection.append(slotsRow);

  // Available Letter Tiles Pool
  const tilesSection = createElement(host, 'section', 'weaver-tiles-section');
  tilesSection.setAttribute?.('aria-label', 'Available Letter Tiles');
  const tilesPool = createElement(host, 'div', 'weaver-tiles-pool');
  tilesSection.append(tilesPool);

  const feedback = createElement(host, 'p', 'weaver-feedback');
  feedback.setAttribute('role', 'status');
  feedback.setAttribute('aria-live', 'polite');
  feedback.setAttribute('aria-atomic', 'true');

  const controls = createElement(host, 'footer', 'weaver-controls');
  const hintBtn = createElement(host, 'button', 'weaver-btn weaver-btn-secondary', 'Hint Letter');
  const submitBtn = createElement(host, 'button', 'weaver-btn weaver-btn-primary', 'Check Spelling');
  const newGameBtn = createElement(host, 'button', 'weaver-btn weaver-btn-outline', 'New Words');

  controls.append(hintBtn, submitBtn, newGameBtn);
  main.append(clueCard, slotsSection, tilesSection, feedback);
  root.append(header, main, controls);

  function firstEmpty() {
    const revealed = session.revealed;
    return session.slots.findIndex((tile, i) => tile === null && revealed[i] === null);
  }

  function focusTile() {
    const tile = tilesPool.querySelector?.('button:enabled');
    (tile || submitBtn).focus?.();
  }

  hintBtn.onclick = () => {
    if (disposed || session.phase !== 'solve' || firstEmpty() < 0) return;
    const {slot, letter} = session.hint();
    selectedSlot = null;
    const next = firstEmpty() < 0 ? 'Check your spelling.' : 'This letter stays in place.';
    render(`Hint: letter ${slot + 1} is ${letter.toUpperCase()}. ${next}`);
    if (firstEmpty() < 0) submitBtn.focus?.();
  };

  submitBtn.onclick = () => {
    if (disposed || session.phase !== 'solve') return;
    const missing = firstEmpty();
    if (missing >= 0) {
      selectedSlot = missing;
      render(`Letter ${missing + 1} is empty. Choose a tile to fill it.`);
      slotsRow.children[missing].focus?.();
      return;
    }
    const word = session.word.toUpperCase();
    const result = session.submit();
    selectedSlot = null;
    if (result.correct) {
      render(`Correct! ${word} earns ${result.reward} points.`);
    } else {
      render(`Check letter ${result.mismatch + 1}. You used ${result.attempted.toUpperCase()}. Try again with the returned tiles.`);
    }
    if (result.done) newGameBtn.focus?.();
    else focusTile();
  };

  function restore(snapshot) {
    session = WordWeaverSession.fromSave(snapshot);
    selectedSlot = null;
    render();
  }

  newGameBtn.onclick = () => {
    if (disposed) return false;
    const snapshot = new WordWeaverSession(`weaver-${Date.now()}`).encodeSave();
    if (files.newDocument) return files.newDocument(snapshot);
    if (host?.storage?.workspaceFileContext) return false;
    restore(snapshot);
    return true;
  };

  function handleSlotClick(slot) {
    if (disposed || session.phase !== 'solve' || session.revealed[slot] !== null) return;
    const tile = session.slots[slot];
    if (tile !== null) session.returnTile(tile);
    selectedSlot = slot;
    render(`Choose a tile for letter ${slot + 1}.`);
    focusTile();
  }

  function renderSlots() {
    slotsRow.replaceChildren();
    const {slots, revealed, tiles} = session.state;
    slots.forEach((tileId, idx) => {
      const box = createElement(host, 'button', 'weaver-slot');
      const label = `Letter slot ${idx + 1}`;
      if (revealed[idx] !== null) {
        box.classList?.add('slot-revealed');
        box.textContent = revealed[idx].toUpperCase();
        box.disabled = true;
        box.setAttribute('aria-label', label + ', ' + box.textContent + ', hint');
      } else if (tileId !== null) {
        box.classList?.add('slot-filled');
        box.textContent = tiles.find(t => t.id === tileId).letter.toUpperCase();
        box.setAttribute('aria-label', label + ', ' + box.textContent + ', remove');
      } else {
        box.classList?.add('slot-empty');
        box.textContent = '_';
        box.setAttribute('aria-label', label + ', empty');
        box.setAttribute('aria-pressed', String(idx === selectedSlot));
      }
      box.onclick = () => handleSlotClick(idx);
      slotsRow.append(box);
    });
  }

  function renderTiles() {
    tilesPool.replaceChildren();
    const {tiles, revealed} = session.state;
    const next = selectedSlot ?? firstEmpty();
    // Reserve one physical tile per hint, including repeated letters.
    const reserved = revealed.filter(Boolean);
    for (const t of tiles) {
      const btn = createElement(host, 'button', 'weaver-tile', t.letter.toUpperCase());
      const hint = reserved.indexOf(t.letter);
      if (t.placedAt !== null || hint >= 0) {
        if (t.placedAt === null) reserved.splice(hint, 1);
        btn.classList?.add('tile-placed');
        btn.disabled = true;
      } else {
        btn.disabled = next < 0;
        btn.onclick = () => {
          if (disposed || btn.disabled || session.phase !== 'solve') return;
          session.place(t.id, next);
          selectedSlot = null;
          render();
          focusTile();
        };
      }
      tilesPool.append(btn);
    }
  }

  function render(message) {
    if (disposed) return;
    const state = session.state;
    progressBadge.textContent = `Word ${Math.min(state.index + 1, 8)} / 8`;
    starsBadge.textContent = `${session.stars} stars`;
    scoreBadge.textContent = `Score: ${session.score}`;

    const done = session.phase === 'done';
    hintBtn.disabled = done || firstEmpty() < 0;
    submitBtn.disabled = done;
    slotsSection.hidden = tilesSection.hidden = done;
    if (done) {
      feedback.textContent = message || 'Choose New Words for another round.';
      clueTitle.textContent = 'All 8 words complete!';
      clueText.textContent = `You spelled all 8 words with ${session.stars} stars and a score of ${session.score}.`;
      slotsRow.replaceChildren();
      tilesPool.replaceChildren();
      return;
    }

    clueTitle.textContent = `Definition (Length: ${session.word?.length || 0} letters)`;
    clueText.textContent = session.currentDefinition;
    feedback.textContent = message || (firstEmpty() < 0
      ? 'Check your spelling or select a letter to replace it.'
      : 'Choose tiles to spell the word. Select a slot to change a letter.');

    renderSlots();
    renderTiles();
  }

  const files = connectGameFiles(host, {
    header,
    id: 'word-weaver',
    title: 'Word Weaver',
    serialize: () => session.encodeSave(),
    restore,
  });

  render();

  if (typeof ResizeObserver !== 'undefined' && root.getBoundingClientRect) {
    resizeObserver = new ResizeObserver(([entry]) => {
      const {width, height} = entry.contentRect;
      const layout = computeLayout(width, height);
      if (root.dataset) root.dataset.tier = layout.tier;
    });
    resizeObserver.observe(root);
  }

  return {
    element: root,
    get session() { return session; },
    ready: files.ready,
    requestClose: files.requestClose,
    dispose() {
      files.dispose?.();
      disposed = true;
      resizeObserver?.disconnect();
      resizeObserver = null;
      root.replaceChildren?.();
    }
  };
}
