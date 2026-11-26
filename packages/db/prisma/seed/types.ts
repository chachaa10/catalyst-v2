import type { Database } from "../../src/index";
import type {
  AdviserFixture,
  ApplicationFixture,
  AuditorFixture,
  CompanyFixture,
  EmployerFixture,
  PostingFixture,
  StudentFixture,
} from "./fixtures";

export interface AccountView {
  email: string;
  id: string;
  name: string;
}

export interface ProgramView {
  code: string;
  id: string;
  name: string;
}

export interface CourseView {
  code: string;
  id: string;
  programId: string;
}

export interface TermView {
  code: string;
  id: string;
  name: string;
}

export interface SectionView {
  code: string;
  id: string;
  programId: string;
  termId: string;
  yearLevel: number;
}

export interface SectionCourseView {
  adviserId: string;
  id: string;
  practicumCourseId: string;
  sectionId: string;
}

export interface StudentView {
  enrollmentId: string;
  fixture: StudentFixture;
  profileId: string;
  programId: string;
  section: SectionView;
  sectionCourse: SectionCourseView;
  user: AccountView;
}

export interface CompanyView {
  employer: AccountView;
  fixture: CompanyFixture;
  id: string;
}

export interface PostingView {
  companyId: string;
  createdById: string;
  fixture: PostingFixture;
  id: string;
  programId: string;
}

export interface ApplicationView {
  coverLetterDocumentId?: string;
  fixture: ApplicationFixture;
  id: string;
  posting: PostingView;
  resumeDocumentId: string;
  student: StudentView;
}

export interface EmployerView {
  company: CompanyView;
  fixture: EmployerFixture;
  membershipId: string;
  user: AccountView;
}

/** A placement that the seed created, with its clearance and route. */
export interface PlacementView {
  clearanceId: string;
  company: CompanyView | null;
  id: string;
  student: StudentView;
  supervisorName: string;
}

export interface SeedPeople {
  admin: AccountView;
  advisers: { fixture: AdviserFixture; user: AccountView }[];
  auditors: { fixture: AuditorFixture; user: AccountView }[];
  employers: { fixture: EmployerFixture; user: AccountView }[];
  students: { fixture: StudentFixture; user: AccountView }[];
}

export interface Academics {
  courses: Map<string, CourseView>;
  institutionId: string;
  programs: Map<string, ProgramView>;
  sectionCourses: Map<string, SectionCourseView>;
  sections: Map<string, SectionView>;
  term: TermView;
}

export interface SeedContext {
  academics: Academics;
  companies: Map<string, CompanyView>;
  db: Database;
  employers: EmployerView[];
  now: Date;
  people: SeedPeople;
  students: StudentView[];
}
