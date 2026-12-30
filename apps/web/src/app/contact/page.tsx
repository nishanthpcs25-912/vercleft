export default function ContactPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-14 space-y-6 text-sm text-zinc-300 leading-relaxed">
      <h1 className="text-3xl font-bold text-zinc-50">Contact & Support</h1>
      <p className="text-zinc-400">
        Need help with stack monitoring, billing, refunds, or requesting a new changelog
        source? Reach out directly.
      </p>

      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6 space-y-3">
        <p>
          <span className="font-semibold text-zinc-100">Support Email: </span>
          <a href="mailto:nayo.horizon@gmail.com" className="text-emerald-400 hover:underline">
            nayo.horizon@gmail.com
          </a>
        </p>
        <p>
          <span className="font-semibold text-zinc-100">Response Time: </span>
          Within 24–48 business hours (Monday to Saturday, IST)
        </p>
        <p>
          <span className="font-semibold text-zinc-100">Operating Region: </span>
          Bengaluru, Karnataka, India
        </p>
      </div>
    </main>
  );
}