import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { AlertTriangle, Check, Trash2, X } from "lucide-react";
import { PageIntro } from "@/components/sample-badge";
import { API } from "@/lib/vouch-data";

export const Route = createFileRoute("/profile")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Your profile — Vouch" },
      {
        name: "description",
        content:
          "Optionally add your CV, skills, schools and employers to improve your Vouch Smarter Fit assessment.",
      },
      { property: "og:title", content: "Your Vouch profile" },
      {
        property: "og:description",
        content: "Optional details that sharpen your fit assessment.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Profile,
});

const field =
  "w-full rounded-xl border bg-background px-4 py-2.5 outline-hidden focus:ring-2 focus:ring-ring";

function Profile() {
  const [phone, setPhone] = useState("");
  const [schools, setSchools] = useState("");
  const [employers, setEmployers] = useState("");
  const [skills, setSkills] = useState("");
  const [cvSummary, setCvSummary] = useState("");
  const [cvFileName, setCvFileName] = useState("");
  const [cvPdfBase64, setCvPdfBase64] = useState("");
  const [cvMimeType, setCvMimeType] = useState("application/pdf");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [warningMessage, setWarningMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [profileToken, setProfileToken] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  function getStoredToken(rawPhone: string): string {
    if (profileToken) return profileToken;
    try {
      const key = `vouch_profile_tok_${rawPhone.replace(/[^\d+]/g, "")}`;
      return window.sessionStorage.getItem(key) ?? "";
    } catch {
      return "";
    }
  }

  function storeToken(rawPhone: string, tok: string) {
    setProfileToken(tok);
    try {
      const key = `vouch_profile_tok_${rawPhone.replace(/[^\d+]/g, "")}`;
      window.sessionStorage.setItem(key, tok);
    } catch {
      // Ignore restricted storage
    }
  }

  function clearSelectedFile() {
    setCvFileName("");
    setCvPdfBase64("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) {
      clearSelectedFile();
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setErrorMessage("Please choose a PDF or TXT file under 4 MB.");
      clearSelectedFile();
      return;
    }
    setErrorMessage("");
    setWarningMessage("");
    setCvFileName(file.name);
    setCvMimeType(file.type || "application/pdf");
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const comma = result.indexOf(",");
      setCvPdfBase64(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.readAsDataURL(file);
  }

  async function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleanPhone = phone.trim();
    if (!cleanPhone.startsWith("+") || cleanPhone.replace(/\D/g, "").length < 8) {
      setErrorMessage(
        "Please include your country code starting with + (e.g. +1 415 555 0199, +36..., or +92...) so this matches your text thread.",
      );
      return;
    }
    setErrorMessage("");
    setWarningMessage("");
    setStatusMessage("");
    setSaving(true);
    try {
      const existingToken = getStoredToken(cleanPhone);
      const res = await fetch(API.profile, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(existingToken ? { Authorization: `Bearer ${existingToken}` } : {}),
        },
        body: JSON.stringify({
          phone: cleanPhone,
          schools,
          employers,
          skills,
          cvSummary,
          ...(existingToken ? { profileToken: existingToken } : {}),
          ...(cvFileName ? { cvFileName } : {}),
          ...(cvPdfBase64 ? { cvPdfBase64, cvMimeType } : {}),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        profileToken?: string;
        cvExtracted?: boolean;
        cvWarning?: string;
        needsPaste?: boolean;
        extractedSkills?: string[];
        skillsCount?: number;
        schoolsCount?: number;
      };
      if (!res.ok || !data.ok) {
        if (data.needsPaste) {
          // Clear the unreadable PDF so the user can paste their CV text and retry immediately
          clearSelectedFile();
        }
        setErrorMessage(data.error ?? "Could not save your profile. Please check your number.");
        return;
      }
      if (data.profileToken) {
        storeToken(cleanPhone, data.profileToken);
      }
      const extractedNote =
        data.cvExtracted && data.extractedSkills && data.extractedSkills.length > 0
          ? ` Extracted from your PDF: ${data.extractedSkills.slice(0, 6).join(", ")} (raw PDF discarded for privacy).`
          : data.cvExtracted
            ? " Your CV was read and the raw PDF was discarded immediately for privacy."
            : "";
      setStatusMessage(
        `Saved! Your Smarter Fit score and connector matches now use your ${data.skillsCount ?? 0} saved skill(s) and background.${extractedNote}`,
      );
      if (data.cvWarning) {
        setWarningMessage(
          `Your details were saved, but we couldn't read the attached PDF: ${data.cvWarning}`,
        );
      }
      clearSelectedFile();
    } catch {
      setErrorMessage("Network error while saving your profile. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!phone.trim()) {
      setErrorMessage("Enter your mobile number above to delete your saved profile.");
      return;
    }
    setErrorMessage("");
    setStatusMessage("");
    setDeleting(true);
    try {
      const cleanPhone = phone.trim();
      const tok = getStoredToken(cleanPhone);
      const tokenParam = tok ? `&token=${encodeURIComponent(tok)}` : "";
      const res = await fetch(
        `${API.profile}?phone=${encodeURIComponent(cleanPhone)}${tokenParam}`,
        {
          method: "DELETE",
          ...(tok ? { headers: { Authorization: `Bearer ${tok}` } } : {}),
        },
      );
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setErrorMessage(data.error ?? "Could not delete profile.");
        return;
      }
      setProfileToken("");
      setSchools("");
      setEmployers("");
      setSkills("");
      setCvSummary("");
      clearSelectedFile();
      setStatusMessage("Done — your saved profile and CV summary have been permanently deleted.");
    } catch {
      setErrorMessage("Network error while deleting your profile.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-5 py-14">
      <PageIntro eyebrow="Optional · Smarter Fit" title="Make your fit sharper">
        You can already get referred by text. Adding your real skills, extra schools/employers, or a
        short CV summary here gives you an honest fit score and stronger connector matches.
      </PageIntro>
      <form
        onSubmit={(e) => void handleSave(e)}
        className="mt-10 space-y-5 rounded-3xl border bg-card p-6 md:p-8"
      >
        <label className="block text-sm font-medium">
          Mobile number you text Vouch from
          <input
            required
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+1 415 555 0199"
            className={`${field} mt-1`}
          />
          <span className="mt-1 block text-xs font-normal text-muted-foreground">
            Include country code (e.g. +1, +36, +92) so this links cleanly to your iMessage/SMS
            thread.
          </span>
        </label>
        <label className="block text-sm font-medium">
          Skills &amp; tech stack
          <input
            value={skills}
            onChange={(e) => setSkills(e.target.value)}
            placeholder="e.g. React, TypeScript, Figma, SQL, 3 yrs frontend"
            className={`${field} mt-1`}
          />
        </label>
        <label className="block text-sm font-medium">
          Other schools
          <input
            value={schools}
            onChange={(e) => setSchools(e.target.value)}
            placeholder="e.g. LUMS, IBA Karachi"
            className={`${field} mt-1`}
          />
        </label>
        <label className="block text-sm font-medium">
          Other employers
          <input
            value={employers}
            onChange={(e) => setEmployers(e.target.value)}
            placeholder="e.g. Careem, Daraz"
            className={`${field} mt-1`}
          />
        </label>
        <label className="block text-sm font-medium">
          CV (PDF, optional — max 4 MB)
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.txt"
            onChange={handleFileChange}
            className={`${field} mt-1`}
          />
          {cvFileName && (
            <span className="mt-1.5 flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="truncate">Attached: {cvFileName}</span>
              <button
                type="button"
                onClick={clearSelectedFile}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium text-foreground hover:bg-muted"
              >
                <X className="h-3 w-3" /> Remove file
              </button>
            </span>
          )}
          <span className="mt-1 block text-xs font-normal text-muted-foreground">
            Vouch reads your skills, schools, and projects from the PDF, then discards the raw PDF
            immediately for privacy.
          </span>
        </label>
        <label className="block text-sm font-medium">
          Short CV summary or key projects
          <textarea
            rows={4}
            value={cvSummary}
            onChange={(e) => setCvSummary(e.target.value)}
            placeholder="Paste 2–4 CV bullets or highlight your biggest shipped projects…"
            className={`${field} mt-1`}
          />
        </label>
        {errorMessage && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {errorMessage}
          </p>
        )}
        {warningMessage && (
          <p
            role="status"
            className="flex items-start gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-200"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {warningMessage}
          </p>
        )}
        {statusMessage && (
          <p className="flex items-center gap-2 rounded-2xl bg-primary/10 px-4 py-3 text-sm font-medium text-primary">
            <Check className="h-4 w-4 shrink-0" /> {statusMessage}
          </p>
        )}
        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-full bg-primary py-3 font-medium text-primary-foreground disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save profile"}
        </button>
      </form>
      <div className="mt-8 rounded-3xl bg-secondary p-6">
        <h2 className="font-display text-xl font-semibold">Delete my data</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Text DELETE to Vouch at any time — or delete your saved profile here — and we immediately
          remove your CV summary and profile.
        </p>
        <button
          type="button"
          disabled={deleting}
          onClick={() => void handleDelete()}
          className="mt-4 inline-flex items-center gap-2 rounded-full border bg-background px-4 py-2 text-xs font-medium hover:bg-muted disabled:opacity-50"
        >
          <Trash2 className="h-3.5 w-3.5" />
          {deleting ? "Deleting…" : "Delete my saved profile"}
        </button>
      </div>
    </div>
  );
}
