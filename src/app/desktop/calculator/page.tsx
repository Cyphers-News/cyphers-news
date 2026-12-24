import { CalcBoot } from "@/components/calculator/CalcBoot";
import { CALC_BODY } from "@/components/calculator/markup";

export default function CalculatorPreview() {
  return <>
    {["/calc/styles.css", "/auth/auth.css", "/calc/master-decoder.css", "/calc/platform.css"].map(href =>
      <link key={href} rel="stylesheet" href={href} precedence="calculator" />)}
    {/* Use the homepage menu layout without mounting account or notification listeners. */}
    <div id="siteTopBar" hidden />
    <div id="calcRoot" inert dangerouslySetInnerHTML={{ __html: CALC_BODY.replace(" autofocus ", " ") }} />
    <CalcBoot preview />
  </>;
}
