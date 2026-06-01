create extension if not exists "pgcrypto";

create table if not exists public.spark_projects (
  id uuid primary key default gen_random_uuid(),
  email text,
  prompt text not null,
  generated_code text not null,
  preview_url text,
  deploy_url text,
  status text not null default 'generated' check (status in ('generated', 'deployed')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists spark_projects_email_created_at_idx
  on public.spark_projects (email, created_at desc);

create index if not exists spark_projects_status_idx
  on public.spark_projects (status);

alter table public.spark_projects enable row level security;

create or replace function public.set_spark_projects_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

drop trigger if exists set_spark_projects_updated_at on public.spark_projects;

create trigger set_spark_projects_updated_at
before update on public.spark_projects
for each row
execute function public.set_spark_projects_updated_at();
