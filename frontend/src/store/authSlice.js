import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";

import { api } from "../api/client";
import { clearSession, hasSession, readSession, saveSession } from "../api/session";

export const loadCurrentUser = createAsyncThunk("auth/loadCurrentUser", () => api("/api/me"));

export const signOut = createAsyncThunk("auth/signOut", async () => {
  const { refreshToken } = readSession();
  try {
    await api("/api/auth/logout", { method: "POST", body: { refresh_token: refreshToken } });
  } catch {
    // The tokens are dropped locally either way.
  }
  clearSession();
});

const authSlice = createSlice({
  name: "auth",
  initialState: () => ({ user: null, status: hasSession() ? "loading" : "signedOut" }),
  reducers: {
    signedIn(state, action) {
      state.user = action.payload;
      state.status = "signedIn";
    },
    sessionEnded(state) {
      state.user = null;
      state.status = "signedOut";
    },
    userUpdated(state, action) {
      state.user = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loadCurrentUser.fulfilled, (state, action) => {
        state.user = action.payload;
        state.status = "signedIn";
      })
      .addCase(loadCurrentUser.rejected, (state) => {
        state.user = null;
        state.status = "signedOut";
      })
      .addCase(signOut.fulfilled, (state) => {
        state.user = null;
        state.status = "signedOut";
      });
  },
});

export const { signedIn, sessionEnded, userUpdated } = authSlice.actions;
export default authSlice.reducer;

export function startSession({ user, ...tokens }) {
  return (dispatch) => {
    saveSession(tokens);
    dispatch(signedIn(user));
  };
}

export const selectUser = (state) => state.auth.user;
export const selectAuthStatus = (state) => state.auth.status;
export const selectCan = (permission) => (state) =>
  Boolean(state.auth.user?.permissions.includes(permission));
