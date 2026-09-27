import { z } from "zod";
import { isVenueOrg, slugForOrgId, type VenueOrg } from "@/lib/access";

export const venueSchema = z.object({
  id: z.string(),
  org_id: z.string(),
  name: z.string(),
  description: z.string().nullish(),
  meta: z.unknown().nullish(),
  is_hidden: z.boolean().default(false),
  created_at: z.string(),
  updated_at: z.string(),
});

export const venueListSchema = z.object({ venues: z.array(venueSchema).default([]) });

export type Venue = z.infer<typeof venueSchema>;

export interface VenueDraft {
  orgId: string;
  name: string;
  description: string;
  isHidden: boolean;
}

/** The owning desk decides a venue's type; unknown orgs fall back to hall. */
export function venueKind(venue: Pick<Venue, "org_id">): VenueOrg {
  const slug = slugForOrgId(venue.org_id);
  return isVenueOrg(slug) ? slug : "hall";
}
