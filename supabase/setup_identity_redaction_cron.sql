create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

select cron.schedule(
  'redact-stale-identity-sessions',
  '0 * * * *',
  $$
  select net.http_post(
    url := (
      select decrypted_secret
      from vault.decrypted_secrets
      where name = 'trashy_neighbors_project_url'
    ) || '/functions/v1/redact-stale-identity-sessions',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', (
        select decrypted_secret
        from vault.decrypted_secrets
        where name = 'trashy_neighbors_edge_secret_key'
      )
    ),
    body := '{}'::jsonb
  ) as request_id;
  $$
);
