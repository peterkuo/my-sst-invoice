# LAW-SPEC: Malaysia SST (Service Tax 8%/6% & Sales Tax 5%/10%) Invoice (`my-sst-invoice`)

## 1. Metadata & Effective Window
- **App Slug**: `my-sst-invoice`
- **Jurisdiction**: Malaysia (MY — Royal Malaysian Customs Department / RMCD)
- **Statute / Scheme**: Service Tax Act 2018 (Act 807) & Sales Tax Act 2018 (Act 806) — 8% Standard Service Tax, 6% Retained Service Tax, 5%/10% Sales Tax & Expanded 2025–2026 Scope
- **Active Law Window**: `2026-01-01` to `2026-12-31`
- **Review Due (`reviewDue`)**: `2027-01-15`
- **Currency & Rounding**: MYR (RM); rounded half-up to nearest sen (`0.01`).
- **R0 Status**: `R0-VERIFIED`

## 2. Official Primary Sources
| ID | Authority | Document / Page | Official URL |
|---|---|---|---|
| S1 | Royal Malaysian Customs Department (RMCD) | MySST Portal — Service Tax Act 2018 & Sales Tax Act 2018 Rates and Guidelines | https://mysst.customs.gov.my/ |
| S2 | Ministry of Finance Malaysia (MOF) | Service Tax 8% Rate & Expanded Scope Thresholds (2025–2026) | https://www.mof.gov.my/ |

## 3. Statutory Parameters, Rules & Exact Formula

### 3.1 Input Fields & Cross-Field Guards
| Field | Type | Range / Enum | Default | Guard / Validation Rule |
|---|---|---|---|---|
| `amountMyr` | number | `>= 0` | `1000` | Invoice amount in MYR (either tax-exclusive subtotal or tax-inclusive total). |
| `taxRatePct` | number | `0` \| `5` \| `6` \| `8` \| `10` | `8` | Applicable SST rate: Service Tax `8%` (standard) or `6%` (F&B/telco/parking/logistics/construction/healthcare); Sales Tax `5%`/`10%`; Exempt `0%`. |
| `mode` | enum | `exclusive` \| `inclusive` | `exclusive` | Whether `amountMyr` excludes or includes SST. |

### 3.2 Core Statutory Constants (2026)
1. **Service Tax Rates (S1, S2)**: **`8%`** standard (professional, IT, commercial leasing/rental, fee-based financial services); **`6%`** retained (F&B, telco, parking, logistics, construction works, private healthcare for non-citizens); **`0%`** exempt (residential rental).
2. **Sales Tax Rates (S1)**: **`5%`** reduced, **`10%`** standard, **`0%`** exempt.
3. **Registration Thresholds (S1, S2)**: Baseline **`RM 500,000`** annual taxable turnover (expanded leasing/financial `RM 1,000,000`; F&B/construction/healthcare `RM 1,500,000`).

### 3.3 Exact Calculation Algorithm
```text
rate = taxRatePct / 100
if mode == 'exclusive':
  netAmount = round2(amountMyr)
  sstAmount = round2(netAmount * rate)
  grossTotal = round2(netAmount + sstAmount)
else:
  grossTotal = round2(amountMyr)
  netAmount = round2(grossTotal / (1 + rate))
  sstAmount = round2(grossTotal - netAmount)
```

## 4. Independent Ground-Truth Spot Checks (5 Cases)
1. **Case 1 (8% Service Tax Exclusive RM1,000 -> SST RM80, Total RM1,080)**: `mode=exclusive, amountMyr=1000, taxRatePct=8, netAmount=1000, sstAmount=80, grossTotal=1080` (S1).
2. **Case 2 (6% F&B/Logistics Service Tax Exclusive RM500 -> SST RM30, Total RM530)**: `mode=exclusive, amountMyr=500, taxRatePct=6, netAmount=500, sstAmount=30, grossTotal=530` (S1).
3. **Case 3 (8% Service Tax Inclusive RM1,080 -> Net RM1,000, SST RM80)**: `mode=inclusive, amountMyr=1080, taxRatePct=8, netAmount=1000, sstAmount=80, grossTotal=1080` (S2).
4. **Case 4 (10% Sales Tax Exclusive RM2,000 -> SST RM200, Total RM2,200)**: `mode=exclusive, amountMyr=2000, taxRatePct=10, netAmount=2000, sstAmount=200, grossTotal=2200` (S1).
5. **Case 5 (0% Exempt RM1,500 -> SST RM0, Total RM1,500)**: `mode=exclusive, amountMyr=1500, taxRatePct=0, netAmount=1500, sstAmount=0, grossTotal=1500` (S1).

## 5. Uncertainties & Open Questions
- None.

## 6. Change Verification Gate Log
| Date | Verified By | Status | Summary | Sources Checked |
|---|---|---|---|---|
| 2026-12-31 | codex-law-backfill | `verified-enacted-in-force` | Verified 2026 Malaysia SST rates (8%/6% service tax, 5%/10% sales tax) and exclusive/inclusive invoice formulas across 5 independent spot checks before runtime audit. | S1, S2 |
| 2026-12-31 | R0 Auditor P2-T1-B8 | `verified-enacted-in-force` | Blind runtime audit of `calc.js` matched 2026 RMCD SST rates (8%/6%/10%/5%/0%), excl/incl rounding, and all 5 spot checks; upgraded to R0-VERIFIED. | S1, S2 |
