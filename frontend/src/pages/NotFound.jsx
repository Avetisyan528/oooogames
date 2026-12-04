import { ArrowUpRight } from "lucide-react";
import { Button } from "../components/ui/button";
import { LocalLink, PageHeader, usePageTitle } from "../components/site";
import { useI18n } from "../i18n";

export default function NotFound() {
  const { t } = useI18n();
  usePageTitle(t("title.notFound"));
  return (
    <div className="not-found">
      <PageHeader
        eyebrow={t("notFound.eyebrow")}
        title={t("notFound.title")}
        accent={t("notFound.accent")}
        intro={t("notFound.body")}
      >
        <Button asChild size="lg">
          <LocalLink to="/">
            {t("notFound.home")} <ArrowUpRight />
          </LocalLink>
        </Button>
      </PageHeader>
    </div>
  );
}
