'use client';

import React, { useState } from 'react';
import { Sparkles, Loader2, Link2 } from 'lucide-react';
import { toast } from 'sonner';
import type { ParseRecipeResponse } from '@/types/recipe';

const MAX_LENGTH = 2000;
const URL_RE = /^https?:\/\/.+/i;

interface RecipeTextInputProps {
  onParsed: (response: ParseRecipeResponse) => void;
}

type Mode = 'text' | 'url';

export function RecipeTextInput({ onParsed }: RecipeTextInputProps) {
  const [text, setText] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [mode, setMode] = useState<Mode>('text');

  const trimmed = text.trim();
  const isUrl = URL_RE.test(trimmed);
  const canParse = trimmed.length >= 3 && !isParsing;

  // Call the appropriate API endpoint based on whether input is a URL or free text
  const handleParse = async () => {
    if (!canParse) return;

    setIsParsing(true);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30_000);

    try {
      const endpoint = isUrl ? '/api/recipes/parse-url' : '/api/recipes/parse-text';
      const body = isUrl ? { url: trimmed } : { text: trimmed };

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (!response.ok) {
        let errorMessage = 'Failed to parse recipe';
        try {
          const data = await response.json();
          errorMessage = data.error || errorMessage;
        } catch {
          errorMessage = `Server error (${response.status}). Please try again.`;
        }
        throw new Error(errorMessage);
      }

      const data: ParseRecipeResponse = await response.json();

      if (data.ingredients.length === 0) {
        toast.error("No ingredients detected. Try copying the ingredients directly.");
        return;
      }

      setText('');
      setMode('text');
      onParsed(data);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        toast.error('Request timed out. Try again or paste the ingredients directly.');
      } else {
        toast.error(
          error instanceof Error ? error.message : 'Failed to parse recipe. Try again.'
        );
      }
    } finally {
      clearTimeout(timeout);
      setIsParsing(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && canParse) {
      e.preventDefault();
      handleParse();
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value.slice(0, MAX_LENGTH);
    setText(val);
    setMode(URL_RE.test(val.trim()) ? 'url' : 'text');
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const pasted = e.clipboardData.getData('text').trim();
    if (URL_RE.test(pasted)) {
      // Let the default paste happen, then switch mode on next tick
      setTimeout(() => setMode('url'), 0);
    }
  };

  const isUrlMode = mode === 'url' && isUrl;

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 space-y-3">
      <div className="flex items-center gap-2 text-sm font-medium text-[#0F172A]">
        {isUrlMode ? (
          <Link2 className="w-4 h-4 text-[#FF6B6B]" />
        ) : (
          <Sparkles className="w-4 h-4 text-[#FF6B6B]" />
        )}
        {isUrlMode ? 'Import Recipe from URL' : 'Describe a Recipe'}
      </div>

      {isUrlMode && (
        <div className="flex items-center gap-2 px-3 py-2 bg-[#F0F9FF] border border-[#BAE6FD] rounded-lg text-sm text-[#0369A1]">
          <Link2 className="w-3.5 h-3.5 shrink-0" />
          <span>Recipe URL detected — we&apos;ll fetch and parse the ingredients for you.</span>
        </div>
      )}

      <textarea
        value={text}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        placeholder={
          isUrlMode
            ? 'https://example.com/recipes/...'
            : 'e.g., 2 eggs scrambled with 1oz cheddar, 2 strips bacon, toast with butter\n\nOr paste a recipe URL to import automatically.'
        }
        rows={3}
        disabled={isParsing}
        className="w-full px-3 py-2 border border-[#E2E8F0] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FF6B6B]/20 focus:border-[#FF6B6B] text-[#0F172A] placeholder:text-[#94A3B8] resize-none disabled:opacity-50 text-sm"
      />

      <div className="flex items-center justify-between">
        <span className="text-xs text-[#94A3B8]">
          {trimmed.length > 0 && !isUrlMode && (
            <>
              {trimmed.length}/{MAX_LENGTH}
              {' \u00b7 '}
            </>
          )}
          {'\u2318'}+Enter to {isUrlMode ? 'fetch' : 'parse'}
        </span>
        <button
          onClick={handleParse}
          disabled={!canParse}
          className="inline-flex items-center gap-2 px-4 py-2 bg-[#FF6B6B] text-white text-sm font-medium rounded-lg hover:bg-[#EF5350] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isParsing ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              {isUrlMode ? 'Fetching...' : 'Parsing...'}
            </>
          ) : isUrlMode ? (
            <>
              <Link2 className="w-4 h-4" />
              Fetch Recipe
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              Parse Recipe
            </>
          )}
        </button>
      </div>
    </div>
  );
}
