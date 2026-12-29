// /contact/ — the contact page: approved copy, then the working contact form.

import ContentPage from "./ContentPage";
import ContactForm from "./ContactForm";
import type { NativeRouteProps } from "@/components/native/registry";

export default function ContactPage(props: NativeRouteProps) {
  return (
    <ContentPage {...props}>
      <ContactForm />
    </ContentPage>
  );
}
