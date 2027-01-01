import assert from 'node:assert/strict';
import { GENRE_PROFILES, GENRE_PRESETS } from '../src/data/presets';
import { generatePitchedComposition, listCompositionGenreIds } from '../src/composer';
import { BENCHMARK_PROFILES, getCompositionProfile } from '../src/composer/profiles';
import { getGrooveGrammar, validateGrooveBlueprint } from '../src/composer/groove';
import { getHarmonicProfile } from '../src/composer/harmony';
import { getGenreSoundProfile } from '../src/composer/orchestration';
import { selectOrchestration } from '../src/composer/orchestration';
import { selectArrangementForm } from '../src/composer/arrangement';
import { getGenreIdentitySpec, listExplicitGenreIdentityIds } from '../src/composer/genreIdentities';
import { SeededRNG } from '../src/utils/prng';

const genreIds = listCompositionGenreIds();
assert.equal(genreIds.length, 35, 'The catalogue must contain 35 musical identities.');
assert.equal(new Set(genreIds).size, 35, 'Genre IDs must be unique.');
assert.equal(GENRE_PROFILES.length, 35);
assert.equal(GENRE_PRESETS.length, 350);

const expectedExplicit = genreIds.filter((id) => !BENCHMARK_PROFILES[id]).sort();
assert.deepEqual(listExplicitGenreIdentityIds().sort(), expectedExplicit,
  'Every non-benchmark genre must have a dedicated identity spec; no broad fallback is allowed.');

const grooveSignatures = new Set<string>();
const soundSignatures = new Set<string>();
const harmonicSignatures = new Set<string>();

const selectedRecipeIds = new Set<string>();
for (let index = 0; index < 128; index++) {
  const assignment = selectOrchestration('experimental-hip-hop', 'SC-SONIC-' + index);
  for (const role of assignment.roles) {
    if (role.instrumentId.startsWith('sc-')) selectedRecipeIds.add(role.instrumentId);
  }
}
assert.deepEqual(
  [...selectedRecipeIds].sort(),
  ['sc-bass', 'sc-glitch', 'sc-kick', 'sc-pluck', 'sc-snare'].sort(),
  'Experimental Hip-Hop orchestration must be able to select every new SC-inspired recipe.',
);


for (const genreId of listExplicitGenreIdentityIds()) {
  const spec = getGenreIdentitySpec(genreId);
  assert.ok(spec, `${genreId} must resolve to its explicit identity specification.`);
  const form = selectArrangementForm(genreId, new SeededRNG(`role-check:${genreId}`), 'standard');
  assert.deepEqual(
    form.map(({ role, name, bars }) => [role, name, bars]),
    spec.sections,
    `${genreId} arrangement must preserve every declared section role; names must not override them.`,
  );
}

for (const genreId of genreIds) {
  const composition = getCompositionProfile(genreId);
  const groove = getGrooveGrammar(genreId);
  const harmony = getHarmonicProfile(genreId);
  const sound = getGenreSoundProfile(genreId);
  const form = selectArrangementForm(genreId, new SeededRNG(`form:${genreId}`), 'standard');

  assert.equal(composition.genreId, genreId);
  assert.equal(groove.profileId, genreId);
  assert.equal(harmony.genreId, genreId);
  assert.equal(sound.genreId, genreId);
  assert.ok(composition.bpmRange[0] > 0 && composition.bpmRange[0] <= composition.bpmRange[1]);
  assert.ok(groove.kickAnchors.length > 0, `${genreId} must define kick anchors.`);
  assert.ok(groove.snareAnchors.length > 0, `${genreId} must define snare anchors.`);
  assert.ok(sound.preferredInstruments.bass.length > 0, `${genreId} must select a bass voice.`);
  assert.ok(sound.preferredInstruments.lead.length > 0, `${genreId} must select a lead voice.`);
  assert.ok(form.length >= 5, `${genreId} must define a real multi-section arrangement form.`);
  const totalBars = form.reduce((sum, section) => sum + section.bars, 0);
  assert.ok(totalBars >= 24 && totalBars <= 96, `${genreId} standard form has unexpected length ${totalBars}.`);

  grooveSignatures.add(JSON.stringify([
    groove.kickAnchors, groove.kickOptionalPool, groove.snareAnchors,
    groove.hatStyle, groove.bassMode, groove.timing.subdivision, groove.timing.amount,
  ]));
  soundSignatures.add(JSON.stringify(sound.preferredInstruments));
  harmonicSignatures.add(JSON.stringify([
    harmony.behaviour, harmony.permittedScales, harmony.harmonicRhythmOptions,
    harmony.degreeWeights, harmony.extensionPool,
  ]));

  const a = generatePitchedComposition(genreId, `IDENTITY-CHECK:${genreId}`, { totalBars: 8 });
  const b = generatePitchedComposition(genreId, `IDENTITY-CHECK:${genreId}`, { totalBars: 8 });
  assert.deepEqual(a.plan, b.plan, `${genreId} composition must be deterministic for a fixed seed.`);
  const grooveValidation = validateGrooveBlueprint(a.groove, groove);
  assert.equal(grooveValidation.valid, true,
    `${genreId} groove failed its own grammar: ${grooveValidation.errors.map((e) => e.code).join(', ')}`);
  assert.ok(a.harmony.progression.length > 0, `${genreId} must produce harmony.`);
  assert.ok(a.melodyNotes.length > 0, `${genreId} must produce a melodic phrase.`);
}

assert.ok(grooveSignatures.size >= 30, 'Genre groove grammars collapsed into too few shared templates.');
assert.ok(soundSignatures.size >= 30, 'Genre sound palettes collapsed into too few shared templates.');
assert.ok(harmonicSignatures.size >= 28, 'Genre harmony profiles collapsed into too few shared templates.');

assert.throws(
  () => getCompositionProfile('not-a-real-genre'),
  /No explicit composition identity/,
  'Unknown genres must fail loudly rather than silently borrowing Hip-Hop.'
);

process.stdout.write('Genre identity coverage passed (35 genres; dedicated groove, harmony, sound, arrangement and deterministic composition checks).\\n');
