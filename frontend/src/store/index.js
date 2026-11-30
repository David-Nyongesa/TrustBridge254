import { configureStore, createSlice } from "@reduxjs/toolkit";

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
  return configureStore({ reducer: { app: appSlice.reducer } });
}
