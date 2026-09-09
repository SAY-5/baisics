import { z } from 'zod';

const ExerciseSchema = z.object({
  exerciseLibraryId: z.string().uuid(),
  name: z.string().min(1),
  sets: z.number().int().min(1).max(20),
  measureType: z.enum(['REPS', 'TIME', 'DISTANCE']),
  measureValue: z.number().min(1),
  restPeriod: z.number().int().min(0).max(600).optional(),
  sortOrder: z.number().int(),
});

const WorkoutSchema = z.object({
  name: z.string().min(1),
  focus: z.string().min(1),
  dayNumber: z.number().int().min(1),
  exercises: z.array(ExerciseSchema).min(1),
});

const PhaseSchema = z.object({
  name: z.string().trim().min(1, 'Phase name is required').max(100),
  durationWeeks: z.number().int().min(1).max(12),
  workouts: z.array(WorkoutSchema).min(1, 'At least one workout is required'),
});

export const ProgramSchema = z.object({
  name: z.string().min(1, 'Program name is required'),
  description: z.string().optional(),
  goal: z.string().optional(),
  daysPerWeek: z.number().int().min(1).max(7),
  // Retain the original field for existing single-phase callers.
  workouts: z.array(WorkoutSchema).min(1, 'At least one workout is required'),
  phases: z.array(PhaseSchema).min(1).optional(),
});

export type ProgramFormData = z.infer<typeof ProgramSchema>;
export type PhaseFormData = z.infer<typeof PhaseSchema>;
export type WorkoutFormData = z.infer<typeof WorkoutSchema>;
export type ExerciseFormData = z.infer<typeof ExerciseSchema>;

export function getProgramPhases(data: ProgramFormData) {
  return data.phases ?? [{
    name: undefined,
    durationWeeks: undefined,
    workouts: data.workouts,
  }];
}
