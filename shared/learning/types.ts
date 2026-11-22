// Learning system types — shared by the server (makes and checks tasks) and the client (shows lessons and tasks).

/** 0 = Cadet (about 7–10 years), 1 = Engineer (11–14), 2 = Scientist (15+). */
export type Level = 0 | 1 | 2;
export const LEVELS = ['Cadet', 'Engineer', 'Scientist'] as const;

export type TopicId = 'power' | 'oxygen' | 'plants' | 'heat' | 'area' | 'motion' | 'teams' | 'triz' | 'neuro';
export type Branch = 'energy' | 'chemistry' | 'life' | 'engineering' | 'physics' | 'space' | 'mind' | 'neuro';

/** Interactive pictures used in lessons and tasks (drawn on the client). */
export type SimId = 'circuit' | 'molecules' | 'growth' | 'thermo' | 'area' | 'turret' | 'bolt' | 'cannon' | 'powerplan' | 'payoff' | 'triz' | 'neuro';

/** A TRIZ thinking trick shown as a hint ("how to find the solution"). */
export interface TrizHint { principle: string; text: string }

export interface TaskBase {
  topic: TopicId; level: Level;
  /** What to do, in simple English. */
  prompt: string;
  /** A hint about the method (not the answer). */
  hint: string;
  triz: TrizHint;
}
/** Rules for "design" tasks (several right answers); checked by shared/learning/design.ts. */
export type DesignCheck = 'powerPlan' | 'floorPlan' | 'aimPair' | 'greenhouseMix' | 'fairShare' | 'trainProtocol';
export interface DesignSlider { key: string; label: string; min: number; max: number; step: number; unit?: string }

export type TaskWidget =
  | { kind: 'number'; unit?: string }
  /** multiple choice; with a picture it is a "predict, then see" task (the picture plays after the answer) */
  | { kind: 'choice'; choices: string[]; sim?: SimId; params?: Record<string, number>; simValue?: number }
  /** "Robot Bolt-9 solved it — which line is wrong?" answer = index of the wrong line */
  | { kind: 'mistake'; work: string[] }
  /** put the steps in order; items are shown in this (shuffled) order, answer = indices in the right order */
  | { kind: 'order'; items: string[] }
  /** design with several right answers: answer = one example; any values that pass the check are right */
  | { kind: 'design'; sim?: SimId; sliders: DesignSlider[]; params: Record<string, number>; check: DesignCheck }
  | { kind: 'slider'; sim: SimId; min: number; max: number; step: number; unit?: string; params: Record<string, number> }
  | { kind: 'tiles'; labels: string[]; max: number; equation?: { left: string[]; right: string[] } };

/** What the client sees (no answer inside). */
export type TaskView = TaskBase & TaskWidget & { tid: number };

/** Full task (server only): answer + the worked solution shown after a try. */
export type Task = TaskBase & TaskWidget & {
  answer: number | number[];
  /** Accepted error: absolute (number) or relative (e.g. '1%'). Default: exact. */
  tol?: number | `${number}%`;
  /** Other accepted answers (e.g. the second angle that also hits). */
  alt?: number[];
  /** Worked solution, step by step. */
  steps: string[];
  /** Typical wrong answers and what probably went wrong. */
  mistakes?: { value: number | number[]; why: string }[];
  /** Generator id (to avoid giving the same kind of task twice in a row). */
  gen?: string;
};

export type Answer = number | number[];

export interface LessonPart {
  /** Short explanation in simple words. */
  concept: string;
  /** KaTeX formula (may be empty for Cadet). */
  formula: string;
  /** Each symbol of the formula explained. */
  parts: { sym: string; means: string; unit?: string }[];
  /** "See how it works": an interactive picture with free sliders. */
  sim: SimId;
  simParams: Record<string, number>;
  simCaption: string;
  /** Where people use this in real life. */
  realLife: string;
}

export interface TopicDef {
  id: TopicId; branch: Branch; icon: string; title: string;
  /** Short line in the tech tree. */
  blurb: string;
  /** One lesson per level. */
  lesson: [LessonPart, LessonPart, LessonPart];
}
