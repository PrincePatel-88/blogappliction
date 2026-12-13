import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { BrowserRouter } from "react-router-dom";

import "./index.css"; // Tailwind CSS is loaded from here
import App from "./App";
import { store } from "./app/store"; // axios logout handler is also registered as soon as this is imported
import { fetchMe } from "./features/auth/authSlice";

// Start the /me check BEFORE the app renders.
// Until a response arrives, isInitializing remains true (spinner is shown).
store.dispatch(fetchMe());

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <Provider store={store}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </Provider>
  </StrictMode>
);