import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { INCIDENT_QUERY_KEY } from '../../constant/QueryKey';
import IncidentService from '../../services/IncidentService';

export const useIncidentsQuery = (params: { page: number; size: number }) =>
  useQuery({ queryKey: [INCIDENT_QUERY_KEY.INCIDENTS, params], queryFn: () => IncidentService.getIncidents(params), placeholderData: keepPreviousData });

export const useIncidentQuery = (id: string) => useQuery({ queryKey: [INCIDENT_QUERY_KEY.INCIDENT, id], queryFn: () => IncidentService.getIncident(id) });
