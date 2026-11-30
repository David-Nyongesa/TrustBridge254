import { configureStore, createSlice } from "@reduxjs/toolkit";

import { onSessionEnded } from "../api/client";
import authReducer, { sessionEnded } from "./authSlice";

const appSlice = createSlice({
  name: "app",
  initialState: { apiStatus: "unknown" },
  reducers: {
    setApiStatus(state, action) {
      state.apiStatus = action.payload;
    },
  },
});

export const { setApiStatus } = appSlice.actions;

export function makeStore() {
  const store = configureStore({ reducer: { app: appSlice.reducer, auth: authReducer } });
  onSessionEnded(() => store.dispatch(sessionEnded()));
  return store;
}
