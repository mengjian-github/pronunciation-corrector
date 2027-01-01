import ContentPage from "./ContentPage";
import type { NativeRouteProps } from "@/components/native/registry";

// The measurement methodology guide reuses the site's composed content shell:
// approved copy from content/methodology.json (including the figure table and
// the re-check steps), the shared header, footer and skip link.
export default function MethodologyPage(props: NativeRouteProps) {
  return <ContentPage {...props} />;
}
