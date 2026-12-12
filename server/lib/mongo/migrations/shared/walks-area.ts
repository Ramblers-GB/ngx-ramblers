export const DEFAULT_WALKS_AREA = "walks";

export function walksAreaOrDefault(area: string): string {
  return area?.trim() || DEFAULT_WALKS_AREA;
}
