import { ago, fromNow } from './delay.js';
import type {
  DesignAsset,
  HubEventItem,
  ProcurementItem,
  StaffAllotment,
  Venue,
  VenueDetail,
  VenueEvent,
  VenueStatusUpdate,
} from './types.js';

export const MOCK_VENUE_IDS = {
  hallId: 'A1000001-0000-4000-8000-000000000001',
  prId: 'A1000002-0000-4000-8000-000000000002',
  foodId: 'A1000003-0000-4000-8000-000000000003',
  sponsorId: 'A1000004-0000-4000-8000-000000000004',
} as const;

export const MOCK_EVENT_IDS = {
  keynote: 'E1000001-0000-4000-8000-000000000001',
  workshop: 'E1000002-0000-4000-8000-000000000002',
  closing: 'E1000003-0000-4000-8000-000000000003',
} as const;

const hallStaff: StaffAllotment[] = [
  {
    id: '51000001-0000-4000-8000-000000000001',
    venueId: MOCK_VENUE_IDS.hallId,
    title: 'Stage Crew',
    description: 'AV setup and stage management.',
    type: 'HALL',
    status: 'ONGOING',
    assigneeName: 'Ravi K.',
    startTime: ago(7200),
    endTime: fromNow(21600),
  },
  {
    id: '51000002-0000-4000-8000-000000000002',
    venueId: MOCK_VENUE_IDS.hallId,
    title: 'Usher Team',
    type: 'HALL',
    status: 'UPCOMING',
    assigneeName: 'Meera S.',
    startTime: fromNow(1800),
  },
  {
    id: '51000003-0000-4000-8000-000000000003',
    venueId: MOCK_VENUE_IDS.hallId,
    title: 'Registration Desk',
    type: 'PR',
    status: 'AT_RISK',
    assigneeName: undefined,
    startTime: ago(900),
  },
];

const prStaff: StaffAllotment[] = [
  {
    id: '51000004-0000-4000-8000-000000000004',
    venueId: MOCK_VENUE_IDS.prId,
    title: 'Opening Press Briefing',
    type: 'PR',
    status: 'ONGOING',
    assigneeName: 'Comms Team A',
    startTime: ago(1800),
  },
  {
    id: '51000005-0000-4000-8000-000000000005',
    venueId: MOCK_VENUE_IDS.prId,
    title: 'VIP Interview Booth',
    type: 'PR',
    status: 'UPCOMING',
    assigneeName: 'Media Desk',
    startTime: fromNow(3600),
  },
];

const foodStaff: StaffAllotment[] = [
  {
    id: '51000006-0000-4000-8000-000000000006',
    venueId: MOCK_VENUE_IDS.foodId,
    title: 'Stall 1 — South Indian',
    type: 'FOOD',
    status: 'ONGOING',
    assigneeName: 'Vendor Team A',
  },
  {
    id: '51000007-0000-4000-8000-000000000007',
    venueId: MOCK_VENUE_IDS.foodId,
    title: 'Stall 4 — Beverages',
    type: 'FOOD',
    status: 'UPCOMING',
  },
];

const sponsorStaff: StaffAllotment[] = [
  {
    id: '51000008-0000-4000-8000-000000000008',
    venueId: MOCK_VENUE_IDS.sponsorId,
    title: 'VIP Check-in',
    type: 'SPONSOR',
    status: 'ONGOING',
    assigneeName: 'Host Team',
  },
];

const hallProcurements: ProcurementItem[] = [
  {
    id: '70100001-0000-4000-8000-000000000001',
    venueId: MOCK_VENUE_IDS.hallId,
    title: 'AV cable extensions',
    amountPaise: 240_000,
    type: 'HALL',
    isApproved: false,
  },
  {
    id: '70100002-0000-4000-8000-000000000002',
    venueId: MOCK_VENUE_IDS.hallId,
    title: 'Stage lighting gels',
    amountPaise: 85_000,
    type: 'HALL',
    isApproved: true,
  },
];

const prProcurements: ProcurementItem[] = [
  {
    id: '70100003-0000-4000-8000-000000000003',
    venueId: MOCK_VENUE_IDS.prId,
    title: 'Press kit printing',
    amountPaise: 850_000,
    type: 'PR',
    isApproved: true,
  },
];

const foodProcurements: ProcurementItem[] = [
  {
    id: '70100004-0000-4000-8000-000000000004',
    venueId: MOCK_VENUE_IDS.foodId,
    title: 'Disposable serveware',
    amountPaise: 1_200_000,
    type: 'FOOD',
    isApproved: false,
  },
];

const sponsorProcurements: ProcurementItem[] = [
  {
    id: '70100005-0000-4000-8000-000000000005',
    venueId: MOCK_VENUE_IDS.sponsorId,
    title: 'Welcome kit refresh',
    amountPaise: 4_500_000,
    type: 'SPONSOR',
    isApproved: true,
  },
];

const hallDesign: DesignAsset[] = [
  {
    id: 'D1000001-0000-4000-8000-000000000001',
    venueId: MOCK_VENUE_IDS.hallId,
    title: 'Main entrance banner',
    posterType: 'BANNER',
    isApproved: true,
  },
  {
    id: 'D1000002-0000-4000-8000-000000000002',
    venueId: MOCK_VENUE_IDS.hallId,
    title: 'Stage backdrop',
    posterType: 'FLEX',
    isApproved: false,
  },
];

const prDesign: DesignAsset[] = [
  {
    id: 'D1000003-0000-4000-8000-000000000003',
    venueId: MOCK_VENUE_IDS.prId,
    title: 'Press backdrop',
    posterType: 'FLEX',
    isApproved: true,
  },
];

const foodDesign: DesignAsset[] = [
  {
    id: 'D1000004-0000-4000-8000-000000000004',
    venueId: MOCK_VENUE_IDS.foodId,
    title: 'Menu board — Stall row',
    posterType: 'BANNER',
    isApproved: true,
  },
];

const sponsorDesign: DesignAsset[] = [
  {
    id: 'D1000005-0000-4000-8000-000000000005',
    venueId: MOCK_VENUE_IDS.sponsorId,
    title: 'Platinum lounge signage',
    posterType: 'FLEX',
    isApproved: true,
  },
];

function hallDetail(): VenueDetail {
  const events: VenueEvent[] = [
    {
      id: MOCK_EVENT_IDS.keynote,
      venueId: MOCK_VENUE_IDS.hallId,
      name: 'Opening Keynote',
      description: 'Conference kickoff with keynote speakers.',
      startTime: fromNow(3600),
      endTime: fromNow(10800),
      speakerCount: 3,
      statusSummary: 'Sound check complete',
    },
    {
      id: MOCK_EVENT_IDS.workshop,
      venueId: MOCK_VENUE_IDS.hallId,
      name: 'Workshop Block A',
      description: 'Parallel technical workshops.',
      startTime: fromNow(14400),
      endTime: fromNow(21600),
      speakerCount: 5,
      statusSummary: 'Seating layout in progress',
    },
    {
      id: MOCK_EVENT_IDS.closing,
      venueId: MOCK_VENUE_IDS.hallId,
      name: 'Closing Ceremony',
      startTime: fromNow(86400),
      endTime: fromNow(90000),
      speakerCount: 2,
      statusSummary: 'No status update yet',
    },
  ];

  const latestStatusUpdate: VenueStatusUpdate = {
    id: 'vsu-hall-1',
    venueId: MOCK_VENUE_IDS.hallId,
    message: 'Final banner install in progress at the main entrance.',
    category: 'WARNING',
    createdAt: ago(4200),
  };

  const venue: Venue = {
    id: MOCK_VENUE_IDS.hallId,
    name: 'Main Auditorium',
    description: 'Primary hall for keynotes and plenary sessions.',
    venueType: 'HALL',
    isHidden: false,
    createdAt: ago(86400 * 7),
    updatedAt: ago(4200),
    latestStatusUpdate,
    itemCount: events.length,
    financeItemCount: 9,
    designItemCount: 11,
  };

  return {
    venue,
    statusUpdatesSummary: latestStatusUpdate.message,
    events,
    staffAllotments: hallStaff,
    procurements: hallProcurements,
    designAssets: hallDesign,
  };
}

function prDetail(): VenueDetail {
  const latestStatusUpdate: VenueStatusUpdate = {
    id: 'vsu-pr-1',
    venueId: MOCK_VENUE_IDS.prId,
    message: 'Press kit distribution underway — 2 interview slots open.',
    category: 'INFO',
    createdAt: ago(1200),
  };

  return {
    venue: {
      id: MOCK_VENUE_IDS.prId,
      name: 'Media & Press Center',
      description: 'Press briefings, interviews, and media operations.',
      venueType: 'PR',
      isHidden: false,
      createdAt: ago(86400 * 7),
      updatedAt: ago(1200),
      latestStatusUpdate,
      itemCount: 5,
      financeItemCount: 3,
      designItemCount: 4,
    },
    statusUpdatesSummary: latestStatusUpdate.message,
    events: [],
    staffAllotments: prStaff,
    procurements: prProcurements,
    designAssets: prDesign,
  };
}

function foodDetail(): VenueDetail {
  const latestStatusUpdate: VenueStatusUpdate = {
    id: 'vsu-food-1',
    venueId: MOCK_VENUE_IDS.foodId,
    message: 'Lunch service started — 3 stalls still setting up.',
    category: 'INFO',
    createdAt: ago(3600),
  };

  return {
    venue: {
      id: MOCK_VENUE_IDS.foodId,
      name: 'Food Court A',
      description: 'Multi-cuisine stalls and beverage counters.',
      venueType: 'FOOD',
      isHidden: false,
      createdAt: ago(86400 * 7),
      updatedAt: ago(3600),
      latestStatusUpdate,
      itemCount: 22,
      financeItemCount: 18,
      designItemCount: 6,
    },
    statusUpdatesSummary: latestStatusUpdate.message,
    events: [],
    staffAllotments: foodStaff,
    procurements: foodProcurements,
    designAssets: foodDesign,
  };
}

function sponsorDetail(): VenueDetail {
  const latestStatusUpdate: VenueStatusUpdate = {
    id: 'vsu-sponsor-1',
    venueId: MOCK_VENUE_IDS.sponsorId,
    message: 'VIP check-in open. Welcome kits restocked.',
    category: 'INFO',
    createdAt: ago(600),
  };

  return {
    venue: {
      id: MOCK_VENUE_IDS.sponsorId,
      name: 'Platinum Lounge',
      description: 'Exclusive sponsor meet-and-greet space.',
      venueType: 'SPONSOR',
      isHidden: false,
      createdAt: ago(86400 * 7),
      updatedAt: ago(600),
      latestStatusUpdate,
      itemCount: 8,
      financeItemCount: 12,
      designItemCount: 5,
    },
    statusUpdatesSummary: latestStatusUpdate.message,
    events: [],
    staffAllotments: sponsorStaff,
    procurements: sponsorProcurements,
    designAssets: sponsorDesign,
  };
}

const details: VenueDetail[] = [hallDetail(), prDetail(), foodDetail(), sponsorDetail()];

export function allVenues(): Venue[] {
  return details.map((detail) => detail.venue);
}

export function allEvents(): HubEventItem[] {
  return details
    .flatMap((detail) =>
      detail.events.map((event) => ({
        event,
        venueName: detail.venue.name,
      })),
    )
    .sort((lhs, rhs) => {
      const left = lhs.event.startTime?.getTime() ?? Number.MAX_SAFE_INTEGER;
      const right = rhs.event.startTime?.getTime() ?? Number.MAX_SAFE_INTEGER;
      return left - right;
    });
}

export function venueDetail(id: string): VenueDetail | undefined {
  return details.find((detail) => detail.venue.id === id);
}
