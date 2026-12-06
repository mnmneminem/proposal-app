"use client";

import { createRealtimeClient, type SealedLiveQuery } from "@neon/realtime/client";
import { RealtimeProvider, useLiveQuery } from "@neon/realtime-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type SessionLiveRow = {
  id: string;
  status: string;
  partner_id: string | null;
  partner_nickname: string | null;
  partner_photo_count: number;
};

type LiveConfig = {
  url: string;
  sealedQuery: SealedLiveQuery<SessionLiveRow>;
};

type Props = {
  sessionId: string;
  onChange: () => void;
};

async function fetchLiveConfig(sessionId: string): Promise<LiveConfig> {
  const response = await fetch(`/api/sessions/${sessionId}/live`, { cache: "no-store" });
  const result = await response.json() as { url?: string; sealedQuery?: SealedLiveQuery<SessionLiveRow>; error?: string };
  if (!response.ok || !result.url || !result.sealedQuery) {
    throw new Error(result.error ?? "Could not connect to live updates.");
  }
  return { url: result.url, sealedQuery: result.sealedQuery };
}

function LiveQueryObserver({ sessionId, initialQuery, onChange }: {
  sessionId: string;
  initialQuery: SealedLiveQuery<SessionLiveRow>;
  onChange: () => void;
}) {
  const refreshQuery = useCallback(async () => (await fetchLiveConfig(sessionId)).sealedQuery, [sessionId]);
  const { status, utils } = useLiveQuery(initialQuery, { refreshQuery });
  const onChangeRef = useRef(onChange);

  useEffect(() => { onChangeRef.current = onChange; }, [onChange]);

  useEffect(() => utils.onUpdate((update) => {
    if (update.type === "changes") onChangeRef.current();
  }), [utils]);

  return (
    <span className="eyebrow" role="status" aria-live="polite">
      {status === "live" ? "LIVE UPDATES ON" : status === "error" ? "LIVE UPDATES PAUSED · CHECKING PERIODICALLY" : "CONNECTING TO LIVE UPDATES"}
    </span>
  );
}

export function SessionLiveUpdates({ sessionId, onChange }: Props) {
  const [config, setConfig] = useState<LiveConfig | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void fetchLiveConfig(sessionId).then((value) => {
      if (active) setConfig(value);
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : "Live updates are unavailable.");
    });
    return () => { active = false; };
  }, [sessionId]);

  const realtimeUrl = config?.url;
  const client = useMemo(
    () => realtimeUrl ? createRealtimeClient({ url: realtimeUrl }) : null,
    [realtimeUrl]
  );

  useEffect(() => () => client?.close(), [client]);

  if (!config || !client) {
    return <span className="eyebrow" role="status" aria-live="polite">{error || "CONNECTING TO LIVE UPDATES"}</span>;
  }

  return (
    <RealtimeProvider client={client}>
      <LiveQueryObserver sessionId={sessionId} initialQuery={config.sealedQuery} onChange={onChange} />
    </RealtimeProvider>
  );
}
