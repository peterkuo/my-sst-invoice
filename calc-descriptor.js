'use strict';
// Auto-generated calculator-kit descriptor payload for classic script & CommonJS adapters.
(function (root) {
  const descriptor = Object.freeze({
  "schemaVersion": "1.0.0",
  "id": "my-sst-invoice",
  "revision": "1.0.0",
  "mode": "production",
  "templates": [
    "A",
    "F",
    "G"
  ],
  "crossPeriodPolicy": "eventDate",
  "LAW_META": {
    "region": "MY",
    "jurisdiction": "MY-National",
    "taxYear": "2025-2026",
    "effectiveFrom": "2024-03-01",
    "effectiveTo": "2026-12-31",
    "reviewDue": "2027-01-01",
    "authority": "Royal Malaysian Customs Department (Jabatan Kastam Diraja Malaysia, RMCD)",
    "officialUrl": "https://mysst.customs.gov.my/",
    "checkedAt": "2026-12-31",
    "timeZone": "Asia/Kuala_Lumpur",
    "sources": [
      "Service Tax Act 2018 (Act 807) & Service Tax (Rate of Tax) (Amendment) Order 2024 (8% standard / 6% retained F&B, telco, parking, logistics)",
      "Sales Tax Act 2018 (Act 806) (10% standard / 5% reduced essential goods / 0% exempt)",
      "RMCD MySST Portal & MOF Expanded Scope Thresholds (2025-2026)"
    ],
    "exclusions": [
      "Does not submit e-Invoices to LHDN MyInvois API or RMCD MySST portal",
      "Excludes specific statutory exemptions not selected via the 0% exemption option"
    ],
    "assumptions": [
      "Amounts calculated in integer sen (1 MYR = 100 sen) with HALF_UP statutory rounding",
      "Optional 10% F&B Service Charge applies only on Service Tax categories and before SST"
    ]
  },
  "ruleSets": [
    {
      "id": "my-sst-2024-2026",
      "from": "2024-03-01",
      "toExclusive": "2027-01-01",
      "paramsRef": "my2026"
    }
  ],
  "format": {
    "currency": "MYR",
    "moneyDigits": 2,
    "decimal": ".",
    "group": ",",
    "date": "YYYY-MM-DD",
    "rounding": "HALF_UP"
  },
  "inputs": [
    {
      "id": "amount",
      "type": "money",
      "min": "0",
      "max": "100000000000",
      "default": "1000.00",
      "privacy": "private",
      "required": true
    },
    {
      "id": "rateId",
      "type": "enum",
      "options": [
        "svc8",
        "svc6",
        "sls10",
        "sls5",
        "exempt0"
      ],
      "default": "svc8",
      "privacy": "public",
      "required": true
    },
    {
      "id": "direction",
      "type": "enum",
      "options": [
        "excl",
        "incl"
      ],
      "default": "excl",
      "privacy": "public",
      "required": true
    },
    {
      "id": "serviceCharge",
      "type": "boolean",
      "default": false,
      "privacy": "public",
      "required": true
    },
    {
      "id": "exempt",
      "type": "boolean",
      "default": false,
      "privacy": "public",
      "required": true
    }
  ],
  "presets": [
    {
      "id": "rm-100",
      "kind": "synthetic",
      "values": {
        "amount": "100.00",
        "rateId": "svc8",
        "direction": "excl",
        "serviceCharge": false,
        "exempt": false
      }
    },
    {
      "id": "rm-500",
      "kind": "synthetic",
      "values": {
        "amount": "500.00",
        "rateId": "svc6",
        "direction": "excl",
        "serviceCharge": false,
        "exempt": false
      }
    },
    {
      "id": "rm-1000",
      "kind": "synthetic",
      "values": {
        "amount": "1000.00",
        "rateId": "svc8",
        "direction": "excl",
        "serviceCharge": false,
        "exempt": false
      }
    },
    {
      "id": "rm-5000",
      "kind": "synthetic",
      "values": {
        "amount": "5000.00",
        "rateId": "sls10",
        "direction": "excl",
        "serviceCharge": false,
        "exempt": false
      }
    }
  ],
  "params": {
    "my2026": {
      "rates": {
        "svc8": {
          "pct": "8",
          "bps": "800",
          "grossDiv": "10800",
          "isService": true,
          "category": "service"
        },
        "svc6": {
          "pct": "6",
          "bps": "600",
          "grossDiv": "10600",
          "isService": true,
          "category": "service"
        },
        "sls10": {
          "pct": "10",
          "bps": "1000",
          "grossDiv": "11000",
          "isService": false,
          "category": "sales"
        },
        "sls5": {
          "pct": "5",
          "bps": "500",
          "grossDiv": "10500",
          "isService": false,
          "category": "sales"
        },
        "exempt0": {
          "pct": "0",
          "bps": "0",
          "grossDiv": "10000",
          "isService": false,
          "category": "exempt"
        }
      },
      "bpsBase": "10000",
      "serviceChargeBps": "1000",
      "serviceChargeGrossDiv": "11000",
      "maxInputSen": "100000000000",
      "thresholdBaselineAnnualSen": "50000000",
      "thresholdExpandedAnnualSen": "100000000",
      "thresholdFbAnnualSen": "150000000"
    }
  },
  "nodes": [
    {
      "id": "checkedAmount",
      "op": "round.clamp",
      "args": [
        "$in.amount"
      ],
      "hardMin": {
        "int": "0"
      },
      "hardMax": "$p.maxInputSen"
    },
    {
      "id": "effectiveRateId",
      "op": "logic.if",
      "args": [
        "$in.exempt",
        {
          "literal": "exempt0"
        },
        "$in.rateId"
      ]
    },
    {
      "id": "ratePct",
      "op": "lookup.exact",
      "args": [
        "$p.rates",
        "$n.effectiveRateId"
      ],
      "field": "pct"
    },
    {
      "id": "rateBps",
      "op": "lookup.exact",
      "args": [
        "$p.rates",
        "$n.effectiveRateId"
      ],
      "field": "bps"
    },
    {
      "id": "rateGrossDiv",
      "op": "lookup.exact",
      "args": [
        "$p.rates",
        "$n.effectiveRateId"
      ],
      "field": "grossDiv"
    },
    {
      "id": "rateIsService",
      "op": "lookup.exact",
      "args": [
        "$p.rates",
        "$n.effectiveRateId"
      ],
      "field": "isService"
    },
    {
      "id": "rateCategory",
      "op": "lookup.exact",
      "args": [
        "$p.rates",
        "$n.effectiveRateId"
      ],
      "field": "category"
    },
    {
      "id": "notExempt",
      "op": "logic.not",
      "args": [
        "$in.exempt"
      ]
    },
    {
      "id": "applyServiceCharge",
      "op": "logic.and",
      "args": [
        "$in.serviceCharge",
        "$n.rateIsService",
        "$n.notExempt"
      ]
    },
    {
      "id": "activeScBps",
      "op": "logic.if",
      "args": [
        "$n.applyServiceCharge",
        "$p.serviceChargeBps",
        {
          "int": "0"
        }
      ]
    },
    {
      "id": "activeScGrossDiv",
      "op": "logic.if",
      "args": [
        "$n.applyServiceCharge",
        "$p.serviceChargeGrossDiv",
        "$p.bpsBase"
      ]
    },
    {
      "id": "isIncl",
      "op": "logic.eq",
      "args": [
        "$in.direction",
        {
          "literal": "incl"
        }
      ]
    },
    {
      "id": "exclScSen",
      "op": "math.mulDivRound",
      "args": [
        "$n.checkedAmount",
        "$n.activeScBps",
        "$p.bpsBase"
      ],
      "rounding": "HALF_UP"
    },
    {
      "id": "exclTaxableSen",
      "op": "math.add",
      "args": [
        "$n.checkedAmount",
        "$n.exclScSen"
      ]
    },
    {
      "id": "exclSstSen",
      "op": "math.mulDivRound",
      "args": [
        "$n.exclTaxableSen",
        "$n.rateBps",
        "$p.bpsBase"
      ],
      "rounding": "HALF_UP"
    },
    {
      "id": "exclTotalSen",
      "op": "math.add",
      "args": [
        "$n.exclTaxableSen",
        "$n.exclSstSen"
      ]
    },
    {
      "id": "inclTaxableSen",
      "op": "math.mulDivRound",
      "args": [
        "$n.checkedAmount",
        "$p.bpsBase",
        "$n.rateGrossDiv"
      ],
      "rounding": "HALF_UP"
    },
    {
      "id": "inclSstSen",
      "op": "math.sub",
      "args": [
        "$n.checkedAmount",
        "$n.inclTaxableSen"
      ]
    },
    {
      "id": "inclBaseWithScSen",
      "op": "math.mulDivRound",
      "args": [
        "$n.inclTaxableSen",
        "$p.bpsBase",
        "$n.activeScGrossDiv"
      ],
      "rounding": "HALF_UP"
    },
    {
      "id": "inclBaseSen",
      "op": "logic.if",
      "args": [
        "$n.applyServiceCharge",
        "$n.inclBaseWithScSen",
        "$n.inclTaxableSen"
      ]
    },
    {
      "id": "inclScSen",
      "op": "math.sub",
      "args": [
        "$n.inclTaxableSen",
        "$n.inclBaseSen"
      ]
    },
    {
      "id": "baseSen",
      "op": "logic.if",
      "args": [
        "$n.isIncl",
        "$n.inclBaseSen",
        "$n.checkedAmount"
      ]
    },
    {
      "id": "serviceChargeSen",
      "op": "logic.if",
      "args": [
        "$n.isIncl",
        "$n.inclScSen",
        "$n.exclScSen"
      ]
    },
    {
      "id": "taxableSen",
      "op": "logic.if",
      "args": [
        "$n.isIncl",
        "$n.inclTaxableSen",
        "$n.exclTaxableSen"
      ]
    },
    {
      "id": "sstSen",
      "op": "logic.if",
      "args": [
        "$n.isIncl",
        "$n.inclSstSen",
        "$n.exclSstSen"
      ]
    },
    {
      "id": "totalSen",
      "op": "logic.if",
      "args": [
        "$n.isIncl",
        "$n.checkedAmount",
        "$n.exclTotalSen"
      ]
    },
    {
      "id": "isPositiveInvoice",
      "op": "logic.gt",
      "args": [
        "$n.totalSen",
        {
          "int": "0"
        }
      ]
    }
  ],
  "outputs": [
    {
      "id": "effectiveRateId",
      "ref": "$n.effectiveRateId",
      "type": "text"
    },
    {
      "id": "rateCategory",
      "ref": "$n.rateCategory",
      "type": "text"
    },
    {
      "id": "ratePct",
      "ref": "$n.ratePct",
      "type": "integer"
    },
    {
      "id": "applyServiceCharge",
      "ref": "$n.applyServiceCharge",
      "type": "boolean"
    },
    {
      "id": "baseSen",
      "ref": "$n.baseSen",
      "type": "money"
    },
    {
      "id": "serviceChargeSen",
      "ref": "$n.serviceChargeSen",
      "type": "money"
    },
    {
      "id": "taxableSen",
      "ref": "$n.taxableSen",
      "type": "money"
    },
    {
      "id": "sstSen",
      "ref": "$n.sstSen",
      "type": "money"
    },
    {
      "id": "totalSen",
      "ref": "$n.totalSen",
      "type": "money"
    },
    {
      "id": "isPositiveInvoice",
      "ref": "$n.isPositiveInvoice",
      "type": "boolean"
    }
  ],
  "layout": {
    "blocks": [
      {
        "type": "header"
      },
      {
        "type": "quickInputs"
      },
      {
        "type": "grid"
      },
      {
        "type": "advanced"
      },
      {
        "type": "kpi",
        "refs": [
          "totalSen",
          "baseSen"
        ]
      },
      {
        "type": "breakdown"
      },
      {
        "type": "actions"
      },
      {
        "type": "sources"
      }
    ],
    "mobileTabs": [
      "calc",
      "details",
      "preview"
    ]
  },
  "privacy": {
    "storage": "optIn",
    "share": "none",
    "shareFields": [],
    "allowSensitiveShare": false
  },
  "oracles": {
    "manifest": "tools/oracles/index.json",
    "required": [
      "MY-SST-SPOT-1-SVC8-EXCL-1000",
      "MY-SST-SPOT-2-SVC6-EXCL-500",
      "MY-SST-SPOT-3-SVC8-INCL-1080",
      "MY-SST-SPOT-4-SLS10-EXCL-2000",
      "MY-SST-SPOT-5-EXEMPT0-EXCL-1500",
      "MY-SST-FB-SC10-SVC6-EXCL-100",
      "MY-SST-FB-SC10-SVC6-INCL-11660",
      "MY-SST-P1-001-ROUNDTRIP-10025",
      "MY-SST-SLS5-INCL-105"
    ]
  },
  "acceptance": {
    "capabilities": [
      "amount",
      "boundary",
      "field"
    ],
    "print": true,
    "offline": true
  }
});
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = descriptor;
  } else {
    root.CalculatorDescriptor = descriptor;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this));
