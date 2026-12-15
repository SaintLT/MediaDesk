-- MediaDesk — 0005: multi-department ticket routing and departmental admin isolation.
-- Backward-compatible: existing tickets/categories are retained and mapped to Media.
-- The existing ICT department and its administrator remain unchanged.

begin;

do $$
declare
  media_id uuid;
begin
  select id into media_id from public.departments where lower(name) = 'media' and is_active;
  if media_id is null then
    raise exception 'Active Media department is required before this migration can run.';
  end if;

  alter table public.ticket_categories
    add column if not exists department_id uuid references public.departments(id);

  update public.ticket_categories
     set department_id = media_id
   where department_id is null;

  alter table public.ticket_categories
    alter column department_id set not null;

  alter table public.tickets
    add column if not exists service_department_id uuid references public.departments(id);

  update public.tickets t
     set service_department_id = coalesce(c.department_id, media_id)
    from public.ticket_categories c
   where c.id = t.category_id
     and t.service_department_id is null;

  update public.tickets
     set service_department_id = media_id
   where service_department_id is null;

  alter table public.tickets alter column service_department_id set not null;
  execute format('alter table public.tickets alter column service_department_id set default %L::uuid', media_id);
end $$;

-- Starter ICT categories; these remain editable by ICT administrators.
insert into public.ticket_categories (name, description, sort_order, is_active, department_id)
select v.name, v.description, v.sort_order, true, d.id
from public.departments d
cross join (values
  ('Network and connectivity', 'Wi-Fi, LAN, internet and network access issues.', 10),
  ('Computer and hardware support', 'Desktop, laptop and hardware troubleshooting.', 20),
  ('Software and applications', 'Application installation, errors and software support.', 30),
  ('Email and account access', 'Email, login, password and account access support.', 40),
  ('Printers and peripherals', 'Printer, scanner and connected device support.', 50),
  ('General ICT support', 'Other ICT assistance and technical requests.', 60)
) as v(name, description, sort_order)
where lower(d.name) = 'ict'
  and not exists (
    select 1 from public.ticket_categories c
    where lower(c.name) = lower(v.name)
  );

create index if not exists ticket_categories_department_idx
  on public.ticket_categories(department_id, is_active, sort_order);
create index if not exists tickets_service_department_idx
  on public.tickets(service_department_id, submitted_at desc);

-- Resolve the signed-in user's department without exposing profile rows through RLS recursion.
create or replace function public.current_department_id()
returns uuid
language sql stable security definer set search_path = public
as $$
  select p.department_id
  from public.profiles p
  where p.id = auth.uid() and p.is_active = true
  limit 1;
$$;

create or replace function public.is_department_admin(target_department_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.is_active = true
      and p.role = 'administrator'::public.user_role
      and p.department_id = target_department_id
  );
$$;

-- Ticket visibility is based on the department receiving the request, not the requester's department.
create or replace function public.can_view_ticket(tid uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1
    from public.tickets t
    where t.id = tid
      and public.auth_role() is not null
      and (
        t.requester_id = auth.uid()
        or t.assigned_to = auth.uid()
        or public.is_department_admin(t.service_department_id)
      )
  );
$$;

-- Keep existing profiles safe: departmental administrators can manage accounts in their own
-- department only. Moving an account between departments requires a trusted database operation.
create or replace function public.profiles_department_scope_guard()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then
    return new;
  end if;

  if old.id = auth.uid() then
    if new.role is distinct from old.role
       or new.department_id is distinct from old.department_id
       or new.is_active is distinct from old.is_active then
      raise exception 'You cannot change your own role, department or account status.';
    end if;
    return new;
  end if;

  if not public.is_department_admin(old.department_id) then
    raise exception 'You can only manage accounts in your own department.';
  end if;

  if new.department_id is distinct from old.department_id then
    raise exception 'Department transfers must be handled by a system administrator.';
  end if;

  return new;
end;
$$;

drop trigger if exists profiles_department_scope_guard on public.profiles;
create trigger profiles_department_scope_guard
before update on public.profiles
for each row execute function public.profiles_department_scope_guard();

-- Enforce that a ticket's selected service department matches its category.
create or replace function public.tickets_department_guard()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  category_department uuid;
  category_active boolean;
begin
  select c.department_id, c.is_active
    into category_department, category_active
    from public.ticket_categories c
   where c.id = new.category_id;

  if category_department is null or not coalesce(category_active, false) then
    raise exception 'Choose an active category.';
  end if;

  if tg_op = 'INSERT' then
    if new.service_department_id is null then
      new.service_department_id := category_department;
    end if;
    if new.service_department_id <> category_department then
      raise exception 'The selected category does not belong to the selected service department.';
    end if;
  else
    if new.service_department_id is distinct from old.service_department_id then
      raise exception 'The service department cannot be changed after ticket submission.';
    end if;
    if category_department <> old.service_department_id then
      raise exception 'The selected category must belong to the ticket service department.';
    end if;
  end if;

  if new.assigned_to is not null and not exists (
    select 1 from public.profiles p
    where p.id = new.assigned_to
      and p.is_active = true
      and p.role = 'administrator'::public.user_role
      and p.department_id = new.service_department_id
  ) then
    raise exception 'A ticket can only be assigned to an active administrator in its service department.';
  end if;

  if tg_op = 'UPDATE'
     and auth.uid() is not null
     and public.auth_role() = 'administrator'::public.user_role
     and not public.is_department_admin(old.service_department_id) then
    raise exception 'You can only manage tickets assigned to your department.';
  end if;

  return new;
end;
$$;

drop trigger if exists tickets_zz_department_guard on public.tickets;
create trigger tickets_zz_department_guard
before insert or update on public.tickets
for each row execute function public.tickets_department_guard();

-- Do not let a category be moved to another department after it has been used.
create or replace function public.ticket_category_department_guard()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.department_id is distinct from old.department_id
     and exists (select 1 from public.tickets t where t.category_id = old.id) then
    raise exception 'A category already used by tickets cannot be moved to another department.';
  end if;
  return new;
end;
$$;

drop trigger if exists ticket_category_department_guard on public.ticket_categories;
create trigger ticket_category_department_guard
before update on public.ticket_categories
for each row execute function public.ticket_category_department_guard();

-- Department-aware profile directory. Administrators can see their own team and people
-- who have submitted or been assigned tickets within their service department.
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
for select to authenticated
using (
  id = auth.uid()
  or (
    public.is_admin()
    and (
      department_id = public.current_department_id()
      or exists (
        select 1 from public.tickets t
        where t.service_department_id = public.current_department_id()
          and (t.requester_id = profiles.id or t.assigned_to = profiles.id)
      )
    )
  )
);

-- Departmental administrators only manage categories and ministries belonging to their department.
drop policy if exists categories_insert on public.ticket_categories;
create policy categories_insert on public.ticket_categories
for insert to authenticated
with check (public.is_department_admin(department_id));

drop policy if exists categories_update on public.ticket_categories;
create policy categories_update on public.ticket_categories
for update to authenticated
using (public.is_department_admin(department_id))
with check (public.is_department_admin(department_id));

drop policy if exists ministries_insert on public.ministries;
create policy ministries_insert on public.ministries
for insert to authenticated
with check (public.is_department_admin(department_id));

drop policy if exists ministries_update on public.ministries;
create policy ministries_update on public.ministries
for update to authenticated
using (public.is_department_admin(department_id))
with check (public.is_department_admin(department_id));

drop policy if exists ministries_delete on public.ministries;
create policy ministries_delete on public.ministries
for delete to authenticated
using (public.is_department_admin(department_id));

-- A ticket queue administrator sees only tickets routed to their own department.
drop policy if exists tickets_select on public.tickets;
create policy tickets_select on public.tickets
for select to authenticated
using (
  public.auth_role() is not null
  and (
    requester_id = auth.uid()
    or assigned_to = auth.uid()
    or public.is_department_admin(service_department_id)
  )
);

drop policy if exists tickets_update on public.tickets;
create policy tickets_update on public.tickets
for update to authenticated
using (public.can_view_ticket(id))
with check (public.can_view_ticket(id));

grant execute on function public.current_department_id() to authenticated;
grant execute on function public.is_department_admin(uuid) to authenticated;
grant execute on function public.can_view_ticket(uuid) to authenticated;

commit;
