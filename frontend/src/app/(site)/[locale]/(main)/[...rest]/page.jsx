import { notFound } from "next/navigation";
import { metadataParams } from "@/lib/routing";
import { notFoundMetadata } from "@/lib/seo";

export async function generateMetadata({ params }) {
  const { locale } = await metadataParams(params);
  return notFoundMetadata(locale);
}

/** Any other address under a language. */
export default function UnknownPage() {
  notFound();
}
