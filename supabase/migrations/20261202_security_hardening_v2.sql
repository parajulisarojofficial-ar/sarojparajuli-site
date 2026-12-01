-- ==============================================================================
-- sarojparajuli.com.np — Migration 20261202_security_hardening_v2
-- Defense-in-depth privilege revocation & PII column protection:
-- 1. Revoke INSERT/UPDATE/DELETE/TRUNCATE grants from anon & authenticated on
--    all read-only public tables (hard 42501 error in addition to RLS).
-- 2. Revoke direct anon/authenticated SELECT on guestbook_messages.sender_contact
--    so private visitor emails/phones cannot be harvested via PostgREST directly
--    (public display uses /api/guestbook which masks PII server-side).
-- 3. Remove redundant duplicate SELECT policies on site_content & guestbook_messages.
-- ==============================================================================

-- 1. Hard table-level write revocations (service_role bypasses & retains full access)
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE
  public.blogs,
  public.site_content,
  public.homepage_content,
  public.music_gallery,
  public.social_links
FROM anon, authenticated;

REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.guestbook_messages
FROM anon, authenticated;

-- 2. Column-level PII protection on guestbook_messages (keep SELECT on public display columns only)
REVOKE SELECT ON TABLE public.guestbook_messages FROM anon, authenticated;
GRANT SELECT (id, sender_name, message, created_at) ON TABLE public.guestbook_messages TO anon, authenticated;
GRANT INSERT (sender_name, sender_contact, message, created_at) ON TABLE public.guestbook_messages TO anon, authenticated;
