import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { PageIntro, SampleBadge } from "@/components/sample-badge";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [
      { title: "Your profile — Vouch" },
      { name: "description", content: "Optionally add your CV, schools and employers to improve your Vouch fit assessment." },
      { property: "og:title", content: "Your Vouch profile" },
      { property: "og:description", content: "Optional details that sharpen your fit assessment." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Profile,
});

const field = "w-full rounded-xl border bg-background px-4 py-2.5 outline-hidden focus:ring-2 focus:ring-ring";

function Profile() {
  const [saved, setSaved] = useState(false);
  return (
    <div className="mx-auto max-w-3xl px-5 py-14">
      <PageIntro eyebrow="Optional" title="Make your fit sharper">
        You can already get referred by text. Adding more here just helps Vouch match you better. You'll reach this page from a secure link we text you.
      </PageIntro>
      <form onSubmit={(e) => { e.preventDefault(); setSaved(true); }} className="mt-10 space-y-5 rounded-3xl border bg-card p-6 md:p-8">
        <SampleBadge>Preview — saving opens in v0.4</SampleBadge>
        <label className="block text-sm font-medium">CV (PDF)<input type="file" accept="application/pdf" className={`${field} mt-1`} /></label>
        <label className="block text-sm font-medium">Other schools<input placeholder="e.g. LUMS, IBA Karachi" className={`${field} mt-1`} /></label>
        <label className="block text-sm font-medium">Other employers<input placeholder="e.g. Careem, Daraz" className={`${field} mt-1`} /></label>
        <label className="block text-sm font-medium">Skills and experience<textarea rows={4} placeholder="Figma, UX research, 4 years in product design…" className={`${field} mt-1`} /></label>
        <button type="submit" className="w-full rounded-full bg-primary py-3 font-medium text-primary-foreground">Save profile</button>
        {saved && <p className="text-center text-sm text-muted-foreground">Preview only — nothing was stored.</p>}
      </form>
      <div className="mt-8 rounded-3xl bg-secondary p-6">
        <h2 className="font-display text-xl font-semibold">Delete my data</h2>
        <p className="mt-1 text-sm text-muted-foreground">Text DELETE to Vouch at any time and we remove your CV and profile. Uploaded CVs are deleted after the event ends anyway.</p>
      </div>
    </div>
  );
}
