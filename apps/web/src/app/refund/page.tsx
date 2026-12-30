export default function RefundPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-14 space-y-6 text-sm text-zinc-300 leading-relaxed">
      <h1 className="text-3xl font-bold text-zinc-50">Cancellation & Refund Policy</h1>
      <p className="text-zinc-500">Last updated: December 26, 2026</p>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-zinc-100">1. Subscription Cancellation</h2>
        <p>
          You can cancel your Vercleft Pro or Team subscription at any time. Your access to
          paid features continues until the end of your current paid billing period, with no
          further charges.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-zinc-100">2. 7-Day Refund Window</h2>
        <p>
          Because Vercleft is a digital SaaS product, we offer a full refund within 7 days of
          your initial subscription payment if the service does not meet your needs or in
          case of accidental duplicate billing.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-zinc-100">3. How to Request a Refund</h2>
        <p>
          Email nayo.horizon@gmail.com with your account email and payment transaction ID.
          Approved refunds are processed back to the original payment method within 5–7
          business days.
        </p>
      </section>
    </main>
  );
}