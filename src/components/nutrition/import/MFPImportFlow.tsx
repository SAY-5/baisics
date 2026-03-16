'use client';

import { useState, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useDropzone } from 'react-dropzone';
import { toast } from 'sonner';
import {
  Upload,
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Clock,
  Trash2,
  ChevronDown,
  ChevronUp,
  Pencil,
  X,
  Check,
  Sparkles,
} from 'lucide-react';
import type { MFPParseResult, MFPParsedItem } from '@/app/api/nutrition/import/parse/route';

// ---------- Types ----------

type Phase = 'upload' | 'review' | 'confirming' | 'success';

type ImageStatus = 'queued' | 'parsing' | 'done' | 'error';

type ScreenshotState = {
  id: string;
  file: File;
  previewUrl: string;
  status: ImageStatus;
  result: MFPParseResult | null;
  errorMessage: string | null;
};

type ReviewEntry = MFPParsedItem & {
  id: string;
  date: string;
  included: boolean;
};

type ConfirmResult = {
  entriesCreated: number;
  daysImported: number;
  quickFoodsCreated: number;
};

type DuplicateInfo = Record<string, number>; // date → existing entry count

// ---------- Helpers ----------

function compressImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX = 1200;
        let { width, height } = img;
        if (width > height && width > MAX) {
          height *= MAX / width;
          width = MAX;
        } else if (height > MAX) {
          width *= MAX / height;
          height = MAX;
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Failed to create canvas context. Try refreshing the page.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.7));
      };
      img.onerror = () => reject(new Error('Failed to load image'));
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
  });
}

let entryIdCounter = 0;
function nextId() {
  return `entry-${++entryIdCounter}`;
}

function groupByDate(entries: ReviewEntry[]): Map<string, ReviewEntry[]> {
  const map = new Map<string, ReviewEntry[]>();
  for (const e of entries) {
    const arr = map.get(e.date) || [];
    arr.push(e);
    map.set(e.date, arr);
  }
  // Sort dates descending
  return new Map([...map.entries()].sort((a, b) => b[0].localeCompare(a[0])));
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr + 'T12:00:00');
  return d.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

// ---------- Component ----------

export function MFPImportFlow() {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>('upload');
  const [screenshots, setScreenshots] = useState<ScreenshotState[]>([]);
  const [entries, setEntries] = useState<ReviewEntry[]>([]);
  const [confirmResult, setConfirmResult] = useState<ConfirmResult | null>(null);
  const [collapsedDates, setCollapsedDates] = useState<Set<string>>(new Set());
  const [duplicates, setDuplicates] = useState<DuplicateInfo>({});
  const parsingRef = useRef(false);

  // ---------- Upload Phase ----------

  const onDrop = useCallback(async (accepted: File[]) => {
    const remaining = 30 - screenshots.length;
    if (remaining <= 0) {
      toast.error('Maximum 30 screenshots');
      return;
    }
    const toAdd = accepted.slice(0, remaining);
    const newScreenshots: ScreenshotState[] = toAdd.map((file) => ({
      id: `ss-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      file,
      previewUrl: URL.createObjectURL(file),
      status: 'queued' as const,
      result: null,
      errorMessage: null,
    }));

    setScreenshots((prev) => [...prev, ...newScreenshots]);
  }, [screenshots.length]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'image/*': ['.jpeg', '.jpg', '.png', '.webp'] },
    maxSize: 10 * 1024 * 1024,
    disabled: phase !== 'upload',
  });

  const removeScreenshot = (id: string) => {
    setScreenshots((prev) => {
      const ss = prev.find((s) => s.id === id);
      if (ss) URL.revokeObjectURL(ss.previewUrl);
      return prev.filter((s) => s.id !== id);
    });
  };

  // ---------- Parsing ----------

  const startParsing = async () => {
    if (parsingRef.current) return;
    parsingRef.current = true;

    const queue = [...screenshots];
    for (let i = 0; i < queue.length; i++) {
      const ss = queue[i];
      if (ss.status !== 'queued') continue;

      // Mark as parsing
      setScreenshots((prev) =>
        prev.map((s) => (s.id === ss.id ? { ...s, status: 'parsing' } : s))
      );

      try {
        const base64 = await compressImage(ss.file);

        const res = await fetch('/api/nutrition/import/parse', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ image: base64 }),
        });

        if (!res.ok) {
          throw new Error(`Server error: ${res.status}`);
        }

        const result: MFPParseResult = await res.json();

        if (result.error) {
          setScreenshots((prev) =>
            prev.map((s) =>
              s.id === ss.id ? { ...s, status: 'error', errorMessage: result.error, result } : s
            )
          );
        } else {
          setScreenshots((prev) =>
            prev.map((s) => (s.id === ss.id ? { ...s, status: 'done', result } : s))
          );
        }
      } catch (err) {
        setScreenshots((prev) =>
          prev.map((s) =>
            s.id === ss.id
              ? { ...s, status: 'error', errorMessage: err instanceof Error ? err.message : 'Parse failed' }
              : s
          )
        );
      }

      // Throttle: 2s between requests
      if (i < queue.length - 1) {
        await new Promise((r) => setTimeout(r, 2000));
      }
    }

    parsingRef.current = false;
  };

  const allParsed = screenshots.length > 0 && screenshots.every((s) => s.status === 'done' || s.status === 'error');
  const parsedCount = screenshots.filter((s) => s.status === 'done' || s.status === 'error').length;
  const isParsing = screenshots.some((s) => s.status === 'parsing');

  const goToReview = async () => {
    // Collect all parsed items into review entries
    const allEntries: ReviewEntry[] = [];
    for (const ss of screenshots) {
      if (ss.status !== 'done' || !ss.result) continue;
      const date = ss.result.date || new Date().toISOString().split('T')[0];
      for (const item of ss.result.items) {
        allEntries.push({
          ...item,
          id: nextId(),
          date,
          included: true,
        });
      }
    }

    if (allEntries.length === 0) {
      toast.error('No food items were parsed from your screenshots');
      return;
    }

    // Check for existing entries on these dates (duplicate detection)
    const dates = [...new Set(allEntries.map((e) => e.date))];
    const dupInfo: DuplicateInfo = {};
    for (const date of dates) {
      try {
        const res = await fetch(`/api/food-log?date=${date}`);
        if (res.ok) {
          const data = await res.json();
          const count = Object.values(data.meals || {}).flat().length;
          if (count > 0) dupInfo[date] = count;
        }
      } catch (err) {
        console.warn(`Duplicate check failed for ${date}:`, err);
      }
    }
    setDuplicates(dupInfo);

    setEntries(allEntries);
    setPhase('review');
  };

  // ---------- Review Phase ----------

  const toggleDate = (date: string) => {
    setCollapsedDates((prev) => {
      const next = new Set(prev);
      next.has(date) ? next.delete(date) : next.add(date);
      return next;
    });
  };

  const toggleEntry = (id: string) => {
    setEntries((prev) =>
      prev.map((e) => (e.id === id ? { ...e, included: !e.included } : e))
    );
  };

  const removeEntry = (id: string) => {
    setEntries((prev) => prev.filter((e) => e.id !== id));
  };

  const updateEntry = (id: string, updates: Partial<ReviewEntry>) => {
    setEntries((prev) =>
      prev.map((e) => (e.id === id ? { ...e, ...updates } : e))
    );
  };

  const includedEntries = entries.filter((e) => e.included);
  const includedDates = new Set(includedEntries.map((e) => e.date));

  // ---------- Confirm ----------

  const confirmImport = async () => {
    if (includedEntries.length === 0) return;
    setPhase('confirming');

    try {
      const res = await fetch('/api/nutrition/import/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entries: includedEntries.map((e) => ({
            date: e.date,
            meal: e.meal,
            name: e.name,
            brand: e.brand,
            servingDescription: e.servingDescription,
            calories: e.calories,
            protein: e.protein || 0,
            carbs: e.carbs || 0,
            fat: e.fat || 0,
          })),
        }),
      });

      if (!res.ok) {
        let message = `Import failed (${res.status})`;
        try {
          const err = await res.json();
          message = err.error || message;
        } catch {
          // Response was not JSON (proxy error, timeout, etc.)
        }
        throw new Error(message);
      }

      const result: ConfirmResult = await res.json();
      setConfirmResult(result);
      setPhase('success');
      toast.success(`Imported ${result.entriesCreated} entries!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Import failed');
      setPhase('review');
    }
  };

  // ---------- Render ----------

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <button
          onClick={() => {
            if (phase === 'review') {
              setPhase('upload');
            } else {
              router.push('/nutrition');
            }
          }}
          className="p-2 rounded-lg hover:bg-gray-100 transition-colors"
        >
          <ArrowLeft className="w-5 h-5 text-gray-600" />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A] font-outfit">
            Import from MyFitnessPal
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Upload screenshots of your MFP food diary
          </p>
        </div>
      </div>

      {/* Upload Phase */}
      {phase === 'upload' && (
        <div className="space-y-6">
          {/* Dropzone */}
          <div
            {...getRootProps()}
            className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
              isDragActive
                ? 'border-[#FF6B6B] bg-[#FFE5E5]'
                : 'border-gray-300 hover:border-gray-400'
            }`}
          >
            <input {...getInputProps()} />
            <Upload className="w-10 h-10 mx-auto mb-3 text-gray-400" />
            <p className="text-lg font-medium text-[#0F172A]">
              {isDragActive ? 'Drop screenshots here' : 'Drop MFP screenshots here'}
            </p>
            <p className="text-sm text-gray-500 mt-1">
              or tap to select (up to 30). One screenshot per day of your diary.
            </p>
          </div>

          {/* Thumbnails + status */}
          {screenshots.length > 0 && (
            <div className="space-y-4">
              <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 gap-3">
                {screenshots.map((ss) => (
                  <div key={ss.id} className="relative group">
                    <img
                      src={ss.previewUrl}
                      alt="Screenshot"
                      className={`w-full aspect-[3/4] object-cover rounded-lg border-2 ${
                        ss.status === 'done'
                          ? 'border-green-400'
                          : ss.status === 'error'
                          ? 'border-red-400'
                          : ss.status === 'parsing'
                          ? 'border-[#FF6B6B]'
                          : 'border-gray-200'
                      }`}
                    />
                    {/* Status overlay */}
                    <div className="absolute inset-0 flex items-center justify-center">
                      {ss.status === 'done' && (
                        <CheckCircle2 className="w-6 h-6 text-green-500 drop-shadow-md" />
                      )}
                      {ss.status === 'parsing' && (
                        <Loader2 className="w-6 h-6 text-[#FF6B6B] animate-spin drop-shadow-md" />
                      )}
                      {ss.status === 'error' && (
                        <AlertTriangle className="w-6 h-6 text-red-500 drop-shadow-md" />
                      )}
                      {ss.status === 'queued' && (
                        <Clock className="w-5 h-5 text-gray-400 drop-shadow-md" />
                      )}
                    </div>
                    {/* Date label */}
                    {ss.status === 'done' && ss.result?.date && (
                      <div className="absolute bottom-0 left-0 right-0 bg-black/60 text-white text-xs text-center py-1 rounded-b-lg">
                        {ss.result.date}
                      </div>
                    )}
                    {/* Remove button */}
                    {ss.status !== 'parsing' && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          removeScreenshot(ss.id);
                        }}
                        className="absolute top-1 right-1 p-1 bg-red-500 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {/* Progress bar */}
              {isParsing && (
                <div className="space-y-2">
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-[#FF6B6B] h-2 rounded-full transition-all duration-500"
                      style={{ width: `${(parsedCount / screenshots.length) * 100}%` }}
                    />
                  </div>
                  <p className="text-sm text-gray-500 text-center">
                    {parsedCount} of {screenshots.length} parsed
                  </p>
                </div>
              )}

              {/* Action buttons */}
              <div className="flex gap-3">
                {!isParsing && !allParsed && (
                  <button
                    onClick={startParsing}
                    className="flex-1 py-3 px-6 bg-[#FF6B6B] text-white font-semibold rounded-xl hover:bg-[#EF5350] transition-colors"
                  >
                    Parse {screenshots.length} screenshot{screenshots.length > 1 ? 's' : ''}
                  </button>
                )}
                {allParsed && (
                  <button
                    onClick={goToReview}
                    className="flex-1 py-3 px-6 bg-[#FF6B6B] text-white font-semibold rounded-xl hover:bg-[#EF5350] transition-colors"
                  >
                    Review Results
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Review Phase */}
      {phase === 'review' && (
        <div className="space-y-4 pb-24">
          {/* Warnings */}
          {screenshots.some((s) => s.result?.warnings?.length) && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-sm text-amber-800">
              <AlertTriangle className="w-4 h-4 inline mr-1" />
              Some screenshots had parsing warnings. Review items below for accuracy.
            </div>
          )}

          {/* Duplicate warnings */}
          {Object.keys(duplicates).length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-sm text-amber-800">
              <AlertTriangle className="w-4 h-4 inline mr-1" />
              {Object.entries(duplicates).map(([date, count]) => (
                <span key={date} className="block">
                  {formatDate(date)} already has {count} entr{count === 1 ? 'y' : 'ies'}. Import will <strong>add</strong> to them.
                </span>
              ))}
            </div>
          )}

          {/* Day groups */}
          {[...groupByDate(entries)].map(([date, dateEntries]) => {
            const collapsed = collapsedDates.has(date);
            const included = dateEntries.filter((e) => e.included);
            const totalCal = included.reduce((s, e) => s + e.calories, 0);
            const totalP = included.reduce((s, e) => s + (e.protein || 0), 0);
            const totalC = included.reduce((s, e) => s + (e.carbs || 0), 0);
            const totalF = included.reduce((s, e) => s + (e.fat || 0), 0);

            return (
              <div key={date} className="border border-gray-200 rounded-xl overflow-hidden">
                {/* Day header */}
                <button
                  onClick={() => toggleDate(date)}
                  className="w-full flex items-center justify-between p-4 bg-gray-50 hover:bg-gray-100 transition-colors"
                >
                  <div className="text-left">
                    <p className="font-semibold text-[#0F172A]">{formatDate(date)}</p>
                    <p className="text-sm text-gray-500">
                      {included.length} item{included.length !== 1 ? 's' : ''} &middot;{' '}
                      {totalCal.toLocaleString()} cal
                    </p>
                  </div>
                  {collapsed ? (
                    <ChevronDown className="w-5 h-5 text-gray-400" />
                  ) : (
                    <ChevronUp className="w-5 h-5 text-gray-400" />
                  )}
                </button>

                {/* Items */}
                {!collapsed && (
                  <div className="divide-y divide-gray-100">
                    {(['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'] as const).map((meal) => {
                      const mealEntries = dateEntries.filter((e) => e.meal === meal);
                      if (mealEntries.length === 0) return null;

                      return (
                        <div key={meal} className="px-4 py-3">
                          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">
                            {meal}
                          </p>
                          <div className="space-y-2">
                            {mealEntries.map((entry) => (
                              <FoodRow
                                key={entry.id}
                                entry={entry}
                                onToggle={() => toggleEntry(entry.id)}
                                onRemove={() => removeEntry(entry.id)}
                                onUpdate={(updates) => updateEntry(entry.id, updates)}
                              />
                            ))}
                          </div>
                        </div>
                      );
                    })}

                    {/* Day totals */}
                    <div className="px-4 py-3 bg-gray-50 text-sm font-medium text-gray-600 flex gap-4 flex-wrap">
                      <span>{totalCal.toLocaleString()} cal</span>
                      <span>{totalP}g P</span>
                      <span>{totalC}g C</span>
                      <span>{totalF}g F</span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {/* Sticky confirm bar */}
          <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 p-4 shadow-lg">
            <div className="max-w-3xl mx-auto flex items-center justify-between">
              <p className="text-sm text-gray-600">
                <span className="font-semibold text-[#0F172A]">{includedEntries.length}</span>{' '}
                entries across{' '}
                <span className="font-semibold text-[#0F172A]">{includedDates.size}</span> day
                {includedDates.size !== 1 ? 's' : ''}
              </p>
              <button
                onClick={confirmImport}
                disabled={includedEntries.length === 0}
                className="py-2.5 px-6 bg-[#FF6B6B] text-white font-semibold rounded-xl hover:bg-[#EF5350] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Confirm Import
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirming */}
      {phase === 'confirming' && (
        <div className="flex flex-col items-center justify-center min-h-[40vh] gap-4">
          <Loader2 className="w-10 h-10 text-[#FF6B6B] animate-spin" />
          <p className="text-lg font-medium text-[#0F172A]">Importing your food log...</p>
        </div>
      )}

      {/* Success */}
      {phase === 'success' && confirmResult && (
        <div className="text-center space-y-6 py-12">
          <div className="w-16 h-16 mx-auto bg-green-100 rounded-full flex items-center justify-center">
            <CheckCircle2 className="w-8 h-8 text-green-600" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-[#0F172A]">Import Complete!</h2>
            <p className="text-gray-600 mt-2">
              {confirmResult.entriesCreated} entries imported across {confirmResult.daysImported} day
              {confirmResult.daysImported !== 1 ? 's' : ''}
            </p>
          </div>
          {confirmResult.quickFoodsCreated > 0 && (
            <div className="inline-flex items-center gap-2 bg-amber-50 text-amber-800 px-4 py-2 rounded-lg text-sm">
              <Sparkles className="w-4 h-4" />
              {confirmResult.quickFoodsCreated} Quick Food{confirmResult.quickFoodsCreated !== 1 ? 's' : ''}{' '}
              created from your most-logged items
            </div>
          )}
          <div className="flex gap-3 justify-center">
            <button
              onClick={() => router.push('/nutrition')}
              className="py-2.5 px-6 bg-[#FF6B6B] text-white font-semibold rounded-xl hover:bg-[#EF5350] transition-colors"
            >
              Go to Food Log
            </button>
            <button
              onClick={() => {
                screenshots.forEach((ss) => URL.revokeObjectURL(ss.previewUrl));
                setPhase('upload');
                setScreenshots([]);
                setEntries([]);
                setConfirmResult(null);
              }}
              className="py-2.5 px-6 border border-gray-300 text-gray-700 font-semibold rounded-xl hover:bg-gray-50 transition-colors"
            >
              Import More
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- FoodRow sub-component ----------

function FoodRow({
  entry,
  onToggle,
  onRemove,
  onUpdate,
}: {
  entry: ReviewEntry;
  onToggle: () => void;
  onRemove: () => void;
  onUpdate: (updates: Partial<ReviewEntry>) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState(entry.name);
  const [editCal, setEditCal] = useState(entry.calories.toString());
  const [editP, setEditP] = useState((entry.protein || 0).toString());
  const [editC, setEditC] = useState((entry.carbs || 0).toString());
  const [editF, setEditF] = useState((entry.fat || 0).toString());

  const saveEdit = () => {
    onUpdate({
      name: editName,
      calories: parseInt(editCal) || 0,
      protein: parseInt(editP) || 0,
      carbs: parseInt(editC) || 0,
      fat: parseInt(editF) || 0,
    });
    setEditing(false);
  };

  const confidenceColor =
    entry.confidence === 'high'
      ? 'bg-green-100 text-green-700'
      : entry.confidence === 'medium'
      ? 'bg-amber-100 text-amber-700'
      : 'bg-red-100 text-red-700';

  if (editing) {
    return (
      <div className="bg-gray-50 rounded-lg p-3 space-y-2">
        <input
          className="w-full px-2 py-1 border rounded text-sm"
          value={editName}
          onChange={(e) => setEditName(e.target.value)}
          placeholder="Food name"
        />
        <div className="grid grid-cols-4 gap-2">
          <div>
            <label className="text-xs text-gray-400">Cal</label>
            <input
              className="w-full px-2 py-1 border rounded text-sm"
              type="number"
              value={editCal}
              onChange={(e) => setEditCal(e.target.value)}
            />
          </div>
          <div>
            <label className="text-xs text-gray-400">P</label>
            <input
              className="w-full px-2 py-1 border rounded text-sm"
              type="number"
              value={editP}
              onChange={(e) => setEditP(e.target.value)}
            />
          </div>
          <div>
            <label className="text-xs text-gray-400">C</label>
            <input
              className="w-full px-2 py-1 border rounded text-sm"
              type="number"
              value={editC}
              onChange={(e) => setEditC(e.target.value)}
            />
          </div>
          <div>
            <label className="text-xs text-gray-400">F</label>
            <input
              className="w-full px-2 py-1 border rounded text-sm"
              type="number"
              value={editF}
              onChange={(e) => setEditF(e.target.value)}
            />
          </div>
        </div>
        <div className="flex gap-2 justify-end">
          <button onClick={() => setEditing(false)} className="p-1 text-gray-400 hover:text-gray-600">
            <X className="w-4 h-4" />
          </button>
          <button onClick={saveEdit} className="p-1 text-green-600 hover:text-green-700">
            <Check className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`flex items-center gap-3 py-1.5 group ${
        !entry.included ? 'opacity-40' : ''
      }`}
    >
      {/* Checkbox */}
      <input
        type="checkbox"
        checked={entry.included}
        onChange={onToggle}
        className="w-4 h-4 rounded border-gray-300 text-[#FF6B6B] focus:ring-[#FF6B6B] shrink-0"
      />

      {/* Name + serving */}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-[#0F172A] truncate">{entry.name}</p>
        {entry.servingDescription && (
          <p className="text-xs text-gray-400 truncate">{entry.servingDescription}</p>
        )}
      </div>

      {/* Macros */}
      <div className="flex items-center gap-3 text-xs text-gray-500 tabular-nums shrink-0">
        <span className="w-10 text-right font-medium text-[#0F172A]">{entry.calories}</span>
        <span className="w-6 text-right">{entry.protein ?? '-'}</span>
        <span className="w-6 text-right">{entry.carbs ?? '-'}</span>
        <span className="w-6 text-right">{entry.fat ?? '-'}</span>
      </div>

      {/* Confidence badge */}
      <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${confidenceColor} shrink-0`}>
        {entry.confidence === 'high' ? 'HI' : entry.confidence === 'medium' ? 'MED' : 'LOW'}
      </span>

      {/* Actions */}
      <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
        <button onClick={() => setEditing(true)} className="p-1 text-gray-400 hover:text-gray-600">
          <Pencil className="w-3.5 h-3.5" />
        </button>
        <button onClick={onRemove} className="p-1 text-gray-400 hover:text-red-500">
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
