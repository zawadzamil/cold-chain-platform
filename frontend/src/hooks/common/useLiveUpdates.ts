import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { AUDIT_QUERY_KEY, BOOKING_QUERY_KEY, FLEET_QUERY_KEY, INCIDENT_QUERY_KEY } from '../../constant/QueryKey';

type Topic = 'fleet' | 'shipments' | 'incidents';

const KEYS_BY_TOPIC: Record<Topic, string[]> = {
  fleet: [FLEET_QUERY_KEY.TRUCKS, FLEET_QUERY_KEY.OVERVIEW],
  shipments: [BOOKING_QUERY_KEY.SHIPMENTS, AUDIT_QUERY_KEY.LOGS],
  incidents: [INCIDENT_QUERY_KEY.INCIDENTS, INCIDENT_QUERY_KEY.INCIDENT, FLEET_QUERY_KEY.OVERVIEW, AUDIT_QUERY_KEY.LOGS],
};
const BATCH_MS = 250;

/** Refetches whatever changed on the server. An alert storm sends many events, so they are grouped into one refetch. */
const useLiveUpdates = (): boolean => {
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const socket = io();
    const pending = new Set<string>();
    let timer: number | undefined;

    socket.on('connect', () => {
      setConnected(true);
      void queryClient.invalidateQueries(); // Changes may have been missed while offline.
    });
    socket.on('disconnect', () => setConnected(false));
    socket.on('changed', ({ topic }: { topic: Topic }) => {
      KEYS_BY_TOPIC[topic].forEach((key) => pending.add(key));
      timer ??= window.setTimeout(() => {
        pending.forEach((key) => void queryClient.invalidateQueries({ queryKey: [key] }));
        pending.clear();
        timer = undefined;
      }, BATCH_MS);
    });

    return () => {
      window.clearTimeout(timer);
      socket.disconnect();
    };
  }, [queryClient]);

  return connected;
};

export default useLiveUpdates;
