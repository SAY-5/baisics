'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Coffee, Sun, Moon, Apple, Plus, X, Search, Loader2, Copy, Check, BookOpen, Pin } from 'lucide-react';
import { SaveMealAsRecipeModal } from './SaveMealAsRecipeModal';
import { StapleCarousel } from './StapleCarousel';
import { MealType as PrismaMealType } from '@prisma/client';
import { FoodLogItem, type FoodLogItemData } from './FoodLogItem';
import { FoodSearchAutocomplete } from '@/components/nutrition/FoodSearchAutocomplete';
import { ServingSizeSelector, type CalculatedMacros } from '@/components/nutrition/ServingSizeSelector';
import type { UnifiedFoodResult } from '@/lib/food-search/types';
import { formatDateForAPI } from '@/lib/date-utils';
import type { FoodStaple } from '@/hooks/useStaples';

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'snacks';

// Recipe type matching API response (includes ingredients for item count)
export interface RecipeWithIngredients {
  id: string;
  name: string;
  emoji: string | null;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  servingSize: number;
  servingUnit: string;
  usageCount: number;
  ingredients: unknown[];
}

// Convert string meal type to Prisma MealType enum
function stringToPrismaMealType(meal: string): PrismaMealType {
  switch (meal.toLowerCase()) {
    case 'breakfast':
      return PrismaMealType.BREAKFAST;
    case 'lunch':
      return PrismaMealType.LUNCH;
    case 'dinner':
      return PrismaMealType.DINNER;
    case 'snack':
    case 'snacks':
    default:
      return PrismaMealType.SNACK;
  }
}

export interface MealSectionFoodResult {
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  servingSize: number;
  servingUnit: string;
  fdcId: string;
  brand?: string;
  meal: PrismaMealType;
  source?: string;
}

// Yesterday meal API response type
interface YesterdayMealResponse {
  date: string;
  meal: string;
  entries: Array<{
    id: string;
    name: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
  }>;
  totalCalories: number;
  hasEntries: boolean;
}

export interface MealSectionProps {
  meal: MealType | string;
  items: FoodLogItemData[];
  /** Legacy callback - opens external modal */
  onAdd: () => void;
  onEditItem?: (item: FoodLogItemData) => void;
  onDeleteItem?: (item: FoodLogItemData) => void;
  showItemActions?: boolean;
  /** Enable inline search panel (if true, overrides onAdd behavior) */
  enableInlineSearch?: boolean;
  /** Callback when food is added via inline search */
  onFoodAdd?: (food: MealSectionFoodResult) => void;
  /** User ID for food search tracking */
  userId?: string;
  /** Callback when recipe is added (multiplier: 1 for full, 0.5 for half) */
  onRecipeAdd?: (recipe: RecipeWithIngredients, multiplier: number) => void;
  /** Callback to open create recipe modal */
  onCreateRecipe?: () => void;
  /** Current selected date (for copy from yesterday feature) */
  selectedDate?: Date;
  /** Callback when meals are copied from yesterday */
  onCopyFromYesterday?: () => void;
  /** Callback to open copy meal modal for this specific meal type */
  onOpenCopyMealModal?: (mealType: PrismaMealType) => void;
  /** Callback when meal is saved as recipe - receives the created recipe */
  onSaveAsRecipe?: (recipe: {
    id: string;
    name: string;
    emoji: string | null;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
  }) => void;
  /** Staples for this meal slot */
  staples?: FoodStaple[];
  /** Daily macro targets for staple % bars */
  dailyTargets?: { calories: number; protein: number; carbs: number; fat: number };
  /** Whether this slot's staples are dismissed for today */
  isDismissed?: boolean;
  /** Whether we're viewing today (staples only show for today) */
  isToday?: boolean;
  /** Confirm a staple (log it) */
  onLogStaple?: (staple: FoodStaple) => void;
  /** Dismiss staples for this slot */
  onDismissStaples?: () => void;
  /** Delete a staple permanently */
  onDeleteStaple?: (stapleId: string) => void;
  /** Open manage staples modal */
  onManageStaples?: () => void;
  /** Pin a food item as a staple */
  onPinAsStaple?: (item: FoodLogItemData) => void;
  /** Unpin a food item (remove staple) */
  onUnpinStaple?: (item: FoodLogItemData) => void;
}

function getMealIcon(meal: string) {
  switch (meal.toLowerCase()) {
    case 'breakfast':
      return <Coffee className="w-4 h-4" />;
    case 'lunch':
      return <Sun className="w-4 h-4" />;
    case 'dinner':
      return <Moon className="w-4 h-4" />;
    case 'snack':
    case 'snacks':
    default:
      return <Apple className="w-4 h-4" />;
  }
}

function getMealDisplayName(meal: string): string {
  // Handle both singular and plural forms
  if (meal.toLowerCase() === 'snacks') {
    return 'Snacks';
  }
  return meal.charAt(0).toUpperCase() + meal.slice(1).toLowerCase();
}

export function MealSection({
  meal,
  items,
  onAdd,
  onEditItem,
  onDeleteItem,
  showItemActions = true,
  enableInlineSearch = false,
  onFoodAdd,
  userId,
  onRecipeAdd,
  onCreateRecipe,
  selectedDate,
  onCopyFromYesterday,
  onOpenCopyMealModal,
  onSaveAsRecipe,
  staples,
  dailyTargets,
  isDismissed,
  isToday,
  onLogStaple,
  onDismissStaples,
  onDeleteStaple,
  onManageStaples,
  onPinAsStaple,
  onUnpinStaple,
}: MealSectionProps) {
  // Build a set of pinned staple names for this slot (case-insensitive)
  const pinnedNames = useMemo(() => {
    if (!staples) return new Set<string>();
    return new Set(staples.map(s => s.name.toLowerCase()));
  }, [staples]);

  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [selectedFood, setSelectedFood] = useState<UnifiedFoodResult | null>(null);
  const [searchKey, setSearchKey] = useState(0);
  const searchPanelRef = useRef<HTMLDivElement>(null);
  const [recipes, setRecipes] = useState<RecipeWithIngredients[]>([]);
  const [recipesLoading, setRecipesLoading] = useState(false);
  const [showSaveRecipeModal, setShowSaveRecipeModal] = useState(false);

  // Copy from yesterday state
  const [yesterdayMeal, setYesterdayMeal] = useState<YesterdayMealResponse | null>(null);
  const [isLoadingYesterday, setIsLoadingYesterday] = useState(false);
  const [isCopying, setIsCopying] = useState(false);
  const [justCopied, setJustCopied] = useState(false);

  const totals = items.reduce(
    (acc, item) => ({
      calories: acc.calories + item.calories,
      protein: acc.protein + item.protein,
    }),
    { calories: 0, protein: 0 }
  );

  const displayName = getMealDisplayName(meal);
  const prismaMealType = stringToPrismaMealType(meal);

  // Fetch recipes when search panel opens
  const fetchRecipes = useCallback(async () => {
    if (!onRecipeAdd) return;
    setRecipesLoading(true);
    try {
      const response = await fetch('/api/recipes');
      if (response.ok) {
        const data: RecipeWithIngredients[] = await response.json();
        setRecipes(data.slice(0, 5)); // Show top 5 recipes
      }
    } catch (error) {
      console.error('Failed to fetch recipes:', error);
    } finally {
      setRecipesLoading(false);
    }
  }, [onRecipeAdd]);

  // Fetch yesterday's meal for copy feature
  const fetchYesterdayMeal = useCallback(async () => {
    if (!selectedDate || !onCopyFromYesterday) return;
    setIsLoadingYesterday(true);
    try {
      const dateStr = formatDateForAPI(selectedDate);
      const mealType = prismaMealType;
      const response = await fetch(`/api/food-log/yesterday-meal?meal=${mealType}&date=${dateStr}`);
      if (response.ok) {
        const data: YesterdayMealResponse = await response.json();
        setYesterdayMeal(data);
      }
    } catch (error) {
      console.error('Failed to fetch yesterday meal:', error);
    } finally {
      setIsLoadingYesterday(false);
    }
  }, [selectedDate, onCopyFromYesterday, prismaMealType]);

  // Handle copy from yesterday
  const handleCopyFromYesterday = async () => {
    if (!selectedDate || !yesterdayMeal?.hasEntries) return;

    setIsCopying(true);
    try {
      const response = await fetch('/api/food-log/copy-meal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceDate: yesterdayMeal.date,
          targetDate: formatDateForAPI(selectedDate),
          meal: prismaMealType,
        }),
      });

      if (response.ok) {
        setJustCopied(true);
        onCopyFromYesterday?.();
        // Reset copied state after 2 seconds
        setTimeout(() => setJustCopied(false), 2000);
      }
    } catch (error) {
      console.error('Failed to copy meal:', error);
    } finally {
      setIsCopying(false);
    }
  };

  // Fetch recipes when search opens
  useEffect(() => {
    if (isSearchOpen && onRecipeAdd) {
      fetchRecipes();
    }
  }, [isSearchOpen, onRecipeAdd, fetchRecipes]);

  // Fetch yesterday's meal when items are empty (for copy feature)
  useEffect(() => {
    if (items.length === 0 && selectedDate && onCopyFromYesterday) {
      fetchYesterdayMeal();
    }
  }, [items.length, selectedDate, onCopyFromYesterday, fetchYesterdayMeal]);

  // Handle add button click
  const handleAddClick = () => {
    if (enableInlineSearch && onFoodAdd) {
      setIsSearchOpen(true);
    } else {
      onAdd();
    }
  };

  // Scroll search panel into view after React renders it
  useEffect(() => {
    if (isSearchOpen && searchPanelRef.current) {
      searchPanelRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [isSearchOpen]);

  // Handle recipe add
  const handleRecipeAdd = (recipe: RecipeWithIngredients, multiplier: number) => {
    onRecipeAdd?.(recipe, multiplier);
    setIsSearchOpen(false);
  };

  // Handle food selection from search
  const handleFoodSelect = (food: UnifiedFoodResult) => {
    setSelectedFood(food);
  };

  // Handle serving size confirmation
  const handleServingConfirm = (macros: CalculatedMacros) => {
    if (!selectedFood || !onFoodAdd) return;

    onFoodAdd({
      name: selectedFood.name,
      calories: macros.calories,
      protein: macros.protein,
      carbs: macros.carbs,
      fat: macros.fat,
      servingSize: macros.grams,
      servingUnit: 'g',
      fdcId: selectedFood.id,
      brand: selectedFood.brand,
      meal: prismaMealType,
      source: selectedFood.source,
    });

    // Reset state
    setSelectedFood(null);
    setIsSearchOpen(false);
    setSearchKey(prev => prev + 1);
  };

  // Handle cancel/close
  const handleCancel = () => {
    setSelectedFood(null);
    setIsSearchOpen(false);
  };

  // Handle back to search from serving selector
  const handleBackToSearch = () => {
    setSelectedFood(null);
  };

  // Check if viewing a past date (disable copy button for past dates)
  const isViewingPastDate = selectedDate ? (() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const viewDate = new Date(selectedDate);
    viewDate.setHours(0, 0, 0, 0);
    return viewDate < today;
  })() : false;

  return (
    <div data-testid={`meal-section-${meal.toLowerCase()}`}>
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <div className="p-1.5 bg-[#F1F5F9] rounded-lg text-[#64748B]">
            {getMealIcon(meal)}
          </div>
          <span className="font-medium text-[#0F172A]">{displayName}</span>
          {items.length > 0 && (
            <span className="text-xs text-[#94A3B8]">
              {Math.round(totals.calories)} cal · {Math.round(totals.protein)}g P
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {/* Copy from button - opens modal to copy from previous days */}
          {onOpenCopyMealModal && (
            <button
              type="button"
              onClick={() => onOpenCopyMealModal(prismaMealType)}
              disabled={isViewingPastDate}
              className={`p-1.5 rounded-lg transition-colors ${
                isViewingPastDate
                  ? 'text-[#CBD5E1] cursor-not-allowed'
                  : 'text-[#94A3B8] hover:text-[#64748B] hover:bg-[#F1F5F9]'
              }`}
              title={isViewingPastDate ? 'Cannot copy to past dates' : `Copy ${displayName.toLowerCase()} from...`}
            >
              <Copy className="w-4 h-4" />
            </button>
          )}
          {/* Save as Recipe button - only show when items >= 2 */}
          {items.length >= 2 && onSaveAsRecipe && (
            <button
              type="button"
              onClick={() => setShowSaveRecipeModal(true)}
              className="text-xs text-[#64748B] hover:text-[#0F172A] font-medium flex items-center gap-1"
            >
              <BookOpen className="w-3 h-3" />
              Save as Recipe
            </button>
          )}
          <button
            type="button"
            onClick={handleAddClick}
            data-testid={`add-food-${meal.toLowerCase()}`}
            className="text-xs text-[#FF6B6B] hover:text-[#EF5350] font-medium flex items-center gap-1"
          >
            <Plus className="w-3 h-3" />
            Add
          </button>
        </div>
      </div>

      {/* Staple carousel — when staples exist and not dismissed */}
      {!isDismissed && staples && staples.length > 0 && dailyTargets && onLogStaple && onDismissStaples && onDeleteStaple && (
        <StapleCarousel
          staples={staples}
          dailyTargets={dailyTargets}
          onLog={onLogStaple}
          onDismiss={onDismissStaples}
          onDelete={onDeleteStaple}
          onManage={onManageStaples}
        />
      )}

      {/* Food items list — split into pinned/unpinned when viewing today */}
      {items.length > 0 && (() => {
        const isPinned = (item: FoodLogItemData) => !!item.stapleId || pinnedNames.has(item.name.toLowerCase());
        const pinnedItems = isToday ? items.filter(isPinned) : [];
        const unpinnedItems = isToday ? items.filter(item => !isPinned(item)) : items;

        return (
          <>
            {/* Pinned staples section */}
            {pinnedItems.length > 0 && (
              <div className="mb-2">
                <div className="flex items-center gap-1.5 px-1 mb-1">
                  <Pin className="w-3 h-3 text-[#FF6B6B]" />
                  <span className="text-[11px] font-semibold text-[#FF6B6B] uppercase tracking-wide">
                    Pinned Staples
                  </span>
                </div>
                <div className="space-y-1">
                  {pinnedItems.map((item) => (
                    <div key={item.id} className="bg-[#FFF5F5] rounded-xl">
                      <FoodLogItem
                        item={item}
                        onEdit={onEditItem}
                        onDelete={onDeleteItem}
                        onUnpinStaple={onUnpinStaple}
                        isPinned={true}
                        showActions={showItemActions}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Regular items */}
            {unpinnedItems.length > 0 && (
              <div className="mb-2">
                {pinnedItems.length > 0 && (
                  <div className="flex items-center gap-1.5 px-1 mb-1">
                    <span className="text-[11px] font-semibold text-[#94A3B8] uppercase tracking-wide">
                      Today&apos;s Log
                    </span>
                  </div>
                )}
                <div className="space-y-1">
                  {unpinnedItems.map((item) => (
                    <FoodLogItem
                      key={item.id}
                      item={item}
                      onEdit={onEditItem}
                      onDelete={onDeleteItem}
                      onPinAsStaple={isToday ? onPinAsStaple : undefined}
                      isPinned={false}
                      showActions={showItemActions}
                    />
                  ))}
                </div>
              </div>
            )}
          </>
        );
      })()}

      {/* Inline search panel */}
      {isSearchOpen && enableInlineSearch ? (
        <div ref={searchPanelRef} className="border border-[#E2E8F0] rounded-xl">
          {/* Search header */}
          <div className="p-3 bg-[#F8FAFC] border-b border-[#E2E8F0]">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-[#64748B] font-medium">
                Adding to {displayName}
              </span>
              <button
                type="button"
                onClick={handleCancel}
                className="text-[#94A3B8] hover:text-[#64748B] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {/* Keep search mounted (hidden) so results survive cancel from detail view */}
            <div
              className={selectedFood ? 'hidden' : ''}
              aria-hidden={!!selectedFood || undefined}
              inert={selectedFood ? true : undefined}
            >
              <FoodSearchAutocomplete
                key={searchKey}
                onSelect={handleFoodSelect}
                placeholder={`Search foods for ${displayName.toLowerCase()}...`}
                userId={userId}
                autoFocus
              />
            </div>
            {selectedFood && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleBackToSearch}
                  className="text-sm text-[#FF6B6B] hover:text-[#EF5350]"
                >
                  ← Back
                </button>
                <span className="text-sm font-medium text-[#0F172A] truncate">
                  {selectedFood.name}
                </span>
              </div>
            )}
          </div>

          {/* Content */}
          <div className="p-3">
            {selectedFood ? (
              <ServingSizeSelector
                key={selectedFood.id}
                food={selectedFood}
                onConfirm={handleServingConfirm}
                onCancel={handleBackToSearch}
              />
            ) : (
              <div className="space-y-3">
                {/* MY RECIPES section */}
                {onRecipeAdd && (
                  <div>
                    <div className="flex items-center justify-between px-2 py-1">
                      <span className="text-xs font-semibold text-[#64748B] uppercase">
                        My Recipes
                      </span>
                      {onCreateRecipe && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsSearchOpen(false);
                            onCreateRecipe();
                          }}
                          className="text-xs text-[#FF6B6B] hover:text-[#EF5350] font-medium"
                        >
                          + New
                        </button>
                      )}
                    </div>
                    {recipesLoading ? (
                      <div className="flex items-center justify-center py-3">
                        <Loader2 className="w-4 h-4 text-[#94A3B8] animate-spin" />
                      </div>
                    ) : recipes.length === 0 ? (
                      <p className="text-xs text-[#94A3B8] px-2 py-2">
                        No recipes yet
                      </p>
                    ) : (
                      <div className="space-y-1">
                        {recipes.map((recipe) => (
                          <div
                            key={recipe.id}
                            className="hover:bg-[#FF6B6B]/5 rounded-lg p-2 cursor-pointer border-2 border-transparent hover:border-[#FF6B6B]/20 transition-colors"
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-lg flex-shrink-0">
                                  {recipe.emoji || '🍽️'}
                                </span>
                                <div className="min-w-0">
                                  <div className="text-sm font-medium text-[#0F172A] truncate">
                                    {recipe.name}
                                  </div>
                                  <div className="text-xs text-[#94A3B8]">
                                    {Math.round(recipe.calories)} cal · {Math.round(recipe.protein)}g P
                                    {Array.isArray(recipe.ingredients) && recipe.ingredients.length > 0 && (
                                      <span> · {recipe.ingredients.length} items</span>
                                    )}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-1 flex-shrink-0">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleRecipeAdd(recipe, 0.5);
                                  }}
                                  className="text-xs bg-[#F1F5F9] text-[#64748B] px-2 py-1 rounded hover:bg-[#E2E8F0] transition-colors"
                                  title="Add half serving"
                                >
                                  ½
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleRecipeAdd(recipe, 1);
                                  }}
                                  className="text-xs bg-[#FF6B6B] text-white px-2 py-1 rounded hover:bg-[#EF5350] transition-colors"
                                >
                                  Add
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Prompt to search */}
                <div className="text-center py-2 border-t border-[#E2E8F0]">
                  <Search className="w-6 h-6 text-[#E2E8F0] mx-auto mb-1" />
                  <p className="text-xs text-[#94A3B8]">
                    Search above to find more foods
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Cancel button */}
          <div className="p-2 border-t border-[#E2E8F0] bg-[#F8FAFC]">
            <button
              type="button"
              onClick={handleCancel}
              className="text-xs text-[#94A3B8] hover:text-[#64748B] w-full text-center py-1"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : items.length === 0 ? (
        /* Empty state - only show when search panel is closed */
        <div className="border-2 border-dashed border-[#E2E8F0] rounded-xl p-4">
          {/* Primary add button */}
          <div className="text-center mb-3">
            <button
              type="button"
              onClick={handleAddClick}
              className="text-sm text-[#FF6B6B] hover:text-[#EF5350] transition-colors"
            >
              + Add {displayName.toLowerCase()}
            </button>
          </div>

          {/* Copy from yesterday option */}
          {selectedDate && onCopyFromYesterday && (
            <>
              {isLoadingYesterday ? (
                <div className="flex items-center justify-center py-2">
                  <Loader2 className="w-4 h-4 text-[#94A3B8] animate-spin" />
                </div>
              ) : yesterdayMeal?.hasEntries ? (
                <>
                  {/* "or" divider */}
                  <div className="flex items-center gap-2 text-[#94A3B8] text-sm">
                    <div className="flex-1 h-px bg-[#E2E8F0]" />
                    <span>or</span>
                    <div className="flex-1 h-px bg-[#E2E8F0]" />
                  </div>

                  {/* Copy button */}
                  <button
                    type="button"
                    onClick={handleCopyFromYesterday}
                    disabled={isCopying}
                    className="w-full mt-3 flex items-center justify-center gap-2 text-sm text-[#64748B] hover:text-[#0F172A] py-2 hover:bg-[#F1F5F9] rounded-lg transition-colors disabled:opacity-50"
                  >
                    {isCopying ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : justCopied ? (
                      <Check className="w-4 h-4 text-green-600" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                    {justCopied ? (
                      <span className="text-green-600">Copied from yesterday</span>
                    ) : (
                      <>
                        Copy from yesterday
                        <span className="text-[#94A3B8]">({yesterdayMeal.totalCalories} cal)</span>
                      </>
                    )}
                  </button>
                </>
              ) : null}
            </>
          )}
        </div>
      ) : null}

      {/* Save as Recipe Modal */}
      <SaveMealAsRecipeModal
        isOpen={showSaveRecipeModal}
        onClose={() => setShowSaveRecipeModal(false)}
        items={items}
        mealName={displayName}
        onSave={(recipe) => {
          onSaveAsRecipe?.(recipe);
          setShowSaveRecipeModal(false);
        }}
      />
    </div>
  );
}
