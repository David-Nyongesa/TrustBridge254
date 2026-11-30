import { Link } from "react-router-dom";

const promises = [
  "Every owner ID-verified",
  "Pay rent and hire by M-Pesa",
  "Full price shown before you commit",
];

export default function HomePage() {
  return (
    <section className="relative overflow-hidden rounded-3xl bg-royal px-6 py-12 text-white md:px-12 md:py-16">
      {/* Gold bridge arcs: the brand's one decorative motif. */}
      <svg
        viewBox="0 0 1000 400"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      >
        <path
          d="M-20 400 Q500 40 1020 400"
          fill="none"
          stroke="#d4a72c"
          strokeOpacity="0.25"
          strokeWidth="2"
        />
        <path
          d="M-20 400 Q500 130 1020 400"
          fill="none"
          stroke="#d4a72c"
          strokeOpacity="0.14"
          strokeWidth="2"
        />
      </svg>
      <div className="relative flex max-w-3xl flex-col gap-5">
        <p className="font-bold text-gold">Houses, cars and motorcycles · one trusted place</p>
        <h1 className="text-4xl leading-tight font-extrabold tracking-tight md:text-5xl">
          Rent a home or a ride anywhere in Kenya
        </h1>
        <p className="max-w-xl text-lg leading-relaxed text-sky">
          Verified landlords and vehicle owners, every fee shown upfront, and payment straight from
          your phone by M-Pesa.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link
            to="/houses"
            className="flex min-h-12 items-center rounded-xl bg-gold px-6 font-extrabold text-royal hover:brightness-105"
          >
            Find a house
          </Link>
          <Link
            to="/vehicles"
            className="flex min-h-12 items-center rounded-xl bg-white px-6 font-bold text-royal hover:bg-mist"
          >
            Hire a car or motorcycle
          </Link>
        </div>
        <ul className="mt-2 flex flex-wrap gap-x-8 gap-y-3 text-[15px]">
          {promises.map((text) => (
            <li key={text} className="flex items-center gap-2">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#d4a72c"
                strokeWidth="2.6"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M5 12l5 5 9-10" />
              </svg>
              {text}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
