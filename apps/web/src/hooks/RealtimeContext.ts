import { createContext, useContext } from "react";
import type { RealtimeSocket } from "../lib/realtime";

export const RealtimeContext = createContext<RealtimeSocket | null>(null);
export const useSocket = () => useContext(RealtimeContext);
