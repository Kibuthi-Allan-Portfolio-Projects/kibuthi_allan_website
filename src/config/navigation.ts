/** Primary navigation. `ready: false` pages are labelled draft in the UI. */
export const NAV_ITEMS = [
  {
    href: "/",
    label: "Home",
    ready: true,
    icon: "M4 11 12 4l8 7v9h-5v-6H9v6H4z",
  },
  {
    href: "/projects",
    label: "Projects",
    ready: false,
    icon: "M3 6h6l2 2h10v11H3z",
  },
  {
    href: "/blog",
    label: "Blog",
    ready: false,
    icon: "M5 4h14v16H5zm3 4v2h8V8zm0 4v2h8v-2z",
  },
  {
    href: "/contact",
    label: "Contact",
    ready: false,
    icon: "M3 6h18v12H3zm2 2 7 5 7-5z",
  },
] as const;
/** Ignores a trailing slash, so "/projects/" still matches "/projects". */
export function isCurrent(href: string, pathname: string): boolean {
  return (pathname.replace(/\/$/, "") || "/") === href;
}
