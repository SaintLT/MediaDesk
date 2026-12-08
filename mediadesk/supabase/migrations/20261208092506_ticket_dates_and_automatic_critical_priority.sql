-- Require both planning dates for every ticket.
-- Before applying this migration, the live database was checked and had no tickets
-- with either date missing.
ALTER TABLE public.tickets
  ALTER COLUMN due_date SET NOT NULL,
  ALTER COLUMN event_date SET NOT NULL;

-- Critical is a system-derived queue state, never a value users may store manually.
ALTER TABLE public.tickets
  ADD CONSTRAINT tickets_priority_not_manual_critical
  CHECK (
    priority <> 'critical'::public.ticket_priority
    AND suggested_priority <> 'critical'::public.ticket_priority
  );

-- Keep the queue view aligned with the rule: every unresolved ticket becomes Critical
-- on its due date, regardless of workflow status. Existing columns stay in order;
-- event_date is appended.
CREATE OR REPLACE VIEW public.ticket_queue
WITH (security_invoker = true)
AS
SELECT
  t.id,
  t.ticket_number,
  t.title,
  t.description,
  t.requester_id,
  t.requester_department_id,
  t.category_id,
  t.suggested_priority,
  t.priority,
  t.status,
  t.due_date,
  t.assigned_to,
  t.resolution_note,
  t.submitted_at,
  t.assigned_at,
  t.started_at,
  t.completed_at,
  t.updated_at,
  c.name AS category_name,
  rp.full_name AS requester_name,
  d.name AS requester_department,
  ap.full_name AS assignee_name,
  (
    t.due_date IS NOT NULL
    AND t.due_date < public.app_today()
    AND t.status NOT IN ('completed', 'cancelled')
  ) AS is_overdue,
  floor(extract(epoch FROM (now() - t.submitted_at)) / 86400)::integer AS age_days,
  (
    t.status IN ('submitted', 'under_review', 'assigned', 'on_hold')
    AND (
      (
        t.due_date IS NOT NULL
        AND t.due_date <= public.app_today()
        AND t.status NOT IN ('completed', 'cancelled')
      )
      OR now() - t.submitted_at > CASE t.priority
        WHEN 'critical'::public.ticket_priority THEN interval '1 day'
        WHEN 'high'::public.ticket_priority THEN interval '3 days'
        WHEN 'medium'::public.ticket_priority THEN interval '7 days'
        ELSE interval '14 days'
      END
    )
  ) AS needs_attention,
  CASE
    WHEN t.due_date IS NOT NULL
      AND t.due_date <= public.app_today()
      AND t.status NOT IN ('completed', 'cancelled')
    THEN 'critical'::text
    ELSE NULL::text
  END AS urgency,
  CASE
    WHEN t.due_date IS NOT NULL
      AND t.due_date <= public.app_today()
      AND t.status NOT IN ('completed', 'cancelled')
    THEN 'critical'::text
    ELSE t.priority::text
  END AS queue_priority,
  CASE
    WHEN t.due_date IS NOT NULL
      AND t.due_date <= public.app_today()
      AND t.status NOT IN ('completed', 'cancelled')
    THEN 1
    WHEN t.priority = 'high'::public.ticket_priority THEN 2
    WHEN t.priority = 'medium'::public.ticket_priority THEN 3
    WHEN t.priority = 'low'::public.ticket_priority THEN 4
    ELSE 5
  END AS queue_priority_rank,
  t.priority::text AS stored_priority,
  t.event_date
FROM public.tickets t
JOIN public.ticket_categories c ON c.id = t.category_id
JOIN public.profiles rp ON rp.id = t.requester_id
JOIN public.departments d ON d.id = t.requester_department_id
LEFT JOIN public.profiles ap ON ap.id = t.assigned_to;
