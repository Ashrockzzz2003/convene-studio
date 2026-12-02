import { describe, expect, it } from "vitest";
import {
  categoryList,
  doneCategorySplit,
  findPaidZeroFeeRegistrations,
  formatDoneSplit,
  GROUP_FILTER_ANY,
  GROUP_FILTER_COORDINATORS,
  GROUP_FILTER_INDIVIDUAL,
  groupMembersById,
  groupRegistrationOptions,
  hasStay,
  inSelectedCategories,
  isOrgTeamCategory,
  isZeroFeeCategory,
  matchesGroupFilter,
  matchesMenteeSearch,
  matchesRegistrationSearch,
  toggleCategory,
  zeroFeeCategoryBucket,
} from "@/lib/users/sections";
import { type Registration, registrationSchema, type RevenueReceipt } from "@/lib/users/types";

describe("registration affiliation", () => {
  const base = { email: "ada@example.com", name: "Ada Lovelace" };

  it("keeps a populated affiliation and treats empty or missing values as an empty string", () => {
    expect(registrationSchema.parse({ ...base, affiliation: "Amrita Vishwa Vidyapeetham" }).affiliation).toBe(
      "Amrita Vishwa Vidyapeetham",
    );
    expect(registrationSchema.parse({ ...base, affiliation: "UNSW | Acme Labs" }).affiliation).toBe(
      "UNSW | Acme Labs",
    );
    expect(registrationSchema.parse({ ...base, affiliation: "" }).affiliation).toBe("");
    expect(registrationSchema.parse(base).affiliation).toBe("");
    expect(registrationSchema.parse({ ...base, affiliation: null }).affiliation).toBe("");
  });
});

describe("category filters", () => {
  it("normalizes a single category or a list", () => {
    expect(categoryList()).toEqual([]);
    expect(categoryList("Faculty")).toEqual(["Faculty"]);
    expect(categoryList(["Faculty", " Working Group "])).toEqual(["Faculty", "Working Group"]);
  });

  it("toggles a category on and off", () => {
    expect(toggleCategory([], "Faculty")).toEqual(["Faculty"]);
    expect(toggleCategory(["Faculty"], "Working Group")).toEqual(["Faculty", "Working Group"]);
    expect(toggleCategory(["Faculty"], "Faculty")).toBeUndefined();
  });

  it("matches any selected category, or everyone when none are selected", () => {
    expect(inSelectedCategories("Faculty", [])).toBe(true);
    expect(inSelectedCategories("Faculty", ["Faculty", "Working Group"])).toBe(true);
    expect(inSelectedCategories("Students", ["Faculty"])).toBe(false);
  });
});

describe("org stay helpers", () => {
  it("treats Organizer/Organiser as the org team category", () => {
    expect(isOrgTeamCategory("Organizer")).toBe(true);
    expect(isOrgTeamCategory("Organiser")).toBe(true);
    expect(isOrgTeamCategory(" Faculty ")).toBe(false);
  });

  it("classifies zero-fee categories (Organiser/KeynoteSpeaker/Sponsor)", () => {
    expect(zeroFeeCategoryBucket("Organizer")).toBe("organizer");
    expect(zeroFeeCategoryBucket("Organiser")).toBe("organizer");
    expect(zeroFeeCategoryBucket("KeynoteSpeaker")).toBe("keynote");
    expect(zeroFeeCategoryBucket("Keynote Speaker")).toBe("keynote");
    expect(zeroFeeCategoryBucket("Sponsor")).toBe("sponsor");
    expect(zeroFeeCategoryBucket("Sponsors")).toBe("sponsor");
    expect(zeroFeeCategoryBucket("Paper Authors (ACM)")).toBeNull();
    expect(isZeroFeeCategory("Keynote Speaker")).toBe(true);
    expect(isZeroFeeCategory("Working Group")).toBe(false);
  });

  it("splits done registrations into zero-fee buckets and others", () => {
    const split = doneCategorySplit([
      { category: "Organizer" },
      { category: "Organiser" },
      { category: "KeynoteSpeaker" },
      { category: "Sponsor" },
      { category: "Paper Authors (ACM)" },
      { category: "Working Group" },
    ]);
    expect(split).toEqual({ org: 2, keynote: 1, sponsor: 1, others: 2 });
    expect(formatDoneSplit(split)).toBe("2 org + 1 keynote + 1 sponsor + 2 others");
    expect(formatDoneSplit({ org: 2, keynote: 0, sponsor: 0, others: 10 }, false)).toBe(
      "2 org + 10 others",
    );
  });

  it("flags Organiser/KeynoteSpeaker/Sponsor who paid > 0", () => {
    const people: Registration[] = [
      { email: "org@x.com", name: "Org Paid", category: "Organizer", affiliation: "Amrita", status: "done" },
      { email: "org-free@x.com", name: "Org Free", category: "Organiser", affiliation: "", status: "done" },
      { email: "keynote@x.com", name: "Keynote Paid", category: "Keynote Speaker", affiliation: "UNSW | Acme Labs", status: "done" },
      { email: "sponsor@x.com", name: "Sponsor Free", category: "Sponsor", affiliation: "", status: "done" },
      { email: "author@x.com", name: "Author Paid", category: "Paper Authors (ACM)", affiliation: "SRM University", status: "done" },
    ];
    const receipts: RevenueReceipt[] = [
      {
        purpose: "registration",
        category: "Organizer",
        name: "Org Paid",
        email: "org@x.com",
        transaction_id: "TXN-1",
        amount: 5000,
        gst: 900,
        amount_with_gst: 5900,
        paid_at: "2026-11-20T00:00:00Z",
      },
      {
        purpose: "registration",
        category: "Organiser",
        name: "Org Free",
        email: "org-free@x.com",
        transaction_id: "TXN-0",
        amount: 0,
        gst: 0,
        amount_with_gst: 0,
        paid_at: "2026-11-20T00:00:00Z",
      },
      {
        purpose: "accommodation",
        category: "Keynote Speaker",
        name: "Keynote Paid",
        email: "keynote@x.com",
        transaction_id: "TXN-2",
        amount: 3000,
        gst: 540,
        amount_with_gst: 3540,
        paid_at: "2026-11-20T00:00:00Z",
      },
      {
        purpose: "registration",
        category: "Paper Authors (ACM)",
        name: "Author Paid",
        email: "author@x.com",
        transaction_id: "TXN-3",
        amount: 6000,
        gst: 1080,
        amount_with_gst: 7080,
        paid_at: "2026-11-20T00:00:00Z",
      },
    ];
    const flagged = findPaidZeroFeeRegistrations(people, receipts, true);
    expect(flagged.map((f) => [f.person.email, f.bucket, f.amount, f.purposes])).toEqual([
      ["org@x.com", "organizer", 5900, ["registration"]],
      ["keynote@x.com", "keynote", 3540, ["accommodation"]],
    ]);
  });

  it("counts complimentary dates as stay", () => {
    expect(hasStay({ stay: null, complimentary_stay: null })).toBe(false);
    expect(
      hasStay({
        stay: null,
        complimentary_stay: {
          check_in_at: "2026-12-16T00:00:00.000Z",
          check_out_at: "2026-12-20T00:00:00.000Z",
        },
      }),
    ).toBe(true);
    expect(
      hasStay({
        stay: { allotment_id: "1" },
        complimentary_stay: null,
      }),
    ).toBe(true);
  });

  it("groups members by group id with the coordinator first", () => {
    const group = {
      id: "grp-1",
      institution: "SRM",
      coordinator_name: "Dr. Annapurani.K",
      coordinator_email: "annapook@srmist.edu.in",
    };
    const people: Registration[] = [
      {
        email: "visalakp@srmist.edu.in",
        name: "Dr. P. Visalakshi",
        category: "Attendee – Group",
        affiliation: "SRM",
        status: "done",
        group: { ...group, is_coordinator: false },
      },
      {
        email: "annapook@srmist.edu.in",
        name: "Dr. Annapurani.K",
        category: "Attendee – Group",
        affiliation: "SRM",
        status: "done",
        group: { ...group, is_coordinator: true },
      },
      {
        email: "karthikc@srmist.edu.in",
        name: "Dr. P. C. Karthik",
        category: "Attendee – Group",
        affiliation: "SRM",
        status: "done",
        group: { ...group, is_coordinator: false },
      },
    ];
    const grouped = groupMembersById(people).get("grp-1") ?? [];
    expect(grouped.map((p) => p.email)).toEqual([
      "annapook@srmist.edu.in",
      "karthikc@srmist.edu.in",
      "visalakp@srmist.edu.in",
    ]);
  });

  it("filters by all group registrations, coordinators only, individual, or a specific group", () => {
    const lead: Registration = {
      email: "lead@srmist.edu.in",
      name: "Dr. Annapurani.K",
      category: "Attendee – Group",
      affiliation: "SRM Institute of Science and Technology",
      status: "done",
      group: {
        id: "grp-1",
        institution: "SRM",
        coordinator_name: "Dr. Annapurani.K",
        coordinator_email: "lead@srmist.edu.in",
        is_coordinator: true,
      },
    };
    const member: Registration = {
      email: "member@srmist.edu.in",
      name: "Dr. P. Visalakshi",
      category: "Attendee – Group",
      affiliation: "SRM",
      status: "done",
      group: {
        id: "grp-1",
        institution: "SRM",
        coordinator_name: "Dr. Annapurani.K",
        coordinator_email: "lead@srmist.edu.in",
        is_coordinator: false,
      },
    };
    const otherLead: Registration = {
      email: "meera@iitm.ac.in",
      name: "Prof. Meera Nair",
      category: "Attendee – Group",
      affiliation: "",
      status: "done",
      group: {
        id: "grp-2",
        institution: "IIT Madras",
        coordinator_name: "Prof. Meera Nair",
        coordinator_email: "meera@iitm.ac.in",
        is_coordinator: true,
      },
    };
    const solo: Registration = {
      email: "solo@amrita.edu",
      name: "Solo Attendee",
      category: "Faculty",
      affiliation: "Amrita",
      status: "done",
      group: null,
    };
    const people = [lead, member, otherLead, solo];

    expect(people.filter((p) => matchesGroupFilter(p, undefined)).map((p) => p.email)).toEqual([
      "lead@srmist.edu.in",
      "member@srmist.edu.in",
      "meera@iitm.ac.in",
      "solo@amrita.edu",
    ]);
    expect(people.filter((p) => matchesGroupFilter(p, GROUP_FILTER_ANY)).map((p) => p.email)).toEqual([
      "lead@srmist.edu.in",
      "member@srmist.edu.in",
      "meera@iitm.ac.in",
    ]);
    expect(
      people.filter((p) => matchesGroupFilter(p, GROUP_FILTER_COORDINATORS)).map((p) => p.email),
    ).toEqual(["lead@srmist.edu.in", "meera@iitm.ac.in"]);
    expect(
      people.filter((p) => matchesGroupFilter(p, GROUP_FILTER_INDIVIDUAL)).map((p) => p.email),
    ).toEqual(["solo@amrita.edu"]);
    expect(people.filter((p) => matchesGroupFilter(p, "grp-1")).map((p) => p.email)).toEqual([
      "lead@srmist.edu.in",
      "member@srmist.edu.in",
    ]);

    const options = groupRegistrationOptions(groupMembersById(people));
    expect(options).toEqual([
      {
        id: "grp-1",
        coordinatorName: "Dr. Annapurani.K",
        coordinatorEmail: "lead@srmist.edu.in",
        affiliation: "SRM Institute of Science and Technology",
        memberCount: 2,
      },
      {
        id: "grp-2",
        coordinatorName: "Prof. Meera Nair",
        coordinatorEmail: "meera@iitm.ac.in",
        affiliation: "IIT Madras",
        memberCount: 1,
      },
    ]);
  });
});

describe("matchesRegistrationSearch", () => {
  const person: Registration = {
    email: "ada@example.com",
    name: "Ada Lovelace",
    phone: "+919876543210",
    category: "Paper Authors (ACM)",
    affiliation: "Amrita Vishwa Vidyapeetham",
    status: "done",
    present: false,
    kit_issued: false,
    mentee: false,
    papers: [{ paper_id: "P-42", title: "GPU Scheduling" }],
    registration_transaction_ids: ["COMPUTE26-REG-ADA"],
  };

  it("matches name, email, and multi-token queries", () => {
    expect(matchesRegistrationSearch(person, "")).toBe(true);
    expect(matchesRegistrationSearch(person, "lovelace")).toBe(true);
    expect(matchesRegistrationSearch(person, "ada example")).toBe(true);
    expect(matchesRegistrationSearch(person, "amrita lovelace")).toBe(true);
    expect(matchesRegistrationSearch(person, "p-42")).toBe(true);
    expect(matchesRegistrationSearch(person, "compute26-reg-ada")).toBe(true);
    expect(matchesRegistrationSearch(person, "9876543210")).toBe(true);
    expect(matchesRegistrationSearch(person, "unknown guest")).toBe(false);
  });

  it("matches the mentee tag", () => {
    expect(matchesRegistrationSearch({ ...person, mentee: true }, "mentee")).toBe(true);
    expect(matchesRegistrationSearch(person, "mentee")).toBe(false);
  });
});

describe("matchesMenteeSearch", () => {
  it("matches volunteer form fields", () => {
    const mentee = {
      email: "ada@example.com",
      name: "Ada Lovelace",
      whatsapp: "+919876543210",
      country: "India",
      state: "TN",
      city: "Coimbatore",
      first_time: true,
      affiliation: "Amrita",
      role: "Faculty",
      goal: "Help newcomers",
      mentee: true,
      present: false,
      kit_issued: false,
    };
    expect(matchesMenteeSearch(mentee, "coimbatore faculty")).toBe(true);
    expect(matchesMenteeSearch(mentee, "newcomers")).toBe(true);
    expect(matchesMenteeSearch(mentee, "mentor")).toBe(false);
  });
});
