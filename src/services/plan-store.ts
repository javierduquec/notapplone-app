import { supabase } from '@/lib/supabase';
import { UserProfile } from '@/services/auth-store';
import { AssetCategory, RegisteredAsset } from '@/types/vault';

export interface PlanConfig {
  freeMaxTotalAssets: number;
  freeMaxPerCategory: number;
  proMonthlyPriceCop: number;
  proAnnualPriceCop: number;
}

export interface RegistrationEligibility {
  allowed: boolean;
  reason?: 'total_limit' | 'category_limit';
  isPro: boolean;
  usedTotal: number;
  maxTotal: number;
  usedInCategory: number;
  maxPerCategory: number;
}

const DEFAULT_PLAN_CONFIG: PlanConfig = {
  freeMaxTotalAssets: 3,
  freeMaxPerCategory: 1,
  proMonthlyPriceCop: 14900,
  proAnnualPriceCop: 119900,
};

type Listener = () => void;
const listeners: Set<Listener> = new Set();

let currentConfig: PlanConfig = { ...DEFAULT_PLAN_CONFIG };
let hasSyncedOnce = false;

function notify() {
  listeners.forEach((cb) => cb());
}

export function isUserPro(user?: UserProfile | null): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (user.planType !== 'pro') return false;
  if (!user.planExpiresAt) return true;
  const expiresMs = Date.parse(user.planExpiresAt);
  return Number.isNaN(expiresMs) ? true : expiresMs > Date.now();
}

export function formatCopPrice(amount: number): string {
  return `$${amount.toLocaleString('es-CO')} COP`;
}

export function getCategoryDisplayName(type: AssetCategory): string {
  switch (type) {
    case 'pet':
      return 'Mascota';
    case 'vehicle':
      return 'Vehículo';
    case 'bicycle':
      return 'Bicicleta / Movilidad';
    case 'business':
      return 'Comercio';
    case 'person':
      return 'Persona / Pariente';
    case 'truck':
      return 'Camión / Carga';
  }
}

export const PlanStore = {
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  getConfig(): PlanConfig {
    return currentConfig;
  },

  async syncFromSupabase(force = false): Promise<PlanConfig> {
    if (hasSyncedOnce && !force) return currentConfig;
    try {
      const { data, error } = await supabase
        .from('notapplone_plan_config')
        .select('free_max_total_assets, free_max_per_category, pro_monthly_price_cop, pro_annual_price_cop')
        .eq('id', 1)
        .maybeSingle();

      if (!error && data) {
        currentConfig = {
          freeMaxTotalAssets:
            typeof data.free_max_total_assets === 'number' && data.free_max_total_assets >= 1
              ? data.free_max_total_assets
              : DEFAULT_PLAN_CONFIG.freeMaxTotalAssets,
          freeMaxPerCategory:
            typeof data.free_max_per_category === 'number' && data.free_max_per_category >= 1
              ? data.free_max_per_category
              : DEFAULT_PLAN_CONFIG.freeMaxPerCategory,
          proMonthlyPriceCop:
            typeof data.pro_monthly_price_cop === 'number' && data.pro_monthly_price_cop > 0
              ? data.pro_monthly_price_cop
              : DEFAULT_PLAN_CONFIG.proMonthlyPriceCop,
          proAnnualPriceCop:
            typeof data.pro_annual_price_cop === 'number' && data.pro_annual_price_cop > 0
              ? data.pro_annual_price_cop
              : DEFAULT_PLAN_CONFIG.proAnnualPriceCop,
        };
        hasSyncedOnce = true;
        notify();
      }
    } catch {
      // Mantener valores seguros por defecto si no hay red o la tabla aún no se migra
    }
    return currentConfig;
  },

  evaluateRegistrationEligibility(
    user: UserProfile | null | undefined,
    userAssets: RegisteredAsset[],
    targetCategory?: AssetCategory
  ): RegistrationEligibility {
    const pro = isUserPro(user);
    const usedTotal = userAssets.length;
    const usedInCategory = targetCategory
      ? userAssets.filter((a) => a.type === targetCategory).length
      : 0;

    if (pro) {
      return {
        allowed: true,
        isPro: true,
        usedTotal,
        maxTotal: currentConfig.freeMaxTotalAssets,
        usedInCategory,
        maxPerCategory: currentConfig.freeMaxPerCategory,
      };
    }

    if (targetCategory && usedInCategory >= currentConfig.freeMaxPerCategory) {
      return {
        allowed: false,
        reason: 'category_limit',
        isPro: false,
        usedTotal,
        maxTotal: currentConfig.freeMaxTotalAssets,
        usedInCategory,
        maxPerCategory: currentConfig.freeMaxPerCategory,
      };
    }

    if (usedTotal >= currentConfig.freeMaxTotalAssets) {
      return {
        allowed: false,
        reason: 'total_limit',
        isPro: false,
        usedTotal,
        maxTotal: currentConfig.freeMaxTotalAssets,
        usedInCategory,
        maxPerCategory: currentConfig.freeMaxPerCategory,
      };
    }

    return {
      allowed: true,
      isPro: false,
      usedTotal,
      maxTotal: currentConfig.freeMaxTotalAssets,
      usedInCategory,
      maxPerCategory: currentConfig.freeMaxPerCategory,
    };
  },
};
