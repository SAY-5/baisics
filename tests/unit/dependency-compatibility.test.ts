import { afterEach, expect, it, vi } from 'vitest';
import nodemailer from 'nodemailer';
import { generateWorkoutPDF } from '@/utils/pdf';
import { sendEmail } from '@/lib/email';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

it('exports every workout phase through jsPDF without opening a browser', async () => {
  vi.useFakeTimers();
  const open = vi.fn();
  vi.stubGlobal('window', { open });
  const createUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:synthetic-program');
  const revokeUrl = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
    name: 'Synthetic program',
    description: 'Two training phases',
    workoutPlans: ['Build', 'Recovery'].map(name => ({
      nutrition: { dailyCalories: 2000, macros: { protein: 100, carbs: 250, fats: 65 } },
      phaseExpectations: 'Synthetic expectations',
      phaseKeyPoints: ['Synthetic phase note'],
      workouts: [{
        name: `${name} workout`, dayNumber: 1, focus: 'Strength',
        exercises: [{ name: `${name} exercise`, sets: 3, reps: 10, restPeriod: 60 }],
      }],
    })),
  }), { headers: { 'content-type': 'application/json' } })));

  await generateWorkoutPDF('synthetic-program');

  expect(createUrl).toHaveBeenCalledOnce();
  const blob = createUrl.mock.calls[0][0] as Blob;
  const pdf = Buffer.from(await blob.arrayBuffer()).toString('latin1');
  expect(blob.type).toBe('application/pdf');
  expect(pdf.startsWith('%PDF-')).toBe(true);
  expect(pdf).toContain('Build exercise');
  expect(pdf).toContain('Recovery exercise');
  expect(open).toHaveBeenCalledWith('blob:synthetic-program', '_blank');
  vi.advanceTimersByTime(100);
  expect(revokeUrl).toHaveBeenCalledWith('blob:synthetic-program');
});

it('builds application email with Nodemailer using an in-memory transport', async () => {
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('EMAIL_SERVER_USER', 'synthetic-user');
  vi.stubEnv('EMAIL_SERVER_PASSWORD', 'synthetic-password');
  const transport = nodemailer.createTransport({ streamTransport: true, buffer: true });
  const send = vi.spyOn(transport, 'sendMail');
  const create = vi.spyOn(nodemailer, 'createTransport').mockReturnValue(transport);

  const result = await sendEmail({
    to: 'synthetic@example.invalid', subject: 'Synthetic workout',
    text: 'Synthetic program reminder.',
  });

  expect(result.success).toBe(true);
  expect(create).toHaveBeenCalledWith(expect.objectContaining({
    port: 587, secure: false, pool: true,
    auth: { user: 'synthetic-user', pass: 'synthetic-password' },
  }));
  const rendered = await send.mock.results[0].value;
  expect(rendered.message.toString()).toContain('To: synthetic@example.invalid');
  expect(rendered.message.toString()).toContain('Subject: Synthetic workout');
  expect(rendered.message.toString()).toContain('Synthetic program reminder.');
  transport.close();
});
