import type { Database } from "../../src/index";
import {
  COURSE_CODES,
  DEFAULT_OJT_HOURS,
  INSTITUTION_NAME,
  PROGRAMS,
  SECTIONS,
} from "./fixtures";
import type {
  Academics,
  CourseView,
  ProgramView,
  SectionCourseView,
  SectionView,
  SeedPeople,
  TermView,
} from "./types";
import { addDays, getOrThrow, newId } from "./utils";

const termFixture = (now: Date): TermView => {
  const startYear =
    now.getUTCMonth() >= 5 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;

  return {
    code: `${startYear}-${startYear + 1}-1`,
    id: newId(),
    name: `AY ${startYear}-${startYear + 1} First Semester`,
  };
};

export const seedAcademics = async (
  db: Database,
  people: SeedPeople,
  now: Date,
  options: { syntheticTargets: boolean }
): Promise<Academics> => {
  const institutionId = newId();

  await db.institution.create({
    data: {
      id: institutionId,
      name: INSTITUTION_NAME,
      timeZone: "Asia/Manila",
    },
  });

  const programs = new Map<string, ProgramView>();
  const programRows = PROGRAMS.map((program) => {
    const id = newId();
    const hasTarget =
      (program.code === "bsis" || options.syntheticTargets) &&
      "ojtTargetMinutes" in program;

    programs.set(program.code, { code: program.code, id, name: program.name });

    return {
      code: program.code,
      id,
      institutionId,
      name: program.name,
      ojtStartYear: program.ojtStartYear,
      ojtTargetMinutes: hasTarget ? program.ojtTargetMinutes : null,
    };
  });

  await db.program.createMany({ data: programRows });

  const courses = new Map<string, CourseView>();
  const courseRows = [];

  for (const program of PROGRAMS) {
    const programView = getOrThrow(programs, program.code);

    for (const code of COURSE_CODES) {
      const id = newId();
      courses.set(`${program.code}:${code}`, {
        code,
        id,
        programId: programView.id,
      });
      courseRows.push({
        code,
        defaultHours: DEFAULT_OJT_HOURS,
        id,
        name: "On-the-Job Training",
        programId: programView.id,
      });
    }
  }

  await db.practicumCourse.createMany({ data: courseRows });

  const term = termFixture(now);

  await db.term.create({
    data: {
      code: term.code,
      endsAt: addDays(now, 45),
      id: term.id,
      institutionId,
      name: term.name,
      startsAt: addDays(now, -90),
      state: "active",
    },
  });

  const sections = new Map<string, SectionView>();
  const sectionRows = SECTIONS.map((section) => {
    const id = newId();
    const program = getOrThrow(programs, section.programCode);

    sections.set(section.code, {
      code: section.code,
      id,
      programId: program.id,
      termId: term.id,
      yearLevel: section.yearLevel,
    });

    return {
      code: section.code,
      id,
      programId: program.id,
      termId: term.id,
      yearLevel: section.yearLevel,
    };
  });

  await db.section.createMany({ data: sectionRows });

  const adviserByKey = new Map(
    people.advisers.map((adviser) => [adviser.fixture.key, adviser.user.id])
  );
  const sectionCourses = new Map<string, SectionCourseView>();
  const sectionCourseRows = SECTIONS.map((section) => {
    const id = newId();
    const course = getOrThrow(
      courses,
      `${section.programCode}:${section.courseCode}`
    );
    const sectionView = getOrThrow(sections, section.code);

    sectionCourses.set(`${section.code}:${section.courseCode}`, {
      adviserId: getOrThrow(adviserByKey, section.adviserKey),
      id,
      practicumCourseId: course.id,
      sectionId: sectionView.id,
    });

    return {
      adviserId: getOrThrow(adviserByKey, section.adviserKey),
      id,
      practicumCourseId: course.id,
      sectionId: sectionView.id,
    };
  });

  await db.sectionCourse.createMany({ data: sectionCourseRows });

  return {
    courses,
    institutionId,
    programs,
    sectionCourses,
    sections,
    term,
  };
};
