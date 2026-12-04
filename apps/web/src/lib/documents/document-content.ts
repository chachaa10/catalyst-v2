export interface DocumentSection {
  id: string;
  title: string;
  paragraphs?: readonly string[];
  bullets?: readonly string[];

  note?: string;

  noteLabel?: string;
}

export interface SchoolDocument {
  title: string;
  version: string;
  updated: string;
  summary: string;
  sections: readonly DocumentSection[];
}
