interface CourseLabelSource {
  courseCode: string;
  id: string;
  sectionCode: string;
}

export interface SectionAssignment {
  sectionCode: string;
  courseCodes: string[];
}

export const courseLabel = (courses: CourseLabelSource[], id: string) => {
  const course = courses.find((item) => item.id === id);
  return course === undefined
    ? id
    : `${course.courseCode} · ${course.sectionCode}`;
};

export const allCoursesSelected = (
  courses: CourseLabelSource[],
  selected: string[]
) => courses.length > 0 && selected.length === courses.length;

export const groupBySection = (
  courses: CourseLabelSource[],
  ids: string[]
): SectionAssignment[] => {
  const sections = new Map<string, string[]>();
  for (const id of ids) {
    const course = courses.find((item) => item.id === id);
    if (course === undefined) {
      continue;
    }
    const courseCodes = sections.get(course.sectionCode) ?? [];
    courseCodes.push(course.courseCode);
    sections.set(course.sectionCode, courseCodes);
  }
  return [...sections.entries()].map(([sectionCode, courseCodes]) => ({
    courseCodes: [...new Set(courseCodes)],
    sectionCode,
  }));
};
