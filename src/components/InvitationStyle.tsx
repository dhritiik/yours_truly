import { layoutCss, screenCss } from "@/lib/layoutAdjust";
import { NAME_FONTS, textStyleCss } from "@/lib/textStyle";
import type { WeddingData } from "@/lib/types";

/** Everything the dashboard changed about how the template looks. Shared by the live invite and the preview. */
export default function InvitationStyle({ wedding }: { wedding: WeddingData }) {
  const font = NAME_FONTS.find((f) => f === wedding.names_font);
  return (
    <>
      {font && <link rel="stylesheet" href={`https://fonts.googleapis.com/css2?family=${font.replaceAll(" ", "+")}&display=swap`} />}
      {/* pre-line: Enter in the dashboard = a new line on the invitation */}
      <style>{":where([data-adj]){white-space:pre-line}:has(>[data-blank]){display:none!important}" + screenCss(wedding.layout, wedding.template_id) + layoutCss(wedding.layout, wedding.template_id) + textStyleCss(wedding)}</style>
    </>
  );
}
