import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, Route, Routes } from "react-router-dom";

import AuthLayout from "./components/AuthLayout";
import CommandPalette from "./components/CommandPalette";
import DashboardLayout from "./components/DashboardLayout";
import PublicLayout from "./components/PublicLayout";
import RequireAuth, { RequirePermission } from "./components/RequireAuth";
import Toaster from "./components/Toaster";
import IdentityPage from "./pages/account/IdentityPage";
import OverviewPage from "./pages/account/OverviewPage";
import ProfilePage from "./pages/account/ProfilePage";
import ForgotPasswordPage from "./pages/auth/ForgotPasswordPage";
import RegisterPage from "./pages/auth/RegisterPage";
import ResetPasswordPage from "./pages/auth/ResetPasswordPage";
import SignInPage from "./pages/auth/SignInPage";
import VerifyEmailPage from "./pages/auth/VerifyEmailPage";
import VerifyPage from "./pages/auth/VerifyPage";
import HomePage from "./pages/HomePage";
import PrivacyPage from "./pages/PrivacyPage";
import StatusPage from "./pages/StatusPage";
import IdentityQueuePage from "./pages/admin/IdentityQueuePage";
import ListingQueuePage from "./pages/admin/ListingQueuePage";
import UsersPage from "./pages/admin/UsersPage";
import { loadCurrentUser, selectAuthStatus } from "./store/authSlice";

function NotFound() {
  return (
    <section className="flex flex-col gap-3">
      <h1 className="text-3xl font-extrabold tracking-tight text-heading">Page not found</h1>
      <Link to="/" className="font-semibold text-link underline">
        Go to the home page
      </Link>
    </section>
  );
}

function ComingSoon({ title }) {
  return (
    <section className="flex flex-col gap-3">
      <h1 className="text-3xl font-extrabold tracking-tight text-heading">{title}</h1>
      <p className="text-muted">Listings appear here soon.</p>
    </section>
  );
}

export default function App() {
  const dispatch = useDispatch();
  const status = useSelector(selectAuthStatus);

  useEffect(() => {
    if (status === "loading") dispatch(loadCurrentUser());
  }, [dispatch, status]);

  return (
    <>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<HomePage />} />
          <Route path="houses" element={<ComingSoon title="Houses" />} />
          <Route path="vehicles" element={<ComingSoon title="Cars and motorcycles" />} />
          <Route path="privacy" element={<PrivacyPage />} />
          <Route path="status" element={<StatusPage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route element={<AuthLayout />}>
          <Route path="sign-in" element={<SignInPage />} />
          <Route path="register" element={<RegisterPage />} />
          <Route path="verify" element={<VerifyPage />} />
          <Route path="verify-email" element={<VerifyEmailPage />} />
          <Route path="forgot-password" element={<ForgotPasswordPage />} />
          <Route path="reset-password" element={<ResetPasswordPage />} />
        </Route>
        <Route element={<RequireAuth />}>
          <Route element={<DashboardLayout />}>
            <Route path="account" element={<OverviewPage />} />
            <Route path="account/profile" element={<ProfilePage />} />
            <Route element={<RequirePermission anyOf={["can_submit_identity"]} />}>
              <Route path="account/identity" element={<IdentityPage />} />
            </Route>
            <Route element={<RequirePermission anyOf={["can_review_listings"]} />}>
              <Route path="admin/listings" element={<ListingQueuePage />} />
            </Route>
            <Route element={<RequirePermission anyOf={["can_manage_users"]} />}>
              <Route path="admin/identity" element={<IdentityQueuePage />} />
              <Route path="admin/users" element={<UsersPage />} />
            </Route>
          </Route>
        </Route>
      </Routes>
      <CommandPalette />
      <Toaster />
    </>
  );
}
