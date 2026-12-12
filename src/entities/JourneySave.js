import { FIRST_SHRINE_ID, SCHOOL_SECONDS, fishingHabitat } from './ShrineFishing.js';

const JOURNEY_VERSION = 1;
export const JOURNEY_SAVE_KEY = 'song-hoa-journey-v1';

function isId(value) {
  return typeof value === 'string' && value.length > 0;
}

function isPoint(value) {
  return Number.isFinite(value?.x) && Number.isFinite(value?.z);
}

function isSchool(school, firstLaunchPending) {
  return isId(school?.id) && isPoint(school)
    && (school.source === 'shrine' || school.source === 'ruin')
    && ((firstLaunchPending === true && school.id === FIRST_SHRINE_ID && school.source === 'shrine' && school.remainingSeconds === null)
      || (Number.isFinite(school.remainingSeconds) && school.remainingSeconds > 0 && school.remainingSeconds <= SCHOOL_SECONDS))
    && (school.lastDive === null || isPoint(school.lastDive));
}

function isJourney(snapshot) {
  return snapshot?.version === JOURNEY_VERSION
    && Number.isFinite(snapshot.seed)
    && isPoint(snapshot.boat) && Number.isFinite(snapshot.boat.heading)
    && typeof snapshot.boat.lanternOn === 'boolean'
    && Array.isArray(snapshot.litShrineIds) && snapshot.litShrineIds.every(isId)
    && Array.isArray(snapshot.visitedRuinsIds) && snapshot.visitedRuinsIds.every(isId)
    && (snapshot.firstLaunchPending === undefined || typeof snapshot.firstLaunchPending === 'boolean')
    && Array.isArray(snapshot.fishingSchools)
    && snapshot.fishingSchools.every((school) => isSchool(school, snapshot.firstLaunchPending));
}

export function readJourneySave(storage) {
  try {
    const store = storage === undefined ? globalThis.localStorage : storage;
    const snapshot = JSON.parse(store.getItem(JOURNEY_SAVE_KEY));
    return isJourney(snapshot) ? snapshot : null;
  } catch {
    return null;
  }
}

export function writeJourneySave(storage, snapshot) {
  try {
    if (!isJourney(snapshot)) return false;
    const store = storage === undefined ? globalThis.localStorage : storage;
    store.setItem(JOURNEY_SAVE_KEY, JSON.stringify(snapshot));
    return true;
  } catch {
    // Storage can be denied or full; the current session still works.
    return false;
  }
}

export function captureJourney({ seed, boat, shrines, shrineFishing }, elapsed) {
  if (!Number.isFinite(elapsed)) return null;
  const fishingSchools = [];
  for (const [id, { x, z, source, until, lastDive }] of shrineFishing.schools) {
    if (until !== null && until <= elapsed) continue;
    fishingSchools.push({
      id, x, z, source,
      // Store game time that remains, independent of the next session's clock.
      remainingSeconds: until === null ? null : Math.min(until - elapsed, SCHOOL_SECONDS),
      lastDive: lastDive ? { x: lastDive.x, z: lastDive.z } : null,
    });
  }

  const snapshot = {
    version: JOURNEY_VERSION,
    seed,
    boat: { x: boat.position.x, z: boat.position.z, heading: boat.heading, lanternOn: boat.lanternOn },
    litShrineIds: [...shrines.litIds],
    visitedRuinsIds: [...shrineFishing.visitedRuins],
    firstLaunchPending: shrineFishing.firstLaunchPending,
    fishingSchools,
  };
  return isJourney(snapshot) ? snapshot : null;
}

export function restoreFishingSchools(shrineFishing, snapshot, elapsed) {
  if (!isJourney(snapshot) || !Number.isFinite(elapsed)) return;
  shrineFishing.reset();
  shrineFishing.firstLaunchPending = snapshot.firstLaunchPending
    ?? (snapshot.litShrineIds.length === 0 && snapshot.visitedRuinsIds.length === 0);
  for (const id of snapshot.visitedRuinsIds) shrineFishing.visitedRuins.add(id);

  for (const { id, x, z, source, remainingSeconds, lastDive } of snapshot.fishingSchools) {
    const school = { x, z, source, habitat: fishingHabitat({ id, x, z }, source), until: remainingSeconds === null ? null : elapsed + remainingSeconds };
    if (lastDive) school.lastDive = { ...lastDive };
    shrineFishing.schools.set(id, school);
  }
}
