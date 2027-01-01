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
  /** user's id */
  id: string;
  /* note */
  name: string;
}

export interface OneMemberBase {
  id: string;
}

export interface ChildOfOneMember extends OneMemberBase {
  a: string;
  b: number;
}

interface UnresolvedBase {
  hidden: boolean;
}

export interface MixedBases extends OneMemberBase, UnresolvedBase {
  a: string;
  b: number;
}

export interface GenericBase<T> {
  value: T;
}

export interface WithGenericBase extends GenericBase<string> {
  a: string;
  b: number;
}
