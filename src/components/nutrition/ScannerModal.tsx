'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { X, Camera, Loader2, AlertTriangle, Check, Bookmark } from 'lucide-react';
import { toast } from 'sonner';
import type { UnifiedFoodResult } from '@/lib/food-search/types';
import type { LabelScanResult } from '@/app/api/nutrition/label-scan/route';

// ---------- Types ----------

type ScanPhase =
  | 'scanning'       // Live camera with barcode detection
  | 'looking-up'     // Barcode found, querying API
  | 'barcode-miss'   // Barcode not in DB, prompt label scan
  | 'capturing'      // User taking label photo
  | 'parsing-label'  // Vision AI processing label
  | 'result'         // Food found, confirm
  | 'error';         // Something went wrong

interface ScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (food: {
    name: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    brand?: string;
    servingSize?: number;
    servingUnit?: string;
    source: string;
    offCode?: string;
    isApproximate: boolean;
  }, saveAsQuickFood: boolean, barcode?: string) => void;
  selectedMeal: string;
}

// ---------- Component ----------

export function ScannerModal({ isOpen, onClose, onConfirm, selectedMeal }: ScannerModalProps) {
  const [phase, setPhase] = useState<ScanPhase>('scanning');
  const [food, setFood] = useState<UnifiedFoodResult | null>(null);
  const [labelResult, setLabelResult] = useState<LabelScanResult | null>(null);
  const [saveAsQF, setSaveAsQF] = useState(true);
  const [scannedBarcode, setScannedBarcode] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>('');

  // Editing state for result phase
  const [editName, setEditName] = useState('');
  const [editBrand, setEditBrand] = useState('');
  const [brandFromSuggestion, setBrandFromSuggestion] = useState(false);
  const [brandSuggestions, setBrandSuggestions] = useState<string[]>([]);
  const [showBrandSuggestions, setShowBrandSuggestions] = useState(false);
  const [editCal, setEditCal] = useState('');
  const [editP, setEditP] = useState('');
  const [editC, setEditC] = useState('');
  const [editF, setEditF] = useState('');
  const brandTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scannerRef = useRef<any>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // ---------- Camera lifecycle ----------

  const stopCamera = useCallback(() => {
    if (scannerRef.current) {
      try {
        scannerRef.current.stop().catch((err: unknown) => {
          console.warn('Scanner stop failed:', err);
        });
      } catch (err) {
        console.warn('Scanner stop threw:', err);
      }
      scannerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    // Clean up DOM container so html5-qrcode can reinitialize on "Try again"
    const container = document.getElementById('barcode-scanner-container');
    if (container) container.remove();
  }, []);

  const startBarcodeScanner = useCallback(async () => {
    try {
      // Dynamic import to avoid SSR issues
      const { Html5Qrcode } = await import('html5-qrcode');

      // Create a container for the scanner
      const containerId = 'barcode-scanner-container';
      let container = document.getElementById(containerId);
      if (!container) {
        container = document.createElement('div');
        container.id = containerId;
        container.style.width = '100%';
        container.style.height = '100%';
        document.getElementById('scanner-viewport')?.appendChild(container);
      }

      const scanner = new Html5Qrcode(containerId);
      scannerRef.current = scanner;

      await scanner.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: { width: 250, height: 150 },
          aspectRatio: 1.0,
        },
        async (decodedText) => {
          // Barcode detected!
          setScannedBarcode(decodedText);
          setPhase('looking-up');

          try {
            await scanner.stop();
          } catch (err) {
            console.warn('Scanner stop after decode:', err);
          }

          // Lookup barcode
          try {
            const res = await fetch(`/api/foods/barcode?code=${encodeURIComponent(decodedText)}`);
            if (res.status === 404) {
              // Barcode genuinely not in DB
              setPhase('barcode-miss');
              return;
            }
            if (!res.ok) {
              // Server/network error — don't misreport as "not found"
              setErrorMsg(`Barcode lookup failed (${res.status}). Check your connection.`);
              setPhase('error');
              return;
            }
            const data = await res.json();
            if (data.found) {
              setFood(data.food);
              populateEdit(data.food);
              setPhase('result');
            } else {
              setPhase('barcode-miss');
            }
          } catch (err) {
            console.warn('Barcode lookup failed:', err);
            setErrorMsg('Could not look up barcode. Check your connection.');
            setPhase('error');
          }
        },
        () => {
          // QR code scan failure — this fires constantly while scanning, ignore
        }
      );
    } catch (err) {
      console.warn('Failed to start barcode scanner:', err);
      setErrorMsg('Camera access required. Please allow camera permissions in your browser settings.');
      setPhase('error');
    }
  }, []);

  function populateEdit(f: { name: string; calories: number; protein: number; carbs: number; fat: number; brand?: string | null }) {
    setEditName(f.name);
    setEditBrand(f.brand || '');
    setEditCal(f.calories.toString());
    setEditP(f.protein.toString());
    setEditC(f.carbs.toString());
    setEditF(f.fat.toString());
  }

  // Brand autocomplete
  const fetchBrandSuggestions = useCallback(async (query: string) => {
    if (query.length < 2) {
      setBrandSuggestions([]);
      return;
    }
    try {
      const res = await fetch(`/api/brands?q=${encodeURIComponent(query)}`);
      if (res.ok) {
        const data = await res.json();
        setBrandSuggestions(data.brands || []);
        setShowBrandSuggestions((data.brands || []).length > 0);
      }
    } catch (err) {
      console.warn('Brand autocomplete error:', err);
    }
  }, []);

  const handleBrandChange = (value: string) => {
    setEditBrand(value);
    setBrandFromSuggestion(false);
    if (brandTimeoutRef.current) clearTimeout(brandTimeoutRef.current);
    brandTimeoutRef.current = setTimeout(() => fetchBrandSuggestions(value), 300);
  };

  const selectBrand = (brand: string) => {
    setEditBrand(brand);
    setBrandFromSuggestion(true);
    setShowBrandSuggestions(false);
    setBrandSuggestions([]);
  };

  // Start scanner when modal opens
  useEffect(() => {
    if (isOpen && phase === 'scanning') {
      startBarcodeScanner();
    }
    return () => {
      if (!isOpen) {
        stopCamera();
      }
    };
  }, [isOpen, phase, startBarcodeScanner, stopCamera]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopCamera();
      if (brandTimeoutRef.current) clearTimeout(brandTimeoutRef.current);
    };
  }, [stopCamera]);

  // ---------- Label capture ----------

  const startLabelCapture = async () => {
    stopCamera();
    setPhase('capturing');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 960 } },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch (err) {
      console.error('Camera access failed:', err);
      setErrorMsg('Camera access denied. Please allow camera permissions.');
      setPhase('error');
    }
  };

  const captureAndParse = async () => {
    if (!videoRef.current || !canvasRef.current) {
      toast.error('Camera not ready. Please wait and try again.');
      return;
    }

    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setErrorMsg('Failed to capture image. Try refreshing.');
      setPhase('error');
      return;
    }
    ctx.drawImage(video, 0, 0);

    const base64 = canvas.toDataURL('image/jpeg', 0.8);

    // Stop camera while parsing
    stopCamera();
    setPhase('parsing-label');

    try {
      const res = await fetch('/api/nutrition/label-scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: base64 }),
      });

      if (!res.ok) {
        let message = `Label scan failed (${res.status})`;
        try {
          const err = await res.json();
          message = err.error || message;
        } catch {}
        setErrorMsg(message);
        setPhase('error');
        return;
      }

      const result: LabelScanResult = await res.json();

      if (result.error) {
        setErrorMsg(result.error);
        setPhase('error');
        return;
      }

      setLabelResult(result);
      populateEdit({
        name: result.name || 'Scanned food',
        calories: result.calories || 0,
        protein: result.protein || 0,
        carbs: result.carbs || 0,
        fat: result.fat || 0,
        brand: result.brand,
      });
      setPhase('result');
    } catch {
      setErrorMsg('Failed to analyze label photo');
      setPhase('error');
    }
  };

  // ---------- Confirm ----------

  const handleConfirm = () => {
    const isFromBarcode = food !== null && food.source !== 'AI_ESTIMATED';
    const finalBrand = editBrand.trim() || undefined;

    // If user typed a new brand (not selected from suggestions), flag for admin review
    if (finalBrand && !brandFromSuggestion) {
      fetch('/api/brands/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brandName: finalBrand, foodName: editName }),
      }).catch((err) => { console.warn('Brand review submission failed:', err); });
    }

    onConfirm(
      {
        name: editName || 'Scanned food',
        calories: parseInt(editCal) || 0,
        protein: parseInt(editP) || 0,
        carbs: parseInt(editC) || 0,
        fat: parseInt(editF) || 0,
        brand: finalBrand,
        source: isFromBarcode ? 'OPEN_FOOD_FACTS' : 'AI_ESTIMATED',
        offCode: food?.offCode || undefined,
        isApproximate: !isFromBarcode,
      },
      saveAsQF,
      // Pass barcode only on miss path (D7 — save barcode on QuickFood)
      !isFromBarcode && scannedBarcode ? scannedBarcode : undefined
    );
    handleClose();
  };

  const handleClose = () => {
    stopCamera();
    setPhase('scanning');
    setFood(null);
    setLabelResult(null);
    setScannedBarcode(null);
    setSaveAsQF(true);
    setErrorMsg('');
    setEditBrand('');
    setBrandFromSuggestion(false);
    setBrandSuggestions([]);
    setShowBrandSuggestions(false);
    onClose();
  };

  const reset = () => {
    stopCamera();
    setFood(null);
    setLabelResult(null);
    setScannedBarcode(null);
    setErrorMsg('');
    setPhase('scanning');
    // Re-trigger scanner start
    setTimeout(() => startBarcodeScanner(), 100);
  };

  if (!isOpen) return null;

  // ---------- Render ----------

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-end sm:items-center justify-center">
      <div className="bg-white w-full sm:max-w-md sm:rounded-2xl rounded-t-2xl max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-100">
          <h2 className="text-lg font-bold text-[#0F172A] font-outfit">
            {phase === 'scanning' && 'Scan Barcode'}
            {phase === 'looking-up' && 'Looking up...'}
            {phase === 'barcode-miss' && 'Barcode Not Found'}
            {phase === 'capturing' && 'Snap Label Photo'}
            {phase === 'parsing-label' && 'Reading Label...'}
            {phase === 'result' && 'Confirm Food'}
            {phase === 'error' && 'Error'}
          </h2>
          <button onClick={handleClose} className="p-2 hover:bg-gray-100 rounded-lg">
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        <div className="p-4">
          {/* Scanning phase — barcode detection */}
          {phase === 'scanning' && (
            <div className="space-y-4">
              <div
                id="scanner-viewport"
                className="w-full aspect-[4/3] bg-black rounded-xl overflow-hidden relative"
              />
              <p className="text-sm text-gray-500 text-center">
                Point camera at barcode. Or snap a photo of the nutrition label.
              </p>
              <button
                onClick={startLabelCapture}
                className="w-full py-3 border border-gray-300 text-gray-700 font-medium rounded-xl hover:bg-gray-50 transition-colors flex items-center justify-center gap-2"
              >
                <Camera className="w-4 h-4" />
                Snap label photo instead
              </button>
            </div>
          )}

          {/* Looking up barcode */}
          {phase === 'looking-up' && (
            <div className="flex flex-col items-center py-12 gap-3">
              <Loader2 className="w-8 h-8 text-[#FF6B6B] animate-spin" />
              <p className="text-sm text-gray-500">Looking up barcode {scannedBarcode}...</p>
            </div>
          )}

          {/* Barcode not found — offer label scan */}
          {phase === 'barcode-miss' && (
            <div className="space-y-4">
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-center">
                <AlertTriangle className="w-6 h-6 text-amber-500 mx-auto mb-2" />
                <p className="text-sm text-amber-800 font-medium">
                  Barcode not in our database
                </p>
                <p className="text-xs text-amber-600 mt-1">
                  Snap the nutrition label to add this food
                </p>
              </div>
              <button
                onClick={startLabelCapture}
                className="w-full py-3 bg-[#FF6B6B] text-white font-semibold rounded-xl hover:bg-[#EF5350] transition-colors flex items-center justify-center gap-2"
              >
                <Camera className="w-4 h-4" />
                Scan Nutrition Label
              </button>
              <button
                onClick={reset}
                className="w-full py-2.5 border border-gray-300 text-gray-600 rounded-xl hover:bg-gray-50 transition-colors text-sm"
              >
                Try another barcode
              </button>
            </div>
          )}

          {/* Capturing label photo */}
          {phase === 'capturing' && (
            <div className="space-y-4">
              <div className="w-full aspect-[4/3] bg-black rounded-xl overflow-hidden relative">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
              </div>
              <button
                onClick={captureAndParse}
                className="w-full py-3 bg-[#FF6B6B] text-white font-semibold rounded-xl hover:bg-[#EF5350] transition-colors flex items-center justify-center gap-2"
              >
                <Camera className="w-5 h-5" />
                Snap Photo
              </button>
              <canvas ref={canvasRef} className="hidden" />
            </div>
          )}

          {/* Parsing label */}
          {phase === 'parsing-label' && (
            <div className="flex flex-col items-center py-12 gap-3">
              <Loader2 className="w-8 h-8 text-[#FF6B6B] animate-spin" />
              <p className="text-sm text-gray-500">Reading nutrition label...</p>
            </div>
          )}

          {/* Result — confirm food */}
          {phase === 'result' && (
            <div className="space-y-4">
              {/* Confidence badge */}
              {labelResult && (
                <div className={`text-xs font-medium px-2 py-1 rounded inline-block ${
                  labelResult.confidence === 'high'
                    ? 'bg-green-100 text-green-700'
                    : labelResult.confidence === 'medium'
                    ? 'bg-amber-100 text-amber-700'
                    : 'bg-red-100 text-red-700'
                }`}>
                  {labelResult.confidence === 'high' ? 'High confidence' : labelResult.confidence === 'medium' ? 'Medium confidence' : 'Low confidence'}
                </div>
              )}
              {food?.source === 'VERIFIED' && (
                <div className="text-xs font-medium px-2 py-1 rounded inline-block bg-green-100 text-green-700">
                  Verified food
                </div>
              )}

              {/* Editable fields */}
              <div>
                <label className="text-xs text-gray-400">Food name</label>
                <input
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                />
              </div>
              <div className="relative">
                <label className="text-xs text-gray-400">Brand</label>
                <input
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
                  value={editBrand}
                  onChange={(e) => handleBrandChange(e.target.value)}
                  onFocus={() => brandSuggestions.length > 0 && setShowBrandSuggestions(true)}
                  onBlur={() => setTimeout(() => setShowBrandSuggestions(false), 200)}
                  placeholder="e.g. Kirkland, Fairlife"
                />
                {showBrandSuggestions && brandSuggestions.length > 0 && (
                  <div className="absolute z-10 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-32 overflow-y-auto">
                    {brandSuggestions.map((brand) => (
                      <button
                        key={brand}
                        type="button"
                        className="w-full px-3 py-2 text-left text-sm hover:bg-gray-50 truncate"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => selectBrand(brand)}
                      >
                        {brand}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="grid grid-cols-4 gap-2">
                <div>
                  <label className="text-xs text-gray-400">Cal</label>
                  <input
                    className="w-full px-2 py-2 border border-gray-200 rounded-lg text-sm text-center"
                    type="number"
                    value={editCal}
                    onChange={(e) => setEditCal(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-400">Protein</label>
                  <input
                    className="w-full px-2 py-2 border border-gray-200 rounded-lg text-sm text-center"
                    type="number"
                    value={editP}
                    onChange={(e) => setEditP(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-400">Carbs</label>
                  <input
                    className="w-full px-2 py-2 border border-gray-200 rounded-lg text-sm text-center"
                    type="number"
                    value={editC}
                    onChange={(e) => setEditC(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-400">Fat</label>
                  <input
                    className="w-full px-2 py-2 border border-gray-200 rounded-lg text-sm text-center"
                    type="number"
                    value={editF}
                    onChange={(e) => setEditF(e.target.value)}
                  />
                </div>
              </div>

              {/* Save as QuickFood toggle */}
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={saveAsQF}
                  onChange={(e) => setSaveAsQF(e.target.checked)}
                  className="w-4 h-4 rounded border-gray-300 text-[#FF6B6B] focus:ring-[#FF6B6B]"
                />
                <Bookmark className="w-4 h-4 text-gray-400" />
                <span className="text-sm text-gray-600">Save for quick-add</span>
              </label>

              {/* Confirm */}
              <button
                onClick={handleConfirm}
                className="w-full py-3 bg-[#FF6B6B] text-white font-semibold rounded-xl hover:bg-[#EF5350] transition-colors flex items-center justify-center gap-2"
              >
                <Check className="w-5 h-5" />
                Log to {selectedMeal}
              </button>
            </div>
          )}

          {/* Error */}
          {phase === 'error' && (
            <div className="space-y-4">
              <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-center">
                <AlertTriangle className="w-6 h-6 text-red-500 mx-auto mb-2" />
                <p className="text-sm text-red-700">{errorMsg}</p>
              </div>
              <button
                onClick={reset}
                className="w-full py-3 border border-gray-300 text-gray-700 font-medium rounded-xl hover:bg-gray-50 transition-colors"
              >
                Try again
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
