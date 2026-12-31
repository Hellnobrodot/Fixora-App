export type Creative = {
  id: string;
  kind: string;
  title: string;
  cover?: string;
};
export const kinds = [
  "All",
  "Posts",
  "Videos",
  "Products",
  "Services",
  "Classes",
  "Courses",
  "Upcoming",
  "Live",
];
export function category(c: Creative) {
  if (c.kind === "Post")
    return /\.(mp4|m4v|mov|webm|m3u8)(?:[?#].*)?$/i.test(c.cover || "")
      ? "Videos"
      : "Posts";
  return (
    (
      {
        Product: "Products",
        Service: "Services",
        Class: "Classes",
        Course: "Courses",
        Tutorial: "Courses",
        Announcement: "Upcoming",
        Live: "Live",
      } as Record<string, string>
    )[c.kind] || c.kind
  );
}
export function matching(items: Creative[], kind: string, q: string) {
  const term = q.trim().toLowerCase();
  return items.filter(
    (x) =>
      (kind === "All" || category(x) === kind) &&
      [x.title, x.kind, category(x)].join(" ").toLowerCase().includes(term),
  );
}
export function openGoal(c?: Creative) {
  return (
    (
      {
        Products: "More product visits",
        Services: "More service visits",
        Courses: "More course visits",
        Classes: "More class visits",
        Live: "More live viewers",
        Upcoming: "More event visits",
        Videos: "More video views",
        Posts: "More post views",
      } as Record<string, string>
    )[c ? category(c) : ""] || "More content views"
  );
}
