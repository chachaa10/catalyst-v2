export type AppPath = "admin";

export function toAppPath(path: string): AppPath;
export function toAppPath(path: string) {
  return path.replace(/^\//u, "");
}
