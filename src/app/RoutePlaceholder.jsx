import { Link } from 'react-router-dom';

export default function RoutePlaceholder({ title, notFound = false }) {
  return (
    <section className="mx-auto max-w-3xl py-10" aria-labelledby="route-placeholder-title">
      <div className="card-energetic rounded-2xl p-6 sm:p-8">
        <p className="text-xs font-bold uppercase tracking-wider text-[#2554E8]">
          HunarX
        </p>
        <h1
          id="route-placeholder-title"
          className="mt-2 font-display text-2xl font-extrabold text-[#1B2559]"
        >
          {title}
        </h1>
        <p className="mt-3 text-sm text-[#475586]">
          {notFound
            ? 'The page you requested does not exist.'
            : 'This route is registered. Its feature flow will be added in a later prompt.'}
        </p>
        <Link
          className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-[#2554E8] px-4 font-bold text-white"
          to="/student"
        >
          Return to the existing app
        </Link>
      </div>
    </section>
  );
}
