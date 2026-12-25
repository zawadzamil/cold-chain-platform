import { useQuery } from '@tanstack/react-query';
import { FLEET_QUERY_KEY } from '../../constant/QueryKey';
import FleetService from '../../services/FleetService';

export const useTrucksQuery = () => useQuery({ queryKey: [FLEET_QUERY_KEY.TRUCKS], queryFn: FleetService.getTrucks });
export const useOverviewQuery = () => useQuery({ queryKey: [FLEET_QUERY_KEY.OVERVIEW], queryFn: FleetService.getOverview });
export const useHubsQuery = () => useQuery({ queryKey: [FLEET_QUERY_KEY.HUBS], queryFn: FleetService.getHubs, staleTime: Infinity });
