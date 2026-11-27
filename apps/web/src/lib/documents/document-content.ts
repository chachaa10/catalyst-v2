/**
 * The heading model for the school documents. The pages hold the wording and
 * this module holds the shape, so a section keeps one id for its contents link
 * and its heading.
 */
export interface DocumentSection {
  /** The anchor id. Keep it short and stable. */
  id: string;
  title: string;
  paragraphs?: readonly string[];
  bullets?: readonly string[];
  /** The sentence that closes a section. It is not legal text. */
  note?: string;
  /** The small label above the note. The default names a school input. */
  noteLabel?: string;
}

export interface SchoolDocument {
  title: string;
  version: string;
  updated: string;
  summary: string;
  sections: readonly DocumentSection[];
}
