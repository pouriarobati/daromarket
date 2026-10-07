import { sql } from 'kysely';

/**
 * Public discovery price for the Product aliased as `p`.
 *
 * The expression deliberately mirrors Promotion's runtime policy:
 * - only the currently selected/current base Price Period is eligible;
 * - only active campaigns inside the transaction-stable `now()` snapshot apply;
 * - invalid/non-discounting effects are ignored;
 * - overlapping promotions choose lowest payable price, then earliest expiry, then stable id;
 * - the Product discovery price is the lowest effective price across enabled SKUs.
 *
 * PostgreSQL `now()` is transaction-stable, so facet counts, range, filtering and ordering
 * within the read transaction evaluate the same Promotion window snapshot.
 */
export function storefrontEffectiveProductPriceExpr() {
  return sql`(
    select min(coalesce(best_promotion.effective_minor, priced_sku.selling_minor))
    from (
      select s.id sku_id,pp.selling_minor
      from sku s
      join price_timeline pt on pt.sku_id=s.id
      join price_period pp on pp.revision_id=pt.selected_revision_id
        and pp.valid_from<=now() and (pp.valid_to is null or pp.valid_to>now())
      where s.product_id=p.id and s.status='enabled'
    ) priced_sku
    left join lateral (
      select candidate.effective_minor
      from (
        select c.id,c.ends_at,
          case
            when c.effect_type='percentage' then
              trunc(
                (
                  priced_sku.selling_minor * (10000-c.percentage_bps) * 2
                  + 10000 * 10
                ) / (10000 * 20)
              ) * 10
            else priced_sku.selling_minor-c.fixed_minor
          end effective_minor
        from promotion_campaign c
        join promotion_campaign_sku target on target.promotion_id=c.id
        where target.sku_id=priced_sku.sku_id
          and c.status='active'
          and c.starts_at<=now()
          and c.ends_at>now()
      ) candidate
      where candidate.effective_minor>0
        and candidate.effective_minor<priced_sku.selling_minor
      order by candidate.effective_minor asc,candidate.ends_at asc,candidate.id asc
      limit 1
    ) best_promotion on true
  )`;
}
