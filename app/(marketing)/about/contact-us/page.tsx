import { Metadata } from "next";
import ContactUsContent from "./contact-us-content";
import { graph, page, localBusinessOffice, toScript } from "@/lib/schema";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Contact Us — Get in Touch with Insydz",
  description:
    "Have questions? Reach out to the Insydz team for support, demo requests, partnership inquiries, or general questions about our ecommerce analytics platform.",
  alternates: {
    canonical: "https://insydz.com/about/contact-us",
  },
  openGraph: {
    title: "Contact Us — Get in Touch with Insydz",
    description:
      "Have questions? Reach out to the Insydz team for support, demo requests, partnership inquiries, or general questions about our ecommerce analytics platform.",
    url: "https://insydz.com/about/contact-us",
    siteName: "Insydz",
    locale: "en_IN",
    type: "website",
    images: [
      {
        url: "https://insydz.com/logo.png",
        width: 1200,
        height: 630,
        alt: "Contact Insydz",
      },
    ],
  },
};

const contactSchema = graph(
  page({
    path: "/about/contact-us",
    name: "Contact Us — Get in Touch with Insydz",
    description:
      "Have questions? Reach out to the Insydz team for support, demo requests, partnership inquiries, or general questions about our ecommerce analytics platform.",
    type: "ContactPage",
    crumbs: [
      { name: "Home", path: "/" },
      { name: "Contact Us", path: "/about/contact-us" },
    ],
  }),
  localBusinessOffice()
);

export default function Page() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: toScript(contactSchema) }}
      />
      <ContactUsContent />
    </>
  );
}
