import type {
  BlueprintLegalChecklistItem,
  BudgetPlanRow,
  CatatanUmumRecord,
  CrmRecord,
  DokumenFilingRecord,
  GtmMonthPlan,
  LeanFinanceEntry,
  MilestoneChecklistItem,
  PricingRequestRecord,
} from '@/types/blueprint';

export interface StoredFilingBinary {
  bytes: Uint8Array;
  mimeType: string;
  fileName: string;
}

export interface BlueprintPortalMemory {
  legalChecklist: BlueprintLegalChecklistItem[];
  milestones: MilestoneChecklistItem[];
  crmRecords: CrmRecord[];
  pricingRequests: PricingRequestRecord[];
  financeEntries: LeanFinanceEntry[];
  budgetRows: BudgetPlanRow[];
  gtmPlans: GtmMonthPlan[];
  catatanUmum: CatatanUmumRecord[];
  dokumenFiling: DokumenFilingRecord[];
  filingBinaries: Map<string, StoredFilingBinary>;
}

const globalPortalStore = globalThis as unknown as {
  __gmgBlueprintPortal?: BlueprintPortalMemory;
};

export function createInitialPortalState(): BlueprintPortalMemory {
  return {
    legalChecklist: [],
    milestones: [],
    crmRecords: [],
    pricingRequests: [],
    financeEntries: [],
    budgetRows: [],
    gtmPlans: [],
    catatanUmum: [],
    dokumenFiling: [],
    filingBinaries: new Map(),
  };
}

export function getStore(): BlueprintPortalMemory {
  if (!globalPortalStore.__gmgBlueprintPortal) {
    globalPortalStore.__gmgBlueprintPortal = createInitialPortalState();
  }
  return globalPortalStore.__gmgBlueprintPortal;
}

export function resetBlueprintPortalStoreForTest(): void {
  globalPortalStore.__gmgBlueprintPortal = createInitialPortalState();
}
