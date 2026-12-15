-- MediaDesk — 0009: strict ticket isolation for departmental administrators.
-- Department admins may only read tickets routed to their own department,
-- even when they personally submitted or were assigned a ticket elsewhere.
-- Normal users may still read tickets they personally submitted.

begin;

create or replace function public.can_view_ticket(tid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.tickets t
    where t.id = tid
      and (
        public.is_department_admin(t.service_department_id)
        or (
          public.auth_role() = 'normal_user'::public.user_role
          and t.requester_id = auth.uid()
        )
      )
  );
$$;

drop policy if exists tickets_select on public.tickets;
create policy tickets_select on public.tickets
for select to authenticated
using (
  public.is_department_admin(service_department_id)
  or (
    public.auth_role() = 'normal_user'::public.user_role
    and requester_id = auth.uid()
  )
);

-- Keep update checks aligned with the stricter read boundary.
drop policy if exists tickets_update on public.tickets;
create policy tickets_update on public.tickets
for update to authenticated
using (public.can_view_ticket(id))
with check (public.can_view_ticket(id));

grant execute on function public.can_view_ticket(uuid) to authenticated;

commit;
