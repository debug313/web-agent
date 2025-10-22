"use client";

import React, { createContext, useContext, useState, useCallback, FC, PropsWithChildren } from "react";
import { v4 as uuidv4 } from "uuid";
import { LoggedEvent } from "@/app/types";

type EventContextValue = {
  loggedEvents: LoggedEvent[];
  logClientEvent: (eventObj: Record<string, unknown>, eventNameSuffix?: string) => void;
  logServerEvent: (eventObj: Record<string, unknown>, eventNameSuffix?: string) => void;
  // RealtimeItem type from OpenAI SDK - matches what history events provide
  logHistoryItem: (item: { type: string; role?: string; status?: string; name?: string; [key: string]: unknown }) => void;
  toggleExpand: (id: number | string) => void;
};

const EventContext = createContext<EventContextValue | undefined>(undefined);

export const EventProvider: FC<PropsWithChildren> = ({ children }) => {
  const [loggedEvents, setLoggedEvents] = useState<LoggedEvent[]>([]);

  const addLoggedEvent = useCallback((direction: "client" | "server", eventName: string, eventData: Record<string, unknown>) => {
    // Safely extract event_id, ensuring it's a string
    const id = (typeof eventData.event_id === 'string' ? eventData.event_id : null) || uuidv4();
    setLoggedEvents((prev) => [
      ...prev,
      {
        id,
        direction,
        eventName,
        eventData,
        timestamp: new Date().toLocaleTimeString(),
        expanded: false,
      },
    ]);
  }, []);

  const logClientEvent: EventContextValue["logClientEvent"] = useCallback((eventObj, eventNameSuffix = "") => {
    const name = `${eventObj.type || ""} ${eventNameSuffix || ""}`.trim();
    addLoggedEvent("client", name, eventObj);
  }, [addLoggedEvent]);

  const logServerEvent: EventContextValue["logServerEvent"] = useCallback((eventObj, eventNameSuffix = "") => {
    const name = `${eventObj.type || ""} ${eventNameSuffix || ""}`.trim();
    addLoggedEvent("server", name, eventObj);
  }, [addLoggedEvent]);

  const logHistoryItem: EventContextValue['logHistoryItem'] = useCallback((item) => {
    let eventName = item.type;
    if (item.type === 'message') {
      eventName = `${item.role}.${item.status}`;
    }
    if (item.type === 'function_call') {
      eventName = `function.${item.name}.${item.status}`;
    }
    addLoggedEvent('server', eventName, item as Record<string, unknown>);
  }, [addLoggedEvent]);

  const toggleExpand: EventContextValue['toggleExpand'] = useCallback((id) => {
    setLoggedEvents((prev) =>
      prev.map((log) => {
        if (log.id === id) {
          return { ...log, expanded: !log.expanded };
        }
        return log;
      })
    );
  }, []);


  return (
    <EventContext.Provider
      value={{ loggedEvents, logClientEvent, logServerEvent, logHistoryItem, toggleExpand }}
    >
      {children}
    </EventContext.Provider>
  );
};

export function useEvent() {
  const context = useContext(EventContext);
  if (!context) {
    throw new Error("useEvent must be used within an EventProvider");
  }
  return context;
}