-- Align public.library_books with official Manitoba Coin Club Library Catalogue (Nov 2024)
-- Official categories: Numismatic History, Coin & Paper Money Catalogues,
-- Token & Medal Catalogues, Auction Catalogues, Compact Discs, CNA Journals
-- Adds format, pages, and isbn columns while keeping call_number, notes, and status.

alter table public.library_books
  drop constraint if exists library_books_category_check;

alter table public.library_books
  alter column category set default 'Numismatic History';

alter table public.library_books
  add constraint library_books_category_check
  check (
    category in (
      'Numismatic History',
      'Coin & Paper Money Catalogues',
      'Token & Medal Catalogues',
      'Auction Catalogues',
      'Compact Discs',
      'CNA Journals'
    )
  );

alter table public.library_books
  add column if not exists format text check (format is null or char_length(trim(format)) <= 60),
  add column if not exists pages integer check (pages is null or (pages >= 1 and pages <= 20000)),
  add column if not exists isbn text check (isbn is null or char_length(trim(isbn)) <= 60);

alter table public.library_books
  drop constraint if exists library_books_notes_check;

alter table public.library_books
  add constraint library_books_notes_check
  check (notes is null or char_length(trim(notes)) <= 2000);
