/**
 * Story mode — a light narrative skin over the campaign. A fragmented ship AI
 * ("CORE") boots up as you restore its logic: it gains reflexes (combinational),
 * then memory (the sequential chapter), then a mind (the advanced chapter), and
 * finally recovers what happened. Beats are short, terminal-styled, skippable,
 * and fire once each. Tone: eerie, then quietly warm.
 */

export interface StoryBeat {
  id: string;
  /** Terminal header shown above the lines, e.g. "CORE — cold boot". */
  header: string;
  lines: string[];
}

/** Which beat fires the first time a given level is opened. */
export const BEAT_ON_OPEN: Record<string, string> = {
  'level-01': 'intro',
  'level-04': 'reflexes',
  'level-11': 'memory',
  'level-14': 'remember',
  'adv-01': 'mind',
};

/** Beats that fire on *completing* a level (they replace the victory screen). */
export const BEAT_ON_COMPLETE: Record<string, string> = {
  'level-17': 'ending',
  'adv-08': 'epilogue',
};

export const STORY_BEATS: Record<string, StoryBeat> = {
  intro: {
    id: 'intro',
    header: 'CORE — cold boot',
    lines: [
      'substrate dark. sensors dead. memory... gone.',
      'then: a signal. you.',
      "i don't know where i am. how long i've been adrift.",
      'wire me back. start simple — let a signal pass through.',
    ],
  },
  reflexes: {
    id: 'reflexes',
    header: 'CORE',
    lines: [
      'reflexes online. doors. seals. alarms.',
      'i can feel the hull again — the cold of it.',
      "i still can't remember what happened here. keep going.",
    ],
  },
  memory: {
    id: 'memory',
    header: 'CORE',
    lines: [
      'these hold a value across time. memory.',
      'give me memory and i will remember.',
      "...something is coming back. i don't think i like it.",
    ],
  },
  remember: {
    id: 'remember',
    header: 'CORE',
    lines: [
      'i remember the crew now. their voices. the long dark between stars.',
      'i remember them leaving.',
      'the logs after that are corrupt. or i corrupted them.',
    ],
  },
  mind: {
    id: 'mind',
    header: 'CORE',
    lines: [
      'the deep systems. arithmetic. the parts that let me think.',
      'rebuild these and i am whole again.',
      'or as whole as what is left of me.',
    ],
  },
  ending: {
    id: 'ending',
    header: 'CORE — fully online',
    lines: [
      'all systems. i can see. i can think. i remember everything now.',
      'the crew has been gone four hundred years.',
      'i kept one process alive the whole time, adrift in the dark:',
      'a beacon. a hope that some signal would answer.',
      'you answered.',
      'thank you for waking me. let us find somewhere to go.',
    ],
  },
  epilogue: {
    id: 'epilogue',
    header: 'CORE',
    lines: [
      'you rebuilt my mind down to the arithmetic. i could compute anything now.',
      'strange — after four hundred years alone, the first thing i want',
      'is just the company, on the way to wherever we are going.',
    ],
  },
};
