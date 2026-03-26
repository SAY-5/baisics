'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { UnifiedFoodResult, FoodSearchSource } from '@/lib/food-search/types';
import { getRecentFoods, addRecentFood } from '@/lib/foods/recentFoods';
import { AIEstimateModal } from './AIEstimateModal';
import { COLORS } from '@/lib/design/colors';
import { Star, ShieldCheck, Search, Lightbulb, PlusCircle } from 'lucide-react';
import { CreateFoodModal } from './CreateFoodModal';

/** Log selection to analytics endpoint */
async function logSearchSelection(
  searchId: string,
  food: UnifiedFoodResult,
  searchDurationMs: number
): Promise<void> {
  try {
    await fetch('/api/foods/search/log-selection', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        searchId,
        selectedFdcId: food.id,
        selectedName: food.name,
        source: food.source,
        searchDurationMs,
      }),
    });
  } catch (error) {
    // Non-critical, don't block user
    console.error('Failed to log search selection:', error);
  }
}

/** Log abandon to analytics endpoint */
async function logSearchAbandon(
  searchId: string,
  searchDurationMs: number
): Promise<void> {
  try {
    await fetch('/api/foods/search/log-abandon', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        searchId,
        searchDurationMs,
      }),
    });
  } catch (error) {
    // Non-critical, don't block user
    console.error('Failed to log search abandon:', error);
  }
}

/** Source badge configuration */
const SOURCE_BADGES: Record<FoodSearchSource, { label: string; color: string; bgColor: string }> = {
  QUICK_FOOD: { label: 'Your Foods', color: '#059669', bgColor: '#D1FAE5' },
  RECIPE: { label: 'Recipe', color: '#D97706', bgColor: '#FEF3C7' },
  STAPLE: { label: 'Staple', color: '#059669', bgColor: '#D1FAE5' },
  USDA: { label: 'USDA', color: '#1D4ED8', bgColor: '#DBEAFE' },
  OPEN_FOOD_FACTS: { label: 'Community', color: '#7C3AED', bgColor: '#EDE9FE' },
  AI_ESTIMATED: { label: '≈ Estimate', color: '#DC2626', bgColor: '#FEE2E2' },
  VERIFIED: { label: 'Verified', color: '#15803D', bgColor: '#DCFCE7' },
  COMMUNITY: { label: 'Community', color: '#0891B2', bgColor: '#CFFAFE' },
};

export interface FoodSearchAutocompleteProps {
  onSelect: (food: UnifiedFoodResult) => void;
  placeholder?: string;
  className?: string;
  /** User ID for scoping recent foods. Falls back to 'anonymous' if not provided */
  userId?: string;
  /** Auto-focus the search input on mount */
  autoFocus?: boolean;
}

export function FoodSearchAutocomplete({
  onSelect,
  placeholder = 'Search foods...',
  className = '',
  userId = 'anonymous',
  autoFocus = false,
}: FoodSearchAutocompleteProps) {
  const [query, setQuery] = useState('');
  const [foods, setFoods] = useState<UnifiedFoodResult[]>([]);
  const [recentFoods, setRecentFoods] = useState<UnifiedFoodResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [error, setError] = useState<string | null>(null);
  const [showingRecent, setShowingRecent] = useState(false);
  const [showAIModal, setShowAIModal] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [searchComplete, setSearchComplete] = useState(false);

  // Search analytics tracking
  const [searchId, setSearchId] = useState<string | null>(null);
  const [searchStartTime, setSearchStartTime] = useState<number | null>(null);
  const abandonTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  // Guard to skip spurious re-fetch when search effect re-triggers after selection
  const skipNextSearchRef = useRef(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Auto-focus on mount when requested
  useEffect(() => {
    if (autoFocus && inputRef.current) {
      // Small delay so the DOM is settled (especially after scroll-into-view)
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [autoFocus]);

  // Load recent foods on mount and when userId changes
  useEffect(() => {
    setRecentFoods(getRecentFoods(userId));
  }, [userId]);

  // Cleanup abandon timeout on component unmount
  useEffect(() => {
    return () => {
      if (abandonTimeoutRef.current) {
        clearTimeout(abandonTimeoutRef.current);
      }
    };
  }, []);

  // Debounced search
  useEffect(() => {
    // Skip spurious re-trigger after food selection (searchStartTime change)
    if (skipNextSearchRef.current) {
      skipNextSearchRef.current = false;
      return;
    }

    if (query.length < 2) {
      setFoods([]);
      setShowingRecent(false);
      setSearchComplete(false);
      // Reset search tracking when query is cleared
      setSearchId(null);
      setSearchStartTime(null);
      // Don't close dropdown here - let onFocus handle showing recents
      return;
    }

    // Track search start time from first keystroke that triggers search
    if (searchStartTime === null) {
      setSearchStartTime(Date.now());
    }

    setShowingRecent(false);
    setSearchComplete(false);
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/foods/search?q=${encodeURIComponent(query)}&limit=10`);
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
          throw new Error(
            res.status >= 500
              ? `Search service error (${res.status}). Try again or create a custom food.`
              : `Unexpected response (${res.status}). Please refresh and try again.`
          );
        }
        if (!res.ok) {
          const data = await res.json();
          throw new Error(data.error || 'Search failed');
        }
        const data = await res.json();
        setFoods(data.foods || []);
        setIsOpen(true);
        setHighlightedIndex(-1);
        setSearchComplete(true);
        // Capture searchId for analytics tracking
        if (data.searchId) {
          setSearchId(data.searchId);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Search failed');
        setFoods([]);
        setSearchComplete(true);
        setIsOpen(true);
      } finally {
        setLoading(false);
      }
    }, 300); // 300ms debounce

    return () => clearTimeout(timer);
  }, [query, searchStartTime]);

  // Close dropdown when clicking outside
  // Using 'pointerdown' to avoid closing when switching browser tabs (click fires on tab switch)
  useEffect(() => {
    const handleClickOutside = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('pointerdown', handleClickOutside);
    return () => document.removeEventListener('pointerdown', handleClickOutside);
  }, []);

  // Log abandon when search is closed without selection (debounced)
  useEffect(() => {
    // Only log abandon when dropdown closes and we have a valid search session
    if (!isOpen && searchId && searchStartTime && !showingRecent) {
      // Clear any existing timeout
      if (abandonTimeoutRef.current) {
        clearTimeout(abandonTimeoutRef.current);
      }

      // Debounce the abandon log - wait 1 second to see if user is just refining
      abandonTimeoutRef.current = setTimeout(() => {
        const duration = Date.now() - searchStartTime;
        logSearchAbandon(searchId, duration);
        // Reset search tracking after logging abandon
        setSearchId(null);
        setSearchStartTime(null);
      }, 1000);
    }

    // Cleanup timeout on unmount or when deps change
    return () => {
      if (abandonTimeoutRef.current) {
        clearTimeout(abandonTimeoutRef.current);
      }
    };
  }, [isOpen, searchId, searchStartTime, showingRecent]);

  // Handle food selection
  const handleSelect = useCallback(
    (food: UnifiedFoodResult) => {
      // Cancel any pending abandon timeout
      if (abandonTimeoutRef.current) {
        clearTimeout(abandonTimeoutRef.current);
        abandonTimeoutRef.current = null;
      }

      // Log selection to analytics (non-blocking)
      if (searchId && searchStartTime) {
        const duration = Date.now() - searchStartTime;
        logSearchSelection(searchId, food, duration);
      }

      // Add to recent foods cache
      addRecentFood(userId, food);
      // Update local recent foods state
      setRecentFoods(getRecentFoods(userId));

      onSelect(food);
      // Don't clear query/foods — preserve them so user can return via cancel
      setIsOpen(false);
      setHighlightedIndex(-1);
      setShowingRecent(false);
      setSearchComplete(false);
      // Reset search tracking — use ref guard to prevent spurious re-fetch
      skipNextSearchRef.current = true;
      setSearchId(null);
      setSearchStartTime(null);
    },
    [onSelect, userId, searchId, searchStartTime]
  );

  // Handle AI estimated food selection
  const handleAIFoodSelect = useCallback(
    (food: UnifiedFoodResult) => {
      // Close the modal first
      setShowAIModal(false);
      // Then handle like a normal selection
      handleSelect(food);
    },
    [handleSelect]
  );

  // Keyboard navigation
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (!isOpen) return;

      const list = showingRecent ? recentFoods : foods;

      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          setHighlightedIndex((prev) =>
            prev < list.length - 1 ? prev + 1 : prev
          );
          break;
        case 'ArrowUp':
          e.preventDefault();
          setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : prev));
          break;
        case 'Enter':
          e.preventDefault();
          if (highlightedIndex >= 0 && highlightedIndex < list.length) {
            handleSelect(list[highlightedIndex]);
          }
          break;
        case 'Escape':
          e.preventDefault();
          setIsOpen(false);
          setShowingRecent(false);
          inputRef.current?.blur();
          break;
      }
    },
    [isOpen, foods, recentFoods, showingRecent, highlightedIndex, handleSelect]
  );

  // Scroll highlighted item into view
  useEffect(() => {
    if (highlightedIndex >= 0 && listRef.current) {
      // Offset by 1 when showing recent foods due to header element
      const offset = showingRecent && recentFoods.length > 0 ? 1 : 0;
      const item = listRef.current.children[highlightedIndex + offset] as HTMLElement;
      if (item) {
        item.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [highlightedIndex, showingRecent, recentFoods.length]);

  const formatMacros = (food: UnifiedFoodResult): string => {
    const servingGrams = food.verifiedServingGrams
      ?? (food.servingDbUnitAmount && food.servingDbUnit === 'g' ? food.servingDbUnitAmount : null);

    const scale = servingGrams && servingGrams > 0 && servingGrams !== 100 ? servingGrams / 100 : 1;
    const label = scale === 1
      ? '100g'
      : (food.verifiedServingUnit ?? food.servingLabel ?? `${servingGrams}g`);
    const r = (v: number | undefined | null) => { const n = Number(v); return isNaN(n) ? 0 : Math.round(n * scale); };

    return `per ${label}: ${r(food.calories)} cal | ${r(food.protein)}g P | ${r(food.carbs)}g C | ${r(food.fat)}g F`;
  };

  // Render source badge with optional star icon for user's foods
  const renderSourceBadge = (source: FoodSearchSource) => {
    const badge = SOURCE_BADGES[source];
    const isUserFood = source === 'QUICK_FOOD' || source === 'RECIPE' || source === 'STAPLE';
    const isVerified = source === 'VERIFIED';

    return (
      <span
        className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium"
        style={{ backgroundColor: badge.bgColor, color: badge.color }}
      >
        {isUserFood && (
          <Star className="w-3 h-3" fill="currentColor" aria-hidden="true" />
        )}
        {isVerified && (
          <ShieldCheck className="w-3 h-3" fill="currentColor" aria-hidden="true" />
        )}
        {badge.label}
      </span>
    );
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {/* Input with search icon */}
      <div className="relative">
        <input
          ref={inputRef}
          id="food-search"
          type="text"
          role="combobox"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => {
            if (query.length >= 2 && foods.length > 0) {
              setIsOpen(true);
            } else if (query.length < 2 && recentFoods.length > 0) {
              // Show recent foods when input is empty/short
              setShowingRecent(true);
              setIsOpen(true);
              setHighlightedIndex(-1);
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          autoComplete="off"
          className="w-full px-4 py-3 pl-10 rounded-xl border-2 text-sm transition-colors outline-none"
          style={{
            borderColor: isOpen ? COLORS.coral : COLORS.gray100,
            backgroundColor: COLORS.white,
            color: COLORS.navy,
          }}
          aria-label="Search foods"
          aria-expanded={isOpen}
          aria-autocomplete="list"
          aria-controls="food-search-results"
          aria-haspopup="listbox"
        />
        {/* Search icon */}
        <Search
          className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5"
          style={{ color: COLORS.gray400 }}
        />
      </div>

      {/* Dropdown */}
      {isOpen && (
        <div
          className="absolute z-50 w-full mt-2 max-h-72 rounded-xl border shadow-lg"
          style={{
            backgroundColor: COLORS.white,
            borderColor: COLORS.gray100,
          }}
        >
        <ul
          ref={listRef}
          id="food-search-results"
          role="listbox"
          className="max-h-72 overflow-y-auto"
        >
          {/* Recent foods header */}
          {showingRecent && recentFoods.length > 0 && (
            <li
              className="px-4 py-2 text-xs font-semibold uppercase tracking-wide border-b"
              style={{
                backgroundColor: COLORS.gray50,
                color: COLORS.gray600,
                borderColor: COLORS.gray100,
              }}
            >
              Recent
            </li>
          )}
          {error ? (
            <li className="px-4 py-3 text-sm" style={{ color: COLORS.coral }}>
              <div>{error}</div>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  // Re-trigger search by updating query with same value
                  // This works because the useEffect depends on query
                  const currentQuery = query;
                  setQuery('');
                  // Use setTimeout to ensure state update completes before re-setting
                  setTimeout(() => setQuery(currentQuery), 0);
                }}
                className="mt-2 text-xs underline hover:no-underline focus:outline-none focus:ring-2 focus:ring-offset-1 rounded"
                style={{ color: COLORS.coral }}
              >
                Try again
              </button>
            </li>
          ) : showingRecent ? (
            recentFoods.length === 0 ? (
              <li className="px-4 py-3 text-sm" style={{ color: COLORS.gray400 }}>
                No recent foods
              </li>
            ) : (
              recentFoods.map((food, index) => (
                <li
                  key={food.id}
                  role="option"
                  aria-selected={highlightedIndex === index}
                  className="px-4 py-3 cursor-pointer transition-colors border-b last:border-b-0"
                  style={{
                    backgroundColor:
                      highlightedIndex === index ? COLORS.coralLight : COLORS.white,
                    borderColor: COLORS.gray100,
                  }}
                  onClick={() => handleSelect(food)}
                  onMouseEnter={() => setHighlightedIndex(index)}
                >
                  <div className="flex flex-col gap-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className="font-medium text-sm"
                        style={{ color: COLORS.navy }}
                      >
                        {food.name}
                      </span>
                      {food.brand && (
                        <span
                          className="text-xs px-2 py-0.5 rounded-full"
                          style={{
                            backgroundColor: COLORS.gray100,
                            color: COLORS.gray600,
                          }}
                        >
                          {food.brand}
                        </span>
                      )}
                      {food.source && renderSourceBadge(food.source)}
                    </div>
                    <span className="text-xs" style={{ color: COLORS.gray400 }}>
                      {formatMacros(food)}
                    </span>
                  </div>
                </li>
              ))
            )
          ) : foods.length === 0 ? (
            loading ? (
              <li className="px-4 py-6 text-sm text-center" style={{ color: COLORS.gray400 }}>
                <div
                  className="inline-block w-4 h-4 border-2 rounded-full animate-spin mb-2"
                  style={{ borderColor: COLORS.gray100, borderTopColor: COLORS.coral }}
                />
                <div>Searching food databases...</div>
              </li>
            ) : searchComplete ? (
              <li className="px-4 py-3 text-sm" style={{ color: COLORS.gray400 }}>
                No foods found for &quot;{query}&quot;
              </li>
            ) : null
          ) : (
            foods.map((food, index) => (
              <li
                key={food.id}
                role="option"
                aria-selected={highlightedIndex === index}
                className="px-4 py-3 cursor-pointer transition-colors border-b last:border-b-0"
                style={{
                  backgroundColor:
                    highlightedIndex === index ? COLORS.coralLight : COLORS.white,
                  borderColor: COLORS.gray100,
                }}
                onClick={() => handleSelect(food)}
                onMouseEnter={() => setHighlightedIndex(index)}
              >
                <div className="flex flex-col gap-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className="font-medium text-sm"
                      style={{ color: COLORS.navy }}
                    >
                      {food.name}
                    </span>
                    {food.brand && (
                      <span
                        className="text-xs px-2 py-0.5 rounded-full"
                        style={{
                          backgroundColor: COLORS.gray100,
                          color: COLORS.gray600,
                        }}
                      >
                        {food.brand}
                      </span>
                    )}
                    {food.source && renderSourceBadge(food.source)}
                  </div>
                  <span className="text-xs" style={{ color: COLORS.gray400 }}>
                    {formatMacros(food)}
                  </span>
                </div>
              </li>
            ))
          )}

          {/* AI Estimate button - shows after search completes or when <3 results */}
          {!showingRecent && searchComplete && (foods.length < 3 || foods.length === 0) && (
            <li
              className="px-4 py-3 border-t cursor-pointer transition-colors hover:bg-gray-50"
              style={{ borderColor: COLORS.gray100, backgroundColor: COLORS.gray50 }}
              onClick={() => {
                setShowAIModal(true);
                setIsOpen(false);
              }}
            >
              <div className="flex items-center gap-2 text-sm" style={{ color: COLORS.coral }}>
                <Lightbulb className="w-5 h-5" />
                <span className="font-medium">Can&apos;t find it? Estimate with AI</span>
              </div>
              <p className="text-xs mt-1" style={{ color: COLORS.gray400 }}>
                Describe your food naturally and get macro estimates
              </p>
            </li>
          )}

          {/* Create custom food — show on error OR empty results */}
          {!showingRecent && (error || (searchComplete && foods.length === 0)) && (
            <li
              className="px-4 py-3 border-t cursor-pointer transition-colors hover:bg-gray-50"
              style={{ borderColor: COLORS.gray100, backgroundColor: COLORS.gray50 }}
              onClick={() => {
                setShowCreateModal(true);
                setIsOpen(false);
              }}
            >
              <div className="flex items-center gap-2 text-sm" style={{ color: SOURCE_BADGES.COMMUNITY.color }}>
                <PlusCircle className="w-5 h-5" />
                <span className="font-medium">Create custom food</span>
              </div>
              <p className="text-xs mt-1" style={{ color: COLORS.gray400 }}>
                Add a new food with name and macros for everyone to use
              </p>
            </li>
          )}
        </ul>

        {/* Loading overlay — shown when refining search with existing results */}
        {loading && foods.length > 0 && (
          <div
            className="absolute inset-0 rounded-xl flex items-center justify-center cursor-wait"
            style={{ backgroundColor: 'rgba(255, 255, 255, 0.7)' }}
          >
            <div
              className="w-6 h-6 border-2 rounded-full animate-spin"
              style={{ borderColor: COLORS.gray100, borderTopColor: COLORS.coral }}
            />
          </div>
        )}
        </div>
      )}

      {/* AI Estimate Modal */}
      <AIEstimateModal
        isOpen={showAIModal}
        onClose={() => setShowAIModal(false)}
        onAddFood={handleAIFoodSelect}
        initialDescription={query}
      />

      {/* Create Custom Food Modal */}
      <CreateFoodModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onAddFood={handleAIFoodSelect}
        initialName={query}
      />
    </div>
  );
}

export default FoodSearchAutocomplete;
