-- FindBack SL - Supabase Private Storage Bucket for NIC Uploads
-- Run in Supabase Dashboard -> SQL Editor after running supabase/schema.sql.
-- The bucket is strictly PRIVATE (public = false) so uploaded NIC images
-- are never accessible directly from the browser via public URLs.

INSERT INTO storage.buckets (id, name, public)
VALUES ('nic-uploads', 'nic-uploads', FALSE)
ON CONFLICT (id) DO UPDATE SET public = FALSE;

-- No public anon/authenticated policies are added.
-- Only your server-side backend (using SUPABASE_SERVICE_ROLE_KEY) may upload or read files.
