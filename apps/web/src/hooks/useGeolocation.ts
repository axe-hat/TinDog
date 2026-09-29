import { useState } from "react";
import { api } from "../lib/api";
import { useAuth } from "../auth/AuthContext";
import { queryClient } from "../lib/queryClient";

/** Ask the browser for a position and save it (rounded to ~1 km) on the dog profile. */
export function useGeolocation() {
  const { reloadMe } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function share() {
    if (!("geolocation" in navigator)) return setError("Your browser can't share location.");
    setBusy(true);
    setError(null);
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: false, timeout: 10_000 }),
      );
      const round = (n: number) => Math.round(n * 100) / 100;
      await api.updateProfile({ location: { lat: round(pos.coords.latitude), lng: round(pos.coords.longitude) } });
      await reloadMe();
      void queryClient.invalidateQueries({ queryKey: ["discover"] });
    } catch {
      setError("Location permission was denied.");
    } finally {
      setBusy(false);
    }
  }

  async function clear() {
    await api.updateProfile({ location: null });
    await reloadMe();
    void queryClient.invalidateQueries({ queryKey: ["discover"] });
  }

  return { share, clear, busy, error };
}
