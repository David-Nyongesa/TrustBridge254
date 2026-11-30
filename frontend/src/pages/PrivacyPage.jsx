const SECTIONS = [
  [
    "What we collect",
    "Your name, email, phone number, ID or passport and selfie (owners and renters), M-Pesa payment details, the listings you create and the agreements you sign.",
  ],
  [
    "Why we collect it",
    "To verify who you are, connect renters with owners, take and pay out M-Pesa payments, keep agreements and receipts, and meet our duties under Kenyan law.",
  ],
  [
    "Who sees it",
    "Other users see only your first name, verification badge and rating. Your phone number and ID are never shown on a listing. Payment partners such as Safaricom receive only what a payment needs.",
  ],
  [
    "How long we keep it",
    "For as long as your account is open, and afterwards only as long as tax and payment records must be kept.",
  ],
  [
    "Your rights",
    "Under the Data Protection Act, 2019 you can ask to see, correct, download or delete your data, and you can withdraw marketing consent at any time from your profile.",
  ],
];

export default function PrivacyPage() {
  return (
    <article className="flex max-w-3xl flex-col gap-6">
      <div>
        <p className="text-sm font-bold text-accent">Version 2026-11</p>
        <h1 className="text-3xl font-extrabold tracking-tight text-heading">Privacy notice</h1>
        <p className="mt-2 text-muted">
          How TrustBridge254 uses your personal data, in plain words.
        </p>
      </div>
      {SECTIONS.map(([title, body]) => (
        <section key={title} className="rounded-2xl border border-line bg-surface p-5 shadow-card">
          <h2 className="text-lg font-bold text-heading">{title}</h2>
          <p className="mt-2 leading-relaxed text-ink">{body}</p>
        </section>
      ))}
    </article>
  );
}
