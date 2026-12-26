export type Ecosystem = "npm" | "pypi" | "api";
export type RiskCategory =
  | "breaking_change"
  | "deprecation"
  | "security"
  | "pricing_hike";
export type RiskSeverity = "critical" | "high" | "medium" | "low";

export interface CatalogDiff {
  id: string;
  package_name: string;
  ecosystem: Ecosystem;
  display_name: string;
  category: RiskCategory;
  severity: RiskSeverity;
  title: string;
  summary: string;
  old_behavior: string;
  new_behavior: string;
  action_required: string;
  affected_versions: string;
  source_url: string;
  detected_at: string;
}

export const SEED_CATALOG_DIFFS: CatalogDiff[] = [
  {
    id: "next-async-request-apis",
    package_name: "next",
    ecosystem: "npm",
    display_name: "Next.js",
    category: "breaking_change",
    severity: "high",
    title: "Dynamic Request APIs (cookies, headers, params) are now asynchronous",
    summary:
      "Synchronous access to cookies(), headers(), draftMode(), and route params fails in Next.js 15+ App Router.",
    old_behavior: "const cookieStore = cookies(); const token = cookieStore.get('auth');",
    new_behavior: "const cookieStore = await cookies(); const token = cookieStore.get('auth');",
    action_required:
      "Run `npx @next/codemod@canary next-async-request-api .` or await request APIs manually.",
    affected_versions: ">=15.0.0",
    source_url: "https://github.com/vercel/next.js/releases",
    detected_at: "2026-12-20",
  },
  {
    id: "react-19-forwardref",
    package_name: "react",
    ecosystem: "npm",
    display_name: "React",
    category: "deprecation",
    severity: "medium",
    title: "propTypes & defaultProps on function components removed; forwardRef deprecated",
    summary:
      "React 19 silently ignores propTypes and defaultProps on function components and transitions ref to a standard prop.",
    old_behavior: "const Input = forwardRef((props, ref) => <input ref={ref} {...props} />);",
    new_behavior: "function Input({ ref, ...props }) { return <input ref={ref} {...props} />; }",
    action_required:
      "Replace function-component defaultProps with ES6 default parameters and migrate forwardRef wrappers.",
    affected_versions: ">=19.0.0",
    source_url: "https://github.com/facebook/react/releases",
    detected_at: "2026-12-18",
  },
  {
    id: "tailwindcss-v4-config",
    package_name: "tailwindcss",
    ecosystem: "npm",
    display_name: "Tailwind CSS",
    category: "breaking_change",
    severity: "high",
    title: "CSS-first configuration replaces tailwind.config.js auto-detection",
    summary:
      "Tailwind CSS v4 removes @tailwind directives and no longer auto-loads tailwind.config.js without an explicit @config directive.",
    old_behavior: "@tailwind base; @tailwind components; @tailwind utilities;",
    new_behavior: "@import 'tailwindcss'; /* custom tokens via @theme {} */",
    action_required:
      "Replace @tailwind directives with @import 'tailwindcss' and migrate custom theme tokens to @theme.",
    affected_versions: ">=4.0.0",
    source_url: "https://github.com/tailwindlabs/tailwindcss/releases",
    detected_at: "2026-12-15",
  },
  {
    id: "stripe-api-version-header",
    package_name: "stripe",
    ecosystem: "npm",
    display_name: "Stripe Node SDK",
    category: "pricing_hike",
    severity: "high",
    title: "Billing Meter & Radar usage fee adjustments on high-volume accounts",
    summary:
      "Updated billing event metering and optional Radar fraud add-on pricing tiers impact SaaS subscriptions using metered billing.",
    old_behavior: "Legacy Subscription Item usage records billed under standard Billing tier.",
    new_behavior: "Metered events migrated to Billing Meters API with updated tier thresholds.",
    action_required:
      "Audit subscription metering endpoints and migrate legacy usage_records calls to Billing Meters.",
    affected_versions: ">=16.0.0",
    source_url: "https://stripe.com/pricing",
    detected_at: "2026-12-22",
  },
  {
    id: "supabase-auth-helpers-sunset",
    package_name: "@supabase/auth-helpers-nextjs",
    ecosystem: "npm",
    display_name: "Supabase Auth Helpers",
    category: "deprecation",
    severity: "critical",
    title: "@supabase/auth-helpers-nextjs is deprecated and receives no security patches",
    summary:
      "Supabase officially consolidated SSR cookie handling into @supabase/ssr. Legacy auth-helpers break on newer Next.js versions.",
    old_behavior: "import { createClientComponentClient } from '@supabase/auth-helpers-nextjs';",
    new_behavior: "import { createBrowserClient } from '@supabase/ssr';",
    action_required:
      "Uninstall @supabase/auth-helpers-nextjs and switch client/middleware factories to @supabase/ssr.",
    affected_versions: "all versions",
    source_url: "https://github.com/supabase/ssr/releases",
    detected_at: "2026-12-14",
  },
  {
    id: "openai-assistants-deprecation",
    package_name: "openai",
    ecosystem: "npm",
    display_name: "OpenAI SDK (Node)",
    category: "deprecation",
    severity: "high",
    title: "Legacy Assistants API beta endpoints transitioning toward Responses API",
    summary:
      "New model features, built-in tools, and structured streaming prioritize the Responses API over legacy beta thread polling.",
    old_behavior: "await openai.beta.threads.runs.createAndPoll(threadId, { assistant_id });",
    new_behavior: "await openai.responses.create({ model: 'gpt-4.1-mini', input });",
    action_required:
      "Plan migration of active Assistants workflows to the unified Responses API before sunset deadlines.",
    affected_versions: ">=4.80.0",
    source_url: "https://platform.openai.com/docs/changelog",
    detected_at: "2026-12-21",
  },
  {
    id: "fastapi-pydantic-v1-drop",
    package_name: "fastapi",
    ecosystem: "pypi",
    display_name: "FastAPI",
    category: "breaking_change",
    severity: "high",
    title: "Pydantic v1 compatibility layer removed in modern FastAPI releases",
    summary:
      "Endpoints relying on Pydantic v1 .dict(), .parse_obj(), or @validator decorators fail validation or raise import errors.",
    old_behavior: "data = payload.dict(); @validator('email') def check(cls, v): ...",
    new_behavior: "data = payload.model_dump(); @field_validator('email') def check(cls, v): ...",
    action_required:
      "Upgrade all schemas to Pydantic v2 methods (model_dump, model_validate, field_validator).",
    affected_versions: ">=0.115.0",
    source_url: "https://github.com/fastapi/fastapi/releases",
    detected_at: "2026-12-19",
  },
  {
    id: "pydantic-v2-config",
    package_name: "pydantic",
    ecosystem: "pypi",
    display_name: "Pydantic",
    category: "breaking_change",
    severity: "medium",
    title: "Inner class Config replaced by model_config = ConfigDict(...)",
    summary:
      "Using orm_mode=True inside inner class Config triggers deprecation warnings or breaks strict v2 serialization.",
    old_behavior: "class Config: orm_mode = True",
    new_behavior: "model_config = ConfigDict(from_attributes=True)",
    action_required:
      "Replace inner class Config blocks with ConfigDict(from_attributes=True) across DTOs.",
    affected_versions: ">=2.0.0",
    source_url: "https://github.com/pydantic/pydantic/releases",
    detected_at: "2026-12-12",
  },
  {
    id: "httpx-proxies-arg",
    package_name: "httpx",
    ecosystem: "pypi",
    display_name: "HTTPX",
    category: "breaking_change",
    severity: "high",
    title: "Deprecated `proxies` parameter removed from AsyncClient and Client",
    summary:
      "HTTPX 0.28+ drops the plural `proxies` keyword argument, throwing TypeError on client initialization.",
    old_behavior: "httpx.AsyncClient(proxies={'https://': 'http://proxy:8080'})",
    new_behavior: "httpx.AsyncClient(proxy='http://proxy:8080')",
    action_required:
      "Update all Client/AsyncClient instantiations to use `proxy` or `mounts` instead of `proxies`.",
    affected_versions: ">=0.28.0",
    source_url: "https://github.com/encode/httpx/releases",
    detected_at: "2026-12-17",
  },
  {
    id: "google-generativeai-sunset",
    package_name: "google-generativeai",
    ecosystem: "pypi",
    display_name: "Legacy Google Generative AI SDK",
    category: "deprecation",
    severity: "critical",
    title: "`google-generativeai` Python package deprecated in favor of `google-genai`",
    summary:
      "The legacy SDK no longer receives new Gemini 2.5+ structured output or Live API features and is scheduled for sunset.",
    old_behavior: "import google.generativeai as genai; genai.configure(api_key=...)",
    new_behavior: "from google import genai; client = genai.Client(api_key=...)",
    action_required:
      "Replace `google-generativeai` with `google-genai` in requirements.txt and migrate to genai.Client().",
    affected_versions: "all versions",
    source_url: "https://github.com/googleapis/python-genai/releases",
    detected_at: "2026-12-23",
  },
  {
    id: "langchain-v03-imports",
    package_name: "langchain",
    ecosystem: "pypi",
    display_name: "LangChain",
    category: "security",
    severity: "high",
    title: "Pydantic v1 shim removed & community integrations isolated for security",
    summary:
      "Direct imports from root langchain.llms / langchain.vectorstores fail and expose unpatched legacy parsers.",
    old_behavior: "from langchain.chat_models import ChatOpenAI",
    new_behavior: "from langchain_openai import ChatOpenAI",
    action_required:
      "Install dedicated provider packages (langchain-openai, langchain-google-genai) and remove root imports.",
    affected_versions: ">=0.3.0",
    source_url: "https://github.com/langchain-ai/langchain/releases",
    detected_at: "2026-12-16",
  },
];