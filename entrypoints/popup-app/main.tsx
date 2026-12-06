import React from "react";
import ReactDOM from "react-dom/client";
import "./style.css";

const root = document.getElementById("degree-audit-plus-popup-root-container");
if (root) {
  const reactRoot = ReactDOM.createRoot(root);

  void import("@/features/popup/popup-app")
    .then(({ default: App }) => {
      reactRoot.render(
        <React.StrictMode>
          <App />
        </React.StrictMode>,
      );
    })
    .catch((error: unknown) => {
      console.error("Degree Audit Plus popup failed to start", error);
      const message = error instanceof Error ? error.message : String(error);
      reactRoot.render(
        <main className="flex min-h-[300px] w-[438px] flex-col justify-center gap-3 p-6 text-dap-dark">
          <h1 className="text-lg font-bold">Degree Audit Plus failed to open</h1>
          <p className="text-sm text-gray-700">{message}</p>
        </main>,
      );
    });
}
