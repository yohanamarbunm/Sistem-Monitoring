ALTER TABLE public.social_contents ADD COLUMN engagement numeric;
ALTER TABLE public.sync_logs ADD COLUMN media_name text,ADD COLUMN records_found numeric DEFAULT 0,ADD COLUMN records_created numeric DEFAULT 0,ADD COLUMN records_updated numeric DEFAULT 0,ADD COLUMN records_failed numeric DEFAULT 0;
ALTER POLICY staff_delete ON public.social_contents USING((select public.has_role((select auth.uid()),'admin')));
CREATE INDEX sync_logs_media_idx ON public.sync_logs(media_source_id);