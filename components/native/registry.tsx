import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import ContactPage from "./ContactPage";
import CookiesPage from "./CookiesPage";
import HomePage from "./HomePage";
import PrivacyPage from "./PrivacyPage";
import PronunciationCheckerPage from "./PronunciationCheckerPage";
import PronunciationTestPage from "./PronunciationTestPage";
import TermsPage from "./TermsPage";
import MethodologyPage from "./MethodologyPage";

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/contact/": ContactPage,
  "/cookies/": CookiesPage,
  "/privacy/": PrivacyPage,
  "/pronunciation-checker/": PronunciationCheckerPage,
  "/methodology/": MethodologyPage,
  "/pronunciation-test/": PronunciationTestPage,
  "/terms/": TermsPage,
};

