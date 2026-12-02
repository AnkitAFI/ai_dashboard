import { Metadata } from "next";
import VikrantSinghAuthorPage from "./author-profile-content";
import { graph, page, toScript, SITE_URL } from "@/lib/schema";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Vikrant Singh — Author & E-commerce Intelligence Researcher | Insydz",
  description:
    "Articles and marketplace research by Vikrant Singh on Amazon India, Flipkart analytics, competitor tracking, and e-commerce growth strategies.",
  alternates: {
    canonical: "https://insydz.com/author/vikrant-singh",
  },
  openGraph: {
    title: "Vikrant Singh — Author & E-commerce Intelligence Researcher | Insydz",
    description:
      "Articles and marketplace research by Vikrant Singh on Amazon India, Flipkart analytics, competitor tracking, and e-commerce growth strategies.",
    url: "https://insydz.com/author/vikrant-singh",
    siteName: "Insydz",
    locale: "en_IN",
    type: "profile",
    images: [
      {
        url: "https://insydz.com/vikrant-singh-author.png",
        width: 800,
        height: 800,
        alt: "Vikrant Singh - Insydz",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Vikrant Singh — Author & E-commerce Intelligence Researcher | Insydz",
    description:
      "Articles and marketplace research by Vikrant Singh on Amazon India, Flipkart analytics, competitor tracking, and e-commerce growth strategies.",
    images: ["https://insydz.com/vikrant-singh-author.png"],
  },
};

const authorEntity = {
  "@type": "Person",
  "@id": `${SITE_URL}/author/vikrant-singh/#person`,
  "name": "Vikrant Singh",
  "url": `${SITE_URL}/author/vikrant-singh`,
  "image": `${SITE_URL}/vikrant-singh-author.png`,
  "jobTitle": "Head of Research & Founder",
  "worksFor": { "@id": `${SITE_URL}/#organization` },
  "description":
    "E-commerce intelligence researcher specializing in Amazon India and Flipkart marketplace analytics, pricing algorithms, and seller growth.",
  "sameAs": [
    "https://www.linkedin.com/in/vikrantsingh/",
    "https://x.com/vikrantsingh",
  ],
};

const profileSchema = graph(
  page({
    path: "/author/vikrant-singh",
    name: "Vikrant Singh — Author & E-commerce Intelligence Researcher | Insydz",
    description:
      "Articles and marketplace research by Vikrant Singh on Amazon India, Flipkart analytics, competitor tracking, and e-commerce growth strategies.",
    type: "ProfilePage",
    crumbs: [
      { name: "Home", path: "/" },
      { name: "Authors", path: "/resources/expert-blog" },
      { name: "Vikrant Singh", path: "/author/vikrant-singh" },
    ],
  }),
  authorEntity
);

export default function Page() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: toScript(profileSchema) }}
      />
      <VikrantSinghAuthorPage />
    </>
  );
}
