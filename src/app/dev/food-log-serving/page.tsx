'use client';

/**
 * Playground: Serving Size UX
 *
 * Prototype for the new serving size selector with:
 *   - Real food search (FoodSearchAutocomplete)
 *   - Qty (fractional, e.g. 0.5)
 *   - Unit selector (g / oz / ml)
 *   - Two-way linked qty ↔ amount inputs
 *   - ≈ Xg hint for non-gram units
 *
 * This is the UX we're building before touching production code.
 */

import React, { useState, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, Trash2 } from 'lucide-react';
import { FoodSearchAutocomplete } from '@/components/nutrition/FoodSearchAutocomplete';
import type { UnifiedFoodResult } from '@/lib/food-search/types';
import { COLORS } from '@/lib/design/colors';

// =============================================================================
// TYPES
// =============================================================================

type ServingUnit = 'g' | 'oz' | 'ml';

interface LoggedItem {
  id: string;
  name: string;
  brand?: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  grams: number;
  displayQty: number;
  displayAmount: number;
  displayUnit: ServingUnit;
  servingLabel: string | null;
}

// =============================================================================
// UNIT HELPERS
// =============================================================================

const OZ_TO_G = 28.3495;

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
  // max 2 decimal places, strip trailing zeros
  return parseFloat(n.toFixed(2)).toString();
}

// =============================================================================
// NEW SERVING SIZE SELECTOR
// =============================================================================

interface NewServingSizeSelectorProps {
  food: UnifiedFoodResult;
  onConfirm: (item: Omit<LoggedItem, 'id'>) => void;
  onCancel: () => void;
}

function NewServingSizeSelector({ food, onConfirm, onCancel }: NewServingSizeSelectorProps) {
  // Resolve default serving — preference order:
  //   1. verifiedServingGrams (curated, ~100 foods)
  //   2. servingDbUnitAmount + servingDbUnit (parsed from DB, backfill in progress)
  //   3. 100g fallback
  const defaultUnit: ServingUnit =
    (food.servingDbUnit === 'oz' || food.servingDbUnit === 'ml'
      ? food.servingDbUnit
      : 'g') as ServingUnit;
  const defaultGrams =
    food.verifiedServingGrams ??
    (food.servingDbUnitAmount && food.servingDbUnit === 'g' ? food.servingDbUnitAmount : null) ??
    (food.servingDbUnitAmount && food.servingDbUnit === 'oz' ? food.servingDbUnitAmount * 28.3495 : null) ??
    (food.servingDbUnitAmount && food.servingDbUnit === 'ml' ? food.servingDbUnitAmount : null) ??
    100;

  const [qty, setQty] = useState('1');
  const [unit, setUnit] = useState<ServingUnit>(defaultUnit);
  // amount = qty × defaultServingInChosenUnit (in chosen unit)
  const defaultAmount = defaultUnit === 'oz'
    ? food.servingDbUnitAmount ?? fromGrams(defaultGrams, 'oz')
    : defaultUnit === 'ml'
    ? food.servingDbUnitAmount ?? defaultGrams
    : defaultGrams;
  const [amount, setAmount] = useState(fmtNum(defaultAmount));

  const UNITS: ServingUnit[] = ['g', 'oz', 'ml'];

  // base serving in the current unit
  const baseInUnit = useCallback(
    (u: ServingUnit) => fromGrams(defaultGrams, u),
    [defaultGrams]
  );

  const totalGrams = useMemo(() => {
    const a = parseFloat(amount) || 0;
    return toGrams(a, unit);
  }, [amount, unit]);

  const macros = useMemo(() => {
    const m = totalGrams / 100;
    return {
      calories: Math.round(food.calories * m),
      protein: Math.round(food.protein * m * 10) / 10,
      carbs: Math.round(food.carbs * m * 10) / 10,
      fat: Math.round(food.fat * m * 10) / 10,
    };
  }, [totalGrams, food]);

  // Quick amounts: verified serving + standard gram options
  const quickAmounts: { label: string; grams: number }[] = useMemo(() => {
    // Resolve serving pill for any unit
    let servingPill: { label: string; grams: number } | null = null;
    if (food.verifiedServingGrams) {
      servingPill = { label: food.verifiedServingUnit ?? `${food.verifiedServingGrams}g`, grams: food.verifiedServingGrams };
    } else if (food.servingDbUnitAmount) {
      const amt = food.servingDbUnitAmount;
      const u = food.servingDbUnit ?? 'g';
      const grams = u === 'oz' ? amt * OZ_TO_G : amt; // ml treated 1:1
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
    // dedupe by grams
    const seen = new Set<number>();
    return base.filter(q => {
      if (seen.has(q.grams)) return false;
      seen.add(q.grams);
      return true;
    });
  }, [food]);

  const handleQtyChange = (val: string) => {
    setQty(val);
    const parsed = parseFloat(val);
    if (!isNaN(parsed) && parsed > 0) {
      setAmount(fmtNum(baseInUnit(unit) * parsed));
    }
  };

  const handleAmountChange = (val: string) => {
    setAmount(val);
    const parsed = parseFloat(val);
    const base = baseInUnit(unit);
    if (!isNaN(parsed) && parsed > 0 && base > 0) {
      setQty(fmtNum(parsed / base));
    }
  };

  const handleUnitChange = (newUnit: ServingUnit) => {
    // convert current totalGrams back to new unit
    const newAmount = fromGrams(totalGrams, newUnit);
    setUnit(newUnit);
    setAmount(fmtNum(newAmount));
    // qty stays the same conceptually
  };

  const handleQuickAmount = (grams: number) => {
    const newAmount = fromGrams(grams, unit);
    setAmount(fmtNum(newAmount));
    const base = baseInUnit(unit);
    if (base > 0) setQty(fmtNum(newAmount / base));
  };

  const handleConfirm = () => {
    onConfirm({
      name: food.name,
      brand: food.brand,
      calories: macros.calories,
      protein: macros.protein,
      carbs: macros.carbs,
      fat: macros.fat,
      grams: Math.round(totalGrams),
      displayQty: parseFloat(qty) || 1,
      displayAmount: parseFloat(amount) || totalGrams,
      displayUnit: unit,
      servingLabel: food.servingLabel ?? food.verifiedServingUnit ?? null,
    });
  };

  const showGramHint = unit !== 'g' && totalGrams > 0;

  return (
    <div
      className="rounded-2xl border-2 p-4 space-y-4"
      style={{ backgroundColor: COLORS.white, borderColor: COLORS.gray100 }}
    >
      {/* Back + food name */}
      <div>
        <button
          type="button"
          onClick={onCancel}
          className="text-sm mb-2 flex items-center gap-1 transition-colors"
          style={{ color: COLORS.coral }}
        >
          <ArrowLeft className="w-4 h-4" />
          Back to search
        </button>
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
        <label className="text-sm font-medium" style={{ color: COLORS.gray600 }}>
          Serving size
        </label>

        {/* Serving label pill */}
        {(food.servingLabel || food.verifiedServingUnit) && (
          <div className="text-xs" style={{ color: COLORS.gray400 }}>
            {food.servingLabel
              ? `${food.servingLabel} = ${food.servingDbUnitAmount}${food.servingDbUnit}`
              : `1 serving = ${food.verifiedServingUnit}${food.verifiedServingGrams ? ` (${food.verifiedServingGrams}g)` : ''}`
            }
          </div>
        )}

        {/* Qty + Amount + Unit — row */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Qty */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs" style={{ color: COLORS.gray400 }}>Qty</span>
            <input
              type="number"
              min="0.1"
              step="0.1"
              value={qty}
              onChange={e => handleQtyChange(e.target.value)}
              className="w-16 text-center text-sm font-medium rounded-xl border-2 px-2 py-2 outline-none transition-colors"
              style={{ borderColor: COLORS.gray100, color: COLORS.navy }}
            />
          </div>

          <span style={{ color: COLORS.gray400 }}>×</span>

          {/* Amount */}
          <input
            type="number"
            min="0.1"
            step="0.1"
            value={amount}
            onChange={e => handleAmountChange(e.target.value)}
            className="w-20 text-center text-sm font-medium rounded-xl border-2 px-2 py-2 outline-none transition-colors"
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

          {/* Gram hint */}
          {showGramHint && (
            <span className="text-xs" style={{ color: COLORS.gray400 }}>
              ≈ {Math.round(totalGrams)}g
            </span>
          )}
        </div>
      </div>

      {/* Quick amounts */}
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
            { label: 'cal', value: macros.calories },
            { label: 'protein', value: macros.protein },
            { label: 'carbs', value: macros.carbs },
            { label: 'fat', value: macros.fat },
          ].map(({ label, value }) => (
            <div key={label}>
              <div className="text-2xl font-bold" style={{ color: COLORS.coral }}>{value}</div>
              <div className="text-xs" style={{ color: COLORS.gray600 }}>{label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* No serving data note */}
      {!food.verifiedServingGrams && !food.servingDbUnitAmount && (
        <p className="text-xs" style={{ color: COLORS.gray400 }}>
          No serving data found — defaulting to 100g. May still be backfilling.
        </p>
      )}

      {/* Actions */}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="flex-1 py-3 rounded-xl text-sm font-medium transition-colors"
          style={{ backgroundColor: COLORS.gray100, color: COLORS.gray600 }}
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleConfirm}
          className="flex-1 py-3 rounded-xl text-sm font-medium transition-colors"
          style={{ backgroundColor: COLORS.coral, color: COLORS.white }}
        >
          Log it
        </button>
      </div>
    </div>
  );
}

// =============================================================================
// LOGGED ITEM ROW
// =============================================================================

function LoggedItemRow({ item, onDelete }: { item: LoggedItem; onDelete: () => void }) {
  return (
    <div
      className="group flex items-center justify-between p-3 rounded-xl transition-colors"
      style={{ backgroundColor: COLORS.gray50 }}
    >
      <div className="flex-1 min-w-0">
        <span className="text-sm font-medium truncate" style={{ color: COLORS.navy }}>
          {item.name}
        </span>
        <div className="text-xs mt-0.5" style={{ color: COLORS.gray400 }}>
          {item.displayQty !== 1 ? `${fmtNum(item.displayQty)} × ` : ''}
          {fmtNum(item.displayAmount)}{item.displayUnit}
          {item.servingLabel ? ` (${item.servingLabel})` : ''}
          {item.displayUnit !== 'g' ? ` · ${item.grams}g` : ''}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <div className="text-right">
          <div className="text-sm font-medium" style={{ color: COLORS.navy }}>
            {Math.round(item.calories)} cal
          </div>
          <div className="text-xs" style={{ color: '#16A34A' }}>
            {item.protein}g P · {item.carbs}g C · {item.fat}g F
          </div>
        </div>
        <button
          type="button"
          onClick={onDelete}
          className="p-1.5 rounded-lg opacity-0 group-hover:opacity-100 transition-all"
          style={{ color: COLORS.gray400 }}
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

// =============================================================================
// PAGE
// =============================================================================

export default function FoodLogServingPlayground() {
  const [selectedFood, setSelectedFood] = useState<UnifiedFoodResult | null>(null);
  const [searchKey, setSearchKey] = useState(0);
  const [loggedItems, setLoggedItems] = useState<LoggedItem[]>([]);

  const totals = useMemo(() => loggedItems.reduce(
    (acc, i) => ({
      calories: acc.calories + i.calories,
      protein: acc.protein + i.protein,
      carbs: acc.carbs + i.carbs,
      fat: acc.fat + i.fat,
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  ), [loggedItems]);

  const handleConfirm = useCallback((item: Omit<LoggedItem, 'id'>) => {
    setLoggedItems(prev => [...prev, { ...item, id: crypto.randomUUID() }]);
    setSelectedFood(null);
    setSearchKey(k => k + 1);
  }, []);

  const handleDelete = useCallback((id: string) => {
    setLoggedItems(prev => prev.filter(i => i.id !== id));
  }, []);

  return (
    <div className="min-h-screen py-8 px-4" style={{ backgroundColor: COLORS.gray50 }}>
      <div className="max-w-md mx-auto space-y-4">

        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide mb-1" style={{ color: COLORS.coral }}>
              Dev Playground
            </div>
            <h1 className="text-2xl font-bold" style={{ color: COLORS.navy }}>
              Serving Size UX
            </h1>
          </div>
        </div>

        {/* Totals bar — only when items logged */}
        <AnimatePresence>
          {loggedItems.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="rounded-2xl p-4"
              style={{ backgroundColor: COLORS.white, border: `2px solid ${COLORS.gray100}` }}
            >
              <div className="grid grid-cols-4 gap-2 text-center">
                {[
                  { label: 'cal', value: Math.round(totals.calories) },
                  { label: 'protein', value: `${Math.round(totals.protein)}g` },
                  { label: 'carbs', value: `${Math.round(totals.carbs)}g` },
                  { label: 'fat', value: `${Math.round(totals.fat)}g` },
                ].map(({ label, value }) => (
                  <div key={label}>
                    <div className="text-xl font-bold" style={{ color: COLORS.coral }}>{value}</div>
                    <div className="text-xs" style={{ color: COLORS.gray600 }}>{label}</div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Search / Serving selector */}
        <div
          className="rounded-2xl p-4"
          style={{ backgroundColor: COLORS.white, border: `2px solid ${COLORS.gray100}` }}
        >
          <AnimatePresence mode="wait">
            {!selectedFood ? (
              <motion.div
                key="search"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                <p className="text-sm font-semibold mb-3" style={{ color: COLORS.navy }}>
                  Add food
                </p>
                <FoodSearchAutocomplete
                  key={searchKey}
                  onSelect={setSelectedFood}
                  placeholder="Search foods..."
                  userId="playground"
                />
                <p className="mt-2 text-xs text-center" style={{ color: COLORS.gray400 }}>
                  Real search — try &quot;chicken&quot;, &quot;oats&quot;, &quot;twix&quot;
                </p>
              </motion.div>
            ) : (
              <motion.div
                key="serving"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
              >
                <NewServingSizeSelector
                  food={selectedFood}
                  onConfirm={handleConfirm}
                  onCancel={() => setSelectedFood(null)}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Logged items */}
        <AnimatePresence>
          {loggedItems.length > 0 && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="rounded-2xl p-4 space-y-1"
              style={{ backgroundColor: COLORS.white, border: `2px solid ${COLORS.gray100}` }}
            >
              <p className="text-xs font-semibold uppercase tracking-wide mb-3" style={{ color: COLORS.gray400 }}>
                Logged today
              </p>
              {loggedItems.map(item => (
                <LoggedItemRow
                  key={item.id}
                  item={item}
                  onDelete={() => handleDelete(item.id)}
                />
              ))}
            </motion.div>
          )}
        </AnimatePresence>

      </div>
    </div>
  );
}
