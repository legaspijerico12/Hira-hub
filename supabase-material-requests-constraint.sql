create unique index if not exists material_requests_one_pending_per_student
on public.material_requests (material_id, requester_id)
where status = 'pending';
