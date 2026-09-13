# Canonical IRR Money, TOMAN boundaries and rounding

Confirmed [DC35-06/07/08](../requirements/phase-03-5-decision-closure.md). This is the single parsing/conversion/formatting contract used by Pricing, API adapters and generated/pure presentation helpers. No runtime implementation is created here. Existing `numeric(38,0)` and decimal-string transport are retained.

## Canonical and input types

Canonical Money: `{minor:"1230",currency:"IRR",unit:"rial",scale:0}`. `minor` counts whole rials; MoneyUnit has exactly one V1 semantic tuple `(IRR,rial,0)`, with UUID assigned when controlled foundation data is created. No TOMAN MoneyUnit row, FX service, seller currency or provider-specific domain currency. One timeline per SKU in V1; its unit is immutable. Generic Money supports nonnegative integers through `10^38-1`; signed changes use an explicitly signed type. Positive paid price periods must be divisible by10 after quantization. Overflows fail before casting; no JavaScript Number, SQL real/double or implicit PostgreSQL numeric rounding.

PriceInput: `{amount:DecimalString,unit:"irr" or "toman"}`. The decimal grammar permits a nonnegative integer part and up to6 fractional places, no exponent/group separators/sign/negative zero, maximum50 characters and grammar (0 or [1-9][0-9]*), optionally followed by a decimal point and1..6 ASCII digits. No padded leading zeros or trailing decimal point. This retains exact rational precision, including sub-rial intermediates. A shared presentation parser may explicitly map Persian/Arabic digits, trim surrounding whitespace and a validated locale decimal separator; it rejects ambiguous grouping rather than guessing. The API receives canonical ASCII decimal text and an explicit unit. TOMAN is never inferred from the field name or user locale.

`ParsePriceInput` produces an exact rational IRR value: toman input multiplies by10 once; irr input preserves value. `FormatMoney` converts IRR to toman losslessly (integer rials need at most one decimal toman place), localizes digits and adds the unit label. Formatting does not quantize or mutate Money. For already quantized sellable prices the toman display is naturally integral. Controllers/components do not scatter arithmetic; backend normalization is authoritative even if a shared UI preview exists. Every create/change response returns canonical IRR and the applied policy version so the form can show what was saved.

## Exact rounding boundary

Consumer price policy `consumer-price-v1`: finish the complete approved **per-SKU base/sellable unit-price expression** in exact integer/rational arithmetic, then round once with ROUND_HALF_UP to a multiple of10 IRR when creating a selected PricePeriod or returning a newly calculated sellable unit price. Do not round inputs/operands separately, on every display, on persistence retrieval, or again when copying an already rounded period to a snapshot. Ordinary manual base-price input uses this same boundary. Store original amount/unit plus roundingPolicyVersion on the immutable price period/revision for attribution.

For rational IRR `x`, the mathematical definition is `sign(x) * 10 * floor(abs(x)/10 + 1/2)`. Implement with exact integer division/remainders/rational arithmetic, never binary floating point. Negative ties move away from zero in the signed arithmetic primitive; **negative PriceInput is rejected**. A result of zero is valid mathematical Money but is not an enabled paid base price; reject a price write that rounds to zero. This preserves the distinction between an absent price and a free-sale feature not in the first slice.

Line subtotal from a committed unit price and whole quantity is exact multiplication; no new unit-price rounding. Discount allocation, line/order finalization, tax inclusion/exclusion and accounting adjustments must define their own boundary at Checkout design. Do not apply this default to tax, refunds or provider verification without that rule. Q-PRI-01's tax remainder is class C; it does not disable base-price writes/publication/read views. Base/sellable price is labeled as such and consumerPayable remains null while tax is not calculated.

## Design test vectors

These are scalar contract vectors, not product fixtures, executed runtime tests or legal currency guidance. Expected outputs are canonical IRR strings unless a display unit is stated.

| Vector | Operation / exact input | Expected output |
| --- | --- | --- |
| M35-01 | Convert 1 toman to IRR, no quantization | 10 |
| M35-02 | Convert 123.4 toman to IRR, no quantization | 1234 |
| M35-03 | Format 1234 IRR in toman, lossless | 123.4 toman; parse back 1234 IRR |
| M35-04 | Normalize price 100 toman | 1000 |
| M35-05 | Round exact 14.999999 IRR | 10 |
| M35-06 | Round exact 15 IRR | 20 |
| M35-07 | Round exact 15.000001 IRR | 20 |
| M35-08 | Round exact 24.999999 IRR | 20 |
| M35-09 | Round exact 25 IRR | 30 |
| M35-10 | Round exact 4.999999 IRR | 0; paid price write rejected |
| M35-11 | Round exact 5 IRR | 10 |
| M35-12 | Normalize price 10.5 toman = 105 IRR | 110 |
| M35-13 | Signed arithmetic round -15 IRR | -20; negative price input rejected before this primitive |
| M35-14 | Exact expression 14.9 + 0.2 IRR then one round | 20; separately rounding operands would wrongly give10 |
| M35-15 | Format canonical 1000 IRR in toman | 100 toman; repeated formatting does not change1000 |
| M35-16 | Unit price 110 IRR, quantity3, no tax/discount calculation | exact base subtotal330; no new quantization |
| M35-17 | Parse unit absent, unit USD, numeric JSON amount, exponent or ambiguous separator | ValidationError; no inferred unit or float |
| M35-18 | Quantization/conversion overflows numeric(38,0) | ValidationError before write; no truncation |
| M35-19 | Format/parse 90071992547409930 IRR via toman | 9007199254740993 toman -> exact90071992547409930 IRR, beyond JS safe integer |

## Provider boundary

Each future PaymentProvider adapter declares expected unit `irr` or `toman` and its integer/decimal constraints in immutable versioned configuration. Convert expected canonical IRR at that boundary; for a provider needing integer toman, reject a non-divisible-by10 amount rather than round a debt. Verification converts observed provider amount back to canonical IRR and compares exact expected amount, merchant/environment/reference. A 10x mismatch is an exception, never tolerated. Provider unit selection remains Q-PAY-01/C; no gateway is activated here.

| Vector | Adapter contract example (not a provider selection) | Expected behavior |
| --- | --- | --- |
| M35-20 | expected1000 IRR; adapter declares integer toman | send100; verify100 toman ->1000 IRR |
| M35-21 | expected1000 IRR; adapter declares IRR | send1000; verify1000 IRR |
| M35-22 | expected1000 IRR; observed1000 from integer-toman adapter | normalize10000 IRR; reject10x mismatch, preserve evidence |
| M35-23 | expected1005 IRR; integer-toman adapter | reject nonrepresentable exchange; no silent rounding |

Linked persistence/API contracts: [Pricing](../domain/pricing.md), [schemas](../api/schemas.md), [relational model](../data/relational-model.md). TaxClass/TaxPolicy remain explicit in [Tax](../domain/tax.md); there is no implicit zero tax on any unconfigured order.
