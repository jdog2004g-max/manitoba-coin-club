-- Schedule automatic annual suspension of unpaid member accounts
-- Runs every January 1 at 06:00 UTC = January 1 at 12:00 AM CST (Winnipeg Time)
do $$
declare
  v_job_id bigint;
begin
  for v_job_id in
    select jobid from cron.job where jobname = 'mcc_jan1_suspend_unpaid_members'
  loop
    perform cron.unschedule(v_job_id);
  end loop;

  perform cron.schedule(
    'mcc_jan1_suspend_unpaid_members',
    '0 6 1 1 *',
    $job$select private.suspend_unpaid_members(null, 'scheduled_jan1', null);$job$
  );
end;
$$;
