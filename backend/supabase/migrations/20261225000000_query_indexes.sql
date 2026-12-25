-- Indexes for queries that scanned the whole table: push tokens by user (notify-reporter), attempts by
-- lesson (foreign key), and reports / feedback by date (console lists and the hourly rate limit).
create index if not exists push_tokens_user_idx on public.push_tokens (user_id);
create index if not exists quiz_attempts_code_idx on public.quiz_attempts (code);
create index if not exists reports_created_idx on public.reports (created_at desc);
create index if not exists feedback_created_idx on public.feedback (created_at desc);
