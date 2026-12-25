# Guest-only project (not deployed)
Create a separate Vercel project from this repository. Root Directory: guest-site. Enable Include source files outside Root Directory. Framework: Other. Build: node build.cjs. Output: public. Use only SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY from the current project, never service-role or cron secrets. Do not change the original project root. Do not share preview URLs or invite tokens before verification.

Check that the guest project serves only the guest landing, guest and admin screens, their scripts, cloud-config and today's race data. Owner/research paths must return 404. Verify that the guest SQL and Edge Function are deployed, owner authentication works, non-owner access is denied, expired/revoked invitations fail and public race data matches the selected race.

Original repository visibility and original Vercel deployment protection need separate owner-side action. Free plan protection must be checked for production and historical deployment domains; do not assume preview protection covers them. Verify owner access and existing scheduled jobs before changing original settings. Public copies cannot be recalled.

The isolated PostgreSQL test passed 30 parallel clients x 10 rounds with 288 fixture races; this is not a live throughput or quota guarantee.
