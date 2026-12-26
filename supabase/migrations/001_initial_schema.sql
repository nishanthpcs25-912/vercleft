-- ============================================================================
-- VERCLEFT: 001_initial_schema.sql
-- Multi-tenant Stack Radar Schema with Shared Catalog & Strict RLS
-- ============================================================================

-- 1. SHARED CATALOG: Monitored changelogs, GitHub Releases, and pricing pages
CREATE TABLE public.catalog_sources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug TEXT NOT NULL UNIQUE,                    -- e.g. 'nextjs-releases', 'stripe-pricing'
    package_name TEXT NOT NULL,                   -- e.g. 'next', 'fastapi', 'stripe'
    ecosystem TEXT NOT NULL CHECK (ecosystem IN ('npm', 'pypi', 'api')),
    display_name TEXT NOT NULL,
    source_type TEXT NOT NULL CHECK (source_type IN ('changelog', 'github_release', 'pricing')),
    source_url TEXT NOT NULL UNIQUE,
    last_content_hash TEXT,                       -- Stage 1 SHA-256 of normalized text
    last_clean_text TEXT,                         -- Previous normalized text for Stage 2 diffing
    last_checked_at TIMESTAMPTZ,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. SHARED DIFFS: Structured changes extracted by LLM ONLY when SHA-256 changes
CREATE TABLE public.catalog_diffs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_id UUID NOT NULL REFERENCES public.catalog_sources(id) ON DELETE CASCADE,
    content_hash TEXT NOT NULL,
    category TEXT NOT NULL CHECK (
        category IN ('breaking_change', 'deprecation', 'security', 'pricing_hike', 'other')
    ),
    severity TEXT NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low')),
    title TEXT NOT NULL,
    summary TEXT NOT NULL,
    old_behavior TEXT,
    new_behavior TEXT,
    action_required TEXT,
    affected_versions TEXT,
    source_url TEXT NOT NULL,
    detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (source_id, content_hash)              -- Prevents duplicate diffs on worker retries
);

-- 3. USER PROFILES: Billing tier & metadata (synced automatically with auth.users)
CREATE TABLE public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT,
    plan TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'pro', 'team')),
    payment_customer_id TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Auto-create a profile row whenever a new user signs up via Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.profiles (id, email)
    VALUES (NEW.id, NEW.email);
    RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 4. USER STACKS: Maps each user's imported packages to the shared catalog
CREATE TABLE public.user_stacks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    source_id UUID NOT NULL REFERENCES public.catalog_sources(id) ON DELETE CASCADE,
    pinned_version TEXT,                          -- Extracted from package.json / requirements.txt
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, source_id)
);

-- 5. NOTIFICATION CHANNELS: Slack, Discord, Telegram, or HMAC-signed Webhooks
CREATE TABLE public.notification_channels (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    channel_type TEXT NOT NULL CHECK (channel_type IN ('webhook', 'slack', 'discord', 'telegram')),
    target TEXT NOT NULL,                         -- Webhook URL or Telegram Chat ID
    signing_secret TEXT,                          -- Used for HMAC-SHA256 webhook signatures
    is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. ALERT DELIVERIES: Fan-out audit log & anti-spam idempotency ledger
CREATE TABLE public.alert_deliveries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    diff_id UUID NOT NULL REFERENCES public.catalog_diffs(id) ON DELETE CASCADE,
    channel_id UUID NOT NULL REFERENCES public.notification_channels(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
    attempt_count INT NOT NULL DEFAULT 0,
    last_error TEXT,
    delivered_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, diff_id, channel_id)
);

-- 7. API KEYS: Hashed credentials for Public REST API & vercleft-mcp
CREATE TABLE public.api_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    key_prefix TEXT NOT NULL,                     -- Display-only prefix (e.g. 'vc_live_8f3a')
    key_hash TEXT NOT NULL UNIQUE,                -- SHA-256 hash of raw API key
    last_used_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- INDEXES (Fast stack matching, diff feeds, and API key auth)
-- ============================================================================
CREATE INDEX idx_catalog_sources_pkg_eco ON public.catalog_sources(package_name, ecosystem);
CREATE INDEX idx_catalog_diffs_source_detected ON public.catalog_diffs(source_id, detected_at DESC);
CREATE INDEX idx_user_stacks_user_id ON public.user_stacks(user_id);
CREATE INDEX idx_user_stacks_source_id ON public.user_stacks(source_id);
CREATE INDEX idx_alert_deliveries_user_id ON public.alert_deliveries(user_id, created_at DESC);
CREATE INDEX idx_api_keys_hash ON public.api_keys(key_hash) WHERE revoked_at IS NULL;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- Note: Backend & Worker use Supabase service_role (bypasses RLS for writes)
-- ============================================================================
ALTER TABLE public.catalog_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalog_diffs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_stacks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alert_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.api_keys ENABLE ROW LEVEL SECURITY;

-- Shared catalog & diffs: Read-only for public scanner and authenticated users
CREATE POLICY "Catalog sources are publicly readable"
    ON public.catalog_sources FOR SELECT
    USING (TRUE);

CREATE POLICY "Catalog diffs are publicly readable"
    ON public.catalog_diffs FOR SELECT
    USING (TRUE);

-- Profiles: Read-only for owner (plan changes only via trusted backend webhook)
CREATE POLICY "Users can view their own profile"
    ON public.profiles FOR SELECT
    USING (auth.uid() = id);

-- User Stacks: Full tenant isolation
CREATE POLICY "Users manage their own stack items"
    ON public.user_stacks FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- Notification Channels: Full tenant isolation
CREATE POLICY "Users manage their own notification channels"
    ON public.notification_channels FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- Alert Deliveries: Owner can read history; only worker writes via service_role
CREATE POLICY "Users can view their own alert deliveries"
    ON public.alert_deliveries FOR SELECT
    USING (auth.uid() = user_id);

-- API Keys: Full tenant isolation
CREATE POLICY "Users manage their own API keys"
    ON public.api_keys FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);