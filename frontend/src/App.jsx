import { Link, Route, Routes } from "react-router-dom";

import Layout from "./components/Layout";
import HomePage from "./pages/HomePage";
import StatusPage from "./pages/StatusPage";

function NotFound() {
  return (
    <section className="flex flex-col gap-3">
      <h1 className="text-3xl font-extrabold tracking-tight text-royal">Page not found</h1>
      <Link to="/" className="font-semibold text-royal-light underline">
        Go to the home page
      </Link>
    </section>
  );
}

function ComingSoon({ title }) {
  return (
    <section className="flex flex-col gap-3">
      <h1 className="text-3xl font-extrabold tracking-tight text-royal">{title}</h1>
      <p className="text-muted">This screen is built in Sprint 2.</p>
    </section>
  );
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="houses" element={<ComingSoon title="Houses" />} />
        <Route path="vehicles" element={<ComingSoon title="Cars and motorcycles" />} />
        <Route path="status" element={<StatusPage />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
