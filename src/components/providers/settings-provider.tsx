"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from "react";
import { configureCurrency } from "@/lib/utils";

interface SettingsContextValue {
  settings: Record<string, string>;
  refreshSettings: () => Promise<void>;
}

const SettingsContext = createContext<SettingsContextValue>({
  settings: {},
  refreshSettings: async () => {},
});

export function SettingsProvider({
  initialSettings,
  children,
}: {
  initialSettings: Record<string, string>;
  children: ReactNode;
}) {
  const [settings, setSettings] = useState<Record<string, string>>(() => {
    configureCurrency(
      initialSettings?.currency,
      initialSettings?.currencySymbol
    );
    return initialSettings || {};
  });

  // Synchronize currency configuration on initial prop updates
  configureCurrency(settings.currency, settings.currencySymbol);

  const refreshSettings = useCallback(async () => {
    try {
      const res = await fetch("/api/settings");
      if (!res.ok) return;
      const data = await res.json();
      if (data?.settings) {
        configureCurrency(
          data.settings.currency,
          data.settings.currencySymbol
        );
        setSettings(data.settings);
      }
    } catch {
      // Ignore background refresh failures
    }
  }, []);

  useEffect(() => {
    const handleSettingsUpdated = (event: Event) => {
      const custom = event as CustomEvent<Record<string, string> | undefined>;
      if (custom.detail && typeof custom.detail === "object") {
        configureCurrency(
          custom.detail.currency,
          custom.detail.currencySymbol
        );
        setSettings(custom.detail);
      } else {
        refreshSettings();
      }
    };

    window.addEventListener("settings-updated", handleSettingsUpdated);
    return () => {
      window.removeEventListener("settings-updated", handleSettingsUpdated);
    };
  }, [refreshSettings]);

  return (
    <SettingsContext.Provider value={{ settings, refreshSettings }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useStoreSettings() {
  return useContext(SettingsContext);
}
