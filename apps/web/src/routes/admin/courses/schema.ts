import { updateCourseHoursSchema } from "@catalyst-v2/core/academics/contract";
import { z } from "zod";

export const courseHoursSchema = updateCourseHoursSchema.extend({
  id: z.string().trim().min(1, "Select a course."),
});

export type CourseHoursForm = z.infer<typeof courseHoursSchema>;

export const courseHoursDraftSchema = z.object({
  hours: z
    .string()
    .trim()
    .min(1, "Enter the hours.")
    .refine(
      (value) => /^\d+$/u.test(value),
      "The hours must be a whole number."
    )
    .refine(
      (value) => Number(value) <= 1000,
      "Keep the hours at 1000 or fewer."
    ),
  id: z.string().min(1, "Select a course."),
});
