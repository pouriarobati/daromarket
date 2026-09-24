import { DomainError } from '../../foundation/domain-error.js';

export type PromotionStatus = 'draft' | 'active' | 'retired';
export type PromotionPhase = 'draft' | 'scheduled' | 'running' | 'expired' | 'retired';

export function normalizeRequiredText(value: string, maxLength: number): string {
  const normalized = value.trim();
  if (!normalized || normalized.length > maxLength) throw new DomainError('ValidationError');
  return normalized;
}

export function parseInstant(value: string): Date {
  const instant = new Date(value);
  if (!Number.isFinite(instant.getTime())) throw new DomainError('ValidationError');
  return instant;
}

export function validatePromotionWindow(startsAt: string, endsAt: string): void {
  if (parseInstant(endsAt) <= parseInstant(startsAt)) throw new DomainError('ValidationError');
}

export function promotionPhase(
  status: PromotionStatus,
  startsAt: Date,
  endsAt: Date,
  at = new Date(),
): PromotionPhase {
  if (status === 'retired') return 'retired';
  if (status === 'draft') return 'draft';
  if (at < startsAt) return 'scheduled';
  if (at >= endsAt) return 'expired';
  return 'running';
}

export interface RankedPromotion {
  promotionId: string;
  effectiveSellingMinor: string;
  endsAt: string;
}

export function preferPromotion(
  current: RankedPromotion | undefined,
  candidate: RankedPromotion,
): boolean {
  if (!current) return true;
  const candidatePrice = BigInt(candidate.effectiveSellingMinor);
  const currentPrice = BigInt(current.effectiveSellingMinor);
  if (candidatePrice !== currentPrice) return candidatePrice < currentPrice;
  if (candidate.endsAt !== current.endsAt) return candidate.endsAt < current.endsAt;
  return candidate.promotionId < current.promotionId;
}
