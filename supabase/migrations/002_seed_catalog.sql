-- ============================================================================
-- VERCLEFT: 002_seed_catalog.sql
-- Seeds 15 official shared-catalog sources + baseline structured risk diffs
-- Idempotent: safe to re-run without duplicating rows
-- ============================================================================

INSERT INTO public.catalog_sources
    (slug, package_name, ecosystem, display_name, source_type, source_url)
VALUES
    ('nextjs-releases', 'next', 'npm', 'Next.js', 'github_release', 'https://github.com/vercel/next.js/releases'),
    ('react-releases', 'react', 'npm', 'React', 'github_release', 'https://github.com/facebook/react/releases'),
    ('tailwindcss-releases', 'tailwindcss', 'npm', 'Tailwind CSS', 'github_release', 'https://github.com/tailwindlabs/tailwindcss/releases'),
    ('stripe-pricing', 'stripe', 'npm', 'Stripe', 'pricing', 'https://stripe.com/pricing'),
    ('supabase-js-releases', '@supabase/supabase-js', 'npm', 'Supabase JS', 'github_release', 'https://github.com/supabase/supabase-js/releases'),
    ('supabase-auth-helpers', '@supabase/auth-helpers-nextjs', 'npm', 'Supabase Auth Helpers', 'github_release', 'https://github.com/supabase/ssr/releases'),
    ('openai-node-releases', 'openai', 'npm', 'OpenAI SDK', 'github_release', 'https://github.com/openai/openai-node/releases'),
    ('typescript-releases', 'typescript', 'npm', 'TypeScript', 'github_release', 'https://github.com/microsoft/TypeScript/releases'),
    ('fastapi-releases', 'fastapi', 'pypi', 'FastAPI', 'github_release', 'https://github.com/fastapi/fastapi/releases'),
    ('pydantic-releases', 'pydantic', 'pypi', 'Pydantic', 'github_release', 'https://github.com/pydantic/pydantic/releases'),
    ('httpx-releases', 'httpx', 'pypi', 'HTTPX', 'github_release', 'https://github.com/encode/httpx/releases'),
    ('google-genai-releases', 'google-generativeai', 'pypi', 'Google GenAI SDK', 'github_release', 'https://github.com/googleapis/python-genai/releases'),
    ('langchain-releases', 'langchain', 'pypi', 'LangChain', 'github_release', 'https://github.com/langchain-ai/langchain/releases'),
    ('vercel-pricing', 'vercel', 'api', 'Vercel Pricing', 'pricing', 'https://vercel.com/pricing'),
    ('supabase-pricing', 'supabase', 'api', 'Supabase Pricing', 'pricing', 'https://supabase.com/pricing')
ON CONFLICT (slug) DO NOTHING;

-- Baseline structured diffs linked to the shared catalog sources above
INSERT INTO public.catalog_diffs
    (source_id, content_hash, category, severity, title, summary, old_behavior, new_behavior, action_required, affected_versions, source_url)
SELECT s.id, d.content_hash, d.category, d.severity, d.title, d.summary, d.old_behavior, d.new_behavior, d.action_required, d.affected_versions, s.source_url
FROM (
    VALUES
        (
            'nextjs-releases',
            'seed-nextjs-async-request-apis',
            'breaking_change',
            'high',
            'Dynamic Request APIs (cookies, headers, params) are now asynchronous',
            'Synchronous access to cookies(), headers(), draftMode(), and route params fails in Next.js 15+ App Router.',
            'const cookieStore = cookies(); const token = cookieStore.get(''auth'');',
            'const cookieStore = await cookies(); const token = cookieStore.get(''auth'');',
            'Run `npx @next/codemod@canary next-async-request-api .` or await request APIs manually.',
            '>=15.0.0'
        ),
        (
            'react-releases',
            'seed-react-19-forwardref',
            'deprecation',
            'medium',
            'propTypes & defaultProps on function components removed; forwardRef deprecated',
            'React 19 silently ignores propTypes and defaultProps on function components and transitions ref to a standard prop.',
            'const Input = forwardRef((props, ref) => <input ref={ref} {...props} />);',
            'function Input({ ref, ...props }) { return <input ref={ref} {...props} />; }',
            'Replace function-component defaultProps with ES6 default parameters and migrate forwardRef wrappers.',
            '>=19.0.0'
        ),
        (
            'tailwindcss-releases',
            'seed-tailwindcss-v4-config',
            'breaking_change',
            'high',
            'CSS-first configuration replaces tailwind.config.js auto-detection',
            'Tailwind CSS v4 removes @tailwind directives and no longer auto-loads tailwind.config.js without an explicit @config directive.',
            '@tailwind base; @tailwind components; @tailwind utilities;',
            '@import ''tailwindcss''; /* custom tokens via @theme {} */',
            'Replace @tailwind directives with @import ''tailwindcss'' and migrate custom theme tokens to @theme.',
            '>=4.0.0'
        ),
        (
            'stripe-pricing',
            'seed-stripe-billing-meters',
            'pricing_hike',
            'high',
            'Billing Meter & Radar usage fee adjustments on high-volume accounts',
            'Updated billing event metering and optional Radar fraud add-on pricing tiers impact SaaS subscriptions using metered billing.',
            'Legacy Subscription Item usage records billed under standard Billing tier.',
            'Metered events migrated to Billing Meters API with updated tier thresholds.',
            'Audit subscription metering endpoints and migrate legacy usage_records calls to Billing Meters.',
            '>=16.0.0'
        ),
        (
            'supabase-auth-helpers',
            'seed-supabase-auth-helpers-sunset',
            'deprecation',
            'critical',
            '@supabase/auth-helpers-nextjs is deprecated and receives no security patches',
            'Supabase officially consolidated SSR cookie handling into @supabase/ssr. Legacy auth-helpers break on newer Next.js versions.',
            'import { createClientComponentClient } from ''@supabase/auth-helpers-nextjs'';',
            'import { createBrowserClient } from ''@supabase/ssr'';',
            'Uninstall @supabase/auth-helpers-nextjs and switch client/middleware factories to @supabase/ssr.',
            'all versions'
        ),
        (
            'openai-node-releases',
            'seed-openai-responses-api',
            'deprecation',
            'high',
            'Legacy Assistants API beta endpoints transitioning toward Responses API',
            'New model features, built-in tools, and structured streaming prioritize the Responses API over legacy beta thread polling.',
            'await openai.beta.threads.runs.createAndPoll(threadId, { assistant_id });',
            'await openai.responses.create({ model: ''gpt-4.1-mini'', input });',
            'Plan migration of active Assistants workflows to the unified Responses API before sunset deadlines.',
            '>=4.80.0'
        ),
        (
            'fastapi-releases',
            'seed-fastapi-pydantic-v1-drop',
            'breaking_change',
            'high',
            'Pydantic v1 compatibility layer removed in modern FastAPI releases',
            'Endpoints relying on Pydantic v1 .dict(), .parse_obj(), or @validator decorators fail validation or raise import errors.',
            'data = payload.dict(); @validator(''email'') def check(cls, v): ...',
            'data = payload.model_dump(); @field_validator(''email'') def check(cls, v): ...',
            'Upgrade all schemas to Pydantic v2 methods (model_dump, model_validate, field_validator).',
            '>=0.115.0'
        ),
        (
            'pydantic-releases',
            'seed-pydantic-v2-config',
            'breaking_change',
            'medium',
            'Inner class Config replaced by model_config = ConfigDict(...)',
            'Using orm_mode=True inside inner class Config triggers deprecation warnings or breaks strict v2 serialization.',
            'class Config: orm_mode = True',
            'model_config = ConfigDict(from_attributes=True)',
            'Replace inner class Config blocks with ConfigDict(from_attributes=True) across DTOs.',
            '>=2.0.0'
        ),
        (
            'httpx-releases',
            'seed-httpx-proxies-arg',
            'breaking_change',
            'high',
            'Deprecated `proxies` parameter removed from AsyncClient and Client',
            'HTTPX 0.28+ drops the plural `proxies` keyword argument, throwing TypeError on client initialization.',
            'httpx.AsyncClient(proxies={''https://'': ''http://proxy:8080''})',
            'httpx.AsyncClient(proxy=''http://proxy:8080'')',
            'Update all Client/AsyncClient instantiations to use `proxy` or `mounts` instead of `proxies`.',
            '>=0.28.0'
        ),
        (
            'google-genai-releases',
            'seed-google-generativeai-sunset',
            'deprecation',
            'critical',
            '`google-generativeai` Python package deprecated in favor of `google-genai`',
            'The legacy SDK no longer receives new Gemini 2.5+ structured output or Live API features and is scheduled for sunset.',
            'import google.generativeai as genai; genai.configure(api_key=...)',
            'from google import genai; client = genai.Client(api_key=...)',
            'Replace `google-generativeai` with `google-genai` in requirements.txt and migrate to genai.Client().',
            'all versions'
        ),
        (
            'langchain-releases',
            'seed-langchain-v03-imports',
            'security',
            'high',
            'Pydantic v1 shim removed & community integrations isolated for security',
            'Direct imports from root langchain.llms / langchain.vectorstores fail and expose unpatched legacy parsers.',
            'from langchain.chat_models import ChatOpenAI',
            'from langchain_openai import ChatOpenAI',
            'Install dedicated provider packages (langchain-openai, langchain-google-genai) and remove root imports.',
            '>=0.3.0'
        )
) AS d(slug, content_hash, category, severity, title, summary, old_behavior, new_behavior, action_required, affected_versions)
JOIN public.catalog_sources s ON s.slug = d.slug
ON CONFLICT (source_id, content_hash) DO NOTHING;