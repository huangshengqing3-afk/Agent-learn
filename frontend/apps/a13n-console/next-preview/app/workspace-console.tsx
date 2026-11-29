"use client";

import { I18nextProvider } from "react-i18next";
import { App } from "../../src/app";
import { MainPage } from "../../src/features/creative/home";
import { i18n } from "../../src/i18n";

export default function WorkspaceConsole() {
  return (
    <I18nextProvider i18n={i18n}>
      <App homePage={<MainPage />} />
    </I18nextProvider>
  );
}
