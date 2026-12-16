-- Manitoba Coin Club — Official Library Catalogue (Nov 2024)
-- 73 verified holdings across 6 official categories

insert into public.library_books (
  category,
  title,
  author,
  edition_year,
  format,
  pages,
  notes,
  isbn,
  status
)
values
  -- Numismatic History (18)
  ('Numismatic History', '1000 Brave Canadians (Bravery Medals Awarded)', 'Blatherwick, Surgeon Commander F. J.', '1991', 'Softcover', 415, null, '9780919801585', 'available'),
  ('Numismatic History', 'Adam Shortt''s History of Canadian Currency & Banking 1600-1880', 'Canadian Bankers'' Assoc.', '1986', 'Hardcover', 904, null, '9780919227392', 'available'),
  ('Numismatic History', 'All the Money in the World. Art & History of Paper Money & Coins', 'Mudd, Douglas', '2006', 'Hardcover', 175, 'Colour photos', '9780060888374', 'available'),
  ('Numismatic History', 'Aspects of the Numismatics of North America', 'Regina Coin Club (Editor: C.F. Gilboy)', '1986', 'Hardcover', 288, null, '9780969250302', 'available'),
  ('Numismatic History', 'Canada''s First Bank, A History of the Bank of Montreal, volume 1', 'Denison, Merrill', '1967', 'Hardcover', 472, null, 'N/A (Pre-ISBN)', 'available'),
  ('Numismatic History', 'Canada''s First Bank, A History of the Bank of Montreal, volume 2', 'Denison, Merrill', '1967', 'Hardcover', 454, null, 'N/A (Pre-ISBN)', 'available'),
  ('Numismatic History', 'Canadian Banks and Bank-Notes', 'Howard, C. S.', '1962', 'Hardcover', 50, null, 'N/A (Pre-ISBN)', 'available'),
  ('Numismatic History', 'Canadian Numismatic Association (CNA), A Half Century of Advancement in Numismatics', 'Clute, S.', '1999', 'Hardcover', 148, null, '9781550567328', 'available'),
  ('Numismatic History', 'Canadian Silver Dollars', 'Gilmore, Starr (Editors: H.C. Taylor & Somer James)', '1961', 'Softcover', 96, null, 'N/A (Pre-ISBN)', 'available'),
  ('Numismatic History', 'Coin Collecting', 'Milne, J. G., Sutherland, C. H. V. & Thompson, J. D. A.', '1956', 'Hardcover', 241, null, 'N/A (Pre-ISBN)', 'available'),
  ('Numismatic History', 'Faking It! A History of Counterfeiting in Canada', 'Powell, James & Moxley, Jill', '2014', 'Softcover', 161, null, '9781771230445', 'available'),
  ('Numismatic History', 'History of the Canadian Dollar (Bank of Canada)', 'Powell, James', '1999', 'Softcover', 67, null, '9780662281238', 'available'),
  ('Numismatic History', 'Money Tells the Story (brief history of money)', 'Dodson, Rear Admiral O. H.', '1962', 'Softcover', 64, null, 'N/A (Pre-ISBN)', 'available'),
  ('Numismatic History', 'Money of the World. Coins That Made History', 'Goldberg, Ira & Larry (editors)', '2007', 'Hardcover', 312, 'Colour photos', '9780794820626', 'available'),
  ('Numismatic History', 'My 2 Cents Worth', 'Veffer, Jack', '1992', 'Softcover', 353, null, null, 'available'),
  ('Numismatic History', 'Phantom Banks and the Financial Crisis of 1837', 'Bank of Canada', '2014', 'Exhibit pamphlet', 14, null, null, 'available'),
  ('Numismatic History', 'Picus Journal (The)', 'Classical & Medieval Numismatic Society', '1996', 'Softcover', 175, null, 'ISSN 1188-519X', 'available'),
  ('Numismatic History', 'Royal Canadian Mint & Canadian Coinage, Striking Impressions, 2nd ed.', 'Haxby, J. A.', '1986', 'Softcover', 288, null, '9780660121406', 'available'),

  -- Coin & Paper Money Catalogues (15)
  ('Coin & Paper Money Catalogues', 'Catalog of Paper Money Around the World (inexpensive notes)', 'Loeb, Dr. Walter M', '1961', 'Softcover', 75, 'B & W photos, prices', 'N/A (Pre-ISBN)', 'available'),
  ('Coin & Paper Money Catalogues', 'Catalogue & Ency. of U.S. Morgan & Peace Silver Dollars', 'Van Allen, L. C. & Mallis, A. G', '1976', 'Hardcover', 316, 'B & W photos, w. rarity', '9780668040211', 'available'),
  ('Coin & Paper Money Catalogues', 'Charlton Catalogue of Cdn Coins, Collector & Maple Leaf Issues, 7th ed, Vol. 2', 'Drake, M.', '2017', 'Spiral', 548, 'Colour, prices', null, 'available'),
  ('Coin & Paper Money Catalogues', 'Coins & Banknotes of Mongolia', 'Enkhbat, Ch., Nyamaa, B. & Batsaikhan, Ts.', '2002', 'Softcover', 160, 'Colour, no prices', null, 'available'),
  ('Coin & Paper Money Catalogues', 'Coins & Medals of the Vatican', 'Sadow, Joseph & Sarro, Thomas Jr.', '1977', 'Hardcover', 124, 'B & W photos, prices', '9780915262069', 'available'),
  ('Coin & Paper Money Catalogues', 'Coins of the Modern Olympic Games, volume one', 'Menard, Mechele', '1991', 'Hardcover', 326, 'Some colour photos, no prices', '9781895321005', 'available'),
  ('Coin & Paper Money Catalogues', 'Crowns of the World (silver dollar size)', 'Galletta, Gene', '1965', 'Softcover', 87, 'Some B & W photos, prices', 'N/A (Pre-ISBN)', 'available'),
  ('Coin & Paper Money Catalogues', 'Currency & Medals of P.E.I.', 'Graham, Robert; Kennedy, Earl; Becker, Richard', '1988', 'Hardcover', 160, 'B & W photos, no prices', '9780969147510', 'available'),
  ('Coin & Paper Money Catalogues', 'Interpam Book (World Paper Money Exhibits)', 'International Paper Money Congress', '1981', 'Hardcover', 141, 'B & W photos, no prices', null, 'available'),
  ('Coin & Paper Money Catalogues', 'Maldive Islands Money (shells, coins, notes)', 'Browder, Tim J.', '1969', 'Softcover', 48, 'B & W photos & drawings, no prices', 'N/A (Pre-ISBN)', 'available'),
  ('Coin & Paper Money Catalogues', 'MRI Bankers'' Guide to Foreign Currency (banknotes)', 'Monetary Research Inst.', '1994', 'Softcover', 278, 'B & W photos, no prices', null, 'available'),
  ('Coin & Paper Money Catalogues', 'Standard Catalogue of Cdn Coins, Tokens & Paper Money, 19th ed', 'Charlton, J.E.', '1971', 'Softcover', 183, 'B & W photos, prices', null, 'available'),
  ('Coin & Paper Money Catalogues', 'Standard Catalogue of Cdn Coins, Tokens & Paper Money, 22nd ed', 'Charlton, J.E.', '1974', 'Softcover', 183, 'B & W photos, prices', null, 'available'),
  ('Coin & Paper Money Catalogues', 'Two Dates Are Better Than One (Misplaced Dates on US Coins), 1st ed', 'Flynn, Kevin', '1997', 'Softcover', 512, 'B & W photos, w. rarity', null, 'available'),
  ('Coin & Paper Money Catalogues', 'World Paper Money Collectors Guide (checklist only)', 'Musser, Dwight L.', '1959', 'Softcover', 28, 'No photos or prices', 'N/A (Pre-ISBN)', 'available'),

  -- Compact Discs (2)
  ('Compact Discs', 'Behind the Scenes at the Royal Canadian Mint', 'Bromberg, Stephen (Canadian Coin)', null, 'CD', null, null, 'N/A', 'available'),
  ('Compact Discs', 'Jack Shinske Collection of Odd & Curious Money', 'Regina Coin Club', '2006', 'CD', null, null, 'N/A', 'available'),

  -- Token & Medal Catalogues (27)
  ('Token & Medal Catalogues', 'Alberta Trade Tokens', 'Stewart, Donald M.', '1987', 'Hardcover', 262, 'B & W drawings, w. rarity', '0-9692373-0-X', 'available'),
  ('Token & Medal Catalogues', 'Breton Tokens', 'Stanley, W. J. (Bill)', '2018', 'Spiral', 54, 'Colour photos, prices', 'None issued', 'available'),
  ('Token & Medal Catalogues', 'Canadian Municipal Trade Dollars, Pocket Checklist. 1st ed.', 'Pelletier, Serge', '1983', 'Softcover', 52, 'No photos, w. rarity', null, 'available'),
  ('Token & Medal Catalogues', 'Canadian Municipal Trade Dollars', 'Pelletier, Serge', '1984', 'Softcover', 170, 'B & W photos, prices', '9780919801134', 'available'),
  ('Token & Medal Catalogues', 'Canadian Municipal Trade Dollars, Pocket Checklist, 2nd ed.', 'Pelletier, Serge', '1986', 'Softcover', 88, 'No photos, prices', null, 'available'),
  ('Token & Medal Catalogues', 'Canadian Trade Dollar Handbook (1984 issues only)', 'Sauchenko, Jack P.', '1985', 'Softcover', 23, 'No photos, prices', null, 'available'),
  ('Token & Medal Catalogues', 'Canadian Trade Dollars', 'Nadin-Davis, R. Paul', '1981', 'Softcover', 15, 'No photos, w. rarity', null, 'available'),
  ('Token & Medal Catalogues', 'Canadian Trade Dollars', 'Nadin-Davis, R. Paul', '1982', 'Softcover', 24, 'No photos, w. rarity', null, 'available'),
  ('Token & Medal Catalogues', 'Canadian Trade Dollars', 'Nadin-Davis, R. Paul', '1983', 'Softcover', 19, 'No photos, w. rarity, separate price list', null, 'available'),
  ('Token & Medal Catalogues', 'Canadian Welcome Home Medals 1899-1945', 'Brown, George A.', '1991', 'Hardcover', 155, 'Colour photos, no prices', null, 'available'),
  ('Token & Medal Catalogues', 'Charlton Catalogue of Cdn. Numismatic Assoc''s Medals & Awards, 1st ed.', 'Cornwall, R. Brian', '1991', 'Softcover', 68, 'B & W photos', null, 'available'),
  ('Token & Medal Catalogues', 'Charlton Standard Catalogue of Cdn Communion Tokens, 1st ed.', 'Cross, W. K', '1992', 'Softcover', 270, 'B & W photos, prices', '9780889681040', 'available'),
  ('Token & Medal Catalogues', 'Communion Tokens of the Presbyterian Church in Canada', 'Bowman, Fred', '1965', 'Hardcover', 92, 'B & W drawings, rarity list', 'N/A (Pre-ISBN)', 'available'),
  ('Token & Medal Catalogues', 'Guide to Civil War Store Card Tokens', 'Fuld, George & Melvin', '1962', 'Softcover', 96, 'B & W photos, w. rarity', 'N/A (Pre-ISBN)', 'available'),
  ('Token & Medal Catalogues', 'Hands Across the Sea (US & Polish Exhibit)', 'American Medallic Sculpture Assoc', '2002', 'Softcover', 220, 'B & W photos, prices', null, 'available'),
  ('Token & Medal Catalogues', 'Illustrated Guide to Manitoba Trade Tokens (no municipal tokens)', 'Astwood, James W.', '2006', 'Spiral', 293, 'Colour, w. rarity', 'None issued (Privately printed)', 'available'),
  ('Token & Medal Catalogues', 'Illustrated History of Coins & Tokens (Canada)', 'Breton, P. N.', '1894 (1983 reprint)', 'Softcover', 214, 'B & W drawings, w. rarity', null, 'available'),
  ('Token & Medal Catalogues', 'Medals of Governors General of Canada', 'Clowery, Freeman', '1981', 'Softcover', 91, 'B & W photos, no prices', null, 'available'),
  ('Token & Medal Catalogues', 'Quebec Trade Dollars', 'Fecteau, Andre', '1985', 'Softcover', 46, 'B & W drawings, separate price list', null, 'available'),
  ('Token & Medal Catalogues', 'Saskatchewan Trade Tokens, 1st Addendum', 'Tannahill, Cecil C.', '1982', 'Softcover', 22, 'B & W drawings, w. rarity', null, 'available'),
  ('Token & Medal Catalogues', 'Saskatchewan Trade Tokens, 2nd Addendum', 'Tannahill, Cecil C.', '1982-1984', 'Softcover', 28, 'B & W drawings, w. rarity', null, 'available'),
  ('Token & Medal Catalogues', 'Saskatchewan Trade Tokens, 3rd Addendum', 'Rogal, Ron L.', '1987', 'Softcover', 29, 'B & W drawings, w. rarity', null, 'available'),
  ('Token & Medal Catalogues', 'Supplement to Trade & Advertising Tokens of Manitoba', 'Stewart, Donald M.', '1979', 'Softcover', 30, 'No photos, w. rarity', null, 'available'),
  ('Token & Medal Catalogues', 'Swiss Shooting Talers & Medals', 'Krause, Delbert Ray', '1965', 'Hardcover', 160, 'B & W photos, no prices', 'N/A (Pre-ISBN)', 'available'),
  ('Token & Medal Catalogues', 'Tokens of Quebec', 'Bowman, Fred', '1972', 'Softcover', 88, 'Few B & W photos, no prices', null, 'available'),
  ('Token & Medal Catalogues', 'Tokens, Trade Dollars & Numismatica of Alberni Valley, BC', 'Alberni Valley Coin Club', '1990', 'Softcover', 64, 'B & W photos, no prices', null, 'available'),
  ('Token & Medal Catalogues', 'Transportation Tokens of British Columbia', 'Gingras, Larry', '1963', 'Softcover', 15, 'B & W photos, no prices', 'N/A (Pre-ISBN)', 'available'),

  -- Auction Catalogues (10)
  ('Auction Catalogues', '1988 Torex Auction #6, Historical Medals', 'London Coin Centre Auctions', '1988', 'Hardcover', 142, null, 'N/A', 'available'),
  ('Auction Catalogues', '1996 Canadian Numismatic Association Convention Auction', 'Le Groupe Trans-Quebec', '1996', 'Spiral', 92, null, 'N/A', 'available'),
  ('Auction Catalogues', '1997 Canadian Numismatic Association Convention Auction', 'Le Groupe Trans-Quebec', '1997', 'Spiral', 98, null, 'N/A', 'available'),
  ('Auction Catalogues', '1998 Canadian Numismatic Association Convention Auction', 'Moore Numismatic Auctions Inc.', '1998', 'Softcover', 40, null, 'N/A', 'available'),
  ('Auction Catalogues', '1999 Canadian Numismatic Association Convention Auction', 'Moore Numismatic Auctions Inc.', '1999', 'Softcover', 56, null, 'N/A', 'available'),
  ('Auction Catalogues', '2000 Canadian Numismatic Association Convention Auction', 'Canadian Coinoisseur Inc.', '2000', 'Spiral', 76, null, 'N/A', 'available'),
  ('Auction Catalogues', '2001 Canadian Numismatic Association Convention Auction', 'North American Numismatics', '2001', 'Spiral', 93, null, 'N/A', 'available'),
  ('Auction Catalogues', '2002 Canadian Numismatic Association Convention Auction', 'Canadian Coinoisseur Inc.', '2002', 'Spiral', 108, null, 'N/A', 'available'),
  ('Auction Catalogues', '2003 Canadian Numismatic Association Convention Auction', 'North American Numismatics', '2003', 'Spiral', 108, null, 'N/A', 'available'),
  ('Auction Catalogues', '2004 Canadian Numismatic Association Convention Auction', 'North American Numismatics', '2004', 'Spiral', 110, null, 'N/A', 'available'),

  -- CNA Journals (1)
  (
    'CNA Journals',
    'CNA Journals (Annual Sets)',
    'Canadian Numismatic Association',
    '1993-2018',
    'Journal',
    null,
    'Complete except: 1995 (exc. May, Jun), 1996 (exc. Nov, Dec), 1997 (exc. Jan-Oct), 1998 (exc. Nov), 1999 (exc. Mar), 2000 (exc. Apr), 2001 (exc. Mar, Apr), 2005 (exc. Nov, Dec), 2006 (exc. Jan-Mar), 2008 (exc. Jun-Dec), 2009 (missing), 2010 (missing), 2011 (exc. Jan-Apr, Nov, Dec), 2012 (missing), 2013 (exc. Jan-Sep), 2014 (Jun only), 2016 (exc. Dec), 2018 (exc. Jul-Sep)',
    'N/A',
    'available'
  );
