import { describe, it, expect, vi, beforeEach } from 'vitest';

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

vi.mock('@/auth', () => ({
  auth: vi.fn(),
}));

vi.mock('@/utils/security/rateLimit', () => ({
  checkRateLimit: vi.fn(() => ({ ok: true })),
  rateLimitedResponse: vi.fn(() => new Response('Rate limited', { status: 429 })),
}));

vi.mock('@/lib/anthropic', () => ({
  anthropic: {
    messages: {
      create: vi.fn(),
    },
  },
}));

vi.mock('@/lib/ai/parse-helpers', () => ({
  parseAIJson: vi.fn(),
  clamp: (value: number, min: number, max: number) => Math.min(max, Math.max(min, value)),
}));

// ---------------------------------------------------------------------------
// Imports (after mocks)
// ---------------------------------------------------------------------------

import { auth } from '@/auth';
import { anthropic } from '@/lib/anthropic';
import { parseAIJson } from '@/lib/ai/parse-helpers';
import { POST } from '@/app/api/nutrition/label-scan/route';

const mockAuth = auth as ReturnType<typeof vi.fn>;
const mockCreate = anthropic.messages.create as ReturnType<typeof vi.fn>;
const mockParseAIJson = parseAIJson as ReturnType<typeof vi.fn>;

vi.spyOn(console, 'error').mockImplementation(() => {});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const USER_ID = 'user-123';
const FAKE_IMAGE = 'data:image/jpeg;base64,/9j/4AAQ==';

function makeRequest(body: Record<string, unknown>) {
  return new Request('http://localhost:3001/api/nutrition/label-scan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }) as any;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('POST /api/nutrition/label-scan', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuth.mockResolvedValue({ user: { id: USER_ID } });
  });

  it('returns 401 when not authenticated', async () => {
    mockAuth.mockResolvedValue(null);
    const res = await POST(makeRequest({ image: FAKE_IMAGE }));
    expect(res.status).toBe(401);
  });

  it('returns 400 when image is missing', async () => {
    const res = await POST(makeRequest({}));
    expect(res.status).toBe(400);
  });

  it('extracts macros from nutrition label', async () => {
    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: '{"name":"Cheerios","brand":"General Mills","servingSize":"1 cup (28g)","calories":100,"protein":3,"carbs":20,"fat":2,"confidence":"high","warning":null,"error":null}' }],
    });
    mockParseAIJson.mockReturnValue({
      name: 'Cheerios',
      brand: 'General Mills',
      servingSize: '1 cup (28g)',
      calories: 100,
      protein: 3,
      carbs: 20,
      fat: 2,
      confidence: 'high',
      warning: null,
      error: null,
    });

    const res = await POST(makeRequest({ image: FAKE_IMAGE }));
    expect(res.status).toBe(200);
    const data = await res.json();

    expect(data.name).toBe('Cheerios');
    expect(data.brand).toBe('General Mills');
    expect(data.calories).toBe(100);
    expect(data.protein).toBe(3);
    expect(data.carbs).toBe(20);
    expect(data.fat).toBe(2);
    expect(data.confidence).toBe('high');
    expect(data.error).toBeNull();
  });

  it('clamps extreme values', async () => {
    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: '{}' }],
    });
    mockParseAIJson.mockReturnValue({
      name: 'Bad data',
      brand: null,
      servingSize: null,
      calories: 99999,
      protein: -5,
      carbs: 50,
      fat: 20,
      confidence: 'low',
      warning: null,
      error: null,
    });

    const res = await POST(makeRequest({ image: FAKE_IMAGE }));
    const data = await res.json();

    expect(data.calories).toBe(10000); // clamped to max
    expect(data.protein).toBe(0); // clamped to min
  });

  it('returns error for non-food image', async () => {
    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: '{}' }],
    });
    mockParseAIJson.mockReturnValue({
      name: null,
      brand: null,
      servingSize: null,
      calories: null,
      protein: null,
      carbs: null,
      fat: null,
      confidence: 'low',
      warning: null,
      error: 'This is not a food product photo',
    });

    const res = await POST(makeRequest({ image: FAKE_IMAGE }));
    const data = await res.json();

    expect(data.error).toBe('This is not a food product photo');
    expect(data.calories).toBeNull();
  });

  it('handles AI response parsing failure', async () => {
    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: 'not json at all' }],
    });
    mockParseAIJson.mockImplementation(() => {
      throw new Error('JSON parse error');
    });

    const res = await POST(makeRequest({ image: FAKE_IMAGE }));
    const data = await res.json();

    expect(data.error).toBe('Failed to parse AI response');
    expect(data.calories).toBeNull();
  });

  it('handles non-text AI response', async () => {
    mockCreate.mockResolvedValue({
      content: [{ type: 'image', source: {} }],
    });

    const res = await POST(makeRequest({ image: FAKE_IMAGE }));
    const data = await res.json();

    expect(data.error).toBe('Failed to get text response from AI');
  });

  it('sends image to Claude with correct format', async () => {
    mockCreate.mockResolvedValue({
      content: [{ type: 'text', text: '{}' }],
    });
    mockParseAIJson.mockReturnValue({
      name: null, brand: null, servingSize: null,
      calories: null, protein: null, carbs: null, fat: null,
      confidence: 'low', warning: null, error: null,
    });

    await POST(makeRequest({ image: FAKE_IMAGE }));

    expect(mockCreate).toHaveBeenCalledOnce();
    const callArgs = mockCreate.mock.calls[0][0];
    expect(callArgs.max_tokens).toBe(512);
    // Should have image + text content
    const content = callArgs.messages[0].content;
    expect(content).toHaveLength(2);
    expect(content[0].type).toBe('image');
    expect(content[0].source.type).toBe('base64');
    expect(content[1].type).toBe('text');
  });
});
