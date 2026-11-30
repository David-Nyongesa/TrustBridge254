import { BadgeCheck, Car, ReceiptText, Search, Smartphone } from "lucide-react";

import { BridgeArcs, ButtonLink } from "../components/ui";

const PROMISES = [
  [BadgeCheck, "Every owner ID-verified"],
  [Smartphone, "Pay rent and hire by M-Pesa"],
  [ReceiptText, "Full price shown before you commit"],
];

export default function HomePage() {
  return (
    <section className="relative animate-fade-up overflow-hidden rounded-[2rem] bg-gradient-to-br from-royal via-royal to-night px-6 py-14 text-white shadow-lift md:px-14 md:py-20">
      <BridgeArcs />
      <div className="pointer-events-none absolute -top-32 -right-20 h-80 w-80 rounded-full bg-royal-light/70 blur-3xl" />
      <div className="relative flex max-w-3xl flex-col gap-6">
        <p className="w-fit rounded-full bg-white/10 px-3 py-1 text-sm font-bold text-gold ring-1 ring-white/15">
          Houses, cars and motorcycles · one trusted place
        </p>
        <h1 className="text-4xl leading-[1.05] font-extrabold tracking-tight md:text-6xl">
          Rent a home or a ride <span className="text-gold">anywhere in Kenya</span>
        </h1>
        <p className="max-w-xl text-lg leading-relaxed text-sky">
          Verified landlords and vehicle owners, every fee shown upfront, and payment straight from
          your phone by M-Pesa.
        </p>
        <div className="flex flex-wrap gap-3">
          <ButtonLink to="/houses" variant="gold" size="lg" icon={Search}>
            Find a house
          </ButtonLink>
          <ButtonLink to="/vehicles" variant="light" size="lg" icon={Car}>
            Hire a car or motorcycle
          </ButtonLink>
        </div>
        <ul className="mt-2 flex flex-wrap gap-x-8 gap-y-3 text-[15px]">
          {PROMISES.map(([Icon, text]) => (
            <li key={text} className="flex items-center gap-2">
              <Icon size={18} className="text-gold" aria-hidden="true" />
              {text}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
