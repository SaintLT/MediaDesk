-- MediaDesk — 0010: enforce department scope for attachment deletion.
-- Keep attachment metadata and stored objects protected by the same ticket boundary.

begin;

drop policy if exists attachments_delete on public.ticket_attachments;
create policy attachments_delete on public.ticket_attachments
for delete to authenticated
using (
  exists (
    select 1
    from public.tickets t
    where t.id = ticket_attachments.ticket_id
      and public.is_department_admin(t.service_department_id)
  )
);

drop policy if exists mediadesk_attachments_delete on storage.objects;
create policy mediadesk_attachments_delete on storage.objects
for delete to authenticated
using (
  bucket_id = 'ticket-attachments'
  and exists (
    select 1
    from public.tickets t
    where t.id = public.safe_uuid((storage.foldername(name))[1])
      and public.is_department_admin(t.service_department_id)
  )
);

commit;
