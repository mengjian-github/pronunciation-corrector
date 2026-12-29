// /pronunciation-checker/ — the checker page: approved copy on how the
// browser-side checker works, with the drill one click away.

import ContentPage from "./ContentPage";
import type { NativeRouteProps } from "@/components/native/registry";

export default function PronunciationCheckerPage(props: NativeRouteProps) {
  return <ContentPage {...props} />;
}
