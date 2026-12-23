import type { SeededRNG } from '../../utils/prng';
import type { PartRoutingEntry } from '../routing';
import { buildSectionClipRefs } from './clips';
import { buildMotifInstructions, chooseDevelopmentOps } from './development';
import { buildSectionEnergy, summarizeEnergy } from './energy';
import type { FormSlot } from './forms';
import type { SectionRole, SongSectionNode } from './types';

/**
 * Expands a selected genre form template into contiguous SongSectionNodes
 * carrying energy arcs, clip references, development ops, and motif instructions.
 */
export function buildSongSections(
  form: FormSlot[],
  routing: PartRoutingEntry[],
  motifId: string,
  rng: SeededRNG
): SongSectionNode[] {
  const roleOccurrences = new Map<SectionRole, number>();
  const sections: SongSectionNode[] = [];
  let cursorBar = 0;

  for (let i = 0; i < form.length; i++) {
    const slot = form[i];
    const occurrence = roleOccurrences.get(slot.role) ?? 0;
    roleOccurrences.set(slot.role, occurrence + 1);

    const id = `sec-${i + 1}-${slot.role}`;
    const energyProfile = buildSectionEnergy(slot.role, rng);
    const energy = summarizeEnergy(energyProfile);
    const developmentOps = chooseDevelopmentOps(slot.role, occurrence, rng);
    const motifInstructions = buildMotifInstructions(motifId, slot.role, occurrence);
    const clips = buildSectionClipRefs(id, slot.role, occurrence, routing, developmentOps);

    sections.push({
      id,
      name: slot.name,
      role: slot.role,
      startBar: cursorBar,
      bars: slot.bars,
      energy,
      energyProfile,
      clips,
      harmonicSegmentId: slot.role === 'breakdown' ? 'harm-reduced' : 'harm-main',
      developmentOps,
      motifInstructions,
    });

    cursorBar += slot.bars;
  }

  return sections;
}
