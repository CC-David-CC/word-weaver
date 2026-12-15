import assert from 'node:assert/strict';
import test from 'node:test';
import {mount} from '../index.mjs';
import {WordWeaverSession} from '../model.mjs';

class Element {
  children = [];
  classList = {add: name => { this.className += ' ' + name; }};
  focus() { globalThis.document.activeElement = this; }
  querySelector(selector) {
    assert.equal(selector, 'button:enabled');
    return this.children.find(el => el.tag === 'button' && !el.disabled);
  }
  constructor(tag, className = '', textContent = '') {
    Object.assign(this, {tag, className, textContent});
  }
  append(...children) {
    for (const child of children) {
      child.parentElement = this;
      this.children.push(child);
    }
  }
  replaceChildren(...children) { this.children = []; this.append(...children); }
  addEventListener(name, action) { this['on' + name] = action; }
  setAttribute(name, value) { this[name] = value; }
  all() { return [this, ...this.children.flatMap(child => child.all())]; }
}

async function open(t, original = new WordWeaverSession('spelling')) {
  const previous = globalThis.document;
  globalThis.document = {createElement: tag => new Element(tag)};
  t.after(() => {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  });
  const owner = 'player', path = 'Rounds/First.word-weaver.json', sha256 = '1'.repeat(64);
  let session = {};
  const saved = original.encodeSave();
  const data = new Map([[path, {sha256, data: saved}]]);
  const writes = [], prompts = [], confirms = [];
  let discard = false, leaf, flush;
  const context = {
    owner, valid: () => true,
    registerFileWriter(fn) { flush = fn; return () => { flush = undefined; }; },
    files: {
      async read(key) { return data.get(key); },
      async write(key, blob, expected) {
        writes.push([key, expected]);
        assert.equal(blob.type, 'application/json');
        if ((data.get(key)?.sha256 ?? null) !== expected) throw Error('File already exists.');
        const record = {sha256: '2'.repeat(64), data: await blob.text()};
        data.set(key, record);
        return record;
      }
    }
  };
  const host = {
    w: {launchContext: {owner, path, sha256, storage: 'account'}},
    session: () => session,
    storage: {
      workspaceOwner: () => owner,
      workspaceFileContext: async () => context,
      pickWorkspaceFile: async () => '/Rounds'
    },
    ui: {
      make: (...args) => new Element(...args),
      confirm: async message => { confirms.push(message); return discard; },
      prompt: async (message, options) => { prompts.push(options.value); return leaf; }
    },
    desktop: {
      updateAccountFileBinding(w, binding) {
        assert.equal(binding.owner, owner);
        if (binding.path === null) {
          assert.equal(binding.sha256, null);
          delete w.launchContext;
        } else w.launchContext = {storage: 'account', ...binding};
      }
    }
  };
  const app = mount(host);
  await app.ready;
  t.after(() => app.dispose());
  const find = predicate => app.element.all().find(predicate);
  const click = label => find(el => el.tag === 'button' && el.textContent === label).onclick();
  const status = find(el => el.role === 'status' && el.parentElement.tag === 'details');
  assert.equal(status.textContent, 'Opened First.word-weaver.json');
  return {
    app, status, path, data, saved, writes, prompts, confirms, find, click, host,
    expire() { session = {}; },
    slots: () => app.element.all().filter(el => el.className.split(' ').includes('weaver-slot')),
    tiles: () => app.element.all().filter(el => el.className.split(' ').includes('weaver-tile')),
    feedback: find(el => el.className === 'weaver-feedback'),
    discard: () => { discard = true; },
    bound: () => host.w.launchContext?.path,
    transfer: () => flush(),
    async save(name) { leaf = name; click('Save'); await new Promise(resolve => setImmediate(resolve)); }
  };
}

function put(f, letter) {
  const tile = f.tiles().find(el => !el.disabled && el.textContent === letter.toUpperCase());
  assert.ok(tile, 'Available tile for ' + letter);
  tile.onclick();
}

function spell(f) {
  const session = f.app.session;
  const word = session.word;
  for (let i = 0; i < word.length; i++) {
    if (!session.revealed[i] && !session.slots[i]) put(f, word[i]);
  }
  assert.equal(f.slots().map(el => el.textContent).join(''), word.toUpperCase());
  f.click('Check Spelling');
  assert.match(f.feedback.textContent, /Correct!/);
}

test('empty and partial checks focus the first gap without changing the saved round', async t => {
  const f = await open(t);
  assert.equal(f.feedback.role, 'status');
  assert.equal(f.feedback['aria-live'], 'polite');
  for (const missing of [0, 1]) {
    const snapshot = f.app.session.encodeSave();
    assert.throws(() => f.app.session.submit(), /Fill every slot/);
    assert.equal(f.app.session.encodeSave(), snapshot);
    f.click('Check Spelling');
    assert.match(f.feedback.textContent, new RegExp('Letter ' + (missing + 1) + ' is empty'));
    assert.equal(document.activeElement, f.slots()[missing]);
    assert.equal(f.app.session.encodeSave(), snapshot);
    assert.equal(f.app.session.report.attempts, 0);
    assert.equal(await f.app.requestClose(), true);
    if (missing === 0) {
      assert.deepEqual(f.writes, []);
      put(f, f.app.session.word[0]);
      await f.save();
    }
  }
  assert.deepEqual(f.confirms, []);
  assert.equal(f.writes.length, 1);
});

test('select a slot, place and remove a letter, then use a hint and correct a wrong guess', async t => {
  const f = await open(t);
  const word = f.app.session.word;
  f.slots()[2].onclick();
  put(f, word[2]);
  assert.equal(f.slots()[2].textContent, word[2].toUpperCase());
  f.slots()[2].onclick();
  assert.equal(f.slots()[2].textContent, '_');
  f.click('Hint Letter');
  assert.equal(f.slots()[0].textContent, word[0].toUpperCase());
  assert.equal(f.slots()[0].disabled, true);
  assert.match(f.feedback.textContent, /Hint: letter 1/);
  assert.equal(f.tiles().filter(el => el.disabled).length, 1);
  await f.save();
  const restored = WordWeaverSession.fromSave(f.data.get(f.path).data);
  assert.equal(restored.revealed[0], word[0]);
  const bad = f.tiles().find(el => !el.disabled && !word.includes(el.textContent.toLowerCase()));
  bad.onclick();
  for (const letter of word.slice(2)) put(f, letter);
  assert.equal(f.find(el => el.textContent === 'Hint Letter').disabled, true);
  const full = f.app.session.encodeSave();
  f.click('Hint Letter');
  assert.equal(f.app.session.encodeSave(), full);
  f.click('Check Spelling');
  assert.match(f.feedback.textContent, /Check letter 2/);
  assert.equal(f.app.session.state.mistakes, 1);
  assert.equal(f.app.session.revealed[0], word[0]);
  assert.ok(f.app.session.slots.every(id => id === null));
  spell(f);
  assert.equal(f.app.session.score, 13);
});

test('repeated letters, whole-word hints, completion and a reopened final report', async t => {
  let seed = 0, start;
  do { start = new WordWeaverSession('word-' + seed++); } while (start.word !== 'river' && seed < 100);
  assert.equal(start.word, 'river');
  const f = await open(t, start);
  f.click('Hint Letter');
  assert.equal(f.tiles().filter(el => !el.disabled && el.textContent === 'R').length, 1);
  spell(f);
  const length = f.app.session.word.length;
  for (let i = 0; i < length; i++) f.click('Hint Letter');
  assert.equal(document.activeElement.textContent, 'Check Spelling');
  assert.ok(f.tiles().every(el => el.disabled));
  for (let i = 1; i < 8; i++) spell(f);
  assert.equal(f.app.session.phase, 'done');
  assert.equal(f.app.session.state.attempts, 8);
  assert.equal(f.find(el => el.textContent === 'Hint Letter').disabled, true);
  assert.equal(f.find(el => el.textContent === 'Check Spelling').disabled, true);
  assert.equal(document.activeElement.textContent, 'New Words');
  await f.save();
  assert.deepEqual(WordWeaverSession.fromSave(f.data.get(f.path).data).state, f.app.session.state);
});

test('cancel keeps the saved round, discard detaches it, and only a fresh file can be written', async t => {
  const f = await open(t);
  f.click('Hint Letter');
  const dirty = f.app.session.encodeSave();
  assert.equal(await f.click('New Words'), false);
  assert.equal(f.app.session.encodeSave(), dirty);
  assert.equal(f.bound(), f.path);
  f.discard();
  assert.equal(await f.click('New Words'), true);
  assert.deepEqual(f.confirms, Array(2).fill('Discard unsaved game progress?'));
  assert.equal(f.status.textContent, '');
  assert.equal(f.bound(), undefined);
  assert.equal(f.app.session.state.hintsUsed, 0);
  (await f.transfer())();
  f.click('Hint Letter');
  await assert.rejects(f.transfer(), /Save your game/);
  await f.save(null);
  assert.deepEqual(f.writes, []);
  await f.save('First');
  assert.match(f.status.textContent, /already exists/);
  assert.equal(f.bound(), undefined);
  await f.save('Second');
  assert.deepEqual(f.prompts, Array(3).fill('Word Weaver.word-weaver.json'));
  const next = 'Rounds/Second.word-weaver.json';
  assert.equal(f.bound(), next);
  spell(f);
  (await f.transfer())();
  assert.deepEqual(f.writes, [[f.path, null], [next, null], [next, '2'.repeat(64)]]);
  assert.equal(f.data.get(f.path).data, f.saved);
  assert.equal(f.data.get(next).data, f.app.session.encodeSave());
});

test('a pending discard cannot reset changed progress or a previous session', async t => {
  const f = await open(t);
  f.click('Hint Letter');
  let resolve;
  f.host.ui.confirm = () => new Promise(done => { resolve = done; });
  const pending = f.click('New Words');
  assert.equal(await f.click('New Words'), false);
  f.click('Hint Letter');
  resolve(true);
  assert.equal(await pending, false);
  assert.equal(f.app.session.state.hintsUsed, 2);
  const stale = f.click('New Words');
  f.expire();
  resolve(true);
  assert.equal(await stale, false);
  assert.equal(f.bound(), f.path);
  assert.deepEqual(f.writes, []);
});

test('a corrupted save cannot place a tile behind a hint', () => {
  const game = new WordWeaverSession('invalid');
  game.place(game.tiles[0].id, 0);
  const save = JSON.parse(game.encodeSave());
  save.payload.revealed[0] = game.word[0];
  assert.throws(() => WordWeaverSession.fromSave(JSON.stringify(save)), /Invalid revealed letter/);
});
