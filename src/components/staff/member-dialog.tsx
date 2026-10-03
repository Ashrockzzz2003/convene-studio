import { zodResolver } from "@hookform/resolvers/zod";
import { useMemo, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { FormAlert } from "@/components/auth/form-alert";
import { ConfirmDialog } from "@/components/desk/kit";
import {
  FormDialog,
  FormDialogBody,
  saveErrorMessage,
  useFormDialog,
} from "@/components/form-dialog";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  canAssignOrgAdmin,
  canCreateGeneralAdmin,
  ORG_IDS,
  ORG_SLUGS,
  type OrgSlug,
  staffWritableOrgSlugs,
} from "@/lib/access";
import { useSession } from "@/lib/auth/session";
import { useCreateStaff, useDeleteStaff, useUpdateStaff } from "@/lib/staff/queries";
import {
  categoryLabel,
  conferenceRoleLabel,
  deskName,
  inferStaffCategory,
  membershipsOf,
  normalizeRole,
  staffCategory,
} from "@/lib/staff/sections";
import {
  CONFERENCE_ROLES,
  STAFF_CATEGORIES,
  type ConferenceRole,
  type StaffCategory,
  type StaffMembershipDraft,
  type StaffRole,
  type StaffUser,
} from "@/lib/staff/types";
import { STAFF_DEMO_PASSWORD } from "@/lib/staff/credentials";
import { cn } from "cn";

export function StaffMemberDialog({
  open,
  onOpenChange,
  editing,
  onProvisioned,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: StaffUser | null;
  onProvisioned: (info: {
    name: string;
    email: string;
    password: string;
    demo: boolean;
  }) => void;
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange}>
      {open ? <StaffMemberForm editing={editing} onProvisioned={onProvisioned} /> : null}
    </FormDialog>
  );
}

function StaffMemberForm({
  editing,
  onProvisioned,
}: {
  editing: StaffUser | null;
  onProvisioned: (info: {
    name: string;
    email: string;
    password: string;
    demo: boolean;
  }) => void;
}) {
  const { done } = useFormDialog();
  const session = useSession();
  const create = useCreateStaff();
  const update = useUpdateStaff(editing?.id ?? "");
  const remove = useDeleteStaff();
  const [attempt, setAttempt] = useState(0);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [submitError, setSubmitError] = useState<unknown>(null);

  const writable = session ? staffWritableOrgSlugs(session) : [];
  const allowOrgAdmin = session ? canAssignOrgAdmin(session) : false;
  const allowGeneral = !!session && canCreateGeneralAdmin(session) && !editing;
  const canWrite = !!session && (
    writable.length > 0 || session.is_platform_administrator || session.is_general_admin
  );

  const schema = z
    .object({
      name: z.string().trim().min(1, "Name is required.").max(120),
      email: z.string().trim().email("Enter a valid email."),
      phone: z.string().max(40),
      category: z.enum(STAFF_CATEGORIES),
      conferenceRole: z.union([z.enum(CONFERENCE_ROLES), z.literal("")]),
      affiliation: z.string().max(200),
      isGeneralAdmin: z.boolean(),
      demoPassword: z.boolean(),
      memberships: z.array(
        z.object({
          orgSlug: z.string(),
          orgId: z.string(),
          role: z.enum(["member", "admin"]),
        }),
      ),
    })
    .superRefine((value, ctx) => {
      if (!value.isGeneralAdmin && value.memberships.length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["memberships"],
          message: "Pick at least one org.",
        });
      }
    });

  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: editing?.name ?? "",
      email: editing?.email ?? "",
      phone: editing?.phone ?? "",
      category: editing ? staffCategory(editing) : "other",
      conferenceRole: editing?.conference_role ?? "",
      affiliation: editing?.affiliation ?? "",
      isGeneralAdmin: editing?.is_general_admin ?? false,
      demoPassword: true,
      memberships: editing ? membershipsOf(editing) : [],
    },
  });

  const memberships = useWatch({ control: form.control, name: "memberships" }) ?? [];
  const isGeneralAdmin = useWatch({ control: form.control, name: "isGeneralAdmin" });
  const category = useWatch({ control: form.control, name: "category" }) ?? "other";

  const availableOrgs = useMemo(() => {
    const hasDesign = memberships.some((m) => m.orgSlug === "pr" || m.orgSlug === "design");
    return ORG_SLUGS.filter((slug) => {
      if (slug === "design") return false; // alias of pr — Design desk
      if (!writable.includes(slug)) return false;
      if (slug === "pr") return !hasDesign;
      return !memberships.some((m) => m.orgSlug === slug);
    });
  }, [writable, memberships]);

  if (!session) return null;

  const addOrg = (slug: OrgSlug) => {
    form.setValue(
      "memberships",
      [
        ...memberships,
        { orgSlug: slug, orgId: ORG_IDS[slug], role: "member" as StaffRole },
      ],
      { shouldDirty: true, shouldValidate: true },
    );
  };

  const setRole = (slug: string, role: StaffRole) => {
    form.setValue(
      "memberships",
      memberships.map((m) => (m.orgSlug === slug ? { ...m, role } : m)),
      { shouldDirty: true },
    );
  };

  const removeOrg = (slug: string) => {
    form.setValue(
      "memberships",
      memberships.filter((m) => m.orgSlug !== slug),
      { shouldDirty: true, shouldValidate: true },
    );
  };

  const canEditMembership = (m: StaffMembershipDraft) =>
    writable.includes(m.orgSlug as OrgSlug);

  return (
    <>
      <FormDialogBody
        title={editing ? editing.name : "New person"}
        description={
          editing
            ? "Update details and org memberships."
            : "Creates a Convene account. Share the password yourself — it isn’t emailed."
        }
        dirty={form.formState.isDirty}
        pending={create.isPending || update.isPending}
        submitLabel={editing ? "Save" : "Create"}
        pendingLabel={editing ? "Saving…" : "Creating…"}
        wide
        onSubmit={form.handleSubmit(async (values) => {
          setSubmitError(null);
          try {
            const conferenceRole =
              values.conferenceRole === ""
                ? null
                : (values.conferenceRole as ConferenceRole);
            const affiliation = values.affiliation.trim() || null;
            if (editing) {
              await update.mutateAsync({
                name: values.name,
                phone: values.phone.trim() || null,
                type: values.category,
                conferenceRole,
                affiliation,
                memberships: values.memberships,
              });
              toast.success("Saved");
              done();
            } else {
              const result = await create.mutateAsync({
                name: values.name,
                email: values.email,
                phone: values.phone.trim() || null,
                type: values.category,
                conferenceRole,
                affiliation,
                isGeneralAdmin: values.isGeneralAdmin,
                demoPassword: values.demoPassword,
                memberships: values.memberships,
              });
              toast.success("Created");
              done();
              if (result.provisionalPassword) {
                onProvisioned({
                  name: result.user.name || result.user.email,
                  email: result.user.email,
                  password: result.provisionalPassword,
                  demo: !!result.user.demo_password || values.demoPassword,
                });
              }
            }
          } catch (error) {
            setSubmitError(error);
            setAttempt((n) => n + 1);
          }
        })}
      >
        <FieldGroup className="gap-4">
          <FormAlert
            message={saveErrorMessage(
              submitError,
              "You don't have permission to manage this person.",
              "Couldn't save.",
            )}
            attempt={attempt}
          />

          <Field>
            <FieldLabel htmlFor="staff-name">Name</FieldLabel>
            <Input id="staff-name" autoFocus {...form.register("name")} />
            <FieldError errors={[form.formState.errors.name]} />
          </Field>

          <Field>
            <FieldLabel htmlFor="staff-email">Email</FieldLabel>
            <Input
              id="staff-email"
              type="email"
              autoComplete="off"
              disabled={!!editing}
              {...form.register("email", {
                onChange: (event) => {
                  if (editing || form.getFieldState("category").isDirty) return;
                  form.setValue("category", inferStaffCategory(event.target.value), {
                    shouldDirty: false,
                  });
                },
              })}
            />
            <FieldError errors={[form.formState.errors.email]} />
            {editing ? (
              <p className="text-xs text-muted-foreground">Email can’t be changed after create.</p>
            ) : null}
          </Field>

          <Field>
            <FieldLabel htmlFor="staff-phone">Phone (optional)</FieldLabel>
            <Input id="staff-phone" inputMode="tel" {...form.register("phone")} />
          </Field>

          <Field>
            <FieldLabel>Type</FieldLabel>
            <div className="flex flex-wrap gap-1.5">
              {STAFF_CATEGORIES.map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() =>
                    form.setValue("category", value as StaffCategory, {
                      shouldDirty: true,
                      shouldValidate: true,
                    })
                  }
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                    category === value
                      ? "border-foreground bg-foreground text-background"
                      : "hover:bg-muted",
                  )}
                >
                  {categoryLabel(value)}
                </button>
              ))}
            </div>
          </Field>

          <Field>
            <FieldLabel htmlFor="staff-conference-role">Conference role (optional)</FieldLabel>
            <select
              id="staff-conference-role"
              className="h-9 w-full rounded-xl border bg-background px-3 text-sm"
              {...form.register("conferenceRole")}
            >
              <option value="">None</option>
              {CONFERENCE_ROLES.map((role) => (
                <option key={role} value={role}>
                  {conferenceRoleLabel(role)}
                </option>
              ))}
            </select>
          </Field>

          <Field>
            <FieldLabel htmlFor="staff-affiliation">Affiliation (optional)</FieldLabel>
            <Input
              id="staff-affiliation"
              placeholder="University or organization"
              {...form.register("affiliation")}
            />
          </Field>

          {allowGeneral ? (
            <Controller
              control={form.control}
              name="isGeneralAdmin"
              render={({ field }) => (
                <label className="flex items-center justify-between gap-3 rounded-2xl border px-4 py-3">
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">General admin</span>
                    <span className="block text-xs text-muted-foreground">
                      Cross-desk access without an org membership.
                    </span>
                  </span>
                  <Switch
                    checked={field.value}
                    onCheckedChange={(checked) => {
                      field.onChange(checked);
                      if (checked) form.clearErrors("memberships");
                    }}
                  />
                </label>
              )}
            />
          ) : null}

          {!editing ? (
            <Controller
              control={form.control}
              name="demoPassword"
              render={({ field }) => (
                <label className="flex items-center justify-between gap-3 rounded-2xl border px-4 py-3">
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">Demo password</span>
                    <span className="block text-xs text-muted-foreground">
                      Sets login to the shared password{" "}
                      <span className="font-mono text-foreground">{STAFF_DEMO_PASSWORD}</span>
                      {" "}so you can copy or email it later.
                    </span>
                  </span>
                  <Switch checked={field.value} onCheckedChange={field.onChange} />
                </label>
              )}
            />
          ) : null}

          <Field data-invalid={form.formState.errors.memberships ? true : undefined}>
            <FieldLabel>Orgs</FieldLabel>
            <div className="flex flex-col gap-2">
              {memberships.map((m) => {
                const editable = canEditMembership(m);
                return (
                  <div
                    key={m.orgSlug}
                    className="flex flex-col gap-2 rounded-2xl border bg-muted/20 px-3.5 py-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-medium">{deskName(m.orgSlug)}</p>
                      {editable ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-8 rounded-full"
                          onClick={() => removeOrg(m.orgSlug)}
                        >
                          Remove
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground">Locked</span>
                      )}
                    </div>
                    {editable ? (
                      <div className="flex gap-1.5">
                        {(["member", "admin"] as const).map((role) => {
                          const disabled = !allowOrgAdmin && role === "admin";
                          return (
                            <button
                              key={role}
                              type="button"
                              disabled={disabled}
                              onClick={() => setRole(m.orgSlug, role)}
                              className={cn(
                                "rounded-full border px-3 py-1 text-xs font-medium transition-colors disabled:opacity-40",
                                normalizeRole(m.role) === role
                                  ? "border-foreground bg-foreground text-background"
                                  : "hover:bg-muted",
                              )}
                            >
                              {role === "admin" ? "Admin" : "Member"}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        {m.role === "admin" ? "Admin" : "Member"}
                      </p>
                    )}
                  </div>
                );
              })}

              {availableOrgs.length > 0 && !(isGeneralAdmin && memberships.length === 0) ? (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {availableOrgs.map((slug) => (
                    <button
                      key={slug}
                      type="button"
                      onClick={() => addOrg(slug)}
                      className="rounded-full border border-dashed px-3 py-1 text-xs font-medium hover:bg-muted"
                    >
                      + {deskName(slug)}
                    </button>
                  ))}
                </div>
              ) : null}

              {!writable.length && !editing ? (
                <p className="text-sm text-destructive">
                  You don’t have staff.write on any org.
                </p>
              ) : null}
            </div>
            <FieldError errors={[form.formState.errors.memberships]} />
          </Field>

          {editing && canWrite ? (
            <Button
              type="button"
              variant="ghost"
              className="w-fit rounded-full text-destructive"
              onClick={() => setDeleteOpen(true)}
            >
              Delete person
            </Button>
          ) : null}
        </FieldGroup>
      </FormDialogBody>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Remove ${editing?.name ?? "this person"}?`}
        description="They’ll lose desk access. This can’t be undone from here."
        confirmLabel="Delete"
        pending={remove.isPending}
        onConfirm={() => {
          if (!editing) return;
          remove.mutate(editing.id, {
            onSuccess: () => {
              toast.success("Removed");
              setDeleteOpen(false);
              done();
            },
            onError: (error) => {
              setSubmitError(error);
              setAttempt((n) => n + 1);
              setDeleteOpen(false);
            },
          });
        }}
      />
    </>
  );
}
