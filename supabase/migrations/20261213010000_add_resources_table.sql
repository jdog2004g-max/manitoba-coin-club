-- Manitoba Coin Club Incorporated (MCC)
-- Dynamic Collector Resources Table, RLS Policies, and Initial Seed Data

create table if not exists public.resources (
  id bigint generated always as identity primary key,
  name text not null,
  url text not null check (url ~* '^(https?://|mailto:)'),
  category text not null check (category in (
    'Associations & Shows',
    'Education & Reference',
    'Grading & Valuation',
    'Regional & Sister Clubs',
    'Manitoba & Canadian Dealers',
    'World Mints & Central Banks'
  )),
  region text,
  description text not null,
  sort_order integer not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists resources_category_sort_idx
  on public.resources (category, sort_order asc, name asc)
  where is_published = true;

create trigger resources_set_updated_at
  before update on public.resources
  for each row execute function private.set_updated_at();

revoke all on public.resources from anon, authenticated;
grant select on public.resources to anon;
grant select, insert, update, delete on public.resources to authenticated;

alter table public.resources enable row level security;

create policy "Public can view published resources"
  on public.resources for select to anon
  using (is_published = true);

create policy "Authenticated can view published resources and admins view all"
  on public.resources for select to authenticated
  using (is_published = true or (select private.is_admin()));

create policy "Admins can insert resources"
  on public.resources for insert to authenticated
  with check ((select private.is_admin()));

create policy "Admins can update resources"
  on public.resources for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "Admins can delete resources"
  on public.resources for delete to authenticated
  using ((select private.is_admin()));

insert into public.resources (name, url, category, region, description, sort_order, is_published)
values
  ('Royal Canadian Numismatic Association (RCNA)', 'https://www.rcna.ca/', 'Associations & Shows', 'Canada', 'Canada’s national numismatic organization, correspondence courses, and affiliated club directory. MCC is a Charter Member.', 1, true),
  ('Ontario Numismatic Association (ONA)', 'https://www.the-ona.ca/', 'Associations & Shows', 'Canada', 'Regional Canadian numismatic association offering publications, club resources, and annual conventions.', 2, true),
  ('American Numismatic Association (ANA)', 'https://www.money.org/', 'Associations & Shows', 'North America', 'Non-profit educational organization featuring the Money Museum, The Numismatist journal, and collector seminars.', 3, true),
  ('Canadian Coin News — Events Calendar', 'https://canadiancoinnews.com/events/', 'Associations & Shows', 'Canada', 'Primary directory of upcoming Canadian and North American coin shows, including Manitoba Coin Club shows.', 4, true),
  ('Canadian Stamp News — Events Calendar', 'https://canadianstampnews.com/events/', 'Associations & Shows', 'Canada', 'Listings for philatelic and combined coin-and-stamp shows across Canada.', 5, true),
  ('Canadian Association of Numismatic Dealers (CAND)', 'https://www.cand.org/', 'Associations & Shows', 'Canada', 'National directory of vetted Canadian professional coin and banknote dealers.', 6, true),
  ('Medallic Art Society of Canada (MASC)', 'https://www.medallicart.ca/', 'Associations & Shows', 'Canada', 'Organization promoting Canadian art medals, sculpture, and medallic craftsmanship.', 7, true),
  ('International Bank Note Society (IBNS)', 'https://www.theibns.org/', 'Associations & Shows', 'International', 'Worldwide society dedicated to the study and collecting of paper money.', 8, true),
  ('Numista World Coin & Banknote Catalogue', 'https://en.numista.com/', 'Education & Reference', 'International', 'Community-maintained catalogue for identifying world coins, banknotes, and exonumia by metal, ruler, and legend.', 9, true),
  ('Coins & Canada', 'https://www.coinsandcanada.com/', 'Education & Reference', 'Canada', 'Reference guide for Canadian decimal coins, banknotes, varieties, errors, and mintages.', 10, true),
  ('Bank of Canada Museum', 'https://www.bankofcanadamuseum.ca/', 'Education & Reference', 'Canada', 'National Currency Collection exhibits, historical banknote archives, and educational materials.', 11, true),
  ('Newman Numismatic Portal (NNP)', 'https://nnp.wustl.edu/', 'Education & Reference', 'North America', 'Free digital library of digitized numismatic books, periodicals, auction catalogues, and research papers.', 12, true),
  ('RCNA Correspondence Courses', 'https://www.rcna.ca/courseI.php', 'Education & Reference', 'Canada', 'Structured Canadian numismatic study courses covering coinage, grading, tokens, and paper money.', 13, true),
  ('The E-Sylum (Numismatic Bibliomania Society)', 'https://www.coinbooks.org/', 'Education & Reference', 'International', 'Weekly electronic newsletter dedicated to numismatic literature, research, and book collecting.', 14, true),
  ('Canadian Numismatic Resources (CNR-RNC)', 'https://cnr-rnc.ca/', 'Education & Reference', 'Canada', 'Bilingual Canadian numismatic reference hub curated by Canadian researchers.', 15, true),
  ('CoinWeek Numismatic Education', 'https://coinweek.com/', 'Education & Reference', 'International', 'Articles, videos, and beginner-to-advanced collecting guides across world and North American coinage.', 16, true),
  ('The Canadian Encyclopedia — Coins and Tokens', 'https://www.thecanadianencyclopedia.ca/en/article/coins-and-tokens', 'Education & Reference', 'Canada', 'Accessible historical overview of currency and token use in Canada from New France to modern issues.', 17, true),
  ('Smithsonian National Numismatic Collection', 'https://americanhistory.si.edu/collections/subjects/numismatics', 'Education & Reference', 'USA', 'Online archival access to one of the world’s largest historical monetary collections.', 18, true),
  ('TokenCatalog.com', 'https://tokencatalog.com/', 'Education & Reference', 'North America', 'Searchable database of trade tokens, merchant tokens, and exonumia across North America.', 19, true),
  ('CONECA (Error & Variety Collectors)', 'https://conecaonline.org/', 'Education & Reference', 'North America', 'Educational reference for minting errors, doubled dies, and variety attribution.', 20, true),
  ('International Coin Certification Service (ICCS)', 'https://iccscoin.ca/', 'Grading & Valuation', 'Canada', 'Toronto-based Canadian coin authentication and grading service widely used across Canada.', 21, true),
  ('Canadian Coin Certification Service (CCCS)', 'https://cccs.co/', 'Grading & Valuation', 'Canada', 'Canadian third-party grading service and population report for Canadian coins.', 22, true),
  ('Numismatic Guaranty Company (NGC)', 'https://www.ngccoin.com/', 'Grading & Valuation', 'International', 'International grading, certification verification, world coin price guides, and census data.', 23, true),
  ('PCGS Population & Price Resources', 'https://www.pcgs.com/', 'Grading & Valuation', 'International', 'Grading standards, Photograde visual references, and certification lookup tools.', 24, true),
  ('Kitco Precious Metals Market Spot', 'https://www.kitco.com/market/', 'Grading & Valuation', 'International', 'Live bullion spot prices for gold, silver, platinum, and palladium.', 25, true),
  ('Hugh Wood Canada — Collection Insurance', 'https://hwcanada.com/', 'Grading & Valuation', 'Canada', 'Specialized numismatic and collectibles insurance coverage available to Canadian collectors.', 26, true),
  ('Winnipeg Philatelic Society (WPS)', 'https://www.winnipegphilatelicsociety.org/', 'Regional & Sister Clubs', 'Manitoba', 'Winnipeg’s historic stamp collecting society and frequent show partner.', 27, true),
  ('Prairie Mountain Philatelic Society', 'https://prairiemountainstamps.com/', 'Regional & Sister Clubs', 'Manitoba', 'Western Manitoba stamp and postal history collecting club.', 28, true),
  ('Saskatoon Coin Club', 'https://www.saskatooncoinclub.ca/', 'Regional & Sister Clubs', 'Saskatchewan', 'Neighbouring prairie club publishing collector articles and hosting Saskatchewan shows.', 29, true),
  ('Regina Coin Club', 'https://www.reginacoinclub.com/', 'Regional & Sister Clubs', 'Saskatchewan', 'Active Saskatchewan numismatic society hosting semi-annual coin and stamp shows.', 30, true),
  ('Calgary Numismatic Society', 'https://www.calgarynumismaticsociety.org/', 'Regional & Sister Clubs', 'Alberta', 'Major Western Canadian coin club with collector corner articles and show listings.', 31, true),
  ('Edmonton Numismatic Society', 'https://edmontoncoinclub.com/', 'Regional & Sister Clubs', 'Alberta', 'Edmonton coin club featuring buying/selling/appraisal guidance and annual shows.', 32, true),
  ('North Shore Numismatic Society', 'https://northshorenumismaticsociety.org/', 'Regional & Sister Clubs', 'British Columbia', 'British Columbia club with extensive club directory and educational newsletter archive.', 33, true),
  ('Gatewest Coin', 'https://www.gatewestcoin.com/', 'Manitoba & Canadian Dealers', 'Winnipeg, MB', 'Long-standing Winnipeg coin, banknote, and bullion dealer.', 34, true),
  ('A.B. Coins & Collectibles (Abe Nuss)', 'mailto:abcoin@mymts.net', 'Manitoba & Canadian Dealers', 'Winnipeg, MB', 'Local Winnipeg numismatic dealer (email contact).', 35, true),
  ('Brian Gibson Coins & Banknotes', 'mailto:vbgibson@mts.net', 'Manitoba & Canadian Dealers', 'Winnipeg, MB', 'Local Winnipeg coins and banknotes dealer (email contact).', 36, true),
  ('Stetson Coins (Larry Dalman)', 'mailto:stetsoncoins@gmail.com', 'Manitoba & Canadian Dealers', 'Winnipeg, MB', 'Local Winnipeg Canadian coin dealer and numismatic educator (email contact).', 37, true),
  ('P.C. Coin & Collectibles (Patric Chiasson)', 'mailto:coinliquidator@live.com', 'Manitoba & Canadian Dealers', 'Steinbach, MB', 'Manitoba coin and collectibles dealer (email contact).', 38, true),
  ('The Canadian Numismatic Company (TCNC)', 'https://auctions.canadiancoinsandpapermoney.com/', 'Manitoba & Canadian Dealers', 'Canada', 'Canadian numismatic auction house specializing in rare coins and paper money.', 39, true),
  ('West Edmonton Coin & Stamp', 'https://westedmontoncoinandstamp.com/', 'Manitoba & Canadian Dealers', 'Edmonton, AB', 'Western Canadian retail dealer offering coins, banknotes, bullion, and collecting supplies.', 40, true),
  ('Heritage Auctions — World & Ancient Coins', 'https://coins.ha.com/', 'Manitoba & Canadian Dealers', 'International', 'Major auction archive useful for researching realized market prices and provenance.', 41, true),
  ('Royal Canadian Mint (Winnipeg & Ottawa)', 'https://www.mint.ca/', 'World Mints & Central Banks', 'Canada', 'Canada’s national mint—including the Winnipeg facility where MCC holds monthly meetings.', 42, true),
  ('Bank of Canada — Banknotes', 'https://www.bankofcanada.ca/banknotes/', 'World Mints & Central Banks', 'Canada', 'Official Canadian polymer and historical paper banknote series reference.', 43, true),
  ('United States Mint', 'https://www.usmint.gov/', 'World Mints & Central Banks', 'USA', 'Official site for U.S. circulating and commemorative coinage.', 44, true),
  ('The Royal Mint (United Kingdom)', 'https://www.royalmint.com/', 'World Mints & Central Banks', 'United Kingdom', 'Official British mint and historical coin reference.', 45, true),
  ('Royal Australian Mint', 'https://www.ramint.gov.au/', 'World Mints & Central Banks', 'Australia', 'Australia’s national circulating and collector coin mint.', 46, true),
  ('The Perth Mint', 'https://www.perthmint.com/', 'World Mints & Central Banks', 'Australia', 'Historic Australian bullion and collector mint.', 47, true),
  ('Austrian Mint (Münze Österreich)', 'https://www.muenzeoesterreich.at/eng/', 'World Mints & Central Banks', 'Austria', 'Vienna mint with over 800 years of European coinage heritage.', 48, true),
  ('Monnaie de Paris (Paris Mint)', 'https://www.monnaiedeparis.fr/en', 'World Mints & Central Banks', 'France', 'France’s national mint and medallic art institution.', 49, true),
  ('Japan Mint', 'https://www.mint.go.jp/eng', 'World Mints & Central Banks', 'Japan', 'Official Japanese national mint and coin catalogue.', 50, true),
  ('South African Mint', 'https://www.samint.co.za/', 'World Mints & Central Banks', 'South Africa', 'Official mint of South Africa, striking circulating coins and Krugerrands.', 51, true);
