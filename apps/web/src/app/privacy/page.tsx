export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-14 space-y-6 text-sm text-zinc-300 leading-relaxed">
      <h1 className="text-3xl font-bold text-zinc-50">Privacy Policy</h1>
      <p className="text-zinc-500">Last updated: December 26, 2026</p>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-zinc-100">1. Data We Collect</h2>
        <p>
          The public homepage scanner parses your pasted manifest locally in your browser
          and does not transmit it to our servers. When you create an account, we store your
          email address, selected package list, notification channel endpoints, and hashed
          API keys in Supabase PostgreSQL with Row Level Security enabled.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-zinc-100">2. Payments</h2>
        <p>
          Payments are processed securely by our third-party payment gateway. Vercleft never
          stores raw card numbers, UPI PINs, or bank credentials.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-zinc-100">3. Data Deletion</h2>
        <p>
          We never sell user data. You may request full deletion of your account and
          associated stack monitors at any time by emailing nayo.horizon@gmail.com.
        </p>
      </section>
    </main>
  );
}