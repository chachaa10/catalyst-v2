import { updateCourseHoursSchema } from "@catalyst-v2/core/academics/contract";
import { z } from "zod";

/**
 * One course row of ADM-SC-025. The row holds the course that it saves, so the
 * action reads the target from the form.
 */
export const courseHoursSchema = updateCourseHoursSchema.extend({
  id: z.string().trim().min(1, "Select a course."),
});

export type CourseHoursForm = z.infer<typeof courseHoursSchema>;
