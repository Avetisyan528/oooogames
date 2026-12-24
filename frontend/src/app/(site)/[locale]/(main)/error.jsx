"use client";
import { PageHeader } from "@/components/site";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";

/** The studio server failed and there is no bundled copy of this page: status 500, try again. */
export default function LocaleError({ reset }) {
  const { t } = useI18n();
  return (
    <PageHeader
      eyebrow={t("notFound.eyebrow")}
      title={t("server.The studio server is unavailable. Please try again later.")}
    >
      <Button size="lg" variant="outline" onClick={() => reset()}>
        {t("loading").replace(/…$/, "")}
      </Button>
    </PageHeader>
  );
}
