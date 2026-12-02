import { Metadata } from "next";
import VideoGuidesContent from "./video-guides-content";
import { graph, page, toScript, SITE_URL } from "@/lib/schema";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Video Guides — Insydz Marketplace Intelligence",
  description:
    "Master Insydz with our comprehensive video guides. Learn how to turn marketplace data into profitable decisions on Amazon India and Flipkart.",
  alternates: {
    canonical: "https://insydz.com/resources/video-guides",
  },
  openGraph: {
    title: "Video Guides — Insydz Marketplace Intelligence",
    description:
      "Master Insydz with our comprehensive video guides. Learn how to turn marketplace data into profitable decisions on Amazon India and Flipkart.",
    url: "https://insydz.com/resources/video-guides",
    siteName: "Insydz",
    locale: "en_IN",
    type: "website",
    images: [
      {
        url: "https://insydz.com/logo.png",
        width: 1200,
        height: 630,
        alt: "Insydz Video Guides",
      },
    ],
  },
};

const videoObjects = [
  {
    "@type": "VideoObject",
    "name": "Insydz Introduction",
    "description":
      "Insydz helps Amazon and Flipkart sellers understand their data and grow their business with clear, actionable insights.",
    "thumbnailUrl": `${SITE_URL}/images/landing/thumbnails/thumb-introduction.webp`,
    "uploadDate": "2026-05-14T09:00:00+05:30",
    "contentUrl": `${SITE_URL}/videos/Insydz%20Introduction.mp4`,
  },
  {
    "@type": "VideoObject",
    "name": "Insydz - Complete Navigation Guide",
    "description":
      "Step-by-step guide to setting up your account and exploring seller intelligence tools for Amazon and Flipkart.",
    "thumbnailUrl": `${SITE_URL}/images/landing/thumbnails/thumb-navigation-guide.webp`,
    "uploadDate": "2026-05-14T09:00:00+05:30",
    "contentUrl": `${SITE_URL}/videos/Insydz%20-%20%20Complete%20Navigation%20Guide.mp4`,
  },
  {
    "@type": "VideoObject",
    "name": "Find Winning Product Opportunities with Opportunity Finder",
    "description":
      "Discover hidden market gaps on Amazon and Flipkart using Insydz Opportunity Finder.",
    "thumbnailUrl": `${SITE_URL}/images/landing/thumbnails/thumb-opportunity-finder.webp`,
    "uploadDate": "2026-05-14T09:00:00+05:30",
    "contentUrl": `${SITE_URL}/videos/Insydz%20Feature%20-%20Opportunity%20Finder.mp4`,
  },
];

const videoGuidesSchema = graph(
  page({
    path: "/resources/video-guides",
    name: "Video Guides — Insydz Marketplace Intelligence",
    description:
      "Master Insydz with our comprehensive video guides. Learn how to turn marketplace data into profitable decisions on Amazon India and Flipkart.",
    type: "CollectionPage",
    crumbs: [
      { name: "Home", path: "/" },
      { name: "Resources", path: "/resources/expert-blog" },
      { name: "Video Guides", path: "/resources/video-guides" },
    ],
  }),
  {
    "@type": "ItemList",
    "@id": `${SITE_URL}/resources/video-guides#videolist`,
    "itemListElement": videoObjects.map((video, index) => ({
      "@type": "ListItem",
      "position": index + 1,
      "item": video,
    })),
  }
);

export default function VideoGuidesPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: toScript(videoGuidesSchema) }}
      />
      <VideoGuidesContent />
    </>
  );
}
