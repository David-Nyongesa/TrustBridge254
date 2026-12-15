import { lazy, Suspense, useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, Route, Routes } from "react-router-dom";

import AuthLayout from "./components/AuthLayout";
import CommandPalette from "./components/CommandPalette";
import DashboardLayout from "./components/DashboardLayout";
import PublicLayout from "./components/PublicLayout";
import RequireAuth, { RequirePermission } from "./components/RequireAuth";
import Toaster from "./components/Toaster";
import { Loading } from "./components/ui";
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
import ListingPage from "./pages/public/ListingPage";
import SearchPage from "./pages/public/SearchPage";
import ShortlistPage from "./pages/public/ShortlistPage";
import StatusPage from "./pages/StatusPage";
import IdentityQueuePage from "./pages/admin/IdentityQueuePage";
import ListingQueuePage from "./pages/admin/ListingQueuePage";
import UsersPage from "./pages/admin/UsersPage";
import ManagePropertyPage from "./pages/owner/ManagePropertyPage";
import ManageVehiclePage from "./pages/owner/ManageVehiclePage";
import MyListingsPage from "./pages/owner/MyListingsPage";
import NewPropertyPage from "./pages/owner/NewPropertyPage";
import NewVehiclePage from "./pages/owner/NewVehiclePage";
import { loadCurrentUser, selectAuthStatus } from "./store/authSlice";

const AgreementPage = lazy(() => import("./pages/account/AgreementPage"));
const ApplyPage = lazy(() => import("./pages/account/ApplyPage"));
const MessagesPage = lazy(() => import("./pages/account/MessagesPage"));
const RentalsPage = lazy(() => import("./pages/account/RentalsPage"));
const RequestPage = lazy(() => import("./pages/account/RequestPage"));
const RequestsPage = lazy(() => import("./pages/owner/RequestsPage"));

const PROPERTY_PERMISSIONS = ["can_list_properties", "can_manage_for_landlords"];
const OWNER_PERMISSIONS = [...PROPERTY_PERMISSIONS, "can_list_vehicles"];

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

export default function App() {
  const dispatch = useDispatch();
  const status = useSelector(selectAuthStatus);

  useEffect(() => {
    if (status === "loading") dispatch(loadCurrentUser());
  }, [dispatch, status]);

  return (
    <>
      <Suspense fallback={<Loading label="Loading…" />}>
        <Routes>
          <Route element={<PublicLayout />}>
            <Route index element={<HomePage />} />
            <Route path="houses" element={<SearchPage key="property" category="property" />} />
            <Route path="vehicles" element={<SearchPage key="vehicle" category="vehicle" />} />
            <Route path="listings/:id" element={<ListingPage />} />
            <Route path="saved" element={<ShortlistPage />} />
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
              <Route element={<RequirePermission anyOf={["can_rent"]} />}>
                <Route path="account/rentals" element={<RentalsPage />} />
                <Route path="account/rentals/requests/:id" element={<RequestPage />} />
                <Route path="account/apply/:id" element={<ApplyPage />} />
              </Route>
              <Route element={<RequirePermission anyOf={["can_rent", ...OWNER_PERMISSIONS]} />}>
                <Route path="account/rentals/agreements/:id" element={<AgreementPage />} />
                <Route path="account/messages" element={<MessagesPage />} />
                <Route path="account/messages/:id" element={<MessagesPage />} />
              </Route>
              <Route element={<RequirePermission anyOf={OWNER_PERMISSIONS} />}>
                <Route path="account/listings" element={<MyListingsPage />} />
                <Route path="owner/requests" element={<RequestsPage />} />
                <Route path="owner/requests/:id" element={<RequestsPage />} />
              </Route>
              <Route element={<RequirePermission anyOf={PROPERTY_PERMISSIONS} />}>
                <Route path="account/properties/:id" element={<ManagePropertyPage />} />
              </Route>
              <Route element={<RequirePermission anyOf={["can_list_properties"]} />}>
                <Route path="account/properties/new" element={<NewPropertyPage />} />
              </Route>
              <Route element={<RequirePermission anyOf={["can_list_vehicles"]} />}>
                <Route path="account/vehicles/new" element={<NewVehiclePage />} />
                <Route path="account/vehicles/:id" element={<ManageVehiclePage />} />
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
      </Suspense>
      <CommandPalette />
      <Toaster />
    </>
  );
}
