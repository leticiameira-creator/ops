import { SettingsView } from "@/components/settings/SettingsView";
import { getMaskedIntegrations } from "@/lib/env";
import { getRadarCutoffRules } from "@/lib/notion-service";

export const dynamic = "force-dynamic";

export default async function ConfiguracoesPage() {
  const [rules, maskedIntegrations] = await Promise.all([
    getRadarCutoffRules(),
    Promise.resolve(getMaskedIntegrations()),
  ]);

  return (
    <SettingsView
      initialRules={rules}
      maskedIntegrations={maskedIntegrations}
    />
  );
}
