import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { FormAlert } from "@/components/auth/form-alert";
import { ConfirmDialog } from "@/components/desk/kit";
import { DeskAccessList } from "@/components/staff/desk-access";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { saveErrorMessage } from "@/components/form-dialog";
import {
  canAssignOrgAdmin,
  canCreateGeneralAdmin,
  ORG_IDS,
  type OrgSlug,
  staffWritableOrgSlugs,
} from "@/lib/access";
import { useSession } from "@/lib/auth/session";
import { STAFF_DEMO_PASSWORD } from "@/lib/staff/credentials";
import { useCreateStaff } from "@/lib/staff/queries";
import { categoryLabel, conferenceRoleLabel, inferStaffCategory } from "@/lib/staff/sections";
import {
  CONFERENCE_ROLES,
  STAFF_CATEGORIES,
  type ConferenceRole,
  type StaffCategory,
  type StaffMembershipDraft,
  type StaffRole,
} from "@/lib/staff/types";

const fieldClass = "h-9 w-full rounded-lg border bg-background/60 px-2 text-sm";

const draftSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(120),
  email: z.string().trim().email("Enter a valid email."),
  phone: z.string().max(40),
  affiliation: z.string().max(200),
});

export function NewPersonPanel({
  onClose,
  onProvisioned,
}: {
  onClose: () => void;
  onProvisioned: (info: { name: string; email: string; password: string; demo: boolean }) => void;
}) {
  const session = useSession();
  const create = useCreateStaff();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [category, setCategory] = useState<StaffCategory>("other");
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [affiliation, setAffiliation] = useState("");
  const [conferenceRole, setConferenceRole] = useState<ConferenceRole | null>(null);
  const [memberships, setMemberships] = useState<StaffMembershipDraft[]>([]);
  const [demoPassword, setDemoPassword] = useState(true);
  const [isGeneralAdmin, setIsGeneralAdmin] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; email?: string }>({});
  const [submitError, setSubmitError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const [discardOpen, setDiscardOpen] = useState(false);
  const dirty =
    name.trim() !== "" ||
    email.trim() !== "" ||
    phone.trim() !== "" ||
    affiliation.trim() !== "" ||
    categoryTouched ||
    conferenceRole !== null ||
    memberships.length > 0 ||
    !demoPassword ||
    isGeneralAdmin;

  const requestClose = () => {
    if (create.isPending) return;
    if (dirty) setDiscardOpen(true);
    else onClose();
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || create.isPending || discardOpen) return;
      if (dirty) setDiscardOpen(true);
      else onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [create.isPending, dirty, discardOpen, onClose]);

  if (!session) return null;

  const writable = staffWritableOrgSlugs(session);
  const allowOrgAdmin = canAssignOrgAdmin(session);
  const allowGeneral = canCreateGeneralAdmin(session);
  const heading = name.trim() || "New person";
  const subtitle = email.trim() || "Creates a Convene account. Share the password yourself — it isn’t emailed.";

  const setDesk = (slug: OrgSlug, on: boolean) => {
    setMemberships((current) =>
      on
        ? [...current, { orgSlug: slug, orgId: ORG_IDS[slug], role: "member" }]
        : current.filter((membership) => membership.orgSlug !== slug),
    );
  };

  const setDeskRole = (slug: string, role: StaffRole) => {
    setMemberships((current) =>
      current.map((membership) => (membership.orgSlug === slug ? { ...membership, role } : membership)),
    );
  };

  const submit = async () => {
    const parsed = draftSchema.safeParse({ name, email, phone, affiliation });
    if (!parsed.success) {
      const next: { name?: string; email?: string } = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === "name" || key === "email") next[key] = issue.message;
      }
      setFieldErrors(next);
      return;
    }
    setFieldErrors({});
    setSubmitError(null);
    try {
      const result = await create.mutateAsync({
        name: parsed.data.name,
        email: parsed.data.email,
        phone: parsed.data.phone.trim() || null,
        type: category,
        conferenceRole,
        affiliation: parsed.data.affiliation.trim() || null,
        isGeneralAdmin,
        demoPassword,
        memberships,
      });
      toast.success("Created");
      onClose();
      if (result.provisionalPassword) {
        onProvisioned({
          name: result.user.name || result.user.email,
          email: result.user.email,
          password: result.provisionalPassword,
          demo: !!result.user.demo_password || demoPassword,
        });
      }
    } catch (error) {
      setSubmitError(error);
      setAttempt((n) => n + 1);
    }
  };

  return (
    <>
      <aside
        role="dialog"
        aria-labelledby="new-person-title"
        className="fixed inset-y-0 right-0 z-40 flex w-full max-w-[28rem] flex-col border-l border-white/10 bg-background/80 shadow-2xl backdrop-blur-[20px]"
      >
        <div className="flex items-start justify-between gap-3 border-b border-foreground/10 px-5 py-4">
          <div className="min-w-0">
            <p id="new-person-title" className="truncate font-heading text-2xl tracking-tight">
              {heading}
            </p>
            <p className="truncate text-sm text-muted-foreground">{subtitle}</p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="rounded-full"
            onClick={requestClose}
            aria-label="Close"
          >
            <X />
          </Button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-5 py-5">
          <FormAlert
            message={saveErrorMessage(
              submitError,
              "You don't have permission to manage this person.",
              "Couldn't save.",
            )}
            attempt={attempt}
          />

          <section className="flex flex-col gap-3">
            <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Details</h2>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Name</span>
              <input
                autoFocus
                className={fieldClass}
                value={name}
                autoComplete="off"
                onChange={(event) => setName(event.target.value)}
              />
              {fieldErrors.name ? <span className="text-xs text-destructive">{fieldErrors.name}</span> : null}
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Email</span>
              <input
                type="email"
                className={fieldClass}
                value={email}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                onChange={(event) => {
                  const value = event.target.value;
                  setEmail(value);
                  if (!categoryTouched) setCategory(inferStaffCategory(value));
                }}
              />
              {fieldErrors.email ? <span className="text-xs text-destructive">{fieldErrors.email}</span> : null}
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Phone (optional)
              </span>
              <input
                className={fieldClass}
                inputMode="tel"
                value={phone}
                autoComplete="off"
                onChange={(event) => setPhone(event.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Type</span>
              <select
                className={fieldClass}
                value={category}
                onChange={(event) => {
                  setCategoryTouched(true);
                  setCategory(event.target.value as StaffCategory);
                }}
              >
                {STAFF_CATEGORIES.map((value) => (
                  <option key={value} value={value}>
                    {categoryLabel(value)}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Affiliation (optional)
              </span>
              <input
                className={fieldClass}
                placeholder="University or organization"
                value={affiliation}
                autoComplete="off"
                onChange={(event) => setAffiliation(event.target.value)}
              />
            </label>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Account</h2>
            <div className="overflow-hidden rounded-2xl border border-foreground/10">
              <label className="flex items-center gap-3 px-3 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm">Demo password</span>
                  <span className="block text-xs text-muted-foreground">
                    Sets login to the shared password{" "}
                    <span className="font-mono text-foreground">{STAFF_DEMO_PASSWORD}</span>
                  </span>
                </span>
                <Switch checked={demoPassword} onCheckedChange={setDemoPassword} aria-label="Demo password" />
              </label>
              {allowGeneral ? (
                <label className="flex items-center gap-3 border-t border-foreground/10 px-3 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm">General admin</span>
                    <span className="block text-xs text-muted-foreground">
                      Cross-desk access without an org membership.
                    </span>
                  </span>
                  <Switch
                    checked={isGeneralAdmin}
                    onCheckedChange={setIsGeneralAdmin}
                    aria-label="General admin"
                  />
                </label>
              ) : null}
            </div>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Desks</h2>
            <DeskAccessList
              memberships={memberships}
              writable={writable}
              allowOrgAdmin={allowOrgAdmin}
              pending={create.isPending}
              onToggle={setDesk}
              onRole={setDeskRole}
            />
          </section>

          <label className="flex flex-col gap-1.5 text-sm">
            <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Conference role
            </span>
            <select
              className={fieldClass}
              value={conferenceRole ?? ""}
              disabled={create.isPending}
              onChange={(event) => {
                const value = event.target.value;
                setConferenceRole(value ? (value as ConferenceRole) : null);
              }}
            >
              <option value="">None</option>
              {CONFERENCE_ROLES.map((role) => (
                <option key={role} value={role}>
                  {conferenceRoleLabel(role)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="border-t border-foreground/10 px-5 py-4">
          <Button
            type="button"
            className="w-full rounded-full"
            disabled={create.isPending}
            onClick={() => void submit()}
          >
            {create.isPending ? "Creating…" : "Create"}
          </Button>
        </div>
      </aside>
      <ConfirmDialog
        open={discardOpen}
        onOpenChange={setDiscardOpen}
        title="Discard this person?"
        description="What you entered won't be saved."
        confirmLabel="Discard"
        onConfirm={() => {
          setDiscardOpen(false);
          onClose();
        }}
      />
    </>
  );
}
