import { FISH_SPECIES } from '../entities/FishSpecies.js';
import { createFishModel } from '../entities/FishModel.js';
import { formatWeight, personalBests, readFishLog } from '../entities/FishLog.js';
import { TREASURES } from '../entities/Treasures.js';
import { createTreasureModel } from '../entities/TreasureModel.js';
import { COMPLETION_SCRIPTS, completedObjectives, rollTreasure, treasureOdds } from '../entities/CollectionProgress.js';
import { CollectiblePreview } from '../scene/CollectiblePreview.js';
import narrationClips from '../audio/NarrationClips.json';

const FISH_KEY = 'song-hoa-catches';
const TREASURE_KEY = 'song-hoa-treasures';
const fishByName = new Map(FISH_SPECIES.map((fish) => [fish.name, fish]));
const treasureById = new Map(TREASURES.map((treasure) => [treasure.id, treasure]));
const percent = new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 1 });
const el = (id) => document.getElementById(id);

function readSave(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

function writeSave(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be disabled; the books still work for this session.
  }
}

function journalRow(title, detail, value, inspect) {
  const row = document.createElement('li');
  const content = inspect ? document.createElement('button') : document.createElement('div');
  content.className = 'journal-row';
  if (inspect) {
    content.type = 'button';
    content.addEventListener('click', inspect);
  }
  const label = document.createElement('span');
  const heading = document.createElement('strong');
  heading.textContent = title;
  label.append(heading);
  if (detail) {
    const subtitle = document.createElement('small');
    subtitle.textContent = detail;
    label.append(subtitle);
  }
  const amount = document.createElement('span');
  amount.className = 'journal-value';
  amount.textContent = value;
  content.append(label, amount);
  row.append(content);
  return row;
}

export class CollectionJournal {
  constructor(playNarration) {
    this.playNarration = playNarration;
    this.fishBook = el('catch-book');
    this.treasureBook = el('treasure-book');
    this.fishPreviewHost = el('fish-preview');
    this.treasurePreviewHost = el('treasure-preview');
    this.rewardPreviewHost = el('reward-preview');
    this.reveal = el('reward-reveal');
    this.revealName = el('reward-name');
    this.revealDetail = el('reward-detail');
    this.revealScript = el('reward-script');
    this.preview = new CollectiblePreview();
    this.models = new Map();

    this.catches = readFishLog(readSave(FISH_KEY));
    this.species = new Set(this.catches.map(({ species }) => species));
    this.bestWeights = personalBests(this.catches);
    const saved = readSave(TREASURE_KEY);
    this.treasures = new Set(Array.isArray(saved?.found) ? saved.found.filter((id) => treasureById.has(id)) : []);
    this.completed = new Set(Array.isArray(saved?.completed) ? saved.completed : []);
    this.rewards = [];
  }

  get open() {
    return this.fishBook.open || this.treasureBook.open;
  }

  rollTreasure(source) {
    return rollTreasure(TREASURES, this.treasures, Math.random, source);
  }

  record(entry) {
    const release = entry.treasureId ? this.recordTreasure(entry.treasureId) : this.recordFish(entry);
    for (const goal of completedObjectives(FISH_SPECIES, this.species, TREASURES, this.treasures)) {
      if (this.completed.has(goal)) continue;
      this.completed.add(goal);
      this.rewards.push({ ...COMPLETION_SCRIPTS[goal], detail: '', seconds: 10, voice: narrationClips[`ending:${goal}`] });
    }
    writeSave(TREASURE_KEY, { found: [...this.treasures], completed: [...this.completed] });
    if (this.fishBook.open) {
      this.selectedFish ??= this.catches.at(-1);
      this.renderFish();
    }
    if (this.treasureBook.open) {
      this.selectedTreasure ??= [...this.treasures].at(-1);
      this.renderTreasures();
    }
    return release;
  }

  recordFish({ species, grams }) {
    const released = this.species.has(species);
    const record = grams > (this.bestWeights.get(species) ?? 0);
    const fish = fishByName.get(species);
    if (record) this.bestWeights.set(species, grams);
    this.species.add(species);
    this.catches.push({ species, grams, released });
    writeSave(FISH_KEY, this.catches);
    this.rewards.push({
      title: fish?.localName ?? species,
      detail: `${species} · ${formatWeight(grams)} · ${released ? 'Released' : 'Kept'}${record ? ' · Personal best' : ''}`,
      script: fish?.script ?? '',
      item: fish,
      kind: 'fish',
      seconds: 7,
      voice: narrationClips[`fish:${species}`]
    });
    return released;
  }

  recordTreasure(id) {
    const item = treasureById.get(id);
    if (!item || this.treasures.has(id)) return false;
    this.treasures.add(id);
    this.rewards.push({
      title: item.name, detail: item.rarity, script: item.script, item, kind: 'treasure', seconds: 8,
      voice: narrationClips[`treasure:${id}`]
    });
    return false;
  }

  openFishBook() {
    this.selectedFish ??= this.catches.at(-1);
    this.renderFish();
    this.fishBook.showModal();
    this.syncPreview();
  }

  selectFish(species, grams) {
    this.selectedFish = { species, grams };
    const fish = fishByName.get(species);
    el('fish-inspector').hidden = !fish;
    if (!fish) return;
    el('fish-item-name').textContent = fish.localName;
    el('fish-item-weight').textContent = `${fish.name} · ${formatWeight(grams)}`;
    el('fish-item-script').textContent = fish.script;
  }

  renderFish() {
    const list = el('fish-collection');
    const history = el('catch-list');
    const select = (name, grams) => () => {
      this.selectFish(name, grams);
      this.syncPreview();
      el('fish-inspector').scrollIntoView({ block: 'nearest' });
    };
    const collectionRows = document.createDocumentFragment();
    const historyRows = document.createDocumentFragment();
    let found = 0;
    for (const { name, localName } of FISH_SPECIES) {
      const known = this.species.has(name);
      if (known) found++;
      const grams = this.bestWeights.get(name) ?? null;
      collectionRows.append(journalRow(localName, name, known ? formatWeight(grams) : 'Not caught',
        known ? select(name, grams) : null));
    }
    for (let i = this.catches.length - 1; i >= 0; i--) {
      const { species, grams, released } = this.catches[i];
      const status = typeof released === 'boolean' ? released ? 'Released' : 'Kept' : '';
      historyRows.append(journalRow(species, status, formatWeight(grams), fishByName.has(species) ? select(species, grams) : null));
    }
    list.replaceChildren(collectionRows);
    history.replaceChildren(historyRows);
    history.parentElement.hidden = this.catches.length === 0;
    el('empty-catch-book').hidden = this.catches.length > 0;
    el('fish-progress').textContent = `${found} of ${FISH_SPECIES.length} species found`;
    if (this.selectedFish) this.selectFish(this.selectedFish.species, this.selectedFish.grams);
    this.renderEndings('fish-endings', ['fish', 'all']);
  }

  openTreasureBook(source) {
    this.treasureSource = source === 'ruin' ? 'ruin' : 'shrine';
    this.selectedTreasure ??= [...this.treasures].at(-1);
    this.renderTreasures();
    this.treasureBook.showModal();
    this.syncPreview();
  }

  selectTreasure(id) {
    const item = treasureById.get(id);
    this.selectedTreasure = id;
    el('treasure-inspector').hidden = !item;
    if (!item) return;
    el('treasure-item-name').textContent = item.name;
    el('treasure-item-lore').textContent = item.lore;
    el('treasure-item-script').textContent = item.script;
  }

  renderTreasures() {
    const odds = treasureOdds(TREASURES, this.treasures, this.treasureSource);
    const byId = new Map(odds.map(({ item, chance }) => [item.id, chance]));
    el('treasure-progress').textContent = `${this.treasures.size} of ${TREASURES.length} treasures found`;
    el('treasure-chance').textContent = odds.length
      ? `${percent.format(odds.reduce((sum, entry) => sum + entry.chance, 0))} chance per hunt at ${this.treasureSource === 'ruin' ? 'ruins' : 'shrines'}. Ruins have better odds, and the odds rise as you find more.`
      : 'No treasures left undiscovered.';
    el('treasure-collection').replaceChildren(...TREASURES.map((item) => {
      const found = this.treasures.has(item.id);
      return journalRow(item.name, item.rarity, found ? 'Found' : percent.format(byId.get(item.id)), found ? () => {
        this.selectTreasure(item.id);
        this.syncPreview();
        el('treasure-inspector').scrollIntoView({ block: 'nearest' });
      } : null);
    }));
    this.selectTreasure(this.selectedTreasure);
    this.renderEndings('treasure-endings', ['treasure', 'all']);
  }

  renderEndings(host, goals) {
    const endings = goals.filter((goal) => this.completed.has(goal)).map((goal) => {
      const note = document.createElement('div');
      const title = document.createElement('strong');
      const script = document.createElement('p');
      title.textContent = COMPLETION_SCRIPTS[goal].title;
      script.className = 'river-script';
      script.textContent = COMPLETION_SCRIPTS[goal].script;
      note.append(title, script);
      return note;
    });
    el(host).replaceChildren(...endings);
  }

  clearReveals() {
    this.rewards.length = 0;
    this.currentReward = null;
    this.reveal.hidden = true;
    this.syncPreview();
  }

  update(dt, gameplayVisible) {
    if (gameplayVisible && !this.open) {
      if (this.currentReward) this.rewardTime -= dt;
      if (!this.currentReward || this.rewardTime <= 0) {
        this.currentReward = this.rewards.shift();
        if (this.currentReward) {
          const { title, detail, script, seconds, voice } = this.currentReward;
          this.revealName.textContent = title;
          this.revealDetail.textContent = detail;
          this.revealScript.textContent = script;
          this.rewardTime = voice ? Math.max(seconds, voice.seconds + 0.6) : seconds;
          if (voice) this.playNarration(`./audio/narration/${voice.file}`);
        }
      }
    }
    this.reveal.hidden = !gameplayVisible || this.open || !this.currentReward;
    this.rewardPreviewHost.hidden = !this.currentReward?.item;
    this.syncPreview();
    this.preview.update(dt);
  }

  syncPreview() {
    if (this.fishBook.open) {
      const fish = fishByName.get(this.selectedFish?.species);
      this.showPreview(this.fishPreviewHost, fish, 'fish');
    } else if (this.treasureBook.open) {
      const treasure = treasureById.get(this.selectedTreasure);
      this.showPreview(this.treasurePreviewHost, treasure, 'treasure');
    } else if (!this.reveal.hidden && this.currentReward?.item) {
      this.showPreview(this.rewardPreviewHost, this.currentReward.item, this.currentReward.kind);
    } else {
      this.showPreview(null);
    }
  }

  showPreview(host, item, kind) {
    const key = item ? `${kind}:${item.id ?? item.name}` : null;
    if (this.previewHost === host && this.previewKey === key) return;
    this.previewHost = host;
    this.previewKey = key;
    if (!key) {
      this.preview.hide();
      return;
    }
    if (!this.models.has(key)) this.models.set(key, kind === 'fish' ? createFishModel(item) : createTreasureModel(item));
    this.preview.show(host, this.models.get(key));
  }
}
