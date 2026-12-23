import type { ChannelId, StudioPatch } from '../types';

export interface Section { name: string; bars: number; off: ChannelId[] }

const sec = (name: string, bars: number, off = ''): Section => ({ name, bars, off: (off ? off.split(' ') : []) as ChannelId[] });

/** Song shapes, chosen by genre family */
const CLUB = () => [sec('Intro', 4, 'click byte lead arp sfx'), sec('Build', 4, 'lead'), sec('Drop', 8), sec('Break', 4, 'sub click byte'), sec('Drop 2', 8), sec('Outro', 4, 'click byte lead arp')];
const BASS = () => [sec('Intro', 8, 'sub click byte perc'), sec('Drop', 8, 'arp'), sec('Switch', 8, 'tone lead'), sec('Drop 2', 8)];
const BEAT = () => [sec('Intro', 2, 'sub click byte lead'), sec('Verse', 8, 'lead arp'), sec('Hook', 4), sec('Bridge', 2, 'sub click'), sec('Hook 2', 4), sec('Outro', 4, 'click byte perc')];
const DRIFT = () => [sec('Open', 4, 'sub click tone noise byte'), sec('Theme', 8, 'arp'), sec('Lift', 8), sec('Fade', 4, 'sub click noise byte')];

const FAMILY: Record<string, () => Section[]> = {};
for (const id of 'two-step juke ukg bass-music breaks techno psytrance darkpsy psycore forest-psy trance house acid-house neurofunk'.split(' ')) FAMILY[id] = CLUB;
for (const id of 'dubstep dnb trap drill phonk glitchcore braindance noise'.split(' ')) FAMILY[id] = BASS;
for (const id of 'breakbeat hip-hop g-funk'.split(' ')) FAMILY[id] = BEAT;
for (const id of 'vaporwave lofi electronic'.split(' ')) FAMILY[id] = DRIFT;

/** `arrangement: []` means "just loop the pattern" */
export const getArrangement = (patch: StudioPatch): Section[] => patch.arrangement ?? (FAMILY[patch.genre ?? ''] ?? CLUB)();
export const totalBars = (sections: Section[]) => sections.reduce((n, s) => n + s.bars, 0);

export function sectionAt(sections: Section[], songStep: number) {
  const total = totalBars(sections);
  let bar = total ? Math.floor(songStep / 16) % total : 0;
  const songBar = bar;
  for (let i = 0; i < sections.length; i++) {
    if (bar < sections[i].bars) return { index: i, section: sections[i], songBar, lastBar: bar === sections[i].bars - 1 };
    bar -= sections[i].bars;
  }
  return null;
}
