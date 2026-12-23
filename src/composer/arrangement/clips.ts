import type { PartRoutingEntry } from '../routing';
import type { DevelopmentOp, PartClipReference, SectionRole } from './types';

function roleActivatesPart(sectionRole: SectionRole, partId: string): boolean {
  switch (sectionRole) {
    case 'introduction':
      return partId === 'chords' || partId === 'perc' || partId === 'arp';
    case 'establishment':
      return partId === 'drums' || partId === 'bass' || partId === 'perc' || partId === 'chords';
    case 'verse':
      return partId === 'drums' || partId === 'bass' || partId === 'chords' || partId === 'perc';
    case 'lift':
      return partId !== 'bass';
    case 'hook':
      return true;
    case 'breakdown':
      return partId === 'chords' || partId === 'lead' || partId === 'arp';
    case 'variation':
      return partId === 'drums' || partId === 'bass' || partId === 'lead' || partId === 'perc' || partId === 'arp';
    case 'climax':
      return true;
    case 'outro':
      return partId === 'drums' || partId === 'chords' || partId === 'perc';
  }
}

/**
 * Assigns section-specific clip references and development parameters per
 * logical musical part so each section references its own developed clip ID.
 */
export function buildSectionClipRefs(
  sectionId: string,
  sectionRole: SectionRole,
  occurrenceIndex: number,
  routing: PartRoutingEntry[],
  sectionOps: DevelopmentOp[]
): PartClipReference[] {
  const partMeta: Array<{ partId: string; role: string; fallbackChannel: PartRoutingEntry['channel'] }> = [
    { partId: 'drums', role: 'drums', fallbackChannel: 'sub' },
    { partId: 'perc', role: 'perc', fallbackChannel: 'noise' },
    { partId: 'bass', role: 'bass', fallbackChannel: 'byte' },
    { partId: 'chords', role: 'chords', fallbackChannel: 'perc' },
    { partId: 'lead', role: 'melody', fallbackChannel: 'lead' },
    { partId: 'arp', role: 'arp', fallbackChannel: 'arp' },
  ];

  return partMeta.map(({ partId, role, fallbackChannel }) => {
    const route = routing.find((r) => r.role === role);
    const active = roleActivatesPart(sectionRole, partId);
    const octaveShift =
      sectionRole === 'climax' && (partId === 'lead' || partId === 'arp')
        ? 1
        : sectionRole === 'hook' && occurrenceIndex > 0 && partId === 'bass'
        ? 0
        : sectionRole === 'breakdown' && partId === 'chords'
        ? 1
        : 0;

    const densityScale =
      sectionRole === 'introduction' || sectionRole === 'outro'
        ? 0.45
        : sectionRole === 'breakdown'
        ? 0.5
        : sectionRole === 'establishment' || sectionRole === 'verse'
        ? 0.85
        : 1.0;

    const partOps: DevelopmentOp[] = active
      ? [...sectionOps]
      : ['subtraction'];

    if (octaveShift !== 0 && !partOps.includes('register-movement')) {
      partOps.push('register-movement');
    }

    return {
      partId,
      role,
      channel: route?.channel ?? fallbackChannel,
      clipId: `${partId}:${sectionId}`,
      active,
      instrument: route?.instrument,
      developmentOps: partOps,
      octaveShift,
      densityScale,
    };
  });
}
