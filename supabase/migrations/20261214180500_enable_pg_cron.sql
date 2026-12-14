-- Enable pg_cron in pg_catalog for automated January 1 dues rollover
create extension if not exists pg_cron with schema pg_catalog;
