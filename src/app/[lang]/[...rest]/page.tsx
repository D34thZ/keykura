import { notFound } from "next/navigation";

// Any URL that matches no page ends here so the 404 is rendered inside the language layout ([lang]/not-found.tsx).
// The proxy also rewrites unknown /games/<slug> here, because with Cache Components a notFound() inside the
// slug page would run after the shell is sent (HTTP 200).
export function generateStaticParams() {
  return [{ rest: ["not-found"] }];
}

export default function CatchAll() {
  notFound();
}
