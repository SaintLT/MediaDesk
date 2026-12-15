-- MediaDesk — 0008: keep department-owned settings inside each department.
-- Deliverable types are the Media request-specific options; only Media administrators may manage them.

drop policy if exists deliverable_types_insert on public.deliverable_types;
create policy deliverable_types_insert on public.deliverable_types
for insert to authenticated
with check (
  public.is_department_admin(
    (select d.id from public.departments d where lower(d.name) = 'media' limit 1)
  )
);

drop policy if exists deliverable_types_update on public.deliverable_types;
create policy deliverable_types_update on public.deliverable_types
for update to authenticated
using (
  public.is_department_admin(
    (select d.id from public.departments d where lower(d.name) = 'media' limit 1)
  )
)
with check (
  public.is_department_admin(
    (select d.id from public.departments d where lower(d.name) = 'media' limit 1)
  )
);

drop policy if exists deliverable_types_delete on public.deliverable_types;
create policy deliverable_types_delete on public.deliverable_types
for delete to authenticated
using (
  public.is_department_admin(
    (select d.id from public.departments d where lower(d.name) = 'media' limit 1)
  )
);

-- Department administrators may maintain their own department record, but cannot create
-- departments or edit another department's record.
drop policy if exists departments_insert on public.departments;
drop policy if exists departments_update on public.departments;
create policy departments_update on public.departments
for update to authenticated
using (public.is_department_admin(id))
with check (public.is_department_admin(id));
