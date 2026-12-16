import type { Lifter } from '../types/models';

export function LifterAvatar({ lifter, size = 'size-8' }: { lifter: Lifter; size?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-grid shrink-0 place-items-center rounded-full text-xs font-bold ${size}`}
      style={{
        backgroundColor: `color-mix(in srgb, ${lifter.avatarColor} 16%, var(--bg-surface))`,
        color: `color-mix(in srgb, ${lifter.avatarColor} 44%, var(--text-primary))`,
      }}
    >
      {lifter.name.slice(0, 1).toUpperCase()}
    </span>
  );
}
