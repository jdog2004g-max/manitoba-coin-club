import type {
  Announcement,
  BoardMember,
  ClubDetailsSettings,
  ClubEvent,
  Meeting,
  MembershipTier,
} from '@/lib/supabase';

export const CLUB_INFO = {
  legalName: 'Manitoba Coin Club, Incorporated',
  shortName: 'Manitoba Coin Club',
  acronym: 'MCC',
  foundedYear: 1954,
  incorporatedYear: 1969,
  memberCountApprox: 'Approximately 100 members across Manitoba and beyond',
  newsletterName: 'Bison Tales',
  postalAddress: 'Manitoba Coin Club Inc., P.O. Box 321, Main Post Office, Winnipeg, MB R3C 2H6, Canada',
  meetingVenueName: 'Winnipeg Royal Canadian Mint',
  meetingVenueAddress: '520 Lagimodiere Blvd, Winnipeg, MB R2J 3E7',
  meetingVenueMapsUrl:
    'https://www.google.com/maps/search/?api=1&query=Royal+Canadian+Mint+520+Lagimodiere+Blvd+Winnipeg+MB+R2J+3E7',
  showVenueName: 'West St. Paul Access Recreation Centre',
  showVenueAddress: '48 Holland Rd, Rural Municipality of West St. Paul, MB',
  showVenueMapsUrl:
    'https://www.google.com/maps/search/?api=1&query=West+St.+Paul+Access+Recreation+Centre+48+Holland+Rd+West+St+Paul+MB',
  emails: {
    president: 'president@manitobacoinclub.org',
    treasurer: 'treasurer@manitobacoinclub.org',
    webmaster: 'webmaster@manitobacoinclub.org',
  },
  membershipFormPath: '/docs/mcc-membership-application.pdf',
} as const;

export const AFFILIATIONS = [
  {
    acronym: 'RCNA',
    name: 'Royal Canadian Numismatic Association',
    status: 'Charter Member',
    url: 'https://www.rcna.ca/',
  },
  {
    acronym: 'ONA',
    name: 'Ontario Numismatic Association',
    status: 'Member Club',
    url: 'https://www.the-ona.ca/',
  },
  {
    acronym: 'ANA',
    name: 'American Numismatic Association',
    status: 'Member Club',
    url: 'https://www.money.org/',
  },
] as const;

export const CORE_VALUES = [
  {
    title: 'Teamwork',
    description:
      'We accomplish great things together by volunteering and being committed to doing our part individually and collaboratively in a harmonious, courteous, and respectful manner to all.',
  },
  {
    title: 'Service Excellence',
    description:
      'We are committed to being hardworking, flexible, creative, and forward-thinking to serve our club today and for future sustainability.',
  },
  {
    title: 'Recognition',
    description:
      'We strive to ensure all members and guests feel included in our hobby family, feel respected, and feel appreciated.',
  },
  {
    title: 'Community Involvement',
    description:
      'We find ways to participate in our community through communications and events, ensuring our activities add value to people’s life experience.',
  },
  {
    title: 'Resourcefulness',
    description:
      'We pursue practices of improvement to be innovative, efficient, and resourceful to maximize advancement of the numismatic hobby, club safety, and club sustainability.',
  },
] as const;

export const MEMBERSHIP_TIERS: MembershipTier[] = [
  {
    name: 'Youth',
    priceCad: 5,
    eligibility: 'Under age 18',
    detail: 'Requires parent or legal guardian name and signature on the application form.',
    highlight: false,
  },
  {
    name: 'Regular',
    priceCad: 15,
    eligibility: 'Age 18 and older',
    detail: 'Full individual membership with voting privileges, newsletter, and portal access.',
    highlight: true,
  },
  {
    name: 'Family',
    priceCad: 20,
    eligibility: 'Two or more at the same address',
    detail: 'Covers at least one Regular + one Youth member, or two or more Regular members residing at the same address.',
    highlight: false,
  },
  {
    name: 'Corporate',
    priceCad: 25,
    eligibility: 'Organizations & institutions',
    detail: 'For numismatic organizations, museums, mints, and academic institutions (maximum 2 representatives permitted).',
    highlight: false,
  },
];

export const DEFAULT_CLUB_DETAILS: ClubDetailsSettings = {
  mint_checkin_notes:
    'Located off Lagimodiere Boulevard (Route 20) near the Trans-Canada Highway in east Winnipeg. Visitor parking and room check-in notes: [TBD — Executive to confirm entrance/check-in instructions].',
  history_milestones:
    'Additional historical milestones and archival highlights since 1954 can be updated here directly from the Executive Admin Portal ([TBD]).',
  membership_pdf_url: '',
  membership_pdf_label: 'MCC New/Renewal Membership Application (PDF)',
  club_logo_url: '',
  venue_photo_url: '',
  venue_photo_caption: 'Winnipeg Royal Canadian Mint — monthly meeting venue',
  show_photo_url: '',
  show_photo_caption: 'Manitoba Coin Club Annual Coin, Stamp & Collectible Show',
  membership_tiers: MEMBERSHIP_TIERS,
};

export const BEGINNER_GUIDE_ITEMS = [
  {
    badge: 'Golden Rule #1',
    title: 'Never Clean or Polish Old Coins',
    body: 'Wiping, scrubbing, or dipping coins leaves microscopic hairlines and strips original mint lustre—often reducing a rare coin’s collector value by half or more. Always hold coins by their edges only.',
  },
  {
    badge: 'Safe Storage',
    title: 'Choose PVC-Free Holders',
    body: 'Avoid soft, bendable vinyl album pages that smell like a shower curtain—over time PVC releases acids that turn copper and silver coins green and sticky. Use cardboard 2×2 flips, archival Mylar sleeves, or rigid acrylic capsules.',
  },
  {
    badge: 'Free Guidance',
    title: 'Bring Your Coins for an Informal Appraisal',
    body: 'Inherited a collection or found an unusual piece? Bring a few items to any second-Saturday meeting at the Royal Canadian Mint. Experienced club members gladly help identify coins and share honest, no-pressure collector guidance.',
  },
  {
    badge: 'Youth Corner ($5/yr)',
    title: 'Young Collectors & Families Welcome',
    body: 'Youth under 18 can join MCC for just $5 CAD/year (or join under a $20 Family membership). Beginners enjoy hands-on mentorship, show-and-tell tables, friendly draws, and starter tips for building a Canadian circulation set.',
  },
] as const;

export const MEMBERSHIP_BENEFITS = [
  'Fellowship and camaraderie with collectors of all experience levels',
  'Monthly Bison Tales club newsletter (digital delivery by default, or postal mail on request)',
  'Access to the Members-Only website archive, meeting minutes, and club lists',
  'Monthly in-person meetings at the Winnipeg Royal Canadian Mint',
  'Keynote speakers, educational presentations, and special outings such as Mint tours',
  'Club auctions, draws, and opportunities to buy, trade, and sell from your collection',
  'Free informal appraisals by experienced club members and mentorship for newer collectors',
  'Club recognition and awards program',
] as const;

export const COLLECTING_AREAS = [
  {
    title: 'Coins & Bullion',
    items:
      'Canadian, U.S., and world coins; ancient and medieval money; mint errors and die varieties; bimetallic coins; silver, gold, copper, and platinum bullion.',
  },
  {
    title: 'Paper Money & Banknotes',
    items:
      'Domestic and foreign banknotes, chartered and obsolete notes, fractional and card money, radar and replacement serial numbers, cardstock proofs, and scrip.',
  },
  {
    title: 'Exonumia & Medallic Art',
    items:
      'Tokens, trade dollars, commemorative medallions, wooden money, challenge coins, casino chips, elongated coins, love tokens, and mint test pieces.',
  },
  {
    title: 'Banking Memorabilia & Related Hobbies',
    items:
      'Sight drafts, stock certificates, Victory Loans, vintage cheques, militaria, postage stamps, Postal Numismatic Covers (PNCs), and numismatic literature.',
  },
] as const;

export const DEFAULT_BOARD_MEMBERS: BoardMember[] = [
  { role: 'President', name: '[TBD]', email: 'president@manitobacoinclub.org' },
  { role: 'Vice-President', name: '[TBD]', email: '' },
  { role: 'Treasurer', name: '[TBD]', email: 'treasurer@manitobacoinclub.org' },
  { role: 'Secretary', name: '[TBD]', email: '' },
  { role: 'Newsletter Editor (Bison Tales)', name: '[TBD]', email: '' },
  { role: 'Show / Bourse Chair', name: '[TBD]', email: '' },
  { role: 'Directors at Large', name: '[TBD]', email: '' },
];

/**
 * Deterministic 2027 Second-Saturday Schedule (excluding July & August summer break).
 * Used for instant SSR rendering and overwritten live by Supabase `meetings` rows.
 */
export const DEFAULT_MEETINGS: Meeting[] = [
  {
    id: 1,
    meeting_date: '2027-01-09',
    start_time: '2:00 PM CST',
    end_time: null,
    title: 'January Regular Meeting',
    speaker_name: '[TBD]',
    speaker_topic: '[TBD]',
    location_name: CLUB_INFO.meetingVenueName,
    location_address: CLUB_INFO.meetingVenueAddress,
    notes: 'Members and guests welcome. Annual membership renewals due January 1.',
    is_cancelled: false,
    is_published: true,
  },
  {
    id: 2,
    meeting_date: '2027-02-13',
    start_time: '2:00 PM CST',
    end_time: null,
    title: 'February Regular Meeting',
    speaker_name: '[TBD]',
    speaker_topic: '[TBD]',
    location_name: CLUB_INFO.meetingVenueName,
    location_address: CLUB_INFO.meetingVenueAddress,
    notes: 'Members and guests welcome.',
    is_cancelled: false,
    is_published: true,
  },
  {
    id: 3,
    meeting_date: '2027-03-13',
    start_time: '2:00 PM CST',
    end_time: null,
    title: 'March Regular Meeting',
    speaker_name: '[TBD]',
    speaker_topic: '[TBD]',
    location_name: CLUB_INFO.meetingVenueName,
    location_address: CLUB_INFO.meetingVenueAddress,
    notes: 'Members and guests welcome.',
    is_cancelled: false,
    is_published: true,
  },
  {
    id: 4,
    meeting_date: '2027-04-10',
    start_time: '2:00 PM CDT',
    end_time: null,
    title: 'April Regular Meeting',
    speaker_name: '[TBD]',
    speaker_topic: '[TBD]',
    location_name: CLUB_INFO.meetingVenueName,
    location_address: CLUB_INFO.meetingVenueAddress,
    notes: 'Members and guests welcome.',
    is_cancelled: false,
    is_published: true,
  },
  {
    id: 5,
    meeting_date: '2027-05-08',
    start_time: '2:00 PM CDT',
    end_time: null,
    title: 'May Regular Meeting',
    speaker_name: '[TBD]',
    speaker_topic: '[TBD]',
    location_name: CLUB_INFO.meetingVenueName,
    location_address: CLUB_INFO.meetingVenueAddress,
    notes: 'Members and guests welcome.',
    is_cancelled: false,
    is_published: true,
  },
  {
    id: 6,
    meeting_date: '2027-06-12',
    start_time: '2:00 PM CDT',
    end_time: null,
    title: 'June Regular Meeting',
    speaker_name: '[TBD]',
    speaker_topic: '[TBD]',
    location_name: CLUB_INFO.meetingVenueName,
    location_address: CLUB_INFO.meetingVenueAddress,
    notes: 'Final regular meeting before the July & August summer break.',
    is_cancelled: false,
    is_published: true,
  },
  {
    id: 7,
    meeting_date: '2027-09-11',
    start_time: '2:00 PM CDT',
    end_time: null,
    title: 'September Regular Meeting',
    speaker_name: '[TBD]',
    speaker_topic: '[TBD]',
    location_name: CLUB_INFO.meetingVenueName,
    location_address: CLUB_INFO.meetingVenueAddress,
    notes: 'Meetings resume following the summer break. Members and guests welcome.',
    is_cancelled: false,
    is_published: true,
  },
  {
    id: 8,
    meeting_date: '2027-10-09',
    start_time: '2:00 PM CDT',
    end_time: null,
    title: 'October Regular Meeting',
    speaker_name: '[TBD]',
    speaker_topic: '[TBD]',
    location_name: CLUB_INFO.meetingVenueName,
    location_address: CLUB_INFO.meetingVenueAddress,
    notes: 'Members and guests welcome. New memberships after Sept 30 include the following year.',
    is_cancelled: false,
    is_published: true,
  },
  {
    id: 9,
    meeting_date: '2027-11-13',
    start_time: '2:00 PM CST',
    end_time: null,
    title: 'November Regular Meeting',
    speaker_name: '[TBD]',
    speaker_topic: '[TBD]',
    location_name: CLUB_INFO.meetingVenueName,
    location_address: CLUB_INFO.meetingVenueAddress,
    notes: 'Members and guests welcome.',
    is_cancelled: false,
    is_published: true,
  },
  {
    id: 10,
    meeting_date: '2027-12-11',
    start_time: '2:00 PM CST',
    end_time: null,
    title: 'December Regular Meeting',
    speaker_name: '[TBD]',
    speaker_topic: '[TBD]',
    location_name: CLUB_INFO.meetingVenueName,
    location_address: CLUB_INFO.meetingVenueAddress,
    notes: 'Members and guests welcome.',
    is_cancelled: false,
    is_published: true,
  },
];

export const DEFAULT_COIN_SHOW: ClubEvent = {
  id: 1,
  title: 'Annual Fall Coin, Stamp & Collectible Show',
  event_type: 'coin_show',
  date_label: '[TBD — 2027 Dates Not Yet Set]',
  start_date: null,
  end_date: null,
  hours_summary: '[TBD] (Typical hours: Sat 10:00 AM – 5:00 PM, Sun 10:00 AM – 4:00 PM)',
  venue_name: CLUB_INFO.showVenueName,
  venue_address: CLUB_INFO.showVenueAddress,
  admission_info: '[TBD] (2026 admission was $5 CAD)',
  dealer_info:
    '[TBD] — Dealer table pricing, setup hours, and bourse inquiries will be posted once confirmed. Contact president@manitobacoinclub.org for early inquiries.',
  description:
    'Manitoba Coin Club’s flagship weekend bourse featuring Canadian and world coins, banknotes, stamps, tokens, medals, and collectibles from regional dealers.',
  poster_url: null,
  poster_image_url: null,
  is_featured: true,
  is_published: true,
};

export const DEFAULT_ANNOUNCEMENTS: Announcement[] = [
  {
    id: 1,
    title: '2027 Monthly Meeting Schedule',
    body: 'Regular Manitoba Coin Club meetings are held in person on the second Saturday of each month at 2:00 PM at the Winnipeg Royal Canadian Mint (520 Lagimodiere Blvd), from September through June, with a summer break in July and August. Visitors and guests are always welcome.',
    audience: 'public',
    is_pinned: true,
    published_at: '2026-12-12T00:00:00Z',
    expires_at: null,
    is_published: true,
  },
];

export type ResourceCategory =
  | 'Associations & Shows'
  | 'Education & Reference'
  | 'Grading & Valuation'
  | 'Regional & Sister Clubs'
  | 'Manitoba & Canadian Dealers'
  | 'World Mints & Central Banks';

export interface ResourceLink {
  name: string;
  url: string;
  category: ResourceCategory;
  region?: string;
  description: string;
}

export const RESOURCE_LINKS: ResourceLink[] = [
  // Associations & Show Calendars
  {
    name: 'Royal Canadian Numismatic Association (RCNA)',
    url: 'https://www.rcna.ca/',
    category: 'Associations & Shows',
    region: 'Canada',
    description: 'Canada’s national numismatic organization, correspondence courses, and affiliated club directory. MCC is a Charter Member.',
  },
  {
    name: 'Ontario Numismatic Association (ONA)',
    url: 'https://www.the-ona.ca/',
    category: 'Associations & Shows',
    region: 'Canada',
    description: 'Regional Canadian numismatic association offering publications, club resources, and annual conventions.',
  },
  {
    name: 'American Numismatic Association (ANA)',
    url: 'https://www.money.org/',
    category: 'Associations & Shows',
    region: 'North America',
    description: 'Non-profit educational organization featuring the Money Museum, The Numismatist journal, and collector seminars.',
  },
  {
    name: 'Canadian Coin News — Events Calendar',
    url: 'https://canadiancoinnews.com/events/',
    category: 'Associations & Shows',
    region: 'Canada',
    description: 'Primary directory of upcoming Canadian and North American coin shows, including Manitoba Coin Club shows.',
  },
  {
    name: 'Canadian Stamp News — Events Calendar',
    url: 'https://canadianstampnews.com/events/',
    category: 'Associations & Shows',
    region: 'Canada',
    description: 'Listings for philatelic and combined coin-and-stamp shows across Canada.',
  },
  {
    name: 'Canadian Association of Numismatic Dealers (CAND)',
    url: 'https://www.cand.org/',
    category: 'Associations & Shows',
    region: 'Canada',
    description: 'National directory of vetted Canadian professional coin and banknote dealers.',
  },
  {
    name: 'Medallic Art Society of Canada (MASC)',
    url: 'https://www.medallicart.ca/',
    category: 'Associations & Shows',
    region: 'Canada',
    description: 'Organization promoting Canadian art medals, sculpture, and medallic craftsmanship.',
  },
  {
    name: 'International Bank Note Society (IBNS)',
    url: 'https://www.theibns.org/',
    category: 'Associations & Shows',
    region: 'International',
    description: 'Worldwide society dedicated to the study and collecting of paper money.',
  },

  // Education & Reference
  {
    name: 'Numista World Coin & Banknote Catalogue',
    url: 'https://en.numista.com/',
    category: 'Education & Reference',
    region: 'International',
    description: 'Community-maintained catalogue for identifying world coins, banknotes, and exonumia by metal, ruler, and legend.',
  },
  {
    name: 'Coins & Canada',
    url: 'https://www.coinsandcanada.com/',
    category: 'Education & Reference',
    region: 'Canada',
    description: 'Reference guide for Canadian decimal coins, banknotes, varieties, errors, and mintages.',
  },
  {
    name: 'Bank of Canada Museum',
    url: 'https://www.bankofcanadamuseum.ca/',
    category: 'Education & Reference',
    region: 'Canada',
    description: 'National Currency Collection exhibits, historical banknote archives, and educational materials.',
  },
  {
    name: 'Newman Numismatic Portal (NNP)',
    url: 'https://nnp.wustl.edu/',
    category: 'Education & Reference',
    region: 'North America',
    description: 'Free digital library of digitized numismatic books, periodicals, auction catalogues, and research papers.',
  },
  {
    name: 'RCNA Correspondence Courses',
    url: 'https://www.rcna.ca/courseI.php',
    category: 'Education & Reference',
    region: 'Canada',
    description: 'Structured Canadian numismatic study courses covering coinage, grading, tokens, and paper money.',
  },
  {
    name: 'The E-Sylum (Numismatic Bibliomania Society)',
    url: 'https://www.coinbooks.org/',
    category: 'Education & Reference',
    region: 'International',
    description: 'Weekly electronic newsletter dedicated to numismatic literature, research, and book collecting.',
  },
  {
    name: 'Canadian Numismatic Resources (CNR-RNC)',
    url: 'https://cnr-rnc.ca/',
    category: 'Education & Reference',
    region: 'Canada',
    description: 'Bilingual Canadian numismatic reference hub curated by Canadian researchers.',
  },
  {
    name: 'CoinWeek Numismatic Education',
    url: 'https://coinweek.com/',
    category: 'Education & Reference',
    region: 'International',
    description: 'Articles, videos, and beginner-to-advanced collecting guides across world and North American coinage.',
  },
  {
    name: 'The Canadian Encyclopedia — Coins and Tokens',
    url: 'https://www.thecanadianencyclopedia.ca/en/article/coins-and-tokens',
    category: 'Education & Reference',
    region: 'Canada',
    description: 'Accessible historical overview of currency and token use in Canada from New France to modern issues.',
  },
  {
    name: 'Smithsonian National Numismatic Collection',
    url: 'https://americanhistory.si.edu/collections/subjects/numismatics',
    category: 'Education & Reference',
    region: 'USA',
    description: 'Online archival access to one of the world’s largest historical monetary collections.',
  },
  {
    name: 'TokenCatalog.com',
    url: 'https://tokencatalog.com/',
    category: 'Education & Reference',
    region: 'North America',
    description: 'Searchable database of trade tokens, merchant tokens, and exonumia across North America.',
  },
  {
    name: 'CONECA (Error & Variety Collectors)',
    url: 'https://conecaonline.org/',
    category: 'Education & Reference',
    region: 'North America',
    description: 'Educational reference for minting errors, doubled dies, and variety attribution.',
  },

  // Grading & Valuation
  {
    name: 'International Coin Certification Service (ICCS)',
    url: 'https://iccscoin.ca/',
    category: 'Grading & Valuation',
    region: 'Canada',
    description: 'Toronto-based Canadian coin authentication and grading service widely used across Canada.',
  },
  {
    name: 'Canadian Coin Certification Service (CCCS)',
    url: 'https://cccs.co/',
    category: 'Grading & Valuation',
    region: 'Canada',
    description: 'Canadian third-party grading service and population report for Canadian coins.',
  },
  {
    name: 'Numismatic Guaranty Company (NGC)',
    url: 'https://www.ngccoin.com/',
    category: 'Grading & Valuation',
    region: 'International',
    description: 'International grading, certification verification, world coin price guides, and census data.',
  },
  {
    name: 'PCGS Population & Price Resources',
    url: 'https://www.pcgs.com/',
    category: 'Grading & Valuation',
    region: 'International',
    description: 'Grading standards, Photograde visual references, and certification lookup tools.',
  },
  {
    name: 'Kitco Precious Metals Market Spot',
    url: 'https://www.kitco.com/market/',
    category: 'Grading & Valuation',
    region: 'International',
    description: 'Live bullion spot prices for gold, silver, platinum, and palladium.',
  },
  {
    name: 'Hugh Wood Canada — Collection Insurance',
    url: 'https://hwcanada.com/',
    category: 'Grading & Valuation',
    region: 'Canada',
    description: 'Specialized numismatic and collectibles insurance coverage available to Canadian collectors.',
  },

  // Regional & Sister Clubs
  {
    name: 'Winnipeg Philatelic Society (WPS)',
    url: 'https://www.winnipegphilatelicsociety.org/',
    category: 'Regional & Sister Clubs',
    region: 'Manitoba',
    description: 'Winnipeg’s historic stamp collecting society and frequent show partner.',
  },
  {
    name: 'Prairie Mountain Philatelic Society',
    url: 'https://prairiemountainstamps.com/',
    category: 'Regional & Sister Clubs',
    region: 'Manitoba',
    description: 'Western Manitoba stamp and postal history collecting club.',
  },
  {
    name: 'Saskatoon Coin Club',
    url: 'https://www.saskatooncoinclub.ca/',
    category: 'Regional & Sister Clubs',
    region: 'Saskatchewan',
    description: 'Neighbouring prairie club publishing collector articles and hosting Saskatchewan shows.',
  },
  {
    name: 'Regina Coin Club',
    url: 'https://www.reginacoinclub.com/',
    category: 'Regional & Sister Clubs',
    region: 'Saskatchewan',
    description: 'Active Saskatchewan numismatic society hosting semi-annual coin and stamp shows.',
  },
  {
    name: 'Calgary Numismatic Society',
    url: 'https://www.calgarynumismaticsociety.org/',
    category: 'Regional & Sister Clubs',
    region: 'Alberta',
    description: 'Major Western Canadian coin club with collector corner articles and show listings.',
  },
  {
    name: 'Edmonton Numismatic Society',
    url: 'https://edmontoncoinclub.com/',
    category: 'Regional & Sister Clubs',
    region: 'Alberta',
    description: 'Edmonton coin club featuring buying/selling/appraisal guidance and annual shows.',
  },
  {
    name: 'North Shore Numismatic Society',
    url: 'https://northshorenumismaticsociety.org/',
    category: 'Regional & Sister Clubs',
    region: 'British Columbia',
    description: 'British Columbia club with extensive club directory and educational newsletter archive.',
  },

  // Manitoba & Canadian Dealers
  {
    name: 'Gatewest Coin',
    url: 'https://www.gatewestcoin.com/',
    category: 'Manitoba & Canadian Dealers',
    region: 'Winnipeg, MB',
    description: 'Long-standing Winnipeg coin, banknote, and bullion dealer.',
  },
  {
    name: 'A.B. Coins & Collectibles (Abe Nuss)',
    url: 'mailto:abcoin@mymts.net',
    category: 'Manitoba & Canadian Dealers',
    region: 'Winnipeg, MB',
    description: 'Local Winnipeg numismatic dealer (email contact).',
  },
  {
    name: 'Brian Gibson Coins & Banknotes',
    url: 'mailto:vbgibson@mts.net',
    category: 'Manitoba & Canadian Dealers',
    region: 'Winnipeg, MB',
    description: 'Local Winnipeg coins and banknotes dealer (email contact).',
  },
  {
    name: 'Stetson Coins (Larry Dalman)',
    url: 'mailto:stetsoncoins@gmail.com',
    category: 'Manitoba & Canadian Dealers',
    region: 'Winnipeg, MB',
    description: 'Local Winnipeg Canadian coin dealer and numismatic educator (email contact).',
  },
  {
    name: 'P.C. Coin & Collectibles (Patric Chiasson)',
    url: 'mailto:coinliquidator@live.com',
    category: 'Manitoba & Canadian Dealers',
    region: 'Steinbach, MB',
    description: 'Manitoba coin and collectibles dealer (email contact).',
  },
  {
    name: 'The Canadian Numismatic Company (TCNC)',
    url: 'https://auctions.canadiancoinsandpapermoney.com/',
    category: 'Manitoba & Canadian Dealers',
    region: 'Canada',
    description: 'Canadian numismatic auction house specializing in rare coins and paper money.',
  },
  {
    name: 'West Edmonton Coin & Stamp',
    url: 'https://westedmontoncoinandstamp.com/',
    category: 'Manitoba & Canadian Dealers',
    region: 'Edmonton, AB',
    description: 'Western Canadian retail dealer offering coins, banknotes, bullion, and collecting supplies.',
  },
  {
    name: 'Heritage Auctions — World & Ancient Coins',
    url: 'https://coins.ha.com/',
    category: 'Manitoba & Canadian Dealers',
    region: 'International',
    description: 'Major auction archive useful for researching realized market prices and provenance.',
  },

  // World Mints & Central Banks
  {
    name: 'Royal Canadian Mint (Winnipeg & Ottawa)',
    url: 'https://www.mint.ca/',
    category: 'World Mints & Central Banks',
    region: 'Canada',
    description: 'Canada’s national mint—including the Winnipeg facility where MCC holds monthly meetings.',
  },
  {
    name: 'Bank of Canada — Banknotes',
    url: 'https://www.bankofcanada.ca/banknotes/',
    category: 'World Mints & Central Banks',
    region: 'Canada',
    description: 'Official Canadian polymer and historical paper banknote series reference.',
  },
  {
    name: 'United States Mint',
    url: 'https://www.usmint.gov/',
    category: 'World Mints & Central Banks',
    region: 'USA',
    description: 'Official site for U.S. circulating and commemorative coinage.',
  },
  {
    name: 'The Royal Mint (United Kingdom)',
    url: 'https://www.royalmint.com/',
    category: 'World Mints & Central Banks',
    region: 'United Kingdom',
    description: 'Official British mint and historical coin reference.',
  },
  {
    name: 'Royal Australian Mint',
    url: 'https://www.ramint.gov.au/',
    category: 'World Mints & Central Banks',
    region: 'Australia',
    description: 'Australia’s national circulating and collector coin mint.',
  },
  {
    name: 'The Perth Mint',
    url: 'https://www.perthmint.com/',
    category: 'World Mints & Central Banks',
    region: 'Australia',
    description: 'Historic Australian bullion and collector mint.',
  },
  {
    name: 'Austrian Mint (Münze Österreich)',
    url: 'https://www.muenzeoesterreich.at/eng/',
    category: 'World Mints & Central Banks',
    region: 'Austria',
    description: 'Vienna mint with over 800 years of European coinage heritage.',
  },
  {
    name: 'Monnaie de Paris (Paris Mint)',
    url: 'https://www.monnaiedeparis.fr/en',
    category: 'World Mints & Central Banks',
    region: 'France',
    description: 'France’s national mint and medallic art institution.',
  },
  {
    name: 'Japan Mint',
    url: 'https://www.mint.go.jp/eng',
    category: 'World Mints & Central Banks',
    region: 'Japan',
    description: 'Official Japanese national mint and coin catalogue.',
  },
  {
    name: 'South African Mint',
    url: 'https://www.samint.co.za/',
    category: 'World Mints & Central Banks',
    region: 'South Africa',
    description: 'Official mint of South Africa, striking circulating coins and Krugerrands.',
  },
];
