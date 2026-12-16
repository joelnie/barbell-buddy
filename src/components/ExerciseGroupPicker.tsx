import { EXERCISE_GROUP_OPTIONS } from '../lib/finnish';
import type { ExerciseGroup } from '../types/models';

interface ExerciseGroupPickerProps {
  ariaLabel: string;
  value: ExerciseGroup | '';
  onSelect: (group: ExerciseGroup) => void;
}

export function ExerciseGroupPicker({ ariaLabel, value, onSelect }: ExerciseGroupPickerProps) {
  return (
    <div className="bb-segments" role="group" aria-label={ariaLabel}>
      {EXERCISE_GROUP_OPTIONS.map((group) => (
        <button
          key={group.id}
          type="button"
          aria-pressed={value === group.id}
          onClick={() => onSelect(group.id)}
        >
          {group.label}
        </button>
      ))}
    </div>
  );
}
