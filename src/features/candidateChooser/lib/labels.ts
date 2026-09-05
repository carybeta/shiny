import type { StancePosition } from '../types'

export const POSITION_LABELS: Record<StancePosition, string> = {
  support: 'Supports',
  lean_support: 'Leans supportive',
  neutral: 'Neutral / mixed',
  lean_oppose: 'Leans opposed',
  oppose: 'Opposes',
  no_position: 'No stated position',
}

export function positionLabel(position: StancePosition): string {
  return POSITION_LABELS[position]
}
