// UI side of the cover-image allowlist: one source of truth shared with the importers (scripts/lib/image-hosts.ts).
// Rule: AGENTS.md #6 – hotlink from the official store only, show the credit, never keep copies in the repo.
export { ALL_IMAGE_HOSTS, IMAGE_CREDIT, IMAGE_HOSTS, imageFromUrl, isAllowedImageUrl, makeImage, parseImage } from "../../scripts/lib/image-hosts";
export type { GameImage, ImageSource } from "../../scripts/lib/image-hosts";
