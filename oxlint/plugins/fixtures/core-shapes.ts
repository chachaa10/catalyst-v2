export interface Base {
  active: boolean;
  id: string;
}

export interface Other {
  tag: string;
}

export type AliasArray = Base[];

export type AliasNullable = Base | null;

export type Intersection = { a: string; b: number } & Other;

export interface ExtendsBase extends Base {
  extra: number;
}

export interface WithComments {
  id: string;

  name: string;
}
