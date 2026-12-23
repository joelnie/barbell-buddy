import type { Lifter, ReactionEmoji, WorkoutReaction } from '../types/models';

export interface ReactionOption {
  emoji: ReactionEmoji;
  label: string;
}

export const REACTION_OPTIONS: readonly ReactionOption[] = [
  { emoji: '👍', label: 'Peukku' },
  { emoji: '💪', label: 'Hauis' },
  { emoji: '🔥', label: 'Tuli' },
  { emoji: '😮', label: 'Vau' },
  { emoji: '😎', label: 'Siisti' },
  { emoji: '💩', label: 'Kakka' },
] as const;

const VALID_EMOJI_SET = new Set<string>(REACTION_OPTIONS.map((o) => o.emoji));

export function isValidReactionEmoji(value: unknown): value is ReactionEmoji {
  return typeof value === 'string' && VALID_EMOJI_SET.has(value);
}

export function getReactionLabel(emoji: ReactionEmoji): string {
  return REACTION_OPTIONS.find((o) => o.emoji === emoji)?.label ?? emoji;
}

export interface GroupedReaction {
  emoji: ReactionEmoji;
  label: string;
  count: number;
  reactors: Lifter[];
  reactedByCurrentUser: boolean;
}

export function groupReactionsByEmoji(
  reactions: WorkoutReaction[],
  lifterMap: Map<string, Lifter>,
  currentLifterId: string | null,
): GroupedReaction[] {
  const byEmoji = new Map<ReactionEmoji, { reactors: Lifter[]; seenLifterIds: Set<string>; reactedByCurrentUser: boolean }>();

  for (const reaction of reactions) {
    if (!isValidReactionEmoji(reaction.emoji)) continue;
    let bucket = byEmoji.get(reaction.emoji);
    if (!bucket) {
      bucket = { reactors: [], seenLifterIds: new Set(), reactedByCurrentUser: false };
      byEmoji.set(reaction.emoji, bucket);
    }
    if (bucket.seenLifterIds.has(reaction.lifterId)) continue;
    bucket.seenLifterIds.add(reaction.lifterId);

    const lifter = lifterMap.get(reaction.lifterId);
    if (lifter) {
      bucket.reactors.push(lifter);
    }
    if (currentLifterId && reaction.lifterId === currentLifterId) {
      bucket.reactedByCurrentUser = true;
    }
  }

  const grouped: GroupedReaction[] = [];
  for (const option of REACTION_OPTIONS) {
    const bucket = byEmoji.get(option.emoji);
    if (!bucket || bucket.seenLifterIds.size === 0) continue;
    grouped.push({
      emoji: option.emoji,
      label: option.label,
      count: bucket.seenLifterIds.size,
      reactors: bucket.reactors,
      reactedByCurrentUser: bucket.reactedByCurrentUser,
    });
  }

  return grouped;
}
