import assert from 'node:assert/strict';
import {
  BENCHMARK_GROOVE_GRAMMARS,
  COMPOSER_ID,
  COMPOSER_VERSION,
  COMPOSITION_SCHEMA_VERSION,
  PPQ,
  compileGrooveToParts,
  compileGrooveToPatterns,
  createMusicalContext,
  createSeedStreams,
  generateGrooveBlueprint,
  getCompositionProfile,
  getGrooveGrammar,
  listCompositionGenreIds,
  validateCompositionPlan,
  validateGrooveBlueprint,
} from '../src/composer';
import type { CompositionPlan } from '../src/composer';

const BENCHMARKS = ['hip-hop', 'ukg', 'house', 'dnb', 'psytrance'] as const;

// 1. 100-seed automated benchmark corpus (5 benchmark genres x 20 seeds each)
let corpusPassed = 0;
for (const genreId of BENCHMARKS) {
  const grammar = BENCHMARK_GROOVE_GRAMMARS[genreId];
  assert.ok(grammar, `Missing benchmark groove grammar: ${genreId}`);

  for (let i = 0; i < 20; i++) {
    const seed = `BM-${genreId.toUpperCase()}-${String(i + 1).padStart(2, '0')}`;
    const bp = generateGrooveBlueprint(genreId, seed, { barsPerPhrase: 8 });
    const report = validateGrooveBlueprint(bp, grammar);

    assert.equal(
      report.valid,
      true,
      `Groove validation failed for ${genreId} (${seed}): ${JSON.stringify(report.errors)}`
    );
    assert.equal(report.errors.length, 0);
    assert.ok(report.stats.uniqueBarSignatures >= 2, `${genreId} (${seed}) lacked phrase variation.`);
    if (bp.roles.ghost.length > 0) {
      assert.ok(
        report.stats.ghostMaxVelocity < report.stats.accentMinVelocity,
        `${genreId} (${seed}) ghost velocity exceeded anchor floor.`
      );
    }
    assert.ok(
      report.stats.maxAbsMicroOffset <= bp.timing.maxMicroOffsetTicks,
      `${genreId} (${seed}) microOffset exceeded limit.`
    );
    corpusPassed++;
  }
}
assert.equal(corpusPassed, 100, 'Expected full 100-seed benchmark corpus to pass.');

// 2. Determinism check
for (const genreId of BENCHMARKS) {
  const a = generateGrooveBlueprint(genreId, 'SS-DETERM-2026', { barsPerPhrase: 8 });
  const b = generateGrooveBlueprint(genreId, 'SS-DETERM-2026', { barsPerPhrase: 8 });
  assert.deepEqual(a, b, `Groove generation must be deterministic for ${genreId}.`);
}

// 3. Genre differentiation check
const hipHop = generateGrooveBlueprint('hip-hop', 'SS-DIFF-0001');
const ukg = generateGrooveBlueprint('ukg', 'SS-DIFF-0001');
const house = generateGrooveBlueprint('house', 'SS-DIFF-0001');
const dnb = generateGrooveBlueprint('dnb', 'SS-DIFF-0001');
const psy = generateGrooveBlueprint('psytrance', 'SS-DIFF-0001');

assert.ok(ukg.timing.amount > house.timing.amount, 'UKG should swing harder than house.');
assert.ok(hipHop.timing.amount > dnb.timing.amount, 'Hip-hop should swing harder than DnB.');
assert.equal(psy.timing.amount, 0, 'Psytrance should remain straight-quantized.');
assert.ok(
  psy.roles.bassPulse.length > house.roles.bassPulse.length,
  'Psytrance rolling 16th bass should have more hits than house offbeat bass.'
);
assert.ok(
  house.roles.kick.length >= 32 && psy.roles.kick.length === 32,
  'Four-on-the-floor genres must hold 4 kicks per bar across 8 bars.'
);
// Psytrance suppresses bass strictly on every kick downbeat (0, 4, 8, 12)
for (const ev of psy.roles.bassPulse) {
  const stepInBar = Math.round((ev.tick % 384) / 24);
  assert.notEqual(stepInBar % 4, 0, 'Psytrance bass pulse must stay clear of kick downbeats.');
}
// Lane-specific swing: kick downbeat locked while closed hats carry swing offset
assert.equal(
  hipHop.roles.kick.filter((k) => k.anchor && k.tick % 384 === 0).every((k) => k.microOffset === 0),
  true,
  'Downbeat kick anchors must stay locked at 0 offset.'
);
assert.ok(
  ukg.roles.closedHat.some((h) => h.microOffset > 0),
  'UKG closed hats must receive positive swing microOffsets.'
);

// 4. Stream isolation check (groove does not consume melody stream)
const streamsA = createSeedStreams('SS-ISOLATE-1');
const streamsB = createSeedStreams('SS-ISOLATE-1');
for (let i = 0; i < 50; i++) streamsA.melody.next();
const isoA = generateGrooveBlueprint('ukg', streamsA.masterSeed);
const isoB = generateGrooveBlueprint('ukg', streamsB.masterSeed);
assert.deepEqual(isoA, isoB);

// 5. All 35 genres produce valid blueprints via explicit genre identities
const allGenres = listCompositionGenreIds();
assert.equal(allGenres.length, 35);
for (const genreId of allGenres) {
  const bp = generateGrooveBlueprint(genreId, 'SS-ALL28-CHECK', { barsPerPhrase: 4 });
  const report = validateGrooveBlueprint(bp, getGrooveGrammar(genreId));
  assert.equal(
    report.valid,
    true,
    `Derived groove grammar failed for ${genreId}: ${JSON.stringify(report.errors)}`
  );
}

// 6. Compiles cleanly to 10-channel StepCell[] grid and valid Phase 1 CompositionPlan
const compiled16 = compileGrooveToPatterns(ukg, { startBar: 0, stepCount: 16 });
assert.ok(compiled16.patterns.sub.slice(0, 16).some((c) => c.active), 'Kick lane populated.');
assert.ok(compiled16.patterns.click.slice(0, 16).some((c) => c.active), 'Snare lane populated.');
assert.ok(compiled16.patterns.tone.slice(0, 16).some((c) => c.active), 'Hat lane populated.');
assert.ok(compiled16.patterns.byte.slice(0, 16).some((c) => c.active), 'Bass lane populated.');
assert.ok(compiled16.patterns.lead.slice(0, 16).every((c) => !c.active), 'Synth lead untouched.');
assert.equal(compiled16.microOffsets.sub?.length, 16);

const compiled32 = compileGrooveToPatterns(house, { startBar: 2, stepCount: 32 });
assert.equal(compiled32.patterns.sub.slice(0, 32).filter((c) => c.active).length >= 8, true);
assert.equal(compiled32.microOffsets.tone?.length, 32);

const ctx = createMusicalContext(getCompositionProfile('ukg'), 'SS-PLAN-INTEG');
const parts = compileGrooveToParts(ukg);
assert.equal(parts.length, 3);
const plan: CompositionPlan = {
  schemaVersion: COMPOSITION_SCHEMA_VERSION,
  ppq: PPQ,
  generator: { id: COMPOSER_ID, version: COMPOSER_VERSION, seed: ctx.seed, genreId: ctx.genreId },
  context: { bpm: ctx.bpm, swing: ctx.swing, kit: ctx.kit, meter: ctx.meter, key: ctx.key },
  harmony: [
    {
      id: 'h-1',
      startTick: 0,
      durationTicks: 384 * 8,
      symbol: 'i7',
      rootMidi: ctx.key.tonicMidi,
      quality: 'min7',
      inversion: 0,
      voicing: [ctx.key.tonicMidi, ctx.key.tonicMidi + 3, ctx.key.tonicMidi + 7, ctx.key.tonicMidi + 10],
    },
  ],
  motifs: [],
  parts,
  sections: [
    {
      id: 'sec-groove',
      name: 'Groove',
      startBar: 0,
      lengthBars: 8,
      energy: 0.9,
      activePartIds: ['drums', 'bass', 'perc'],
      clipRefs: { drums: 'drums-groove', bass: 'bass-groove', perc: 'perc-groove' },
    },
  ],
};
const planReport = validateCompositionPlan(plan);
assert.equal(planReport.valid, true, `Compiled plan invalid: ${JSON.stringify(planReport.errors)}`);

// 7. Validator detects structural & musical regressions
const missingKick = structuredClone(house);
missingKick.roles.kick = missingKick.roles.kick.filter((k) => k.tick !== 0);
assert.ok(validateGrooveBlueprint(missingKick).errors.some((e) => e.code === 'MISSING_KICK_ANCHOR'));

const loudGhost = structuredClone(ukg);
if (loudGhost.roles.ghost.length > 0) {
  loudGhost.roles.ghost[0].velocity = 0.95;
  assert.ok(validateGrooveBlueprint(loudGhost).errors.some((e) => e.code === 'GHOST_TOO_LOUD'));
}

const driftedAnchor = structuredClone(house);
const firstAnchor = driftedAnchor.roles.kick.find((k) => k.anchor);
assert.ok(firstAnchor);
firstAnchor.microOffset = 5;
assert.ok(validateGrooveBlueprint(driftedAnchor).errors.some((e) => e.code === 'ANCHOR_DRIFT'));

const dupTick = structuredClone(hipHop);
dupTick.roles.kick.push({ ...dupTick.roles.kick[0] });
assert.ok(validateGrooveBlueprint(dupTick).errors.some((e) => e.code === 'DUPLICATE_TICK'));

const overOffset = structuredClone(psy);
overOffset.roles.closedHat[0].microOffset = 99;
assert.ok(validateGrooveBlueprint(overOffset).errors.some((e) => e.code === 'MICRO_OFFSET_BOUND'));

const flatBars = structuredClone(generateGrooveBlueprint('house', 'SS-FLAT-01', { barsPerPhrase: 2 }));
for (const role of Object.keys(flatBars.roles) as Array<keyof typeof flatBars.roles>) {
  const bar0 = flatBars.roles[role].filter((ev) => ev.tick < 384);
  flatBars.roles[role] = [...bar0, ...bar0.map((ev) => ({ ...ev, tick: ev.tick + 384 }))];
}
assert.ok(validateGrooveBlueprint(flatBars).errors.some((e) => e.code === 'NO_PHRASE_VARIATION'));

process.stdout.write(`Groove engine tests passed (100-seed benchmark corpus + 28 genres + compiler + validator).\n`);
