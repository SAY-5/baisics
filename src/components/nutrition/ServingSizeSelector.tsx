'use client';

import React, { useState, useCallback, useMemo } from 'react';
import { UnifiedFoodResult } from '@/lib/food-search/types';
import { COLORS } from '@/lib/design/colors';

/** Calculated macros for a specific serving size */
export interface CalculatedMacros {
  grams: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  food: UnifiedFoodResult;
}

export interface ServingSizeSelectorProps {
  food: UnifiedFoodResult;
  onConfirm: (macros: CalculatedMacros) => void;
  onCancel?: () => void;
  className?: string;
}

// =============================================================================
// UNIT HELPERS
// =============================================================================

type ServingUnit = 'g' | 'oz' | 'ml';

const OZ_TO_G = 28.3495;
const UNITS: ServingUnit[] = ['g', 'oz', 'ml'];

function toGrams(amount: number, unit: ServingUnit): number {
  if (unit === 'oz') return amount * OZ_TO_G;
  return amount; // g and ml treated 1:1 for macro math
}

function fromGrams(grams: number, unit: ServingUnit): number {
  if (unit === 'oz') return grams / OZ_TO_G;
  return grams;
}

function fmtNum(n: number): string {
  if (Number.isInteger(n)) return String(n);
  return parseFloat(n.toFixed(2)).toString();
}

// =============================================================================
// COMPONENT
// =============================================================================

export function ServingSizeSelector({
  food,
  onConfirm,
  onCancel,
  className = '',
}: ServingSizeSelectorProps) {
  // Recipes and staples store macros per-serving, not per-100g.
  // They get a simplified serving-quantity UI instead of gram-based controls.
  const isServingBased = food.source === 'RECIPE' || food.source === 'STAPLE';

  // Resolve default unit + grams:
  //   1. verifiedServingGrams (curated, ~100 foods)
  //   2. servingDbUnitAmount + servingDbUnit (parsed from DB)
  //   3. 100g fallback
  const defaultUnit: ServingUnit =
    food.servingDbUnit === 'oz' || food.servingDbUnit === 'ml'
      ? food.servingDbUnit
      : 'g';

  const defaultGrams =
    food.verifiedServingGrams ??
    (food.servingDbUnitAmount && food.servingDbUnit === 'g' ? food.servingDbUnitAmount : null) ??
    (food.servingDbUnitAmount && food.servingDbUnit === 'oz' ? food.servingDbUnitAmount * OZ_TO_G : null) ??
    (food.servingDbUnitAmount && food.servingDbUnit === 'ml' ? food.servingDbUnitAmount : null) ??
    100;

  const defaultAmount =
    defaultUnit === 'oz'
      ? (food.servingDbUnitAmount ?? fromGrams(defaultGrams, 'oz'))
      : defaultUnit === 'ml'
      ? (food.servingDbUnitAmount ?? defaultGrams)
      : defaultGrams;

  const [qty, setQty] = useState('1');
  const [unit, setUnit] = useState<ServingUnit>(defaultUnit);
  const [amount, setAmount] = useState(fmtNum(isServingBased ? 1 : defaultAmount));

  // Does this food have a real serving size (not the 100g fallback)?
  const hasKnownServing = !!(food.verifiedServingGrams || food.servingDbUnitAmount);

  // base serving size in the given unit (used for qty↔amount linking)
  const baseInUnit = useCallback(
    (u: ServingUnit) => fromGrams(defaultGrams, u),
    [defaultGrams]
  );

  const totalGrams = useMemo(() => {
    const a = parseFloat(amount) || 0;
    return toGrams(a, unit);
  }, [amount, unit]);

  // For serving-based foods, qty is the serving multiplier (0.5, 1, 2, etc.)
  const servingQty = useMemo(() => parseFloat(isServingBased ? amount : qty) || 1, [isServingBased, amount, qty]);

  const calculatedMacros = useMemo((): CalculatedMacros => {
    if (isServingBased) {
      // Macros are per-serving — just multiply by quantity
      return {
        grams: 0, // not gram-based
        calories: Math.round(food.calories * servingQty),
        protein: Math.round(food.protein * servingQty),
        carbs: Math.round(food.carbs * servingQty),
        fat: Math.round(food.fat * servingQty),
        food,
      };
    }
    const m = totalGrams / 100;
    return {
      grams: Math.round(totalGrams),
      calories: Math.round(food.calories * m),
      protein: Math.round(food.protein * m),
      carbs: Math.round(food.carbs * m),
      fat: Math.round(food.fat * m),
      food,
    };
  }, [isServingBased, servingQty, totalGrams, food]);

  // Quick amounts: best serving pill + standard gram options
  const quickAmounts: { label: string; grams: number }[] = useMemo(() => {
    if (isServingBased) return []; // serving-based foods use serving pills instead
    let servingPill: { label: string; grams: number } | null = null;
    if (food.verifiedServingGrams) {
      servingPill = {
        label: food.verifiedServingUnit ?? `${food.verifiedServingGrams}g`,
        grams: food.verifiedServingGrams,
      };
    } else if (food.servingDbUnitAmount) {
      const amt = food.servingDbUnitAmount;
      const u = food.servingDbUnit ?? 'g';
      const grams = u === 'oz' ? amt * OZ_TO_G : amt;
      const amtLabel = Number.isInteger(amt) ? String(amt) : amt.toFixed(1);
      const pillLabel = food.servingLabel
        ? `${food.servingLabel} (${amtLabel}${u})`
        : `${amtLabel}${u}`;
      servingPill = { label: pillLabel, grams: Math.round(grams) };
    }
    const base = [
      ...(servingPill ? [servingPill] : []),
      { label: '50g', grams: 50 },
      { label: '100g', grams: 100 },
      { label: '150g', grams: 150 },
      { label: '200g', grams: 200 },
    ];
    const seen = new Set<number>();
    return base.filter(q => {
      if (seen.has(q.grams)) return false;
      seen.add(q.grams);
      return true;
    });
  }, [food, isServingBased]);

  // Serving quantity pills for recipes/staples
  const servingPills = [0.5, 1, 1.5, 2, 3];

  const handleQtyChange = (val: string) => {
    setQty(val);
    const parsed = parseFloat(val);
    if (!isNaN(parsed) && parsed > 0) {
      setAmount(fmtNum(baseInUnit(unit) * parsed));
    }
  };

  const handleAmountChange = (val: string) => {
    setAmount(val);
    // Only recalculate qty when there's a real serving size to relate to.
    // Without a known serving, qty stays fixed — the user is just typing grams.
    if (hasKnownServing) {
      const parsed = parseFloat(val);
      const base = baseInUnit(unit);
      if (!isNaN(parsed) && parsed > 0 && base > 0) {
        setQty(fmtNum(parsed / base));
      }
    }
  };

  const handleUnitChange = (newUnit: ServingUnit) => {
    const newAmount = fromGrams(totalGrams, newUnit);
    setUnit(newUnit);
    setAmount(fmtNum(newAmount));
  };

  const handleQuickAmount = (grams: number) => {
    const newAmount = fromGrams(grams, unit);
    setAmount(fmtNum(newAmount));
    if (hasKnownServing) {
      const base = baseInUnit(unit);
      if (base > 0) setQty(fmtNum(newAmount / base));
    }
  };

  const handleConfirm = useCallback(() => {
    onConfirm(calculatedMacros);
  }, [onConfirm, calculatedMacros]);

  const showGramHint = unit !== 'g' && totalGrams > 0;

  const servingUnitLabel = food.servingUnit && food.servingUnit !== 'g' ? food.servingUnit : 'serving';

  // =========================================================================
  // SERVING-BASED UI (Recipes & Staples)
  // =========================================================================
  if (isServingBased) {
    return (
      <div
        className={`rounded-xl border-2 p-4 space-y-4 ${className}`}
        style={{ backgroundColor: COLORS.white, borderColor: COLORS.gray100 }}
      >
        {/* Food name header */}
        <div>
          <h3 className="font-semibold text-lg" style={{ color: COLORS.navy }}>
            {food.name}
          </h3>
        </div>

        {/* Serving quantity */}
        <div className="space-y-2">
          <label className="block text-sm font-medium" style={{ color: COLORS.gray600 }}>
            How many {servingUnitLabel}s?
          </label>

          <div className="flex items-center gap-2">
            <input
              type="number"
              min="0.1"
              step="0.5"
              value={amount}
              onChange={e => setAmount(e.target.value)}
              className="w-20 text-center text-sm font-medium rounded-xl border-2 px-2 py-2 outline-none"
              style={{ borderColor: COLORS.gray100, color: COLORS.navy }}
            />
            <span className="text-sm" style={{ color: COLORS.gray600 }}>
              {servingQty === 1 ? servingUnitLabel : `${servingUnitLabel}s`}
            </span>
          </div>
        </div>

        {/* Quick serving pills */}
        <div className="flex gap-2 flex-wrap">
          {servingPills.map(q => {
            const isActive = servingQty === q;
            return (
              <button
                key={q}
                type="button"
                onClick={() => setAmount(fmtNum(q))}
                className="px-3 py-1.5 rounded-full text-xs font-medium transition-colors"
                style={{
                  backgroundColor: isActive ? COLORS.coral : COLORS.gray100,
                  color: isActive ? COLORS.white : COLORS.gray600,
                }}
              >
                {q} {q === 1 ? servingUnitLabel : `${servingUnitLabel}s`}
              </button>
            );
          })}
        </div>

        {/* Macros preview */}
        <div className="rounded-xl p-4" style={{ backgroundColor: COLORS.coralLight }}>
          <div className="text-sm font-medium mb-2" style={{ color: COLORS.navy }}>
            Nutrition for {fmtNum(servingQty)} {servingQty === 1 ? servingUnitLabel : `${servingUnitLabel}s`}
          </div>
          <div className="grid grid-cols-4 gap-2 text-center">
            {[
              { label: 'cal', value: calculatedMacros.calories },
              { label: 'protein', value: calculatedMacros.protein },
              { label: 'carbs', value: calculatedMacros.carbs },
              { label: 'fat', value: calculatedMacros.fat },
            ].map(({ label, value }) => (
              <div key={label}>
                <div className="text-2xl font-bold" style={{ color: COLORS.coral }}>{value}</div>
                <div className="text-xs" style={{ color: COLORS.gray600 }}>{label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex gap-2">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 px-4 py-3 rounded-xl text-sm font-medium transition-colors"
              style={{ backgroundColor: COLORS.gray100, color: COLORS.gray600 }}
            >
              Cancel
            </button>
          )}
          <button
            type="button"
            onClick={handleConfirm}
            className="flex-1 px-4 py-3 rounded-xl text-sm font-medium transition-colors"
            style={{ backgroundColor: COLORS.coral, color: COLORS.white }}
          >
            Confirm
          </button>
        </div>
      </div>
    );
  }

  // =========================================================================
  // GRAM-BASED UI (QuickFoods, USDA, OFF, etc.)
  // =========================================================================
  return (
    <div
      className={`rounded-xl border-2 p-4 space-y-4 ${className}`}
      style={{ backgroundColor: COLORS.white, borderColor: COLORS.gray100 }}
    >
      {/* Food name header */}
      <div>
        <h3 className="font-semibold text-lg" style={{ color: COLORS.navy }}>
          {food.name}
        </h3>
        {food.brand && (
          <span
            className="text-xs px-2 py-0.5 rounded-full inline-block mt-1"
            style={{ backgroundColor: COLORS.gray100, color: COLORS.gray600 }}
          >
            {food.brand}
          </span>
        )}
      </div>

      {/* Serving controls */}
      <div className="space-y-2">
        <label className="block text-sm font-medium" style={{ color: COLORS.gray600 }}>
          Serving size
        </label>

        {/* Serving label hint */}
        {(food.servingLabel || food.verifiedServingUnit) && (
          <div className="text-xs" style={{ color: COLORS.gray400 }}>
            {food.servingLabel
              ? `${food.servingLabel} = ${food.servingDbUnitAmount}${food.servingDbUnit}`
              : `1 serving = ${food.verifiedServingUnit}${food.verifiedServingGrams ? ` (${food.verifiedServingGrams}g)` : ''}`}
          </div>
        )}

        {/* Qty × Amount [unit] — hide qty when no known serving (it's meaningless) */}
        <div className="flex items-center gap-2 flex-wrap">
          {hasKnownServing && (
            <>
              <div className="flex items-center gap-1.5">
                <span className="text-xs" style={{ color: COLORS.gray400 }}>Qty</span>
                <input
                  type="number"
                  min="0.1"
                  step="0.1"
                  value={qty}
                  onChange={e => handleQtyChange(e.target.value)}
                  className="w-16 text-center text-sm font-medium rounded-xl border-2 px-2 py-2 outline-none"
                  style={{ borderColor: COLORS.gray100, color: COLORS.navy }}
                />
              </div>

              <span style={{ color: COLORS.gray400 }}>×</span>
            </>
          )}

          <input
            type="number"
            min="0.1"
            step="0.1"
            value={amount}
            onChange={e => handleAmountChange(e.target.value)}
            className="w-20 text-center text-sm font-medium rounded-xl border-2 px-2 py-2 outline-none"
            style={{ borderColor: COLORS.gray100, color: COLORS.navy }}
          />

          {/* Unit picker */}
          <div className="flex rounded-xl overflow-hidden border-2" style={{ borderColor: COLORS.gray100 }}>
            {UNITS.map(u => (
              <button
                key={u}
                type="button"
                onClick={() => handleUnitChange(u)}
                className="px-3 py-2 text-xs font-semibold transition-colors"
                style={{
                  backgroundColor: unit === u ? COLORS.navy : COLORS.white,
                  color: unit === u ? COLORS.white : COLORS.gray600,
                }}
              >
                {u}
              </button>
            ))}
          </div>

          {showGramHint && (
            <span className="text-xs" style={{ color: COLORS.gray400 }}>
              ≈ {Math.round(totalGrams)}g
            </span>
          )}
        </div>
      </div>

      {/* Quick amount pills */}
      <div className="flex gap-2 flex-wrap">
        {quickAmounts.map(q => {
          const isActive = Math.round(totalGrams) === q.grams;
          return (
            <button
              key={q.grams}
              type="button"
              onClick={() => handleQuickAmount(q.grams)}
              className="px-3 py-1.5 rounded-full text-xs font-medium transition-colors"
              style={{
                backgroundColor: isActive ? COLORS.coral : COLORS.gray100,
                color: isActive ? COLORS.white : COLORS.gray600,
              }}
            >
              {q.label}
            </button>
          );
        })}
      </div>

      {/* Macros preview */}
      <div className="rounded-xl p-4" style={{ backgroundColor: COLORS.coralLight }}>
        <div className="text-sm font-medium mb-2" style={{ color: COLORS.navy }}>
          Nutrition for {Math.round(totalGrams)}g
        </div>
        <div className="grid grid-cols-4 gap-2 text-center">
          {[
            { label: 'cal', value: calculatedMacros.calories },
            { label: 'protein', value: calculatedMacros.protein },
            { label: 'carbs', value: calculatedMacros.carbs },
            { label: 'fat', value: calculatedMacros.fat },
          ].map(({ label, value }) => (
            <div key={label}>
              <div className="text-2xl font-bold" style={{ color: COLORS.coral }}>{value}</div>
              <div className="text-xs" style={{ color: COLORS.gray600 }}>{label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Action buttons */}
      <div className="flex gap-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 px-4 py-3 rounded-xl text-sm font-medium transition-colors"
            style={{ backgroundColor: COLORS.gray100, color: COLORS.gray600 }}
          >
            Cancel
          </button>
        )}
        <button
          type="button"
          onClick={handleConfirm}
          className="flex-1 px-4 py-3 rounded-xl text-sm font-medium transition-colors"
          style={{ backgroundColor: COLORS.coral, color: COLORS.white }}
        >
          Confirm
        </button>
      </div>
    </div>
  );
}

export default ServingSizeSelector;
