export type Day = { id: string; name: string; slots: string[] }
export type Split = { id: string; name: string; blurb: string; days: Day[] }

export const SPLITS: Split[] = [
  {
    id: 'ppl',
    name: 'Push / Pull / Legs',
    blurb: '3-day cycle. Run it once (3 days a week) or twice (6 days).',
    days: [
      { id: 'push', name: 'Push', slots: ['horizontal_press', 'incline_press', 'overhead_press', 'lateral_raise', 'chest_fly', 'triceps', 'triceps'] },
      { id: 'pull', name: 'Pull', slots: ['vertical_pull', 'row', 'row', 'rear_delt', 'shrug', 'biceps', 'biceps'] },
      { id: 'legs', name: 'Legs', slots: ['squat', 'hinge', 'single_leg', 'leg_ext', 'leg_curl', 'calves', 'abs'] },
    ],
  },
  {
    id: 'ul',
    name: 'Upper / Lower',
    blurb: '2-day cycle. Good for 4 days a week.',
    days: [
      { id: 'upper', name: 'Upper', slots: ['horizontal_press', 'row', 'overhead_press', 'vertical_pull', 'lateral_raise', 'biceps', 'triceps'] },
      { id: 'lower', name: 'Lower', slots: ['squat', 'hinge', 'single_leg', 'leg_curl', 'leg_ext', 'calves', 'abs'] },
    ],
  },
  {
    id: 'bro',
    name: 'Body-part split',
    blurb: '5-day cycle: chest, back, shoulders, legs, arms.',
    days: [
      { id: 'chest', name: 'Chest', slots: ['horizontal_press', 'incline_press', 'chest_fly', 'incline_press', 'chest_fly'] },
      { id: 'back', name: 'Back', slots: ['vertical_pull', 'row', 'row', 'vertical_pull', 'lat_iso', 'shrug'] },
      { id: 'shoulders', name: 'Shoulders', slots: ['overhead_press', 'lateral_raise', 'rear_delt', 'lateral_raise', 'rear_delt', 'shrug'] },
      { id: 'legs5', name: 'Legs', slots: ['squat', 'hinge', 'single_leg', 'leg_ext', 'leg_curl', 'glutes', 'calves'] },
      { id: 'arms', name: 'Arms', slots: ['biceps', 'triceps', 'biceps', 'triceps', 'biceps', 'triceps', 'abs'] },
    ],
  },
  {
    id: 'full',
    name: 'Full body A / B',
    blurb: '2 alternating sessions. Good for 2–3 days a week.',
    days: [
      { id: 'fullA', name: 'Full body A', slots: ['squat', 'horizontal_press', 'row', 'hinge', 'overhead_press', 'vertical_pull', 'abs'] },
      { id: 'fullB', name: 'Full body B', slots: ['hinge', 'incline_press', 'vertical_pull', 'single_leg', 'lateral_raise', 'biceps', 'triceps'] },
    ],
  },
]

export const getSplit = (id: string) => SPLITS.find(s => s.id === id) ?? SPLITS[0]

export function dayName(dayId: string) {
  for (const s of SPLITS) {
    const d = s.days.find(d => d.id === dayId)
    if (d) return d.name
  }
  return dayId === 'custom' ? 'Custom' : dayId
}
